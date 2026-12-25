/** تنبيهات صاحب المتجر: تظهر في لوحة التحكم، وتُرسل على واتساب إن ربط رقماً وحدد رقم التنبيهات */
import { db } from "./db";
import { decrypt } from "./crypto";
import { sendWaMessage } from "./whatsapp";

export async function notify(userId: string, n: { kind: string; title: string; body?: string; href?: string; whatsapp?: boolean }) {
  await db.notification.create({ data: { userId, kind: n.kind, title: n.title.slice(0, 200), body: n.body?.slice(0, 2000), href: n.href } });
  if (n.kind !== "renewal") await import("./push").then((m) => m.pushToUser(userId, { title: n.title, body: n.body?.split("\n")[0], url: n.href ?? "/dashboard/alerts" })).catch(() => {});
  if (n.whatsapp === false) return;
  await sendOwnerWhatsApp(userId, `🔔 ${n.title}${n.body ? `\n${n.body}` : ""}${n.href ? `\n${process.env.APP_URL}${n.href}` : ""}`).catch(() => {});
}

/**
 * واتساب لصاحب المتجر عبر رقمه المربوط. ملاحظة: واتساب يسمح بالرسائل الحرة فقط خلال 24 ساعة من آخر رسالة
 * أرسلها صاحب المتجر لرقمه؛ خارجها يلزم قالب معتمد (WA_ALERT_TEMPLATE) وإلا تُتجاهل الرسالة بهدوء.
 */
export async function sendOwnerWhatsApp(userId: string, text: string) {
  const user = await db.user.findUnique({ where: { id: userId }, include: { waNumbers: { where: { active: true }, take: 1 } } });
  const to = user?.alertPhone?.replace(/\D/g, "").replace(/^0/, "218");
  const num = user?.waNumbers[0];
  if (!to || !num) return false;
  await sendWaMessage(decrypt(num.accessToken), num.phoneNumberId, to, { text: text.slice(0, 4000) });
  return true;
}
