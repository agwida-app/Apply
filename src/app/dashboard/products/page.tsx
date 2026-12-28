import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { fmtPrice, LIBYAN_CITIES } from "@/lib/store";
import { deleteProduct, deleteZone, saveProduct, saveZone, toggleStock } from "../store-actions";

export default async function Products({ searchParams }: { searchParams: Promise<{ edit?: string; saved?: string; error?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();  await requireFeature("products");
  const [products, zones] = await Promise.all([
    db.product.findMany({ where: { userId: user.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.deliveryZone.findMany({ where: { userId: user.id }, orderBy: { price: "asc" } }),
  ]);
  const edit = products.find((p) => p.id === q.edit);

  return (
    <div>
      <PageHeader icon="package" title="المنتجات والتوصيل" desc="الرد الذكي يجيب الزبائن من هذه القائمة بالسعر والمقاس والتوفر الصحيح، ويحسب التوصيل حسب المدينة" />
      {q.saved && <Alert tone="green"><Icon name="check" /> تم الحفظ. الرد الذكي يستخدم المعلومات الجديدة فوراً.</Alert>}
      {q.error === "invalid" && <Alert tone="red">تأكد من اسم المنتج والسعر.</Alert>}
      {q.error === "zone" && <Alert tone="red">تأكد من المدينة وسعر التوصيل.</Alert>}
      {q.error === "limit" && <Alert tone="red">وصلت للحد الأقصى (300 منتج).</Alert>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {products.length === 0 ? (
            <div className="card py-10 text-center"><div className="text-4xl"><Icon name="package" /></div><div className="mt-2 font-bold">أضف أول منتج</div><p className="muted mt-1 text-sm">مثال: «فستان سهرة أحمر — 120 د.ل — S, M, L»</p></div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {products.map((p) => (
                <div key={p.id} className={`card flex gap-3 p-3 ${p.inStock ? "" : "opacity-60"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.imageUrl ? <img src={p.imageUrl} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" /> : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: "var(--surface-2)" }}><Icon name="bag" /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{p.name}</div>
                    <div className="mt-0.5"><b className="text-brand-600">{fmtPrice(p.price)}</b>{p.oldPrice && <s className="faint ms-2 text-xs">{fmtPrice(p.oldPrice)}</s>}</div>
                    {p.options && <div className="faint truncate text-xs">{p.options}</div>}
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <form action={toggleStock}><input type="hidden" name="id" value={p.id} /><button><Badge tone={p.inStock ? "green" : "gray"}>{p.inStock ? "متوفر" : "نفد"}</Badge></button></form>
                      <a href={`/dashboard/products?edit=${p.id}`} className="faint hover:underline">تعديل</a>
                      <form action={deleteProduct}><input type="hidden" name="id" value={p.id} /><button className="text-red-600 hover:underline">حذف</button></form>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form action={saveProduct} className="card space-y-3 lg:col-span-2 lg:self-start" key={edit?.id ?? "new"}>
          <div className="font-bold">{edit ? "تعديل منتج" : "+ منتج جديد"}</div>
          {edit && <input type="hidden" name="id" value={edit.id} />}
          <div><label className="label">اسم المنتج</label><input name="name" className="input" required defaultValue={edit?.name} placeholder="فستان سهرة أحمر" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">السعر (د.ل)</label><input name="price" className="input" dir="ltr" inputMode="decimal" required defaultValue={edit?.price} /></div>
            <div><label className="label">قبل الخصم</label><input name="oldPrice" className="input" dir="ltr" inputMode="decimal" defaultValue={edit?.oldPrice ?? ""} placeholder="اختياري" /></div>
          </div>
          <div><label className="label">المقاسات / الألوان</label><input name="options" className="input" defaultValue={edit?.options ?? ""} placeholder="S, M, L · أحمر، أسود" /></div>
          <div><label className="label">وصف قصير</label><input name="description" className="input" defaultValue={edit?.description ?? ""} placeholder="قماش ساتان، صناعة تركية" /></div>
          <div><label className="label">رابط صورة</label><input name="imageUrl" className="input" dir="ltr" defaultValue={edit?.imageUrl ?? ""} placeholder="https://…" /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="inStock" defaultChecked={edit?.inStock ?? true} /> متوفر حالياً</label>
          <div className="flex gap-2"><button className="btn-primary flex-1">{edit ? "حفظ التعديل" : "إضافة المنتج"}</button>{edit && <a href="/dashboard/products" className="btn-ghost">إلغاء</a>}</div>
        </form>
      </div>

      <section id="delivery" className="card mt-6 scroll-mt-20">
        <div className="mb-1 font-bold"><Icon name="truck" /> أسعار التوصيل حسب المدينة</div>
        <p className="faint mb-4 text-sm">عندما يسأل الزبون «بكم التوصيل لبنغازي؟» يرد الذكاء الاصطناعي بالسعر الصحيح، ويُضاف سعر التوصيل تلقائياً للطلب.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            {zones.length === 0 ? <p className="muted text-sm">لم تضف مدناً بعد.</p> : (
              <ul className="divide-y text-sm" style={{ borderColor: "var(--border)" }}>
                {zones.map((z) => (
                  <li key={z.id} className="flex items-center justify-between gap-2 py-2" style={{ borderColor: "var(--border)" }}>
                    <span className="font-semibold"><Icon name="pin" /> {z.city}</span>
                    <span className="flex items-center gap-3"><b>{fmtPrice(z.price)}</b>{z.days && <span className="faint text-xs">{z.days}</span>}
                      <form action={deleteZone}><input type="hidden" name="id" value={z.id} /><button className="text-xs text-red-600 hover:underline">حذف</button></form></span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <form action={saveZone} className="grid grid-cols-3 items-end gap-2">
            <div><label className="label">المدينة</label><input name="city" className="input" list="cities" required placeholder="طرابلس" /></div>
            <div><label className="label">السعر (د.ل)</label><input name="price" className="input" dir="ltr" inputMode="decimal" required placeholder="10" /></div>
            <div><label className="label">المدة</label><input name="days" className="input" placeholder="1-2 يوم" /></div>
            <button className="btn-primary col-span-3">حفظ المدينة</button>
            <datalist id="cities">{LIBYAN_CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </form>
        </div>
      </section>
    </div>
  );
}
