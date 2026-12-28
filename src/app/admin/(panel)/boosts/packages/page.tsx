import { Icon } from "@/components/Icon";
import Link from "next/link";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { daysLabel } from "@/lib/boost";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { deleteBoostPackage, saveBoostPackage, toggleBoostPackage } from "../../../boost-actions";

type Pkg = { id: string; name: string; priceLyd: number; days: number; description: string | null; sortOrder: number };

function PackageForm({ p }: { p?: Pkg }) {
  return (
    <form action={saveBoostPackage} className="grid gap-3 sm:grid-cols-6 sm:items-end">
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="sm:col-span-2"><label className="label">اسم الباقة</label><input name="name" className="input" required maxLength={80} defaultValue={p?.name} placeholder="مثال: الباقة الذهبية" /></div>
      <div><label className="label">السعر (د.ل)</label><input name="priceLyd" type="number" min="1" step="0.01" className="input" dir="ltr" required defaultValue={p?.priceLyd} /></div>
      <div><label className="label">المدة (أيام)</label><input name="days" type="number" min="1" max="365" className="input" dir="ltr" required defaultValue={p?.days ?? 3} /></div>
      <div><label className="label">الترتيب</label><input name="sortOrder" type="number" className="input" dir="ltr" defaultValue={p?.sortOrder ?? 0} /></div>
      <button className="btn-primary">{p ? "حفظ" : "إضافة"}</button>
      <div className="sm:col-span-6"><label className="label">وصف يظهر للعميل <span className="faint text-xs">(اختياري)</span></label><input name="description" className="input" maxLength={500} defaultValue={p?.description ?? ""} placeholder="مثال: وصول متوقع 8,000 - 20,000 شخص في مدينتك" /></div>
    </form>
  );
}

export default async function BoostPackages({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; edit?: string }> }) {
  const q = await searchParams;
  const packages = await db.boostPackage.findMany({ orderBy: [{ sortOrder: "asc" }, { priceLyd: "asc" }], include: { _count: { select: { orders: true } } } });

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="باقات التمويل" desc="الأسعار التي تكتبها هنا هي ما يدفعه العميل لتمويل منشوره" action={<Link href="/admin/boosts" className="btn-ghost">الطلبات</Link>} />
      <div className="mb-4 space-y-2">
        {q.saved && <Alert tone="green">تم الحفظ.</Alert>}
        {q.error && <Alert tone="red">تحقق من الاسم والسعر والمدة (1 إلى 365 يوماً).</Alert>}
      </div>

      <div className="card mb-6">
        <div className="mb-3 font-bold"><Icon name="plus" /> باقة جديدة</div>
        <PackageForm />
      </div>

      {packages.length === 0 ? <div className="card muted text-sm">لا توجد باقات بعد. أضف باقة لتظهر خانة التمويل للعملاء.</div> : (
        <div className="space-y-3">
          {packages.map((p) => (
            <div key={p.id} className="card">
              {q.edit === p.id ? <PackageForm p={p} /> : (
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2"><span className="font-bold">{p.name}</span>{!p.active && <Badge>مخفية</Badge>}</div>
                    <div className="muted text-sm">{formatLyd(p.priceLyd)} · {daysLabel(p.days)} · {p._count.orders} طلب</div>
                    {p.description && <div className="faint text-xs">{p.description}</div>}
                  </div>
                  <Link href={`/admin/boosts/packages?edit=${p.id}`} className="btn-ghost py-1.5 text-sm">تعديل</Link>
                  <form action={toggleBoostPackage}><input type="hidden" name="id" value={p.id} /><button className="btn-ghost py-1.5 text-sm">{p.active ? "إخفاء" : "إظهار"}</button></form>
                  <form action={deleteBoostPackage}><input type="hidden" name="id" value={p.id} /><button className="py-1.5 text-sm font-bold text-red-600 hover:underline">حذف</button></form>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="faint mt-4 text-xs">تغيير السعر لا يؤثر على الطلبات السابقة؛ كل طلب يحتفظ بالسعر الذي دُفع.</p>
    </div>
  );
}
