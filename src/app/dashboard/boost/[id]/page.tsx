import { Icon, type IconName } from "@/components/Icon";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BoostPay } from "@/components/BoostPay";
import { Alert, Badge, PageHeader, PlatformIcon, fmtDate } from "@/components/ui";
import { BOOST_STATUS, daysLabel } from "@/lib/boost";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { enabledMethods, METHOD_INFO, plutuDemo } from "@/lib/plutu";
import { requireUser } from "@/lib/session";
import { cancelBoostOrder } from "../../boost-actions";

const STEPS = ["awaiting_payment", "paid", "running", "completed"];

export default async function BoostOrderPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; requested?: string; exists?: string; pay?: string }>;
}) {
  const [{ id }, q] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const order = await db.boostOrder.findFirst({ where: { id, userId: user.id }, include: { payments: { orderBy: { createdAt: "desc" } } } });
  if (!order) notFound();
  const st = BOOST_STATUS[order.status];
  const step = STEPS.indexOf(order.status);
  const manualPending = order.payments.some((p) => p.provider === "manual" && p.status === "pending");
  const hasResults = [order.resultReach, order.resultImpressions, order.resultEngagements, order.resultMessages, order.resultClicks].some((v) => v != null);
  const methods = enabledMethods().map((m) => ({ id: m, label: METHOD_INFO[m].label, desc: METHOD_INFO[m].desc }));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="طلب تمويل" desc={`رقم الطلب ${order.id.slice(-8).toUpperCase()}`} action={<Link href="/dashboard/boost" className="btn-ghost">كل الطلبات</Link>} />
      <div className="mb-4 space-y-2">
        {q.exists && <Alert tone="blue">هذا المنشور عليه طلب تمويل مفتوح بالفعل.</Alert>}
        {q.paid && <Alert tone="green"><Icon name="checkCircle" /> تم الدفع. فريقنا يجهّز الإعلان الآن.</Alert>}
        {q.requested && <Alert tone="amber">استلمنا إشعار التحويل، وسنؤكده بعد التحقق من وصول المبلغ.</Alert>}
        {q.pay && q.pay !== "canceled" && <Alert tone="red">لم يكتمل الدفع. يمكنك المحاولة مرة أخرى.</Alert>}
      </div>

      <div className="card mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone={st?.tone}>{st?.label}</Badge>
          <span className="faint text-xs">{fmtDate(order.createdAt)}</span>
        </div>
        <p className="muted mt-2 text-sm">{st?.desc}</p>
        {step >= 0 && (
          <div className="mt-4 grid grid-cols-4 gap-1 text-center text-xs">
            {["الدفع", "التجهيز", "يعمل", "انتهى"].map((l, i) => (
              <div key={l}>
                <div className={`h-1.5 rounded-full ${i <= step ? "bg-brand-500" : ""}`} style={i <= step ? undefined : { background: "var(--surface-2)" }} />
                <div className={`mt-1 ${i <= step ? "font-bold" : "faint"}`}>{l}</div>
              </div>
            ))}
          </div>
        )}
        {order.startedAt && <p className="mt-3 text-sm"><Icon name="rocket" /> بدأ: {fmtDate(order.startedAt)}{order.endsAt && <> · ينتهي: {fmtDate(order.endsAt)}</>}</p>}
        {hasResults && <BoostReport order={order} />}
        {order.adminNote && <div className="mt-3 whitespace-pre-line rounded-xl p-3 text-sm" style={{ background: "var(--surface-2)" }}><b>ملاحظة من الفريق:</b> {order.adminNote}</div>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <div className="mb-3 font-bold">المنشور</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {order.postImage && <img src={order.postImage} alt="" className="mb-3 aspect-video w-full rounded-xl object-cover" />}
          <div className="mb-1 flex items-center gap-2 text-sm font-bold"><PlatformIcon platform={order.platform} />{order.pageName}</div>
          <p className="line-clamp-6 whitespace-pre-line text-sm">{order.postText || "بدون نص"}</p>
          {order.postPermalink && <a href={order.postPermalink} target="_blank" rel="noreferrer" className="faint mt-2 inline-block text-xs hover:underline">فتح المنشور <Icon name="external" /></a>}
          <dl className="mt-4 space-y-1 border-t pt-3 text-sm" style={{ borderColor: "var(--border)" }}>
            <div className="flex justify-between"><dt className="muted">الباقة</dt><dd className="font-bold">{order.packageName}</dd></div>
            <div className="flex justify-between"><dt className="muted">المدة</dt><dd>{daysLabel(order.days)}</dd></div>
            <div className="flex justify-between"><dt className="muted">المبلغ</dt><dd className="font-bold">{formatLyd(order.amount)}</dd></div>
          </dl>
          {order.notes && <p className="faint mt-3 whitespace-pre-line text-xs">الجمهور المطلوب: {order.notes}</p>}
        </div>

        {order.status === "awaiting_payment" && (
          <div className="card md:self-start">
            <div className="mb-3 font-bold">الدفع</div>
            <BoostPay orderId={order.id} amount={order.amount} methods={methods} bankInfo={process.env.BANK_TRANSFER_INFO} demo={plutuDemo()} manualPending={manualPending} walletBalance={user.walletBalance} />
            {!manualPending && (
              <form action={cancelBoostOrder} className="mt-4 text-center">
                <input type="hidden" name="orderId" value={order.id} />
                <button className="faint text-xs hover:underline">إلغاء الطلب</button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const n = (v: number | null) => (v == null ? "—" : v.toLocaleString("ar-LY"));

/** تقرير نتائج الإعلان: يكتبه الفريق من مدير الإعلانات بعد انتهاء التمويل */
function BoostReport({ order }: { order: { id: string; amount: number; resultReach: number | null; resultImpressions: number | null; resultEngagements: number | null; resultMessages: number | null; resultClicks: number | null; resultNote: string | null; postId: string; pageId: string | null } }) {
  const perK = order.resultReach ? (order.amount / order.resultReach) * 1000 : null;
  const perMsg = order.resultMessages ? order.amount / order.resultMessages : null;
  const stats = [
    ["users", "وصل إلى", order.resultReach, "شخص"],
    ["eye", "مرات الظهور", order.resultImpressions, ""],
    ["heart", "تفاعل", order.resultEngagements, "إعجاب وتعليق ومشاركة"],
    ["chat", "رسائل", order.resultMessages, "زبون راسلك"],
    ["link", "نقرات", order.resultClicks, ""],
  ] as const;
  return (
    <div className="mt-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50/60 p-4 dark:border-emerald-700 dark:bg-emerald-950/30">
      <div className="mb-3 flex items-center gap-2 text-lg font-bold"><Icon name="chart" /> تقرير نتائج الإعلان</div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {stats.filter(([, , v]) => v != null).map(([icon, label, v, hint]) => (
          <div key={label} className="rounded-xl p-3" style={{ background: "var(--surface)" }}>
            <div className="muted flex items-center gap-1.5 text-xs"><Icon name={icon as IconName} /> {label}</div>
            <div className="text-2xl font-bold tabular-nums">{n(v)}</div>
            {hint && <div className="faint text-[11px]">{hint}</div>}
          </div>
        ))}
      </div>
      {(perK || perMsg) && (
        <p className="mt-3 text-sm"><Icon name="tip" /> {perK && <>كل 1,000 شخص كلّفوك <b>{perK.toFixed(2)} د.ل</b></>}{perK && perMsg && " · "}{perMsg && <>كل رسالة زبون كلّفتك <b>{perMsg.toFixed(2)} د.ل</b></>}</p>
      )}
      {order.resultNote && <p className="mt-2 whitespace-pre-line text-sm"><b>رأي الفريق:</b> {order.resultNote}</p>}
      {order.pageId && <Link href={`/dashboard/boost/new?page=${order.pageId}&post=${encodeURIComponent(order.postId)}`} className="btn-primary mt-3 inline-block"><Icon name="megaphone" /> موّل المنشور مرة أخرى</Link>}
    </div>
  );
}
