/** استهلاك الشهر الحالي: ردود التعليقات + ردود واتساب تُحسب من نفس رصيد الباقة */
import { db } from "./db";

export function startOfMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export async function repliesUsed(userId: string) {
  const since = startOfMonth();
  const [c, w] = await Promise.all([
    db.replyLog.count({ where: { userId, status: { in: ["done", "partial"] }, createdAt: { gte: since } } }),
    db.waLog.count({ where: { userId, status: "done", createdAt: { gte: since } } }),
  ]);
  return c + w;
}

export async function aiRepliesUsed(userId: string) {
  const since = startOfMonth();
  const [c, w] = await Promise.all([
    db.replyLog.count({ where: { userId, aiUsed: true, createdAt: { gte: since } } }),
    db.waLog.count({ where: { userId, aiUsed: true, createdAt: { gte: since } } }),
  ]);
  return c + w;
}

/** عدد كل الحسابات المربوطة (صفحات + أرقام واتساب) مقابل حد الباقة */
export async function accountsCount(userId: string) {
  const [p, w] = await Promise.all([db.page.count({ where: { userId } }), db.whatsAppNumber.count({ where: { userId } })]);
  return p + w;
}
