/** تذكير التجديد: قبل الانتهاء بـ 3 أيام، يوم الانتهاء، وبعده بـ 3 أيام (مرة واحدة لكل فترة) */
import { db } from "./db";
import { notify } from "./notify";
import { getSettings } from "./settings";
import { pushToUser } from "./push";

const DAY = 86400e3;
const fmt = (d: Date) => new Intl.DateTimeFormat("ar-LY", { day: "numeric", month: "long", timeZone: "Africa/Tripoli" }).format(d);

export async function runRenewalReminders(now = new Date()) {
  const { renewal: s, features } = await getSettings();
  const stages = [
    { kind: "before", on: s.before, from: 2, to: 3, when: (d: Date) => `ينتهي بعد 3 أيام (${fmt(d)})` },
    { kind: "onday", on: s.onDay, from: -1, to: 0, when: () => "ينتهي اليوم" },
    { kind: "after", on: s.after, from: -4, to: -3, when: () => "انتهى منذ 3 أيام وتوقفت الردود التلقائية" },
  ];
  let sent = 0;
  const { sendCompanyWhatsApp } = await import("./admin-alert");
  for (const st of stages.filter((x) => x.on)) {
    const users = await db.user.findMany({
      where: { isDemo: false, status: "active", subscriptionStatus: { in: ["active", "trialing"] }, subscriptionEndsAt: { gt: new Date(now.getTime() + st.from * DAY), lte: new Date(now.getTime() + st.to * DAY) } },
      take: 500,
    });
    for (const u of users) {
      const periodKey = u.subscriptionEndsAt!.toISOString().slice(0, 10);
      try { await db.reminder.create({ data: { userId: u.id, kind: st.kind, periodKey } }); } catch { continue; } // أُرسل سابقاً
      const coupon = st.kind === "after" && s.comebackCoupon && features.coupons ? s.comebackCoupon : "";
      const link = `${process.env.APP_URL ?? ""}/dashboard/billing${coupon ? `?coupon=${coupon}` : ""}`;
      let text = s.message.replaceAll("{name}", u.name).replaceAll("{when}", st.when(u.subscriptionEndsAt!)).replaceAll("{link}", link).replaceAll("{coupon}", coupon);
      if (coupon && !s.message.includes("{coupon}")) text += `\n🎁 استخدم كود ${coupon} للحصول على خصم عند العودة`;
      await notify(u.id, { kind: "renewal", title: st.kind === "after" ? "⛔ انتهى اشتراكك" : "⏰ اشتراكك ينتهي قريباً", body: text, href: `/dashboard/billing${coupon ? `?coupon=${coupon}` : ""}`, whatsapp: false });
      await pushToUser(u.id, { title: "One Click", body: text.split("\n")[0], url: "/dashboard/billing" }).catch(() => {});
      const phone = u.phone || u.alertPhone;
      if (phone) await sendCompanyWhatsApp(phone, text).catch(() => {});
      sent++;
    }
  }
  return sent;
}
