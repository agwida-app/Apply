/** المحفظة: رصيد مسبق يشحنه العميل مرة ويدفع منه الاشتراك والتمويل */
import { db } from "./db";
import { logEvent } from "./events";

export const WALLET_MIN = 10;
export const WALLET_MAX = 5000;
export const TOPUP_AMOUNTS = [50, 100, 200, 500];
export const WALLET_KIND: Record<string, string> = { topup: "شحن رصيد", boost: "تمويل منشور", subscription: "اشتراك", referral: "مكافأة إحالة", admin: "تعديل من الإدارة", refund: "استرجاع" };

export async function credit(userId: string, amount: number, kind: string, note?: string, paymentId?: string) {
  return db.$transaction(async (tx) => {
    if (paymentId && (await tx.walletTx.findUnique({ where: { paymentId } }))) return null; // لا يُشحن نفس الدفع مرتين
    await tx.user.update({ where: { id: userId }, data: { walletBalance: { increment: amount } } });
    return tx.walletTx.create({ data: { userId, amount, kind, note, paymentId } });
  });
}

/** خصم ذري: يفشل إن لم يكفِ الرصيد */
export async function debit(userId: string, amount: number, kind: string, note?: string) {
  return db.$transaction(async (tx) => {
    const r = await tx.user.updateMany({ where: { id: userId, walletBalance: { gte: amount - 1e-9 } }, data: { walletBalance: { decrement: amount } } });
    if (!r.count) return false;
    await tx.walletTx.create({ data: { userId, amount: -amount, kind, note } });
    return true;
  });
}

export async function topupPaid(p: { id: string; userId: string; amount: number; provider: string }) {
  const t = await credit(p.userId, p.amount, "topup", undefined, p.id);
  if (t) await logEvent("info", "billing", `شحن محفظة: ${p.amount} د.ل (${p.provider})`, p.userId);
}
