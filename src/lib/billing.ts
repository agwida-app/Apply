import crypto from "node:crypto";
import { db } from "./db";
import { logEvent } from "./events";
import { PLANS, PlanId } from "./plans";
import { rewardReferrer } from "./referral";
import { topupPaid } from "./wallet";

export const PROVIDER_LABEL: Record<string, string> = {
  sadad: "سداد", edfali: "إدفع لي", cards: "بطاقة مصرفية محلية", manual: "تحويل يدوي", stripe: "بطاقة دولية", wallet: "المحفظة",
};

export function newInvoiceNo() {
  return `RD${Date.now()}${crypto.randomInt(100, 999)}`;
}

/** تفعيل أو تمديد الاشتراك: يبدأ من نهاية الاشتراك الحالي إن كان سارياً */
export async function activatePlan(userId: string, plan: PlanId, months: number) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const base = user.subscriptionStatus === "active" && user.subscriptionEndsAt && user.subscriptionEndsAt > new Date() ? user.subscriptionEndsAt : new Date();
  const ends = new Date(base);
  ends.setMonth(ends.getMonth() + months);
  await db.user.update({ where: { id: userId }, data: { plan, subscriptionStatus: "active", subscriptionEndsAt: ends } });
  return ends;
}

/** تعليم الدفعة كمدفوعة وتفعيل الاشتراك. آمنة عند استدعائها أكثر من مرة لنفس الدفعة */
export async function markPaymentPaid(paymentId: string, transactionId?: string | null) {
  const ok = await applyPaidPayment(paymentId, transactionId);
  if (ok) {
    await import("./admin-alert").then((m) => m.alertPayment(paymentId)).catch(() => {});
    const p = await db.payment.findUnique({ where: { id: paymentId }, select: { userId: true, invoiceNo: true } });
    if (p) await import("./notify").then((m) => m.notify(p.userId, { kind: "invoice", title: "🧾 فاتورتك جاهزة", body: `فاتورة رقم ${p.invoiceNo}`, href: `/invoice/${paymentId}`, whatsapp: false })).catch(() => {});
  }
  return ok;
}

async function applyPaidPayment(paymentId: string, transactionId?: string | null) {
  const claimed = await db.payment.updateMany({
    where: { id: paymentId, status: { in: ["pending", "failed"] } },
    data: { status: "paid", paidAt: new Date(), transactionId: transactionId ?? undefined, error: null },
  });
  if (claimed.count === 0) return false;
  const p = await db.payment.findUniqueOrThrow({ where: { id: paymentId } });
  if (p.kind === "boost") {
    if (p.boostOrderId) await db.boostOrder.updateMany({ where: { id: p.boostOrderId, status: { in: ["awaiting_payment", "canceled"] } }, data: { status: "paid" } });
    await logEvent("warn", "boost", `طلب تمويل مدفوع بانتظار التنفيذ (${PROVIDER_LABEL[p.provider] ?? p.provider}): ${p.amount} ${p.currency}`, p.userId);
    return true;
  }
  if (p.kind === "wallet") {
    await topupPaid(p);
    return true;
  }
  await activatePlan(p.userId, p.plan as PlanId, p.months);
  await import("./promo").then((m) => m.afterSubscriptionPaid(p.id)).catch((e) => logEvent("error", "billing", `الكوبون/العمولة: ${(e as Error).message}`, p.userId));
  await rewardReferrer(p.userId, p.amount).catch((e) => logEvent("error", "billing", `مكافأة الإحالة: ${(e as Error).message}`, p.userId));
  await logEvent("info", "billing", `دفعة ناجحة (${PROVIDER_LABEL[p.provider] ?? p.provider}): ${p.amount} ${p.currency} - باقة ${PLANS[p.plan as PlanId]?.name} لمدة ${p.months} شهر`, p.userId);
  return true;
}
