/** الكوبونات وعمولات المسوقين. كل الأسعار تُحسب في الخادم فقط. */
import crypto from "node:crypto";
import { db } from "./db";
import { PlanId, priceLydFor } from "./plans";
import { getSettings, syncSettings } from "./settings";

export const normCode = (c: string) => c.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30);

type Applied = { code: string; percent: number; source: "coupon" | "affiliate" };

async function paidSubscriptions(userId: string) {
  return db.payment.count({ where: { userId, kind: "subscription", status: "paid" } });
}

/** يتحقق من الكوبون لهذا العميل وهذه الباقة */
export async function checkCoupon(userId: string, plan: PlanId, raw: string): Promise<{ ok: true; applied: Applied } | { ok: false; error: string }> {
  const code = normCode(raw);
  if (!code) return { ok: false, error: "أدخل الكود" };
  const { features, affiliate } = await getSettings();
  const c = features.coupons ? await db.coupon.findUnique({ where: { code } }) : null;
  if (!c || !c.active) {
    // كود مسوّق (بدون كوبون خاص به) يعطي خصم العميل الافتراضي
    const a = features.affiliates ? await db.affiliate.findUnique({ where: { code } }) : null;
    if (a?.active) {
      if (await paidSubscriptions(userId)) return { ok: false, error: "كود المسوّق لأول اشتراك فقط" };
      return { ok: true, applied: { code, percent: affiliate.customerDiscount, source: "affiliate" } };
    }
    return { ok: false, error: "الكود غير صحيح" };
  }
  if (c.expiresAt && c.expiresAt < new Date()) return { ok: false, error: "انتهت صلاحية الكود" };
  if (c.maxUses != null && c.uses >= c.maxUses) return { ok: false, error: "انتهى عدد مرات استخدام الكود" };
  const plans: string[] = JSON.parse(c.plans || "[]");
  if (plans.length && !plans.includes(plan)) return { ok: false, error: "الكود لا يشمل هذه الباقة" };
  if (c.firstOnly && (await paidSubscriptions(userId))) return { ok: false, error: "الكود لأول اشتراك فقط" };
  return { ok: true, applied: { code, percent: c.percent, source: "coupon" } };
}

/** السعر النهائي لاشتراك (مع الكوبون إن وُجد) */
export async function quote(userId: string, plan: PlanId, months: number, coupon?: string | null) {
  await syncSettings();
  const base = priceLydFor(plan, months);
  let applied: Applied | null = null;
  let error: string | undefined;
  if (coupon?.trim()) {
    const r = await checkCoupon(userId, plan, coupon);
    if (r.ok) applied = r.applied; else error = r.error;
  }
  const discount = applied ? Math.round(base * applied.percent) / 100 : 0;
  return { base, discount, amount: Math.max(0, Math.round((base - discount) * 100) / 100), code: applied?.code ?? null, percent: applied?.percent ?? 0, error };
}

/** بعد نجاح الدفع: احسب استخدام الكوبون، واربط العميل بالمسوّق، وسجّل العمولة */
export async function afterSubscriptionPaid(paymentId: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { user: true } });
  if (!p || p.kind !== "subscription" || p.currency !== "LYD") return;
  let affiliateId = p.user.affiliateId;
  if (p.couponCode) {
    const c = await db.coupon.findUnique({ where: { code: p.couponCode } });
    if (c) {
      await db.coupon.update({ where: { id: c.id }, data: { uses: { increment: 1 } } });
      if (!affiliateId && c.affiliateId) affiliateId = c.affiliateId;
    } else if (!affiliateId) {
      affiliateId = (await db.affiliate.findUnique({ where: { code: p.couponCode } }))?.id ?? null;
    }
    if (affiliateId && !p.user.affiliateId) await db.user.update({ where: { id: p.userId }, data: { affiliateId } });
  }
  if (!affiliateId || !(await getSettings()).features.affiliates) return;
  const a = await db.affiliate.findUnique({ where: { id: affiliateId } });
  if (!a?.active) return;
  const s = await getSettings();
  const months = a.months ?? s.affiliate.months;
  const first = await db.payment.findFirst({ where: { userId: p.userId, kind: "subscription", status: "paid" }, orderBy: { paidAt: "asc" } });
  const since = first?.paidAt ?? p.paidAt ?? new Date();
  if (Date.now() - since.getTime() > months * 30.5 * 86400e3) return; // انتهت مدة العمولة
  const percent = a.percent ?? s.affiliate.percent;
  const amount = Math.round(p.amount * percent) / 100;
  if (amount <= 0) return;
  await db.commission.upsert({ where: { paymentId: p.id }, update: {}, create: { affiliateId, userId: p.userId, paymentId: p.id, base: p.amount, percent, amount } });
}

export async function affiliateBalance(affiliateId: string) {
  const [earned, out] = await Promise.all([
    db.commission.aggregate({ where: { affiliateId }, _sum: { amount: true } }),
    db.payout.aggregate({ where: { affiliateId, status: { in: ["requested", "paid"] } }, _sum: { amount: true } }),
  ]);
  return Math.round(((earned._sum.amount ?? 0) - (out._sum.amount ?? 0)) * 100) / 100;
}

export const newToken = () => crypto.randomBytes(18).toString("base64url");
