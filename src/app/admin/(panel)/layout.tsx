import { Icon } from "@/components/Icon";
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
        { href: "/admin", label: "غرفة التحكم", icon: "dashboard" },
        { href: "/admin/activity", label: "البث المباشر", icon: "live" },
        { href: "/admin/features", label: "تشغيل المزايا", icon: "toggles", section: "التحكم" },
        { href: "/admin/settings", label: "الأسعار والنسب", icon: "percent" },
        { href: "/admin/broadcasts", label: "العروض والإشعارات", icon: "send" },
        { href: "/admin/coupons", label: "كوبونات الخصم", icon: "tag" },
        { href: "/admin/affiliates", label: "المسوّقون", icon: "partners", badge: payoutRequests },
        { href: "/admin/clients", label: "العملاء", icon: "users", section: "العملاء والأموال" },
        { href: "/admin/payments", label: "المدفوعات", icon: "money", badge: pendingPayments },
        { href: "/admin/wallets", label: "المحافظ", icon: "wallet" },
        { href: "/admin/boosts", label: "تمويل المنشورات", icon: "megaphone", badge: boostsToRun },
        { href: "/admin/orders", label: "طلبات المتاجر", icon: "cart", badge: newOrders },
        { href: "/admin/system", label: "صحة النظام", icon: "health", section: "التشغيل" },
        { href: "/admin/events", label: "المشاكل والتنبيهات", icon: "warning", badge: errors },
        { href: "/admin/tickets", label: "رسائل الدعم", icon: "mail", badge: tickets },
        { href: "/admin/alerts", label: "تنبيهات واتساب", icon: "bell" },
      ]}
      user={<form action={adminLogout} className="flex items-center justify-between text-sm"><span className="font-bold"><Icon name="crown" /> المدير</span><button className="faint text-xs hover:underline">خروج</button></form>}>
      {children}
    </Shell>
  );
}
