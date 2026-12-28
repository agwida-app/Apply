import { db } from "./db";
import { encrypt } from "./crypto";
import { cookies } from "next/headers";
import { logEvent } from "./events";
import { featureFlags } from "./feature-gate";
import { referredBonusDays } from "./referral";

/** إنشاء/تحديث العميل بعد تسجيل الدخول بفيسبوك */
export async function upsertUserFromFacebook(me: { id: string; name: string; email: string | null; picture: string | null }, userToken: string, isDemo = false) {
  const existing = await db.user.findUnique({ where: { fbUserId: me.id } });
  if (existing) {
    return db.user.update({
      where: { id: existing.id },
      data: { name: me.name, email: me.email ?? existing.email, avatarUrl: me.picture, fbUserToken: encrypt(userToken), lastLoginAt: new Date() },
    });
  }
  // رابط إحالة: /r/CODE يحفظ الرمز في كوكي حتى التسجيل
  const on = await featureFlags();
  const ref = !on.referral ? undefined : (await cookies()).get("ref")?.value?.toUpperCase();
  const referrer = ref && /^[A-Z0-9]{6}$/.test(ref) ? await db.user.findUnique({ where: { referralCode: ref }, select: { id: true } }) : null;
  const affCode = !on.affiliates ? undefined : (await cookies()).get("aff")?.value?.toUpperCase();
  const affiliate = affCode && /^[A-Z0-9_-]{2,30}$/.test(affCode) ? await db.affiliate.findUnique({ where: { code: affCode }, select: { id: true, active: true } }) : null;
  const trialDays = Number(process.env.TRIAL_DAYS ?? 0) + (referrer ? await referredBonusDays() : 0);
  const user = await db.user.create({
    data: {
      fbUserId: me.id, name: me.name, email: me.email, avatarUrl: me.picture, fbUserToken: encrypt(userToken), isDemo, referredById: referrer?.id, affiliateId: affiliate?.active ? affiliate.id : undefined,
      ...(trialDays > 0 ? { subscriptionStatus: "trialing", subscriptionEndsAt: new Date(Date.now() + trialDays * 86400e3) } : {}),
    },
  });
  await logEvent("info", "auth", `عميل جديد: ${me.name}`, user.id);
  if (!isDemo) await import("./admin-alert").then((m) => m.adminAlert("signup", `🆕 عميل جديد: ${me.name}${referrer ? " (عبر إحالة 🎁)" : ""}`, { href: `/admin/clients/${user.id}` })).catch(() => {});
  return user;
}
