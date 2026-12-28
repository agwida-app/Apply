import { Icon } from "@/components/Icon";
import Link from "next/link";
import { Avatar, Badge, PageHeader, Stat, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { WALLET_KIND } from "@/lib/wallet";
import { adjustWallet } from "../../actions";

export const dynamic = "force-dynamic";

export default async function Wallets() {
  const [holders, txs, totals, clients] = await Promise.all([
    db.user.findMany({ where: { walletBalance: { gt: 0 } }, orderBy: { walletBalance: "desc" }, take: 50, select: { id: true, name: true, avatarUrl: true, walletBalance: true } }),
    db.walletTx.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { name: true } } } }),
    db.walletTx.groupBy({ by: ["kind"], _sum: { amount: true } }),
    db.user.findMany({ where: { isDemo: false }, orderBy: { name: "asc" }, select: { id: true, name: true, walletBalance: true }, take: 500 }),
  ]);
  const sum = (k: string) => totals.find((t) => t.kind === k)?._sum.amount ?? 0;
  const balance = holders.reduce((a, h) => a + h.walletBalance, 0);
  return (
    <div>
      <PageHeader icon="wallet" title="المحافظ" desc="أرصدة العملاء وكل حركة شحن أو خصم" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="إجمالي الأرصدة الحالية" value={formatLyd(balance)} hint={`${holders.length} عميل لديه رصيد`} />
        <Stat label="شُحن إجمالاً" value={formatLyd(sum("topup"))} />
        <Stat label="صُرف على التمويل والاشتراكات" value={formatLyd(-(sum("boost") + sum("subscription")))} />
        <Stat label="مكافآت إحالة ومرتجعات" value={formatLyd(sum("referral") + sum("refund") + sum("admin"))} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <form action={adjustWallet} className="card min-w-0 space-y-3">
          <div className="font-bold"><Icon name="plus" /> إضافة أو خصم رصيد</div>
          <select name="userId" className="input" required defaultValue="">
            <option value="" disabled>اختر العميل…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name} ({formatLyd(c.walletBalance)})</option>)}
          </select>
          <input name="amount" type="number" step="0.01" className="input" placeholder="المبلغ (سالب للخصم، مثلاً ‎-20)" required />
          <input name="note" className="input" placeholder="السبب: هدية، تعويض، تصحيح…" />
          <button className="btn-primary w-full">تنفيذ</button>
          <p className="faint text-xs">تُسجّل كل عملية في سجل الحركات وسجل الأحداث.</p>
        </form>
        <div className="card lg:col-span-2">
          <div className="mb-3 font-bold">أعلى الأرصدة</div>
          {holders.length === 0 ? <p className="muted text-sm">لا يوجد عملاء لديهم رصيد بعد.</p> : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {holders.map((h) => (
                <li key={h.id}><Link href={`/admin/clients/${h.id}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-[var(--surface-2)]">
                  <Avatar src={h.avatarUrl} name={h.name} size={32} /><span className="flex-1 truncate font-semibold">{h.name}</span><b className="tabular-nums">{formatLyd(h.walletBalance)}</b>
                </Link></li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="card mt-4 overflow-x-auto p-0">
        <div className="p-4 font-bold">آخر الحركات</div>
        <table className="w-full text-sm">
          <thead className="faint text-xs"><tr className="text-start"><th className="px-4 py-2 text-start">العميل</th><th className="px-4 py-2 text-start">النوع</th><th className="px-4 py-2 text-start">المبلغ</th><th className="px-4 py-2 text-start">ملاحظة</th><th className="px-4 py-2 text-start">التاريخ</th></tr></thead>
          <tbody>
            {txs.map((t) => (
              <tr key={t.id} className="border-t" style={{ borderColor: "var(--border)" }}>
                <td className="px-4 py-2"><Link href={`/admin/clients/${t.userId}`} className="font-semibold hover:underline">{t.user.name}</Link></td>
                <td className="px-4 py-2"><Badge>{WALLET_KIND[t.kind] ?? t.kind}</Badge></td>
                <td className={`px-4 py-2 font-bold tabular-nums ${t.amount > 0 ? "text-emerald-600" : "text-red-600"}`}>{t.amount > 0 ? "+" : ""}{formatLyd(t.amount)}</td>
                <td className="muted px-4 py-2">{t.note}</td>
                <td className="faint px-4 py-2 text-xs">{fmtDate(t.createdAt)}</td>
              </tr>
            ))}
            {!txs.length && <tr><td colSpan={5} className="muted px-4 py-6 text-center">لا توجد حركات بعد.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
