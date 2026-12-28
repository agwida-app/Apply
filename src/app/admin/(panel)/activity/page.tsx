import { Icon, type IconName } from "@/components/Icon";
import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Badge, LOG_STATUS, PageHeader, SKIP_REASON, Tabs, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";

export const dynamic = "force-dynamic";

type Item = { at: Date; icon: IconName; who: string; userId: string; text: string; badge?: React.ReactNode };

export default async function Activity({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "" } = await searchParams;
  const take = 40;
  const want = (k: string) => !t || t === k;
  const [comments, wa, orders, payments, signups, handoffs] = await Promise.all([
    want("comments") ? db.replyLog.findMany({ orderBy: { createdAt: "desc" }, take, include: { user: { select: { name: true } }, page: { select: { name: true, platform: true } } } }) : [],
    want("wa") ? db.waLog.findMany({ orderBy: { createdAt: "desc" }, take, include: { user: { select: { name: true } } } }) : [],
    want("orders") ? db.order.findMany({ orderBy: { createdAt: "desc" }, take, include: { user: { select: { name: true } } } }) : [],
    want("money") ? db.payment.findMany({ where: { status: "paid" }, orderBy: { paidAt: "desc" }, take, include: { user: { select: { name: true } } } }) : [],
    want("signups") ? db.user.findMany({ where: { isDemo: false }, orderBy: { createdAt: "desc" }, take }) : [],
    want("comments") ? db.handoff.findMany({ orderBy: { createdAt: "desc" }, take: 15, include: { user: { select: { name: true } } } }) : [],
  ]);

  const items: Item[] = [
    ...comments.map((c): Item => ({
      at: c.createdAt, icon: c.page.platform === "instagram" ? "instagram" : c.page.platform === "tiktok" ? "tiktok" : "chat", who: c.user.name, userId: c.userId,
      text: `${c.commenterName ?? "زائر"} على «${c.page.name}»: ${c.commentText ?? ""}`,
      badge: <Badge tone={LOG_STATUS[c.status]?.tone ?? "gray"}>{c.status === "skipped" ? `تخطي: ${SKIP_REASON[c.skipReason ?? ""] ?? c.skipReason}` : LOG_STATUS[c.status]?.label ?? c.status}{c.aiUsed ? <> · <Icon name="bot" /></> : ""}</Badge>,
    })),
    ...wa.map((w): Item => ({ at: w.createdAt, icon: "whatsapp", who: w.user.name, userId: w.userId, text: `${w.contactName ?? w.contactId}: ${w.text ?? ""}`, badge: <Badge tone={w.status === "done" ? "green" : w.status === "failed" ? "red" : "gray"}>{w.status === "done" ? <><Icon name="check" /> رد</> : w.status === "failed" ? <><Icon name="x" /> فشل</> : "تخطي"}{w.aiUsed ? <> · <Icon name="bot" /></> : ""}</Badge> })),
    ...orders.map((o): Item => ({ at: o.createdAt, icon: "cart", who: o.user.name, userId: o.userId, text: `طلب #${o.number} من ${o.contactName ?? "زبون"} · ${o.city ?? ""} ${o.items ? "· " + o.items : ""}`, badge: o.total ? <Badge tone="green">{formatLyd(o.total)}</Badge> : undefined })),
    ...payments.map((p): Item => ({ at: p.paidAt ?? p.createdAt, icon: "money", who: p.user.name, userId: p.userId, text: `دفع ${p.kind === "boost" ? "تمويل منشور" : p.kind === "wallet" ? "شحن محفظة" : "اشتراك"} (${p.provider})`, badge: <Badge tone="green">+{p.currency === "LYD" ? formatLyd(p.amount) : `$${p.amount}`}</Badge> })),
    ...signups.map((u): Item => ({ at: u.createdAt, icon: "userPlus", who: u.name, userId: u.id, text: `عميل جديد سجّل${u.referredById ? " عبر إحالة" : ""}`, badge: <Badge tone="blue">تسجيل</Badge> })),
    ...handoffs.map((h): Item => ({ at: h.createdAt, icon: "handoff", who: h.user.name, userId: h.userId, text: `${h.contactName ?? "زبون"} يحتاج موظف: ${h.text ?? ""}`, badge: <Badge tone="amber">تحويل لموظف</Badge> })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 80);

  return (
    <div>
      <PageHeader icon="live" title="البث المباشر" desc="كل حدث على المنصة لحظة بلحظة، لكل العملاء" action={<AutoRefresh seconds={20} />} />
      <Tabs active={t} items={([["", "الكل"], ["comments", "التعليقات"], ["wa", "واتساب"], ["orders", "الطلبات"], ["money", "المدفوعات"], ["signups", "التسجيلات"]] as const).map(([id, label]) => ({ id, label, href: id ? `/admin/activity?t=${id}` : "/admin/activity" }))} />
      <div className="card p-0">
        {items.length === 0 ? <p className="muted p-6 text-center">لا يوجد نشاط بعد.</p> : (
          <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
            {items.map((i, k) => (
              <li key={k} className="flex items-start gap-3 px-4 py-3">
                <Icon name={i.icon} className="mt-0.5 text-lg text-brand-600 dark:text-brand-300" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm"><Link href={`/admin/clients/${i.userId}`} className="font-bold hover:underline">{i.who}</Link>{i.badge}<span className="faint text-xs">{fmtDate(i.at)}</span></div>
                  <div className="muted mt-0.5 line-clamp-2 text-sm">{i.text}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
