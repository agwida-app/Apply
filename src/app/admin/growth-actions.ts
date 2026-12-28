"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { featureById } from "@/lib/features";
import { logEvent } from "@/lib/events";
import { PLANS, PlanId } from "@/lib/plans";
import { newToken, normCode } from "@/lib/promo";
import { getSettings, saveSettings, PlanOverride, DEFAULT_RENEWAL_MSG } from "@/lib/settings";
import { requireAdmin } from "@/lib/session";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string, min = 0, max = 1e9) => { const v = Number(str(f, k)); return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min; };
const opt = (f: FormData, k: string, min: number, max: number) => (str(f, k) === "" ? null : Math.round(num(f, k, min, max)));

export async function savePricing(f: FormData) {
  await requireAdmin();
  const plans: Partial<Record<PlanId, Partial<PlanOverride>>> = {};
  for (const id of Object.keys(PLANS) as PlanId[]) {
    plans[id] = {
      priceLyd: num(f, `${id}_priceLyd`, 1, 100000), price: num(f, `${id}_price`, 0, 100000),
      pages: Math.round(num(f, `${id}_pages`, 1, 10000)), rules: Math.round(num(f, `${id}_rules`, 1, 1e6)),
      repliesPerMonth: Math.round(num(f, `${id}_replies`, 0, 1e9)), aiRepliesPerMonth: Math.round(num(f, `${id}_ai`, 0, 1e9)),
    };
  }
  await saveSettings({
    plans,
    durations: { "3": num(f, "d3", 0, 90), "6": num(f, "d6", 0, 90), "12": num(f, "d12", 0, 90) },
    referral: { percent: num(f, "refPercent", 0, 500), bonusDays: Math.round(num(f, "refDays", 0, 90)) },
    affiliate: { percent: num(f, "affPercent", 0, 90), months: Math.round(num(f, "affMonths", 1, 120)), minPayout: num(f, "affMin", 0, 100000), customerDiscount: num(f, "affDiscount", 0, 90) },
  });
  await logEvent("info", "admin", "تحديث الأسعار والنسب");
  revalidatePath("/", "layout");
  redirect("/admin/settings?saved=1");
}

export async function toggleFeature(f: FormData) {
  await requireAdmin();
  const feature = featureById(str(f, "id"));
  if (!feature) return;
  const on = str(f, "on") === "1";
  const { features } = await getSettings(true);
  await saveSettings({ features: { ...features, [feature.id]: on } });
  await logEvent("info", "admin", `${on ? "تشغيل" : "إيقاف"} ميزة «${feature.label}» لكل العملاء`);
  revalidatePath("/", "layout");
}

export async function saveRenewal(f: FormData) {
  await requireAdmin();
  await saveSettings({ renewal: { before: f.get("before") === "on", onDay: f.get("onDay") === "on", after: f.get("after") === "on", message: str(f, "message").slice(0, 900) || DEFAULT_RENEWAL_MSG, comebackCoupon: normCode(str(f, "comebackCoupon")) } });
  redirect("/admin/settings?saved=1#renewal");
}

export async function createCoupon(f: FormData) {
  await requireAdmin();
  const code = normCode(str(f, "code"));
  const percent = Math.round(num(f, "percent", 1, 100));
  if (code.length < 3) redirect("/admin/coupons?error=" + encodeURIComponent("الكود 3 أحرف على الأقل"));
  if (await db.coupon.findUnique({ where: { code } }) || await db.affiliate.findUnique({ where: { code } })) redirect("/admin/coupons?error=" + encodeURIComponent("الكود مستخدم"));
  const plans = (Object.keys(PLANS) as PlanId[]).filter((p) => f.get(`p_${p}`) === "on");
  const days = opt(f, "days", 1, 3650);
  await db.coupon.create({ data: {
    code, percent, plans: JSON.stringify(plans.length === Object.keys(PLANS).length ? [] : plans),
    maxUses: opt(f, "maxUses", 1, 1e6), expiresAt: days ? new Date(Date.now() + days * 86400e3) : null,
    firstOnly: f.get("firstOnly") === "on", affiliateId: str(f, "affiliateId") || null,
  } });
  revalidatePath("/admin/coupons");
  redirect("/admin/coupons?saved=1");
}

/** الكود نفسه لا يتغير لأنه مسجّل في الدفعات السابقة */
export async function updateCoupon(f: FormData) {
  await requireAdmin();
  const plans = (Object.keys(PLANS) as PlanId[]).filter((p) => f.get(`p_${p}`) === "on");
  if (!plans.length) redirect("/admin/coupons?error=" + encodeURIComponent("اختر باقة واحدة على الأقل"));
  const until = str(f, "until");
  await db.coupon.updateMany({ where: { id: str(f, "id") }, data: {
    percent: Math.round(num(f, "percent", 1, 100)), maxUses: opt(f, "maxUses", 1, 1e6), firstOnly: f.get("firstOnly") === "on",
    plans: JSON.stringify(plans.length === Object.keys(PLANS).length ? [] : plans),
    expiresAt: /^\d{4}-\d\d-\d\d$/.test(until) ? new Date(`${until}T23:59:59+02:00`) : null,
  } });
  await logEvent("info", "admin", "تعديل كوبون");
  redirect("/admin/coupons?saved=2");
}

export async function toggleCoupon(f: FormData) {
  await requireAdmin();
  const c = await db.coupon.findUnique({ where: { id: str(f, "id") } });
  if (c) await db.coupon.update({ where: { id: c.id }, data: { active: !c.active } });
  revalidatePath("/admin/coupons");
}

export async function deleteCoupon(f: FormData) {
  await requireAdmin();
  await db.coupon.deleteMany({ where: { id: str(f, "id"), uses: 0 } });
  revalidatePath("/admin/coupons");
}

export async function createAffiliate(f: FormData) {
  await requireAdmin();
  const name = str(f, "name").slice(0, 80);
  const code = normCode(str(f, "code"));
  if (!name || code.length < 3) redirect("/admin/affiliates?error=" + encodeURIComponent("الاسم والكود (3 أحرف على الأقل) مطلوبان"));
  if (await db.affiliate.findUnique({ where: { code } }) || await db.coupon.findUnique({ where: { code } })) redirect("/admin/affiliates?error=" + encodeURIComponent("الكود مستخدم"));
  const a = await db.affiliate.create({ data: { name, code, phone: str(f, "phone") || null, token: newToken(), percent: opt(f, "percent", 0, 90), months: opt(f, "months", 1, 120) } });
  await logEvent("info", "admin", `مسوّق جديد: ${name} (${code})`);
  redirect(`/admin/affiliates?new=${a.id}`);
}

export async function updateAffiliate(f: FormData) {
  await requireAdmin();
  await db.affiliate.update({ where: { id: str(f, "id") }, data: { percent: opt(f, "percent", 0, 90), months: opt(f, "months", 1, 120), active: f.get("active") === "on" } });
  revalidatePath("/admin/affiliates");
}

export async function resetAffiliateLink(f: FormData) {
  await requireAdmin();
  await db.affiliate.update({ where: { id: str(f, "id") }, data: { token: newToken() } });
  redirect(`/admin/affiliates?new=${str(f, "id")}`);
}

export async function markPayout(f: FormData) {
  await requireAdmin();
  const status = str(f, "status") === "rejected" ? "rejected" : "paid";
  await db.payout.updateMany({ where: { id: str(f, "id"), status: "requested" }, data: { status, paidAt: status === "paid" ? new Date() : null } });
  revalidatePath("/admin/affiliates");
}

export async function getGrowthSettings() { await requireAdmin(); return getSettings(true); }

export async function createBroadcast(f: FormData) {
  await requireAdmin();
  const { sendBroadcast, AUDIENCES } = await import("@/lib/broadcast");
  const type = str(f, "audience") as keyof typeof AUDIENCES;
  if (!AUDIENCES[type]) redirect("/admin/broadcasts?error=" + encodeURIComponent("اختر الجمهور"));
  const channels = ["inapp", "whatsapp", "push"].filter((c) => f.get(`c_${c}`) === "on");
  const title = str(f, "title").slice(0, 120), body = str(f, "body").slice(0, 1500);
  if (!title || !body || !channels.length) redirect("/admin/broadcasts?error=" + encodeURIComponent("العنوان والرسالة وقناة واحدة على الأقل مطلوبة"));
  const couponCode = normCode(str(f, "couponCode")) || null;
  const hours = opt(f, "hours", 1, 24 * 60);
  const when = str(f, "scheduledAt");
  const scheduledAt = f.get("schedule") === "1" && when ? new Date(when) : null;
  const b = await db.broadcast.create({ data: {
    title, body, couponCode, channels: JSON.stringify(channels),
    audience: JSON.stringify({ type, plan: str(f, "plan") || undefined, userId: str(f, "userId") || undefined }),
    buttonText: str(f, "buttonText").slice(0, 40) || null, buttonHref: str(f, "buttonHref").startsWith("/") ? str(f, "buttonHref").slice(0, 200) : null,
    endsAt: hours ? new Date((scheduledAt ?? new Date()).getTime() + hours * 3600e3) : null, scheduledAt,
  } });
  await logEvent("info", "admin", `إشعار جماعي: ${title}`);
  if (!scheduledAt || scheduledAt <= new Date()) await sendBroadcast(b.id);
  redirect("/admin/broadcasts?sent=1");
}

export async function cancelBroadcast(f: FormData) {
  await requireAdmin();
  await db.broadcast.deleteMany({ where: { id: str(f, "id"), status: "scheduled" } });
  revalidatePath("/admin/broadcasts");
}
