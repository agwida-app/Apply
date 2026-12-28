import { Icon } from "@/components/Icon";
import { CopyButton } from "@/components/CopyButton";
import { Alert, Badge, PageHeader, Stat, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { getSettings } from "@/lib/settings";
import { createAffiliate, markPayout, resetAffiliateLink, updateAffiliate } from "../../growth-actions";

export const dynamic = "force-dynamic";

export default async function Affiliates({ searchParams }: { searchParams: Promise<{ new?: string; error?: string }> }) {
  const q = await searchParams;
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [s, affs, byAff, payingByAff, monthComm, payouts, earned, paidOut] = await Promise.all([
    getSettings(),
    db.affiliate.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { users: true } } } }),
    db.commission.groupBy({ by: ["affiliateId"], _sum: { amount: true } }),
    db.user.groupBy({ by: ["affiliateId"], where: { affiliateId: { not: null }, subscriptionStatus: "active" }, _count: { _all: true } }),
    db.commission.aggregate({ where: { createdAt: { gte: monthStart } }, _sum: { amount: true } }),
    db.payout.findMany({ where: { status: "requested" }, include: { affiliate: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    db.commission.aggregate({ _sum: { amount: true } }),
    db.payout.aggregate({ where: { status: "paid" }, _sum: { amount: true } }),
  ]);
  const sum = (id: string) => byAff.find((b) => b.affiliateId === id)?._sum.amount ?? 0;
  const paying = (id: string) => payingByAff.find((b) => b.affiliateId === id)?._count._all ?? 0;
  const fresh = q.new ? affs.find((a) => a.id === q.new) : null;
  const base = process.env.APP_URL ?? "";
  return (
    <div>
      <PageHeader icon="partners" title="المسوّقون" desc={`عمولة افتراضية ${s.affiliate.percent}% لمدة ${s.affiliate.months} شهراً · غيّرها من «الأسعار والنسب»`} />
      {q.error && <div className="mb-4"><Alert tone="red">{q.error}</Alert></div>}
      {fresh && (
        <div className="card mb-4 border-emerald-300">
          <div className="font-bold"><Icon name="check" /> لوحة «{fresh.name}» جاهزة</div>
          <p className="muted mt-1 text-sm">أرسل له هذا الرابط الخاص (لا يحتاج كلمة سر). احتفظ به سرياً:</p>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: "var(--surface-2)" }}><span dir="ltr" className="truncate">{base}/m/{fresh.token}</span><CopyButton text={`${base}/m/${fresh.token}`} /></div>
          <p className="faint mt-2 text-xs">رابطه للتسويق: <span dir="ltr">{base}/a/{fresh.code}</span></p>
        </div>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="مسوّقون نشطون" value={affs.filter((a) => a.active).length} />
        <Stat label="عملاء جلبوهم" value={affs.reduce((x, a) => x + a._count.users, 0)} hint={`${payingByAff.reduce((x, p) => x + p._count._all, 0)} يدفعون`} />
        <Stat label="عمولات هذا الشهر" value={formatLyd(Math.round((monthComm._sum.amount ?? 0) * 100) / 100)} />
        <Stat label="مستحق لم يُدفع" value={formatLyd(Math.round(((earned._sum.amount ?? 0) - (paidOut._sum.amount ?? 0)) * 100) / 100)} hint={payouts.length ? `${payouts.length} طلب سحب` : undefined} />
      </div>

      {payouts.length > 0 && (
        <div className="card mb-4">
          <div className="mb-2 font-bold"><Icon name="hourglass" /> طلبات سحب الأرباح</div>
          {payouts.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-t py-2 text-sm" style={{ borderColor: "var(--border)" }}>
              <div><b>{p.affiliate.name}</b> · {formatLyd(p.amount)}<div className="faint text-xs">{p.method}: <span dir="ltr">{p.details}</span> · {fmtDate(p.createdAt)}</div></div>
              <div className="flex gap-2">
                <form action={markPayout}><input type="hidden" name="id" value={p.id} /><button className="btn-primary px-3 py-1.5 text-xs"><Icon name="check" /> تم التحويل</button></form>
                <form action={markPayout}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value="rejected" /><button className="chip text-xs">رفض</button></form>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <form action={createAffiliate} className="card min-w-0 space-y-3">
          <div className="font-bold"><Icon name="plus" /> مسوّق جديد</div>
          <input name="name" className="input" placeholder="الاسم أو اسم الصفحة" required />
          <input name="code" className="input font-bold uppercase tracking-widest" dir="ltr" placeholder="الكود مثل AHMED10" required />
          <input name="phone" className="input" dir="ltr" placeholder="رقم الهاتف (اختياري)" />
          <div className="grid grid-cols-2 gap-2">
            <input name="percent" type="number" min="0" max="90" className="input" dir="ltr" placeholder={`عمولة ${s.affiliate.percent}%`} />
            <input name="months" type="number" min="1" className="input" dir="ltr" placeholder={`${s.affiliate.months} شهر`} />
          </div>
          <p className="faint text-xs">اترك العمولة والمدة فارغتين لاستخدام القيم الافتراضية.</p>
          <button className="btn-primary w-full">إنشاء</button>
        </form>
        <div className="min-w-0 space-y-2 lg:col-span-2">
          {affs.length === 0 && <div className="card muted text-center text-sm">لا يوجد مسوّقون بعد.</div>}
          {affs.map((a) => (
            <div key={a.id} className="card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><b>{a.name}</b> <span dir="ltr" className="faint text-xs">{a.code}</span> {!a.active && <Badge>موقوف</Badge>}
                  <div className="faint text-xs">{a.clicks} زيارة · {a._count.users} تسجيل · <b>{paying(a.id)} يدفعون</b> · ربح {formatLyd(Math.round(sum(a.id) * 100) / 100)}</div></div>
                <form action={resetAffiliateLink}><input type="hidden" name="id" value={a.id} /><button className="chip text-xs"><Icon name="link" /> رابط لوحته</button></form>
              </div>
              <form action={updateAffiliate} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="id" value={a.id} />
                <span className="faint">العمولة</span><input name="percent" type="number" min="0" max="90" defaultValue={a.percent ?? ""} placeholder={`${s.affiliate.percent}`} className="input !w-20" dir="ltr" />%
                <span className="faint">لمدة</span><input name="months" type="number" min="1" defaultValue={a.months ?? ""} placeholder={`${s.affiliate.months}`} className="input !w-20" dir="ltr" />شهر
                <label className="flex items-center gap-1"><input type="checkbox" name="active" defaultChecked={a.active} className="accent-brand-600" />نشط</label>
                <button className="chip">حفظ</button>
              </form>
            </div>
          ))}
          <p className="faint text-xs">«رابط لوحته» يُنشئ رابطاً جديداً ويُبطل القديم — استخدمه إذا ضاع الرابط أو تسرّب.</p>
        </div>
      </div>
    </div>
  );
}
