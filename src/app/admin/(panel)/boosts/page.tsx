import { Icon } from "@/components/Icon";
import Link from "next/link";
import { Badge, PageHeader, PlatformIcon, Stat, fmtDate } from "@/components/ui";
import { BOOST_STATUS, daysLabel } from "@/lib/boost";
import { db } from "@/lib/db";
import { startOfMonth } from "@/lib/usage";
import { formatLyd } from "@/lib/plans";
import { completeBoost, rejectBoost, saveBoostNote, saveBoostResults, startBoost } from "../../boost-actions";

const TABS = [["paid", "بانتظار التنفيذ"], ["running", "تعمل الآن"], ["awaiting_payment", "بانتظار الدفع"], ["done", "منتهية/مرفوضة"], ["all", "الكل"]] as const;

export default async function Boosts({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t = "paid" } = await searchParams;
  const where =
    t === "done" ? { status: { in: ["completed", "rejected", "canceled"] } } :
    t === "all" ? {} : { status: t };
  const [orders, toRun, running, month, packages] = await Promise.all([
    db.boostOrder.findMany({ where, orderBy: { createdAt: t === "paid" ? "asc" : "desc" }, take: 200, include: { user: true } }),
    db.boostOrder.count({ where: { status: "paid" } }),
    db.boostOrder.count({ where: { status: "running" } }),
    db.payment.aggregate({ where: { kind: "boost", status: "paid", paidAt: { gte: startOfMonth() } }, _sum: { amount: true }, _count: true }),
    db.boostPackage.count({ where: { active: true } }),
  ]);
  const now = new Date();

  return (
    <div>
      <PageHeader title="تمويل المنشورات" desc="طلبات العملاء: نفّذ الإعلان من مدير إعلانات Meta ثم حدّث الحالة هنا"
        action={<Link href="/admin/boosts/packages" className="btn-ghost"><Icon name="money" /> الباقات والأسعار ({packages})</Link>} />
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="بانتظار التنفيذ" value={toRun} hint="مدفوعة ولم تبدأ" />
        <Stat label="تعمل الآن" value={running} />
        <Stat label="إيرادات التمويل هذا الشهر" value={formatLyd(month._sum.amount ?? 0)} hint={`${month._count} عملية`} />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([v, l]) => (
          <Link key={v} href={`/admin/boosts?t=${v}`} className={`chip ${t === v ? "chip-on" : ""}`}>{l}</Link>
        ))}
      </div>

      {orders.length === 0 ? <div className="card muted text-sm">لا توجد طلبات</div> : (
        <div className="space-y-3">
          {orders.map((o) => {
            const st = BOOST_STATUS[o.status];
            const overdue = o.status === "running" && o.endsAt && o.endsAt < now;
            return (
              <div key={o.id} id={o.id} className="card scroll-mt-24">
                <div className="flex flex-wrap items-start gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {o.postImage ? <img src={o.postImage} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" /> : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: "var(--surface-2)" }}><Icon name="post" /></div>}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={st?.tone}>{st?.label}</Badge>
                      {overdue && <Badge tone="red">انتهت المدة</Badge>}
                      <span className="faint text-xs">{fmtDate(o.createdAt)} · #{o.id.slice(-8).toUpperCase()}</span>
                    </div>
                    <div className="mt-1 text-sm">
                      <Link href={`/admin/clients/${o.userId}`} className="font-bold hover:underline">{o.user.name}</Link>
                      {o.user.phone && <span className="faint" dir="ltr"> · {o.user.phone}</span>}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-sm"><PlatformIcon platform={o.platform} />{o.pageName}</div>
                    <p className="muted mt-1 line-clamp-2 text-sm">{o.postText || "بدون نص"}</p>
                    {o.postPermalink && <a href={o.postPermalink} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand-600 hover:underline">فتح المنشور <Icon name="external" /></a>}
                  </div>
                  <div className="text-start sm:text-end">
                    <div className="text-lg font-bold">{formatLyd(o.amount)}</div>
                    <div className="faint text-xs">{o.packageName} · {daysLabel(o.days)}</div>
                    {o.startedAt && <div className="faint mt-1 text-xs">من {fmtDate(o.startedAt)}{o.endsAt && <><br />إلى {fmtDate(o.endsAt)}</>}</div>}
                  </div>
                </div>
                {o.notes && <div className="mt-3 whitespace-pre-line rounded-xl p-3 text-sm" style={{ background: "var(--surface-2)" }}><b>الجمهور المطلوب:</b> {o.notes}</div>}

                {!["completed", "rejected", "canceled"].includes(o.status) && (
                  <form action={saveBoostNote} className="mt-3 flex flex-wrap items-end gap-2 border-t pt-3" style={{ borderColor: "var(--border)" }}>
                    <input type="hidden" name="id" value={o.id} />
                    <div className="min-w-[14rem] flex-1"><label className="label">ملاحظة للعميل</label><input name="adminNote" className="input" defaultValue={o.adminNote ?? ""} placeholder="مثال: الإعلان يعمل في طرابلس، 18-45 سنة" /></div>
                    <button formAction={saveBoostNote} className="btn-ghost">حفظ الملاحظة</button>
                    {o.status === "paid" && <button formAction={startBoost} className="btn-primary"><Icon name="rocket" /> بدأ الإعلان</button>}
                    {o.status === "running" && <button formAction={completeBoost} className="btn-primary"><Icon name="check" /> انتهى</button>}
                    {(o.status === "paid" || o.status === "awaiting_payment") && <button formAction={rejectBoost} className="btn-ghost text-red-600">رفض</button>}
                  </form>
                )}
                {(o.status === "running" || o.status === "completed") && (
                  <form action={saveBoostResults} className="mt-3 border-t pt-3" style={{ borderColor: "var(--border)" }}>
                    <input type="hidden" name="id" value={o.id} />
                    <div className="mb-2 text-sm font-bold"><Icon name="chart" /> تقرير النتائج للعميل <span className="faint text-xs font-normal">(من مدير الإعلانات)</span></div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {([["resultReach", "الوصول", o.resultReach], ["resultImpressions", "مرات الظهور", o.resultImpressions], ["resultEngagements", "التفاعل", o.resultEngagements], ["resultMessages", "الرسائل", o.resultMessages], ["resultClicks", "النقرات", o.resultClicks]] as const).map(([k, l, v]) => (
                        <div key={k}><label className="label text-xs">{l}</label><input name={k} className="input" dir="ltr" inputMode="numeric" defaultValue={v ?? ""} /></div>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div className="min-w-[14rem] flex-1"><label className="label text-xs">رأي الفريق / نصيحة</label><input name="resultNote" className="input" defaultValue={o.resultNote ?? ""} placeholder="مثال: أفضل تفاعل من طرابلس، ننصح بتمويل فيديو المرة القادمة" /></div>
                      <button className="btn-primary">حفظ التقرير</button>
                    </div>
                  </form>
                )}
                {o.status !== "awaiting_payment" && o.adminNote && ["completed", "rejected"].includes(o.status) && <p className="faint mt-2 text-xs">ملاحظة: {o.adminNote}</p>}
              </div>
            );
          })}
        </div>
      )}
      <p className="faint mt-4 text-xs"><Icon name="tip" /> لتمويل منشور صفحة العميل من حسابك الإعلاني، يجب أن يمنح العميل نشاطك التجاري صلاحية «معلن» على صفحته (أو تتواصل معه ليضيفك). عند رفض طلب مدفوع، أعد المبلغ للعميل يدوياً.</p>
    </div>
  );
}
