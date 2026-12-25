/** إشعارات وعروض جماعية من المدير: داخل التطبيق + واتساب من رقم الشركة + إشعار الهاتف */
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { pushToUser } from "./push";

export type Audience = { type: "all" | "trial" | "active" | "plan" | "expiring" | "inactive" | "expired" | "user"; plan?: string; userId?: string };
export const AUDIENCES: Record<Audience["type"], string> = {
  all: "كل العملاء", trial: "في التجربة", active: "المشتركون", plan: "باقة معيّنة", expiring: "ينتهي خلال 7 أيام", expired: "انتهى اشتراكهم", inactive: "غير نشطين 7 أيام", user: "عميل محدد",
};

export async function audienceWhere(a: Audience): Promise<Prisma.UserWhereInput> {
  const now = new Date();
  const base: Prisma.UserWhereInput = { isDemo: false, status: "active" };
  switch (a.type) {
    case "trial": return { ...base, subscriptionStatus: "trialing", subscriptionEndsAt: { gt: now } };
    case "active": return { ...base, subscriptionStatus: "active", subscriptionEndsAt: { gt: now } };
    case "plan": return { ...base, subscriptionStatus: "active", plan: a.plan, subscriptionEndsAt: { gt: now } };
    case "expiring": return { ...base, subscriptionStatus: { in: ["active", "trialing"] }, subscriptionEndsAt: { gt: now, lte: new Date(now.getTime() + 7 * 86400e3) } };
    case "expired": return { ...base, OR: [{ subscriptionEndsAt: { lte: now } }, { subscriptionStatus: { in: ["canceled", "past_due", "none"] } }] };
    case "inactive": {
      const since = new Date(now.getTime() - 7 * 86400e3);
      const activeIds = (await db.replyLog.groupBy({ by: ["userId"], where: { createdAt: { gte: since } } })).map((r) => r.userId);
      return { ...base, id: { notIn: activeIds }, lastLoginAt: { lt: since } };
    }
    case "user": return { ...base, id: a.userId ?? "-" };
    default: return base;
  }
}

export async function sendBroadcast(id: string) {
  const claimed = await db.broadcast.updateMany({ where: { id, status: "scheduled" }, data: { status: "sending" } });
  if (!claimed.count) return 0;
  const b = await db.broadcast.findUniqueOrThrow({ where: { id } });
  const channels: string[] = JSON.parse(b.channels);
  const users = await db.user.findMany({ where: await audienceWhere(JSON.parse(b.audience)), select: { id: true, phone: true, alertPhone: true }, take: 5000 });
  const href = b.buttonHref || (b.couponCode ? `/dashboard/billing?coupon=${b.couponCode}` : "/dashboard");
  const { sendCompanyWhatsApp } = await import("./admin-alert");
  const link = `${process.env.APP_URL ?? ""}${href}`;
  for (const u of users) {
    if (channels.includes("inapp")) await db.notification.create({ data: { userId: u.id, kind: "broadcast", title: b.title.slice(0, 200), body: b.body.slice(0, 2000), href, broadcastId: b.id, buttonText: b.buttonText, couponCode: b.couponCode, expiresAt: b.endsAt } });
    if (channels.includes("push")) await pushToUser(u.id, { title: b.title, body: b.body.slice(0, 180), url: href, tag: `b-${b.id}` }).catch(() => {});
    const phone = u.phone || u.alertPhone;
    if (channels.includes("whatsapp") && phone) await sendCompanyWhatsApp(phone, `${b.title}\n${b.body}${b.couponCode ? `\n🎁 الكود: ${b.couponCode}` : ""}\n${link}`).catch(() => {});
  }
  await db.broadcast.update({ where: { id }, data: { status: "sent", sentAt: new Date(), recipients: users.length } });
  return users.length;
}

/** يرسل العروض المجدولة التي حان وقتها */
export async function processScheduledBroadcasts() {
  const due = await db.broadcast.findMany({ where: { status: "scheduled", OR: [{ scheduledAt: null }, { scheduledAt: { lte: new Date() } }] }, take: 5 });
  let n = 0;
  for (const b of due) n += await sendBroadcast(b.id);
  return n;
}
