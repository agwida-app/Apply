import Link from "next/link";
import { Badge, PageHeader, Stat, Tabs, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { ORDER_SOURCE, ORDER_STATUS } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const { s = "" } = await searchParams;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [orders, byStatus, bySource, month, topStores] = await Promise.all([
    db.order.findMany({ where: s ? { status: s } : {}, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true } } } }),
    db.order.groupBy({ by: ["status"], _count: { _all: true } }),
    db.order.groupBy({ by: ["source"], where: { createdAt: { gte: monthStart } }, _count: { _all: true } }),
    db.order.aggregate({ where: { createdAt: { gte: monthStart }, status: { not: "canceled" } }, _sum: { total: true }, _count: { _all: true } }),
    db.order.groupBy({ by: ["userId"], where: { createdAt: { gte: monthStart } }, _count: { _all: true }, orderBy: { _count: { userId: "desc" } }, take: 5 }),
  ]);
  const names = await db.user.findMany({ where: { id: { in: topStores.map((t) => t.userId) } }, select: { id: true, name: true } });
  const c = (k: string) => byStatus.find((x) => x.status === k)?._count._all ?? 0;
  return (
    <div>
      <PageHeader icon="cart" title="طلبات كل المتاجر" desc="الطلبات التي سجّلها One Click لعملائك من التعليقات والرسائل" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="طلبات هذا الشهر" value={month._count._all} />
        <Stat label="قيمتها" value={formatLyd(month._sum.total ?? 0)} hint="مبيعات صنعناها لعملائك" />
        <Stat label="جديدة لم تُعالج" value={c("new")} />
        <Stat label="تم تسليمها" value={c("delivered")} />
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="mb-2 font-bold">من أين تأتي الطلبات (هذا الشهر)</div>
          <div className="flex flex-wrap gap-2">{bySource.map((b) => <Badge key={b.source}>{ORDER_SOURCE[b.source] ?? b.source}: {b._count._all}</Badge>)}{!bySource.length && <span className="muted text-sm">لا يوجد بعد</span>}</div>
        </div>
        <div className="card">
          <div className="mb-2 font-bold">أكثر المتاجر طلبات</div>
          <ol className="space-y-1 text-sm">{topStores.map((t, i) => <li key={t.userId}>{i + 1}. <Link href={`/admin/clients/${t.userId}`} className="font-semibold hover:underline">{names.find((n) => n.id === t.userId)?.name}</Link> — {t._count._all} طلب</li>)}{!topStores.length && <li className="muted">لا يوجد بعد</li>}</ol>
        </div>
      </div>
      <div className="mt-4">
        <Tabs active={s} items={[{ id: "", label: "الكل", href: "/admin/orders" }, ...Object.entries(ORDER_STATUS).map(([id, v]) => ({ id, label: `${v.label} (${c(id)})`, href: `/admin/orders?s=${id}` }))]} />
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="faint text-xs"><tr><th className="px-4 py-2 text-start">#</th><th className="px-4 py-2 text-start">المتجر</th><th className="px-4 py-2 text-start">الزبون</th><th className="px-4 py-2 text-start">المدينة</th><th className="px-4 py-2 text-start">المصدر</th><th className="px-4 py-2 text-start">القيمة</th><th className="px-4 py-2 text-start">الحالة</th><th className="px-4 py-2 text-start">التاريخ</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="px-4 py-2 font-bold">{o.number}</td>
                <td className="px-4 py-2"><Link href={`/admin/clients/${o.userId}`} className="font-semibold hover:underline">{o.user.name}</Link></td>
                <td className="px-4 py-2">{o.contactName ?? "—"}<div className="faint text-xs" dir="ltr">{o.phone}</div></td>
                <td className="px-4 py-2">{o.city ?? "—"}</td>
                <td className="px-4 py-2">{ORDER_SOURCE[o.source] ?? o.source}</td>
                <td className="px-4 py-2 tabular-nums">{o.total ? formatLyd(o.total) : "—"}</td>
                <td className="px-4 py-2"><Badge tone={ORDER_STATUS[o.status]?.tone}>{ORDER_STATUS[o.status]?.label ?? o.status}</Badge></td>
                <td className="faint px-4 py-2 text-xs">{fmtDate(o.createdAt)}</td>
              </tr>
            ))}
            {!orders.length && <tr><td colSpan={8} className="muted px-4 py-6 text-center">لا توجد طلبات.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
