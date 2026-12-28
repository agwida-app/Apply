import { Icon } from "@/components/Icon";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/CopyButton";
import { Alert, Badge, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { PLANS, PlanId, formatLyd } from "@/lib/plans";
import { affiliateBalance } from "@/lib/promo";
import { getSettings } from "@/lib/settings";
import { requestPayout } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "لوحة المسوّق · One Click", robots: { index: false } };

export default async function Marketer({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ requested?: string; error?: string }> }) {
  const { token } = await params;
  const q = await searchParams;
  const a = await db.affiliate.findUnique({ where: { token } });
  if (!a) notFound();
  const s = await getSettings();
  const [balance, users, commissions, payouts, coupons] = await Promise.all([
    affiliateBalance(a.id),
    db.user.findMany({ where: { affiliateId: a.id }, select: { id: true, name: true, plan: true, subscriptionStatus: true, createdAt: true } }),
    db.commission.findMany({ where: { affiliateId: a.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.payout.findMany({ where: { affiliateId: a.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.coupon.findMany({ where: { affiliateId: a.id, active: true } }),
  ]);
  const names = new Map(users.map((u) => [u.id, u]));
  const paying = users.filter((u) => u.subscriptionStatus === "active").length;
  const pct = a.percent ?? s.affiliate.percent;
  const months = a.months ?? s.affiliate.months;
  const link = `${process.env.APP_URL}/a/${a.code}`;
  const pending = payouts.find((p) => p.status === "requested");
  const total = commissions.reduce((x, c) => x + c.amount, 0);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-4 flex items-center justify-between"><span dir="ltr" className="text-xl font-bold text-brand-600">One Click</span><Badge tone="green"><Icon name="partners" /> لوحة المسوّق</Badge></div>
      <h1 className="mb-4 text-2xl font-bold">أهلاً {a.name}</h1>
      {!a.active && <div className="mb-4"><Alert tone="red">حسابك كمسوّق موقوف حالياً. تواصل مع الإدارة.</Alert></div>}
      {q.requested && <div className="mb-4"><Alert tone="green"><Icon name="check" /> وصل طلب السحب، سنحوّل لك المبلغ قريباً.</Alert></div>}
      {q.error && <div className="mb-4"><Alert tone="red">{q.error}</Alert></div>}

      <div className="card mb-4 bg-gradient-to-l from-brand-600 to-brand-500 text-white">
        <div className="text-sm opacity-80">الرصيد القابل للسحب</div>
        <div className="text-4xl font-bold">{formatLyd(balance)}</div>
        <div className="mt-1 text-xs opacity-80">إجمالي ما ربحته: {formatLyd(Math.round(total * 100) / 100)}</div>
      </div>

      <div className="card mb-4">
        <div className="mb-2 font-bold">رابطك وكودك</div>
        <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: "var(--surface-2)" }}><span dir="ltr" className="truncate">{link}</span><CopyButton text={link} /></div>
        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: "var(--surface-2)" }}><span>الكود: <b dir="ltr" className="tracking-widest">{a.code}</b>{coupons.map((c) => <span key={c.id} className="ms-2"><b dir="ltr">{c.code}</b> (−{c.percent}%)</span>)}</span><CopyButton text={a.code} /></div>
        <p className="faint mt-2 text-xs">من يسجّل برابطك أو يكتب كودك عند الدفع يحصل على خصم {s.affiliate.customerDiscount}% على أول اشتراك، وتحصل أنت على <b>{pct}%</b> من كل دفعة له لمدة {months} شهراً.</p>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        {[["زيارات الرابط", a.clicks], ["تسجيلات", users.length], ["يدفعون", paying]].map(([k, v]) => <div key={k as string} className="card p-3"><div className="text-2xl font-bold">{v}</div><div className="faint text-xs">{k}</div></div>)}
      </div>

      <div className="card mb-4">
        <div className="mb-2 font-bold"><Icon name="money" /> سحب الأرباح</div>
        {pending ? <p className="text-sm">طلبك بـ {formatLyd(pending.amount)} قيد المعالجة منذ {fmtDate(pending.createdAt)}.</p>
          : balance >= s.affiliate.minPayout && balance > 0 ? (
            <form action={requestPayout} className="space-y-2">
              <input type="hidden" name="token" value={token} />
              <select name="method" className="input"><option>سداد</option><option>إدفع لي</option><option>تحويل بنكي</option><option>نقداً</option></select>
              <input name="details" className="input" placeholder="رقم الهاتف أو رقم الحساب" required />
              <button className="btn-primary w-full">اطلب سحب {formatLyd(balance)}</button>
            </form>
          ) : <p className="muted text-sm">الحد الأدنى للسحب {formatLyd(s.affiliate.minPayout)}.</p>}
      </div>

      <div className="card mb-4">
        <div className="mb-1 font-bold">آخر العمولات</div>
        {commissions.length === 0 ? <p className="muted text-sm">لا توجد عمولات بعد. شارك رابطك!</p> : commissions.map((c) => {
          const u = names.get(c.userId);
          return <div key={c.id} className="flex justify-between border-t py-2 text-sm" style={{ borderColor: "var(--border)" }}><span>{u?.name ?? "عميل"} <span className="faint text-xs">· {u?.plan ? PLANS[u.plan as PlanId]?.name : ""} · {fmtDate(c.createdAt)}</span></span><b className="text-emerald-600">+{formatLyd(c.amount)}</b></div>;
        })}
      </div>

      {payouts.length > 0 && (
        <div className="card">
          <div className="mb-1 font-bold">طلبات السحب</div>
          {payouts.map((p) => <div key={p.id} className="flex justify-between border-t py-2 text-sm" style={{ borderColor: "var(--border)" }}><span>{formatLyd(p.amount)} · {p.method} <span className="faint text-xs">{fmtDate(p.createdAt)}</span></span><Badge tone={p.status === "paid" ? "green" : p.status === "rejected" ? "red" : "amber"}>{p.status === "paid" ? <><Icon name="check" /> حُوّل</> : p.status === "rejected" ? "مرفوض" : "قيد المعالجة"}</Badge></div>)}
        </div>
      )}
      <p className="faint mt-6 text-center text-xs">احتفظ بهذا الرابط: هو مفتاح لوحتك ولا تشاركه.</p>
    </div>
  );
}
