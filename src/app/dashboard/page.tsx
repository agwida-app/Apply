import { repliesUsed } from "@/lib/usage";
import Link from "next/link";
import { Alert, Badge, DailyBars, LOG_STATUS, PageHeader, Stat, TextLink, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { startOfMonth } from "@/lib/engine";
import { hasActiveSubscription, limitsFor } from "@/lib/plans";
import { requireUser } from "@/lib/session";
import { bucketByDay, lastNDays } from "@/lib/stats";
import { InstallApp } from "@/components/Pwa";
import { PushToggle } from "@/components/PushToggle";
import { Countdown } from "@/components/OfferBanner";
import { dismissNotification } from "./store-actions";
import { dailyStats } from "@/lib/summary";
import { fmtPrice } from "@/lib/store";

export default async function Overview() {
  const user = await requireUser();
  const days = lastNDays(14);
  const [pages, rules, monthReplies, recent, chartRows, failed, today, openHandoffs] = await Promise.all([
    db.page.findMany({ where: { userId: user.id } }),
    db.rule.count({ where: { userId: user.id, enabled: true } }),
    repliesUsed(user.id),
    db.replyLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 6, include: { rule: true } }),
    db.replyLog.findMany({ where: { userId: user.id, status: { in: ["done", "partial"] }, createdAt: { gte: days[0] } }, select: { createdAt: true } }),
    db.replyLog.count({ where: { userId: user.id, status: "failed", createdAt: { gte: days[0] } } }),
    dailyStats(user.id),
    db.handoff.count({ where: { userId: user.id, status: "open", pausedUntil: { gt: new Date() } } }),
  ]);
  const limits = limitsFor(user);
  const active = hasActiveSubscription(user);
  const broken = pages.filter((p) => p.health === "error");
  const total14 = chartRows.length;
  const successRate = total14 + failed ? Math.round((total14 / (total14 + failed)) * 100) : null;

  // خطوات البدء للعميل الجديد
  const steps = [
    { done: active, label: "فعّل اشتراكك", href: "/dashboard/billing" },
    { done: pages.length > 0, label: "اربط صفحة فيسبوك أو حساب إنستغرام", href: "/dashboard/accounts" },
    { done: !!user.niche || !!user.businessInfo?.trim(), label: "اختر قالباً جاهزاً لنشاطك", href: "/dashboard/templates" },
    { done: rules > 0, label: "اختر منشوراً واكتب الرد والرسالة", href: "/dashboard/rules/new" },
  ];
  const onboarding = steps.some((s) => !s.done);
  const offer = await db.notification.findFirst({ where: { userId: user.id, kind: "broadcast", read: false, OR: [{ expiresAt: null, createdAt: { gte: new Date(Date.now() - 14 * 86400e3) } }, { expiresAt: { gt: new Date() } }] }, orderBy: { createdAt: "desc" } });

  return (
    <div>
      <PageHeader title={`أهلاً ${user.name.split(" ")[0]} 👋`} desc="نظرة سريعة على نشاط الردود التلقائية"
        action={<Link href="/dashboard/rules/new" className="btn-primary">+ إضافة منشور</Link>} />

      {!active && <Alert tone="red">اشتراكك غير نشط — الردود التلقائية متوقفة حالياً. <TextLink href="/dashboard/billing">فعّل الاشتراك</TextLink></Alert>}
      {broken.map((p) => <Alert key={p.id} tone="red">⚠️ مشكلة في ربط «{p.name}»: {p.lastError} <TextLink href="/dashboard/accounts">إصلاح</TextLink></Alert>)}
      {user.subscriptionStatus === "trialing" && user.subscriptionEndsAt && (
        <Alert tone="blue">أنت في الفترة التجريبية حتى {fmtDate(user.subscriptionEndsAt)}. <TextLink href="/dashboard/billing">اختر باقة</TextLink></Alert>
      )}

      {offer && (
        <div className="mb-4 overflow-hidden rounded-2xl bg-gradient-to-l from-brand-700 to-brand-500 p-4 text-white shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <b className="text-lg">{offer.title}</b>
            <form action={dismissNotification}><input type="hidden" name="id" value={offer.id} /><button className="opacity-70 hover:opacity-100" aria-label="إغلاق">✕</button></form>
          </div>
          {offer.body && <p className="mt-1 whitespace-pre-line text-sm opacity-90">{offer.body}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {offer.couponCode && <span className="rounded-lg border border-white/40 px-2 py-1 font-bold tracking-widest" dir="ltr">{offer.couponCode}</span>}
            {offer.href && <a href={`/go/${offer.id}`} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-brand-700">{offer.buttonText || "عرض التفاصيل"}</a>}
          </div>
          {offer.expiresAt && <div className="mt-2 text-xs opacity-80">⏳ ينتهي خلال <Countdown until={offer.expiresAt.toISOString()} /></div>}
        </div>
      )}
      <InstallApp />
      <PushToggle compact />
      {openHandoffs > 0 && <Alert tone="amber">🙋 {openHandoffs} زبون ينتظر ردك شخصياً. <TextLink href="/dashboard/alerts">افتح التنبيهات</TextLink></Alert>}

      <div className="card mb-6 bg-gradient-to-l from-brand-50 to-transparent dark:from-brand-950/40">
        <div className="mb-3 flex items-center justify-between font-bold">📊 ملخص اليوم <span className="faint text-xs font-normal">يصلك كل مساء الساعة 9</span></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["💬", "ردود", today.replies, "/dashboard/activity"],
            ["🛒", "طلبات جديدة", today.orders, "/dashboard/orders"],
            ["💰", "قيمة الطلبات", today.ordersValue ? fmtPrice(today.ordersValue) : "—", "/dashboard/orders"],
            ["🛡", "تعليقات مخفية", today.hidden, "/dashboard/protection"],
            ["🔁", "متابعات", today.followUps, "/dashboard/automation"],
            ["🙋", "تحويل لك", today.handoffs, "/dashboard/alerts"],
          ].map(([icon, label, v, href]) => (
            <Link key={label as string} href={href as string} className="rounded-xl p-3 transition hover:shadow-soft" style={{ background: "var(--surface)" }}>
              <div className="muted text-xs">{icon} {label}</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{typeof v === "number" ? v.toLocaleString("ar") : v}</div>
            </Link>
          ))}
        </div>
        {today.topPost && <p className="mt-3 text-sm">🔥 أكثر منشور تفاعلاً اليوم: <b>«{today.topPost.title}»</b> ({today.topPost.count} تعليق)</p>}
      </div>

      {onboarding && (
        <div className="card mb-6">
          <div className="mb-3 font-bold">ابدأ في 4 خطوات</div>
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={s.label} className="flex items-center gap-3">
                <span className={`grid h-7 w-7 place-items-center rounded-full text-sm font-medium ${s.done ? "bg-emerald-500 text-white" : "bg-[var(--surface-2)]"}`}>{s.done ? "✓" : i + 1}</span>
                {s.done ? <span className="muted line-through">{s.label}</span> : <TextLink href={s.href}>{s.label}</TextLink>}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="ردود هذا الشهر" value={monthReplies.toLocaleString("ar")} hint={`من أصل ${limits.repliesPerMonth.toLocaleString("ar")}`} />
        <Stat label="منشورات نشطة" value={rules} hint={`الحد: ${limits.rules}`} />
        <Stat label="حسابات مربوطة" value={pages.length} hint={`الحد: ${limits.pages}`} />
        <Stat label="نسبة النجاح (14 يوم)" value={successRate === null ? "—" : `${successRate}%`} hint={failed ? `${failed} محاولة فاشلة` : undefined} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <div className="card lg:col-span-3">
          <div className="mb-4 font-bold">الردود خلال آخر 14 يوماً</div>
          <DailyBars data={bucketByDay(chartRows, days)} />
        </div>
        <div className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between font-bold">آخر التعليقات <TextLink href="/dashboard/activity">الكل</TextLink></div>
          {recent.length === 0 ? <p className="muted text-sm">لا توجد تعليقات بعد.</p> : (
            <ul className="space-y-3">
              {recent.map((l) => (
                <li key={l.id} className="flex items-start justify-between gap-2 text-sm">
                  <div className="min-w-0">
                    <b>{l.commenterName ?? "زائر"}</b>: <span className="muted">{l.commentText?.slice(0, 50)}</span>
                    <div className="faint text-xs">{fmtDate(l.createdAt)}</div>
                  </div>
                  <Badge tone={LOG_STATUS[l.status]?.tone}>{LOG_STATUS[l.status]?.label}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
