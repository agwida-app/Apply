import { Shell } from "@/components/Shell";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { adminLogout } from "../actions";
import { legal } from "@/lib/legal";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [tickets, errors, pendingPayments, boostsToRun, newOrders, payoutRequests] = await Promise.all([
    db.ticket.count({ where: { unreadByAdmin: true, status: { not: "closed" } } }),
    db.systemEvent.count({ where: { resolved: false, level: { in: ["error", "warn"] } } }),
    db.payment.count({ where: { provider: "manual", status: "pending" } }),
    db.boostOrder.count({ where: { status: "paid" } }),
    db.order.count({ where: { status: "new", createdAt: { gte: new Date(Date.now() - 86400e3) } } }),
    db.payout.count({ where: { status: "requested" } }),
  ]);
  return (
    <Shell brand={`${legal().appEn} · الإدارة`}
      nav={[
        { href: "/admin", label: "غرفة التحكم", icon: "🛰" },
        { href: "/admin/activity", label: "البث المباشر", icon: "📡" },
        { href: "/admin/clients", label: "العملاء", icon: "👥", section: "العملاء والأموال" },
        { href: "/admin/payments", label: "المدفوعات", icon: "💰", badge: pendingPayments },
        { href: "/admin/wallets", label: "المحافظ", icon: "👛" },
        { href: "/admin/boosts", label: "تمويل المنشورات", icon: "📣", badge: boostsToRun },
        { href: "/admin/orders", label: "طلبات المتاجر", icon: "🛒", badge: newOrders },
        { href: "/admin/broadcasts", label: "إشعارات وعروض", icon: "📢", section: "النمو" },
        { href: "/admin/coupons", label: "الكوبونات", icon: "🏷" },
        { href: "/admin/affiliates", label: "المسوّقون", icon: "🤝", badge: payoutRequests },
        { href: "/admin/settings", label: "الأسعار والنسب", icon: "⚙️" },
        { href: "/admin/system", label: "صحة النظام", icon: "🩺", section: "التشغيل" },
        { href: "/admin/events", label: "المشاكل والتنبيهات", icon: "🚨", badge: errors },
        { href: "/admin/tickets", label: "رسائل الدعم", icon: "✉️", badge: tickets },
        { href: "/admin/alerts", label: "تنبيهات واتساب", icon: "🔔" },
      ]}
      user={<form action={adminLogout} className="flex items-center justify-between text-sm"><span className="font-bold">👑 المدير</span><button className="faint text-xs hover:underline">خروج</button></form>}>
      {children}
    </Shell>
  );
}
