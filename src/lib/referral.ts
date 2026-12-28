/** الإحالة: كل عميل يجلب صاحب متجر يشترك، يحصل على نسبة (يحددها المدير) من أول دفعة له في محفظته */
import crypto from "node:crypto";
import { db } from "./db";
import { notify } from "./notify";
import { getSettings } from "./settings";
import { credit } from "./wallet";

/** أيام تجربة إضافية لمن سجّل برابط إحالة */
export const referredBonusDays = async () => (await getSettings()).referral.bonusDays;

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

export async function referralReward(firstPaymentAmount: number) {
  const { percent } = (await getSettings()).referral;
  return Math.round(firstPaymentAmount * percent) / 100;
}

/** عند أول اشتراك مدفوع للعميل المُحال */
export async function rewardReferrer(userId: string, paidAmount: number) {
  if (!(await getSettings()).features.referral) return;
  const u = await db.user.findUnique({ where: { id: userId }, include: { referredBy: true } });
  if (!u?.referredBy || u.referralRewarded) return;
  const claimed = await db.user.updateMany({ where: { id: userId, referralRewarded: false }, data: { referralRewarded: true } });
  if (!claimed.count) return;
  const amount = await referralReward(paidAmount);
  if (amount <= 0) return;
  await credit(u.referredBy.id, amount, "referral", `اشتراك ${u.name}`);
  await notify(u.referredBy.id, { kind: "referral", title: `🎁 مبروك! ${u.name} اشترك برابطك`, body: `أضفنا ${amount} د.ل لمحفظتك`, href: "/dashboard/referral" });
}
