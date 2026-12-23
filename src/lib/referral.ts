/** الإحالة: كل عميل يجلب صاحب متجر يشترك، يحصل على قيمة شهر من باقته في محفظته */
import crypto from "node:crypto";
import { db } from "./db";
import { notify } from "./notify";
import { PLANS, PlanId } from "./plans";
import { credit } from "./wallet";

export const REFERRED_BONUS_DAYS = 7; // أيام تجربة إضافية لمن سجّل برابط إحالة

export async function ensureReferralCode(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { referralCode: true } });
  if (u.referralCode) return u.referralCode;
  for (;;) {
    const code = crypto.randomBytes(4).toString("base64url").replace(/[-_]/g, "").slice(0, 6).toUpperCase();
    if (code.length < 6) continue;
    try {
      await db.user.update({ where: { id: userId }, data: { referralCode: code } });
      return code;
    } catch { /* تكرار نادر */ }
  }
}

export const referralReward = (plan: string | null) => PLANS[(plan as PlanId) ?? "starter"]?.priceLyd ?? PLANS.starter.priceLyd;

/** عند أول اشتراك مدفوع للعميل المُحال */
export async function rewardReferrer(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId }, include: { referredBy: true } });
  if (!u?.referredBy || u.referralRewarded) return;
  const claimed = await db.user.updateMany({ where: { id: userId, referralRewarded: false }, data: { referralRewarded: true } });
  if (!claimed.count) return;
  const amount = referralReward(u.referredBy.plan);
  await credit(u.referredBy.id, amount, "referral", `اشتراك ${u.name}`);
  await notify(u.referredBy.id, { kind: "referral", title: `🎁 مبروك! ${u.name} اشترك برابطك`, body: `أضفنا ${amount} د.ل لمحفظتك (قيمة شهر مجاني)`, href: "/dashboard/referral" });
}
