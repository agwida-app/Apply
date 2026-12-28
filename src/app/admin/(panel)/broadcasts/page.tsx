import { Icon } from "@/components/Icon";
import { Alert, Badge, PageHeader, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { AUDIENCES, Audience, audienceWhere, processScheduledBroadcasts } from "@/lib/broadcast";
import { PLANS, PlanId } from "@/lib/plans";
import { cancelBroadcast, createBroadcast } from "../../growth-actions";

export const dynamic = "force-dynamic";

export default async function Broadcasts({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const q = await searchParams;
  await processScheduledBroadcasts().catch(() => 0);
  const [history, coupons, clients, counts] = await Promise.all([
    db.broadcast.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
    db.coupon.findMany({ where: { active: true }, select: { code: true, percent: true } }),
    db.user.findMany({ where: { isDemo: false }, orderBy: { name: "asc" }, select: { id: true, name: true }, take: 500 }),
    Promise.all((Object.keys(AUDIENCES) as Audience["type"][]).filter((t) => !["plan", "user"].includes(t)).map(async (t) => [t, await db.user.count({ where: await audienceWhere({ type: t }) })] as const)),
  ]);
  const stats = await Promise.all(history.filter((b) => b.status === "sent").map(async (b) => {
    const [opened, clicked, ids] = await Promise.all([
      db.notification.count({ where: { broadcastId: b.id, read: true } }),
      db.notification.count({ where: { broadcastId: b.id, clickedAt: { not: null } } }),
      db.notification.findMany({ where: { broadcastId: b.id }, select: { userId: true } }),
    ]);
    const bought = ids.length ? await db.payment.count({ where: { userId: { in: ids.map((i) => i.userId) }, status: "paid", kind: "subscription", paidAt: { gte: b.sentAt! }, ...(b.couponCode ? { couponCode: b.couponCode } : {}) } }) : 0;
    return [b.id, { opened, clicked, bought }] as const;
  }));
  const st = new Map(stats);
  const count = new Map(counts);
  return (
    <div>
      <PageHeader icon="send" title="العروض والإشعارات" desc="رسالة لكل عملائك أو لفئة منهم: داخل التطبيق، وعلى واتساب، وعلى شاشة الهاتف" />
      {q.sent && <div className="mb-4"><Alert tone="green"><Icon name="check" /> تم الإرسال (أو الجدولة)</Alert></div>}
      {q.error && <div className="mb-4"><Alert tone="red">{q.error}</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-5">
        <form action={createBroadcast} className="card min-w-0 space-y-4 lg:col-span-3">
          <div>
            <div className="label">إلى من؟</div>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(AUDIENCES) as Audience["type"][]).map((t, i) => (
                <label key={t} className="chip cursor-pointer has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-700 dark:has-[:checked]:bg-brand-900/40 dark:has-[:checked]:text-brand-200">
                  <input type="radio" name="audience" value={t} defaultChecked={i === 0} className="sr-only" />{AUDIENCES[t]}{count.has(t) && <span className="faint ms-1 text-xs">({count.get(t)})</span>}
                </label>
              ))}
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <select name="plan" className="input" defaultValue=""><option value="">الباقة (عند اختيار «باقة معيّنة»)</option>{(Object.keys(PLANS) as PlanId[]).map((p) => <option key={p} value={p}>{PLANS[p].name}</option>)}</select>
              <select name="userId" className="input" defaultValue=""><option value="">العميل (عند اختيار «عميل محدد»)</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </div>
          </div>
          <div>
            <div className="label">القنوات</div>
            <div className="flex flex-wrap gap-4 text-sm">
              {([["inapp", <><Icon name="bell" /> داخل التطبيق</>], ["whatsapp", <><Icon name="whatsapp" /> واتساب</>], ["push", <><Icon name="mobile" /> إشعار الهاتف</>]] as [string, React.ReactNode][]).map(([c, l]) => <label key={c} className="flex items-center gap-1.5"><input type="checkbox" name={`c_${c}`} defaultChecked={c !== "whatsapp"} className="accent-brand-600" />{l}</label>)}
            </div>
            <p className="faint mt-1 text-xs">واتساب يُرسل من رقم الشركة (إعدادات «تنبيهات واتساب») لمن أدخل رقم هاتفه.</p>
          </div>
          <div><label className="label">العنوان</label><input name="title" className="input" placeholder="عرض نهاية السنة" required /></div>
          <div><label className="label">الرسالة</label><textarea name="body" className="input h-24" placeholder="اشترك الآن بخصم 25% — العرض لمدة 48 ساعة فقط!" required /></div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div><label className="label">كوبون (اختياري)</label><select name="couponCode" className="input" defaultValue=""><option value="">بدون</option>{coupons.map((c) => <option key={c.code} value={c.code}>{c.code} — خصم {c.percent}%</option>)}</select></div>
            <div><label className="label">مدة العرض (ساعات)</label><input name="hours" type="number" min="1" className="input" dir="ltr" placeholder="بلا عدّاد" /></div>
            <div><label className="label">نص الزر</label><input name="buttonText" className="input" placeholder="اشترك بالخصم" /></div>
            <div><label className="label">رابط الزر (اختياري)</label><input name="buttonHref" className="input" dir="ltr" placeholder="/dashboard/billing" /></div>
          </div>
          <details className="text-sm"><summary className="cursor-pointer font-semibold"><Icon name="clock" /> جدولة لوقت لاحق</summary>
            <div className="mt-2 flex flex-wrap items-center gap-2"><input type="hidden" name="schedule" value="1" /><input name="scheduledAt" type="datetime-local" className="input !w-auto" /><span className="faint text-xs">اتركه فارغاً للإرسال الآن</span></div>
          </details>
          <button className="btn-primary w-full">إرسال</button>
        </form>
        <div className="min-w-0 space-y-2 lg:col-span-2">
          <div className="font-bold">السابقة</div>
          {history.length === 0 && <div className="card muted text-center text-sm">لم ترسل شيئاً بعد.</div>}
          {history.map((b) => {
            const s = st.get(b.id);
            const ch: string[] = JSON.parse(b.channels);
            return (
              <div key={b.id} className="card p-4">
                <div className="flex items-center justify-between gap-2"><b className="truncate">{b.title}</b>{b.status === "sent" ? <Badge tone="green">أُرسل</Badge> : <Badge tone="amber">مجدول</Badge>}</div>
                <div className="faint mt-1 text-xs">{AUDIENCES[(JSON.parse(b.audience) as Audience).type]} · {ch.map((c) => ({ inapp: "داخل التطبيق", whatsapp: "واتساب", push: "إشعار الهاتف" })[c]).join(" + ")} · {fmtDate(b.sentAt ?? b.scheduledAt ?? b.createdAt)}{b.couponCode ? ` · ${b.couponCode}` : ""}</div>
                {s && <div className="mt-2 grid grid-cols-4 gap-1 text-center text-xs">{[["وصل", b.recipients], ["قرأ", s.opened], ["ضغط", s.clicked], ["اشترى", s.bought]].map(([k, v]) => <div key={k as string} className="rounded-lg py-1" style={{ background: "var(--surface-2)" }}><b className="block text-sm">{v}</b>{k}</div>)}</div>}
                {b.status === "scheduled" && <form action={cancelBroadcast} className="mt-2"><input type="hidden" name="id" value={b.id} /><button className="chip text-xs text-red-600">إلغاء</button></form>}
              </div>
            );
          })}
          <p className="faint text-xs">«قرأ» = أغلق الإشعار أو فتح التنبيهات · «اشترى» = دفع اشتراكاً بعد الإرسال{" "}(بالكوبون إن وُجد).</p>
        </div>
      </div>
    </div>
  );
}
