import { Shell } from "@/components/Shell";
import { Avatar, Badge } from "@/components/ui";
import { db } from "@/lib/db";
import { SUB_STATUS_LABEL, hasActiveSubscription } from "@/lib/plans";
import { getSession, requireUser } from "@/lib/session";
import { stopImpersonation } from "./imp-actions";
import { legal } from "@/lib/legal";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [unread, broken, waBroken, alerts, newOrders] = await Promise.all([
    db.ticket.count({ where: { userId: user.id, unreadByUser: true } }),
    db.page.count({ where: { userId: user.id, health: "error" } }),
    db.whatsAppNumber.count({ where: { userId: user.id, health: "error" } }),
    db.notification.count({ where: { userId: user.id, read: false } }),
    db.order.count({ where: { userId: user.id, status: "new" } }),
  ]);
  const active = hasActiveSubscription(user);
  const sess = await getSession();
  const imp = sess?.role === "client" && sess.imp;
  return (
    <>
    {imp && (
      <form action={stopImpersonation} className="sticky top-0 z-50 flex items-center justify-between gap-2 bg-amber-400 px-4 py-2 text-sm font-bold text-amber-950">
        <span>👁 أنت داخل حساب «{user.name}» كمدير</span>
        <button className="rounded-lg bg-amber-950/10 px-3 py-1 text-xs hover:bg-amber-950/20">عودة للإدارة ←</button>
      </form>
    )}
    <Shell
      brand={legal().appEn}
      nav={[
        { href: "/dashboard", label: "الرئيسية", icon: "🏠" },
        { href: "/dashboard/alerts", label: "التنبيهات", icon: "🔔", badge: alerts },
        { href: "/dashboard/orders", label: "الطلبات", icon: "🛒", badge: newOrders },
        { href: "/dashboard/rules", label: "المنشورات والردود", icon: "💬", section: "الردود" },
        { href: "/dashboard/whatsapp", label: "واتساب", icon: "🟢", badge: waBroken },
        { href: "/dashboard/messages", label: "الرسائل التفاعلية", icon: "🛍" },
        { href: "/dashboard/ai", label: "الرد الذكي", icon: "🤖" },
        { href: "/dashboard/posts", label: "كاتب المنشورات", icon: "✍️" },
        { href: "/dashboard/automation", label: "الأتمتة", icon: "⚡" },
        { href: "/dashboard/protection", label: "حماية التعليقات", icon: "🛡" },
        { href: "/dashboard/products", label: "المنتجات والتوصيل", icon: "📦", section: "المتجر" },
        { href: "/dashboard/boost", label: "تمويل المنشورات", icon: "📣" },
        { href: "/dashboard/templates", label: "قوالب جاهزة", icon: "✨" },
        { href: "/dashboard/accounts", label: "الحسابات المربوطة", icon: "🔗", badge: broken, section: "الحساب" },
        { href: "/dashboard/activity", label: "سجل النشاط", icon: "📋" },
        { href: "/dashboard/billing", label: "الاشتراك", icon: "💳" },
        { href: "/dashboard/wallet", label: "المحفظة", icon: "👛" },
        { href: "/dashboard/referral", label: "ادعُ صديقاً", icon: "🎁" },
        { href: "/dashboard/support", label: "الدعم", icon: "🛟", badge: unread },
      ]}
      user={
        <div className="flex items-center gap-3">
          <Avatar src={user.avatarUrl} name={user.name} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{user.name}</div>
            <Badge tone={active ? "green" : "amber"}>{SUB_STATUS_LABEL[user.subscriptionStatus]}</Badge>
          </div>
          <form action="/api/auth/logout" method="post"><button className="faint text-xs hover:underline">خروج</button></form>
        </div>
      }
    >
      {children}
    </Shell>
    </>
  );
}
