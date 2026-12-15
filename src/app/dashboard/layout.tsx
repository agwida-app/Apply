import { Shell } from "@/components/Shell";
import { Avatar, Badge } from "@/components/ui";
import { db } from "@/lib/db";
import { SUB_STATUS_LABEL, hasActiveSubscription } from "@/lib/plans";
import { requireUser } from "@/lib/session";
import { legal } from "@/lib/legal";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [unread, broken, waBroken] = await Promise.all([
    db.ticket.count({ where: { userId: user.id, unreadByUser: true } }),
    db.page.count({ where: { userId: user.id, health: "error" } }),
    db.whatsAppNumber.count({ where: { userId: user.id, health: "error" } }),
  ]);
  const active = hasActiveSubscription(user);
  return (
    <Shell
      brand={legal().appEn}
      nav={[
        { href: "/dashboard", label: "الرئيسية", icon: "🏠" },
        { href: "/dashboard/rules", label: "المنشورات والردود", icon: "💬" },
        { href: "/dashboard/whatsapp", label: "واتساب", icon: "🟢", badge: waBroken },
        { href: "/dashboard/messages", label: "الرسائل التفاعلية", icon: "🛍" },
        { href: "/dashboard/ai", label: "الرد الذكي", icon: "🤖" },
        { href: "/dashboard/boost", label: "تمويل المنشورات", icon: "📣" },
        { href: "/dashboard/accounts", label: "الحسابات المربوطة", icon: "🔗", badge: broken },
        { href: "/dashboard/activity", label: "سجل النشاط", icon: "📋" },
        { href: "/dashboard/billing", label: "الاشتراك", icon: "💳" },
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
  );
}
