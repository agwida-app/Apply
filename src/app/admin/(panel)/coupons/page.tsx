import { Icon } from "@/components/Icon";
import { Alert, Badge, PageHeader, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { PLANS, PlanId } from "@/lib/plans";
import { createCoupon, deleteCoupon, toggleCoupon, updateCoupon } from "../../growth-actions";

export const dynamic = "force-dynamic";

export default async function Coupons({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  const [coupons, affiliates, revenue] = await Promise.all([
    db.coupon.findMany({ orderBy: { createdAt: "desc" }, include: { affiliate: { select: { name: true } } } }),
    db.affiliate.findMany({ where: { active: true }, select: { id: true, name: true } }),
    db.payment.groupBy({ by: ["couponCode"], where: { status: "paid", couponCode: { not: null } }, _sum: { amount: true, discount: true } }),
  ]);
  const rev = (c: string) => revenue.find((r) => r.couponCode === c);
  return (
    <div>
      <PageHeader icon="tag" title="كوبونات الخصم" desc="أكواد خصم لحملاتك أو لمسوّقيك" />
      {saved && <div className="mb-4"><Alert tone="green"><Icon name="check" /> {saved === "2" ? "تم حفظ التعديل" : "تم إنشاء الكوبون"}</Alert></div>}
      {error && <div className="mb-4"><Alert tone="red">{error}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <form action={createCoupon} className="card min-w-0 space-y-3">
          <div className="font-bold"><Icon name="plus" /> كوبون جديد</div>
          <div><label className="label">الكود</label><input name="code" className="input font-bold uppercase tracking-widest" dir="ltr" placeholder="EID25" required /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">الخصم %</label><input name="percent" type="number" min="1" max="100" className="input" dir="ltr" defaultValue="20" required /></div>
            <div><label className="label">صالح لمدة (أيام)</label><input name="days" type="number" min="1" className="input" dir="ltr" placeholder="بلا حد" /></div>
            <div className="col-span-2"><label className="label">عدد مرات الاستخدام</label><input name="maxUses" type="number" min="1" className="input" dir="ltr" placeholder="بلا حد" /></div>
          </div>
          <div><div className="label">الباقات</div><div className="flex flex-wrap gap-3 text-sm">{(Object.keys(PLANS) as PlanId[]).map((p) => <label key={p} className="flex items-center gap-1.5"><input type="checkbox" name={`p_${p}`} defaultChecked className="accent-brand-600" />{PLANS[p].name}</label>)}</div></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="firstOnly" className="accent-brand-600" />لأول اشتراك فقط</label>
          {affiliates.length > 0 && <div><label className="label">مرتبط بمسوّق (اختياري)</label><select name="affiliateId" className="input" defaultValue=""><option value="">—</option>{affiliates.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>}
          <button className="btn-primary w-full">إنشاء الكوبون</button>
        </form>
        <div className="space-y-2 lg:col-span-2">
          {coupons.length === 0 && <div className="card muted text-center text-sm">لا توجد كوبونات بعد.</div>}
          {coupons.map((c) => {
            const expired = (c.expiresAt && c.expiresAt < new Date()) || (c.maxUses != null && c.uses >= c.maxUses);
            const plans: string[] = JSON.parse(c.plans || "[]");
            const r = rev(c.code);
            return (
              <div key={c.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><b dir="ltr" className="tracking-widest">{c.code}</b><Badge tone="blue">−{c.percent}%</Badge>{!c.active ? <Badge>موقوف</Badge> : expired ? <Badge>انتهى</Badge> : <Badge tone="green">نشط</Badge>}</div>
                  <div className="faint mt-1 text-xs">
                    استُخدم {c.uses}{c.maxUses ? ` / ${c.maxUses}` : ""} · {plans.length ? plans.map((p) => PLANS[p as PlanId]?.name).join("، ") : "كل الباقات"}{c.firstOnly ? " · أول اشتراك" : ""}{c.expiresAt ? ` · حتى ${fmtDate(c.expiresAt)}` : ""}{c.affiliate ? ` · مسوّق: ${c.affiliate.name}` : ""}
                  </div>
                  {r && <div className="faint text-xs">جلب {r._sum.amount ?? 0} د.ل · خصومات {r._sum.discount ?? 0} د.ل</div>}
                </div>
                <div className="flex gap-2">
                  <form action={toggleCoupon}><input type="hidden" name="id" value={c.id} /><button className="chip">{c.active ? "إيقاف" : "تفعيل"}</button></form>
                  {c.uses === 0 && <form action={deleteCoupon}><input type="hidden" name="id" value={c.id} /><button className="chip text-red-600">حذف</button></form>}
                </div>
                <details className="w-full text-sm">
                  <summary className="cursor-pointer font-semibold text-brand-600"><Icon name="edit" /> تعديل النسبة والشروط</summary>
                  <form action={updateCoupon} className="mt-3 grid gap-3 sm:grid-cols-3">
                    <input type="hidden" name="id" value={c.id} />
                    <label><span className="label">الخصم %</span><input name="percent" type="number" min="1" max="100" defaultValue={c.percent} className="input" dir="ltr" required /></label>
                    <label><span className="label">ينتهي في</span><input name="until" type="date" defaultValue={c.expiresAt ? new Date(c.expiresAt.getTime() + 2 * 3600e3).toISOString().slice(0, 10) : ""} className="input" dir="ltr" /></label>
                    <label><span className="label">عدد مرات الاستخدام</span><input name="maxUses" type="number" min="1" defaultValue={c.maxUses ?? ""} placeholder="بلا حد" className="input" dir="ltr" /></label>
                    <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
                      {(Object.keys(PLANS) as PlanId[]).map((p) => <label key={p} className="flex items-center gap-1.5"><input type="checkbox" name={`p_${p}`} defaultChecked={!plans.length || plans.includes(p)} className="accent-brand-600" />{PLANS[p].name}</label>)}
                      <label className="flex items-center gap-1.5"><input type="checkbox" name="firstOnly" defaultChecked={c.firstOnly} className="accent-brand-600" />لأول اشتراك فقط</label>
                      <button className="btn-primary ms-auto py-2">حفظ التعديل</button>
                    </div>
                  </form>
                </details>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
