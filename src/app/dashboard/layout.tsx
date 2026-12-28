import { featureFlags } from "@/lib/feature-gate";
import type { FeatureId } from "@/lib/features";
import { Icon } from "@/components/Icon";
import { Shell, type NavItem } from "@/components/Shell";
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
  const flags = await featureFlags();
  const active = hasActiveSubscription(user);
  const sess = await getSession();
  const imp = sess?.role === "client" && sess.imp;
  type Item = NavItem & { feature?: FeatureId };
  const groups: { section?: string; items: Item[] }[] = [
    { items: [
      { href: "/dashboard", label: "الرئيسية", icon: "home" },
      { href: "/dashboard/alerts", label: "التنبيهات", icon: "bell", badge: alerts },
      { href: "/dashboard/orders", feature: "orders", label: "الطلبات", icon: "cart", badge: newOrders },
    ] },
    { section: "الردود", items: [
      { href: "/dashboard/rules", feature: "comments", label: "المنشورات والردود", icon: "comments" },
      { href: "/dashboard/publish", feature: "publish", label: "النشر والجدولة", icon: "calendar" },
      { href: "/dashboard/whatsapp", feature: "whatsapp", label: "واتساب", icon: "whatsapp", badge: waBroken },
      { href: "/dashboard/messages", feature: "messages", label: "الرسائل التفاعلية", icon: "bag" },
      { href: "/dashboard/ai", feature: "ai", label: "الرد الذكي", icon: "bot" },
      { href: "/dashboard/posts", feature: "postWriter", label: "كاتب المنشورات", icon: "write" },
      { href: "/dashboard/automation", label: "الأتمتة", icon: "zap" },
      { href: "/dashboard/protection", feature: "protection", label: "حماية التعليقات", icon: "shield" },
    ] },
    { section: "المتجر", items: [
      { href: "/dashboard/products", feature: "products", label: "المنتجات والتوصيل", icon: "package" },
      { href: "/dashboard/boost", feature: "boost", label: "تمويل المنشورات", icon: "megaphone" },
      { href: "/dashboard/templates", feature: "templates", label: "قوالب جاهزة", icon: "template" },
    ] },
    { section: "الحساب", items: [
      { href: "/dashboard/accounts", label: "الحسابات المربوطة", icon: "link", badge: broken },
      { href: "/dashboard/activity", label: "سجل النشاط", icon: "list" },
      { href: "/dashboard/billing", label: "الاشتراك", icon: "card" },
      { href: "/dashboard/wallet", feature: "wallet", label: "المحفظة", icon: "wallet" },
      { href: "/dashboard/referral", feature: "referral", label: "ادعُ صديقاً", icon: "gift" },
      { href: "/dashboard/support", label: "الدعم", icon: "support", badge: unread },
    ] },
  ];
  // الميزة التي يوقفها المدير تختفي من القائمة؛ والمحفظة تبقى لمن لديه رصيد
  const visible = (i: Item) => !i.feature || flags[i.feature] || (i.feature === "wallet" && user.walletBalance > 0);
  const nav = groups.flatMap((g) => g.items.filter(visible).map(({ feature: _, ...i }, n): NavItem => (n === 0 && g.section ? { ...i, section: g.section } : i)));
  return (
    <>
    {imp && (
      <form action={stopImpersonation} className="sticky top-0 z-50 flex items-center justify-between gap-2 bg-amber-400 px-4 py-2 text-sm font-bold text-amber-950">
        <span><Icon name="eye" /> أنت داخل حساب «{user.name}» كمدير</span>
        <button className="rounded-lg bg-amber-950/10 px-3 py-1 text-xs hover:bg-amber-950/20">عودة للإدارة ←</button>
      </form>
    )}
    <Shell
      brand={legal().appEn}
      nav={nav}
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
