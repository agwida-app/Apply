/** الملخص اليومي: ما فعله التطبيق اليوم لصاحب المتجر */
import { featureOn } from "./feature-gate";
import { db } from "./db";
import { libyaNow } from "./automation";
import { notify } from "./notify";
import { hasActiveSubscription } from "./plans";

/** بداية اليوم بتوقيت ليبيا */
export function startOfLibyaDay(d = new Date()) {
  const { minutes } = libyaNow(d);
  const t = new Date(d.getTime() - minutes * 60e3);
  t.setUTCSeconds(0, 0);
  return t;
}

export async function dailyStats(userId: string, since = startOfLibyaDay()) {
  const [comments, replies, waReplies, hidden, orders, ordersValue, handoffs, followUps, top] = await Promise.all([
    db.replyLog.count({ where: { userId, createdAt: { gte: since } } }),
    db.replyLog.count({ where: { userId, createdAt: { gte: since }, status: { in: ["done", "partial"] } } }),
    db.waLog.count({ where: { userId, createdAt: { gte: since }, status: "done" } }),
    db.replyLog.count({ where: { userId, createdAt: { gte: since }, status: "hidden" } }),
    db.order.count({ where: { userId, createdAt: { gte: since } } }),
    db.order.aggregate({ where: { userId, createdAt: { gte: since }, status: { not: "canceled" } }, _sum: { total: true } }),
    db.handoff.count({ where: { userId, createdAt: { gte: since } } }),
    db.followUp.count({ where: { userId, kind: "followup", status: "sent", sentAt: { gte: since } } }),
    db.replyLog.groupBy({ by: ["ruleId"], where: { userId, createdAt: { gte: since }, ruleId: { not: null } }, _count: { _all: true }, orderBy: { _count: { ruleId: "desc" } }, take: 1 }),
  ]);
  const topRule = top[0]?.ruleId ? await db.rule.findUnique({ where: { id: top[0].ruleId }, select: { name: true, postPreview: true } }) : null;
  return {
    comments, replies: replies + waReplies, hidden, orders, ordersValue: ordersValue._sum.total ?? 0, handoffs, followUps,
    topPost: topRule ? { title: topRule.name || topRule.postPreview?.slice(0, 60) || "منشور", count: top[0]._count._all } : null,
  };
}

export function summaryText(s: Awaited<ReturnType<typeof dailyStats>>) {
  const lines = [
    `💬 رددنا على ${s.replies} تعليق ورسالة`,
    s.orders ? `🛒 جاك ${s.orders} طلب جديد` : null,
    s.hidden ? `🛡 أخفينا ${s.hidden} تعليق مسيء أو سبام` : null,
    s.followUps ? `🔁 تابعنا ${s.followUps} زبون ما كمّلش الشراء` : null,
    s.handoffs ? `🙋 ${s.handoffs} زبون يحتاج رد منك` : null,
    s.topPost ? `🔥 أكثر منشور تفاعلاً: «${s.topPost.title}» (${s.topPost.count} تعليق)` : null,
  ];
  return lines.filter(Boolean).join("\n");
}

/** يُشغَّل مساءً مرة يومياً */
export async function sendDailySummaries() {
  if (!(await featureOn("dailySummary"))) return 0;
  const users = await db.user.findMany({ where: { status: "active", dailySummary: true, subscriptionStatus: { in: ["active", "trialing"] } } });
  let sent = 0;
  for (const u of users) {
    if (!hasActiveSubscription(u)) continue;
    const s = await dailyStats(u.id);
    if (!s.comments && !s.orders && !s.replies) continue;
    await notify(u.id, { kind: "summary", title: "📊 ملخص اليوم", body: summaryText(s), href: "/dashboard" });
    sent++;
  }
  return sent;
}
