import { Icon } from "@/components/Icon";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/PrintButton";
import { db } from "@/lib/db";
import { legal } from "@/lib/legal";
import { PLANS, PlanId } from "@/lib/plans";
import { getSession } from "@/lib/session";
import { PROVIDER_LABEL } from "@/lib/billing";

export const dynamic = "force-dynamic";
export const metadata = { title: "فاتورة · One Click", robots: { index: false } };

const money = (n: number) => n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function Invoice({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  if (!s) notFound();
  const p = await db.payment.findUnique({ where: { id }, include: { user: true, boostOrder: true } });
  if (!p || p.status !== "paid" || (s.role === "client" && s.userId !== p.userId)) notFound();
  const L = legal();
  const desc = p.kind === "boost" ? `تمويل منشور — ${p.boostOrder?.packageName ?? ""}` : p.kind === "wallet" ? "شحن رصيد المحفظة" : `اشتراك ${L.appEn} — ${PLANS[p.plan as PlanId]?.name ?? p.plan}`;
  const period = p.kind === "subscription" ? `${p.months} ${p.months === 1 ? "شهر" : p.months <= 10 ? "أشهر" : "شهراً"}` : "—";
  const gross = p.amount + (p.discount ?? 0);
  const cur = p.currency === "LYD" ? "د.ل" : p.currency;
  const date = new Intl.DateTimeFormat("ar-LY", { dateStyle: "long", timeZone: "Africa/Tripoli" }).format(p.paidAt ?? p.createdAt);

  return (
    <div className="min-h-screen bg-slate-100 px-3 py-6 print:bg-white print:p-0">
      <div className="mx-auto mb-3 flex max-w-2xl justify-between gap-2 print:hidden">
        <a href={s.role === "admin" ? "/admin/payments" : "/dashboard/billing"} className="btn-ghost">→ رجوع</a>
        <PrintButton />
      </div>
      <div className="mx-auto max-w-2xl rounded-2xl bg-white p-6 text-slate-900 shadow-sm sm:p-10 print:rounded-none print:shadow-none">
        <div className="flex items-start justify-between gap-4">
          <div><div className="text-2xl font-extrabold text-brand-600">{L.company}</div><div className="text-xs text-slate-500">{L.companyEn}{L.address ? ` · ${L.address}` : ""}</div>{L.url && <div className="text-xs text-slate-500" dir="ltr">{L.url.replace(/^https?:\/\//, "")}</div>}</div>
          <div className="text-left"><div className="text-2xl font-bold">فاتورة</div><div className="text-xs text-slate-500" dir="ltr">{p.invoiceNo}</div></div>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-4 text-sm">
          <div><div className="text-xs text-slate-500">فاتورة إلى</div><div className="font-bold">{p.user.name}</div>{p.user.phone && <div dir="ltr" className="text-right">{p.user.phone}</div>}{p.user.email && <div className="text-xs">{p.user.email}</div>}</div>
          <div className="text-left"><div className="text-xs text-slate-500">تاريخ الدفع</div><div className="font-bold">{date}</div><div className="text-emerald-600"><Icon name="check" /> مدفوعة · {PROVIDER_LABEL[p.provider] ?? p.provider}</div>{p.transactionId && <div className="text-[11px] text-slate-500" dir="ltr">{p.transactionId}</div>}</div>
        </div>
        <table className="mt-8 w-full text-sm">
          <thead><tr className="border-b-2 border-slate-200 text-xs text-slate-500"><th className="py-2 text-start">البيان</th><th className="text-start">المدة</th><th className="text-left">المبلغ ({cur})</th></tr></thead>
          <tbody>
            <tr className="border-b border-slate-100"><td className="py-3">{desc}</td><td>{period}</td><td className="text-left tabular-nums">{money(gross)}</td></tr>
            {p.discount ? <tr className="border-b border-slate-100"><td className="py-3">خصم {p.couponCode ? `كوبون ${p.couponCode}` : ""}</td><td></td><td className="text-left tabular-nums text-emerald-600">−{money(p.discount)}</td></tr> : null}
          </tbody>
        </table>
        <div className="mt-4 flex justify-between border-t-2 border-slate-200 pt-3 text-lg font-bold"><span>الإجمالي المدفوع</span><span className="tabular-nums">{money(p.amount)} {cur}</span></div>
        <div className="mt-10 border-t border-slate-100 pt-3 text-center text-xs text-slate-400">شكراً لثقتكم · {L.company}{L.whatsapp ? ` · واتساب ${L.whatsapp}` : ""}</div>
      </div>
    </div>
  );
}
