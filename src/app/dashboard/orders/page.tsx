import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import { Alert, Badge, Empty, PageHeader, Stat, Tabs, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { fmtPrice, ORDER_SOURCE, ORDER_STATUS } from "@/lib/store";
import { startOfLibyaDay } from "@/lib/summary";
import { addManualOrder, setOrderStatus, updateOrder } from "../store-actions";

const NEXT: Record<string, { to: string; label: string }[]> = {
  new: [{ to: "confirmed", label: "تأكيد" }, { to: "canceled", label: "إلغاء" }],
  confirmed: [{ to: "shipped", label: "خرج للتوصيل" }, { to: "canceled", label: "إلغاء" }],
  shipped: [{ to: "delivered", label: "تم التسليم" }, { to: "canceled", label: "إلغاء" }],
  delivered: [], canceled: [{ to: "new", label: "إرجاع للجديدة" }],
};

export default async function Orders({ searchParams }: { searchParams: Promise<{ t?: string; added?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();  await requireFeature("orders");
  const tab = q.t && (ORDER_STATUS[q.t] || q.t === "all") ? q.t : "open";
  const where = tab === "all" ? {} : tab === "open" ? { status: { in: ["new", "confirmed", "shipped"] } } : { status: tab };
  const [orders, counts, today, value] = await Promise.all([
    db.order.findMany({ where: { userId: user.id, ...where }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.order.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } }),
    db.order.count({ where: { userId: user.id, createdAt: { gte: startOfLibyaDay() } } }),
    db.order.aggregate({ where: { userId: user.id, status: "delivered", createdAt: { gte: new Date(Date.now() - 30 * 86400e3) } }, _sum: { total: true }, _count: { _all: true } }),
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count._all ?? 0;

  return (
    <div>
      <PageHeader icon="cart" title="الطلبات" desc="الطلبات التي التقطها التطبيق من رسائل الزبائن في ماسنجر وإنستغرام وواتساب، جاهزة للتأكيد والتوصيل" />
      {q.added && <Alert tone="green"><Icon name="check" /> تمت إضافة الطلب.</Alert>}
      {!user.orderCapture && <Alert>صيد الطلبات متوقف. فعّله من <a className="font-bold underline" href="/dashboard/automation">الأتمتة</a>.</Alert>}

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="طلبات اليوم" value={today} />
        <Stat label="بانتظار التأكيد" value={c("new")} />
        <Stat label="في الطريق" value={c("confirmed") + c("shipped")} />
        <Stat label="مُسلَّمة (30 يوم)" value={value._count._all} hint={value._sum.total ? fmtPrice(value._sum.total) : undefined} />
      </div>

      <Tabs active={tab} items={[
        { id: "open", href: "/dashboard/orders", label: `المفتوحة (${c("new") + c("confirmed") + c("shipped")})` },
        { id: "new", href: "/dashboard/orders?t=new", label: `جديدة (${c("new")})` },
        { id: "delivered", href: "/dashboard/orders?t=delivered", label: "تم التسليم" },
        { id: "canceled", href: "/dashboard/orders?t=canceled", label: "ملغاة" },
        { id: "all", href: "/dashboard/orders?t=all", label: "الكل" },
      ]} />

      {orders.length === 0 ? (
        <Empty title="لا توجد طلبات هنا بعد" desc="عندما يرسل زبون رقم هاتفه ومدينته في الخاص (مثلاً: «نبي نطلب، رقمي 0912345678، طرابلس») يُسجَّل الطلب هنا تلقائياً ويصلك تنبيه." />
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const st = ORDER_STATUS[o.status];
            return (
              <div key={o.id} id={`o${o.id}`} className="card scroll-mt-20">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">#{o.number}</span>
                      <Badge tone={st?.tone}>{st?.label}</Badge>
                      <Badge>{ORDER_SOURCE[o.source] ?? o.source}</Badge>
                      <span className="faint text-xs">{fmtDate(o.createdAt)}</span>
                    </div>
                    <div className="mt-2 text-lg font-bold">{o.contactName ?? "زبون"}</div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      {o.phone && <a href={`tel:${o.phone}`} dir="ltr" className="font-semibold text-brand-600"><Icon name="phone" /> {o.phone}</a>}
                      {o.phone && <a href={`https://wa.me/${o.phone.replace(/^0/, "218")}`} target="_blank" rel="noreferrer" className="font-semibold text-emerald-600">واتساب <Icon name="external" /></a>}
                      {o.city && <span><Icon name="pin" /> {o.city}{o.address ? ` · ${o.address}` : ""}</span>}
                    </div>
                    {o.items && <div className="mt-2 rounded-xl p-2.5 text-sm" style={{ background: "var(--surface-2)" }}><Icon name="bag" /> {o.items}</div>}
                  </div>
                  <div className="text-start sm:text-end">
                    {o.total != null && <div className="text-xl font-bold">{fmtPrice(o.total)}</div>}
                    {o.deliveryFee != null && <div className="faint text-xs">+ توصيل {fmtPrice(o.deliveryFee)}</div>}
                    <div className="mt-2 flex flex-wrap gap-2 sm:justify-end">
                      {NEXT[o.status]?.map((n) => (
                        <form key={n.to} action={setOrderStatus}>
                          <input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value={n.to} />
                          <button className={n.to === "canceled" ? "btn-ghost text-red-600" : "btn-primary"}>{n.label}</button>
                        </form>
                      ))}
                    </div>
                  </div>
                </div>
                {o.rawText && <p className="faint mt-2 text-xs">رسالة الزبون: «{o.rawText.slice(0, 200)}»</p>}
                <details className="mt-2">
                  <summary className="faint cursor-pointer text-xs hover:underline">تعديل بيانات الطلب</summary>
                  <form action={updateOrder} className="mt-2 grid gap-2 sm:grid-cols-3">
                    <input type="hidden" name="id" value={o.id} />
                    <input name="contactName" className="input" placeholder="الاسم" defaultValue={o.contactName ?? ""} />
                    <input name="phone" className="input" dir="ltr" placeholder="الهاتف" defaultValue={o.phone ?? ""} />
                    <input name="city" className="input" placeholder="المدينة" defaultValue={o.city ?? ""} />
                    <input name="address" className="input sm:col-span-2" placeholder="العنوان" defaultValue={o.address ?? ""} />
                    <input name="total" className="input" dir="ltr" placeholder="المبلغ د.ل" defaultValue={o.total ?? ""} />
                    <input name="items" className="input sm:col-span-2" placeholder="المنتجات" defaultValue={o.items ?? ""} />
                    <input name="notes" className="input" placeholder="ملاحظات" defaultValue={o.notes ?? ""} />
                    <button className="btn-ghost sm:col-span-3">حفظ</button>
                  </form>
                </details>
              </div>
            );
          })}
        </div>
      )}

      <details className="card mt-6">
        <summary className="cursor-pointer font-bold">+ إضافة طلب يدوياً <span className="faint text-xs font-normal">(طلب جاك بالهاتف مثلاً)</span></summary>
        <form action={addManualOrder} className="mt-3 grid gap-2 sm:grid-cols-3">
          <input name="contactName" className="input" placeholder="اسم الزبون" required />
          <input name="phone" className="input" dir="ltr" placeholder="09XXXXXXXX" />
          <input name="city" className="input" placeholder="المدينة" />
          <input name="address" className="input sm:col-span-2" placeholder="العنوان" />
          <input name="total" className="input" dir="ltr" placeholder="المبلغ د.ل" />
          <input name="items" className="input sm:col-span-3" placeholder="المنتجات والمقاسات" />
          <button className="btn-primary sm:col-span-3">إضافة الطلب</button>
        </form>
      </details>
    </div>
  );
}
