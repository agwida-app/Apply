import { Icon, type IconName } from "@/components/Icon";
import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Avatar, Badge, DailyBars, PageHeader, TextLink, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { systemChecks } from "@/lib/health";
import { PLANS, PlanId, SUB_STATUS_LABEL, formatLyd } from "@/lib/plans";
import { bucketByDay, lastNDays, sumByDay } from "@/lib/stats";
import { startOfLibyaDay } from "@/lib/summary";

export const dynamic = "force-dynamic";

function Kpi({ icon, label, value, hint, tone, href }: { icon: IconName; label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "up" | "down"; href?: string }) {
  const body = (
    <div className="card h-full p-4 transition hover:shadow-md">
      <div className="muted flex items-center gap-1.5 text-xs"><Icon name={icon} className="text-sm text-brand-600 dark:text-brand-300" /> {label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      {hint && <div className={`mt-0.5 text-xs ${tone === "up" ? "text-emerald-600" : tone === "down" ? "text-red-600" : "faint"}`}>{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Bar({ label, value, max, sub, color = "bg-brand-500" }: { label: string; value: number; max: number; sub: string; color?: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm"><span>{label}</span><b className="tabular-nums">{sub}</b></div>
      <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}><div className={`h-full rounded-full ${color}`} style={{ width: `${max ? Math.max(2, (value / max) * 100) : 0}%` }} /></div>
    </div>
  );
}

export default async function AdminHome() {
  const days = lastNDays(30);
  const today = startOfLibyaDay();
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonthSameDay = new Date(lastMonthStart.getTime() + (now.getTime() - monthStart.getTime()));
  const real = { isDemo: false };
  const paidLyd = { status: "paid", currency: "LYD", provider: { not: "wallet" } };

  const [
    revToday, revMonth, revLastMonthToDate, revBySource, paidRows,
    clients, newToday, new7, signupRows, byStatus, byPlan,
    act, waToday, ordersToday, ordersValue, hiddenToday, handoffsToday, followToday, aiToday, failedToday,
    walletTotal, referrals, pendingManual, boostsToRun, brokenPages, openErrors, expiring, topClients, recentUsers, health, activeUsers,
  ] = await Promise.all([
    db.payment.aggregate({ where: { ...paidLyd, paidAt: { gte: today } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { ...paidLyd, paidAt: { gte: monthStart } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { ...paidLyd, paidAt: { gte: lastMonthStart, lt: lastMonthSameDay } }, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["kind"], where: { ...paidLyd, paidAt: { gte: monthStart } }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.findMany({ where: { ...paidLyd, paidAt: { gte: days[0] } }, select: { paidAt: true, amount: true } }),
    db.user.count({ where: real }),
    db.user.count({ where: { ...real, createdAt: { gte: today } } }),
    db.user.count({ where: { ...real, createdAt: { gte: new Date(Date.now() - 7 * 86400e3) } } }),
    db.user.findMany({ where: { ...real, createdAt: { gte: days[0] } }, select: { createdAt: true } }),
    db.user.groupBy({ by: ["subscriptionStatus"], where: real, _count: { _all: true } }),
    db.user.groupBy({ by: ["plan"], where: { ...real, subscriptionStatus: "active", subscriptionEndsAt: { gt: now } }, _count: { _all: true } }),
    db.replyLog.groupBy({ by: ["status"], where: { createdAt: { gte: today } }, _count: { _all: true } }),
    db.waLog.count({ where: { createdAt: { gte: today }, status: "done" } }),
    db.order.count({ where: { createdAt: { gte: today } } }),
    db.order.aggregate({ where: { createdAt: { gte: today }, status: { not: "canceled" } }, _sum: { total: true } }),
    db.replyLog.count({ where: { createdAt: { gte: today }, status: "hidden" } }),
    db.handoff.count({ where: { createdAt: { gte: today } } }),
    db.followUp.count({ where: { kind: "followup", status: "sent", sentAt: { gte: today } } }),
    db.replyLog.count({ where: { createdAt: { gte: today }, aiUsed: true } }),
    db.replyLog.count({ where: { createdAt: { gte: today }, status: "failed" } }),
    db.user.aggregate({ where: real, _sum: { walletBalance: true } }),
    db.user.count({ where: { ...real, referredById: { not: null } } }),
    db.payment.findMany({ where: { provider: "manual", status: "pending" }, include: { user: true }, orderBy: { createdAt: "asc" }, take: 8 }),
    db.boostOrder.findMany({ where: { status: "paid" }, include: { user: true }, take: 5 }),
    db.page.findMany({ where: { health: "error" }, include: { user: true }, take: 8 }),
    db.systemEvent.findMany({ where: { resolved: false, level: "error" }, orderBy: { createdAt: "desc" }, take: 5, include: { user: true } }),
    db.user.findMany({ where: { ...real, subscriptionStatus: { in: ["active", "trialing"] }, subscriptionEndsAt: { lte: new Date(Date.now() + 3 * 86400e3), gte: now } }, take: 8 }),
    db.replyLog.groupBy({ by: ["userId"], where: { createdAt: { gte: monthStart }, status: { in: ["done", "partial"] } }, _count: { _all: true }, orderBy: { _count: { userId: "desc" } }, take: 5 }),
    db.user.findMany({ where: real, orderBy: { createdAt: "desc" }, take: 6 }),
    systemChecks(),
    db.replyLog.groupBy({ by: ["userId"], where: { createdAt: { gte: new Date(Date.now() - 7 * 86400e3) } } }),
  ]);

  const stat = (s: string) => byStatus.find((x) => x.subscriptionStatus === s)?._count._all ?? 0;
  const actC = (s: string) => act.find((x) => x.status === s)?._count._all ?? 0;
  const paidSubs = byPlan.reduce((a, p) => a + p._count._all, 0);
  const mrr = byPlan.reduce((a, p) => a + (PLANS[p.plan as PlanId]?.priceLyd ?? 0) * p._count._all, 0);
  const month = revMonth._sum.amount ?? 0, lastToDate = revLastMonthToDate._sum.amount ?? 0;
  const growth = lastToDate ? Math.round(((month - lastToDate) / lastToDate) * 100) : null;
  const src = (k: string) => revBySource.find((r) => r.kind === k)?._sum.amount ?? 0;
  const srcMax = Math.max(src("subscription"), src("boost"), src("wallet"));
  const conv = stat("trialing") + paidSubs ? Math.round((paidSubs / (stat("trialing") + paidSubs + stat("canceled") + stat("none"))) * 100) : 0;
  const topUsers = await db.user.findMany({ where: { id: { in: topClients.map((t) => t.userId) } }, select: { id: true, name: true, avatarUrl: true, plan: true } });
  const failing = health.checks.filter((c) => !c.ok && !c.warn);
  const attention = pendingManual.length + boostsToRun.length + brokenPages.length + expiring.length + openErrors.length;

  return (
    <div>
      <PageHeader icon="dashboard" title="غرفة التحكم" desc="كل ما يحدث في One Click: الأموال، العملاء، الردود، وصحة النظام" action={<AutoRefresh seconds={60} />} />

      {failing.length > 0 && (
        <Link href="/admin/system" className="mb-4 block rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <Icon name="settings" /> {failing.length} إعداد ناقص قبل الإطلاق: {failing.map((c) => c.label).join("، ")} ← <b>عرض صحة النظام</b>
        </Link>
      )}

      <h2 className="mb-2 font-bold"><Icon name="money" /> الأموال</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon="calendarDay" label="إيرادات اليوم" value={formatLyd(revToday._sum.amount ?? 0)} href="/admin/payments" />
        <Kpi icon="calendar" label="إيرادات الشهر" value={formatLyd(month)} hint={growth === null ? "أول شهر" : `${growth >= 0 ? "▲" : "▼"} ${Math.abs(growth)}% عن نفس الفترة الشهر الماضي`} tone={growth === null ? undefined : growth >= 0 ? "up" : "down"} />
        <Kpi icon="repeat" label="الدخل الشهري المتكرر" value={formatLyd(mrr)} hint={`${paidSubs} اشتراك مدفوع`} />
        <Kpi icon="wallet" label="أرصدة المحافظ" value={formatLyd(walletTotal._sum.walletBalance ?? 0)} hint="مستحقة للعملاء" href="/admin/wallets" />
        <Kpi icon="hourglass" label="تحويلات بانتظارك" value={pendingManual.length} hint={pendingManual.length ? formatLyd(pendingManual.reduce((a, p) => a + p.amount, 0)) : "لا يوجد"} tone={pendingManual.length ? "down" : undefined} href="/admin/payments" />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="mb-3 font-bold">الإيرادات اليومية (30 يوماً)</div>
          <DailyBars data={sumByDay(paidRows.map((p) => ({ at: p.paidAt, value: p.amount })), days)} label="الإيرادات" color="bg-emerald-500 group-hover:bg-emerald-700" fmt={(n) => formatLyd(n)} />
        </div>
        <div className="card space-y-4">
          <div className="font-bold">مصادر الدخل هذا الشهر</div>
          <Bar label="الاشتراكات" value={src("subscription")} max={srcMax} sub={formatLyd(src("subscription"))} />
          <Bar label="تمويل المنشورات" value={src("boost")} max={srcMax} sub={formatLyd(src("boost"))} color="bg-amber-500" />
          <Bar label="شحن المحافظ" value={src("wallet")} max={srcMax} sub={formatLyd(src("wallet"))} color="bg-emerald-500" />
          <p className="faint text-xs">الدفع من المحفظة لا يُحسب مرتين: يُحسب عند الشحن فقط.</p>
        </div>
      </div>

      <h2 className="mb-2 mt-6 font-bold"><Icon name="users" /> العملاء</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi icon="users" label="إجمالي العملاء" value={clients} hint={`+${newToday} اليوم · +${new7} هذا الأسبوع`} tone={newToday ? "up" : undefined} href="/admin/clients" />
        <Kpi icon="checkCircle" label="مشتركون" value={paidSubs} href="/admin/clients?f=active" />
        <Kpi icon="test" label="في التجربة" value={stat("trialing")} href="/admin/clients?f=trialing" />
        <Kpi icon="trending" label="نسبة التحويل للدفع" value={`${conv}%`} hint="من كل من سجّل" />
        <Kpi icon="gift" label="سجّلوا بالإحالة" value={referrals} hint={`${activeUsers.length} عميل نشط هذا الأسبوع`} />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <div className="mb-3 font-bold">التسجيلات الجديدة (30 يوماً)</div>
          <DailyBars data={bucketByDay(signupRows, days)} label="التسجيلات" color="bg-sky-500 group-hover:bg-sky-700" />
        </div>
        <div className="card space-y-3">
          <div className="font-bold">توزيع الباقات</div>
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const n = byPlan.find((p) => p.plan === id)?._count._all ?? 0;
            return <Bar key={id} label={PLANS[id].name} value={n} max={Math.max(1, ...byPlan.map((p) => p._count._all))} sub={`${n} · ${formatLyd(n * PLANS[id].priceLyd)}`} />;
          })}
          <div className="faint border-t pt-2 text-xs" style={{ borderColor: "var(--border)" }}>تجربة {stat("trialing")} · بانتظار الدفع {stat("pending")} · ملغى {stat("canceled")} · بدون اشتراك {stat("none")}</div>
        </div>
      </div>

      <h2 className="mb-2 mt-6 flex items-center justify-between font-bold"><span><Icon name="zap" /> نشاط المنصة اليوم</span> <TextLink href="/admin/activity">البث المباشر ←</TextLink></h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <Kpi icon="chat" label="تعليقات" value={act.reduce((a, x) => a + x._count._all, 0)} />
        <Kpi icon="checkCircle" label="ردود" value={actC("done") + actC("partial")} />
        <Kpi icon="whatsapp" label="واتساب" value={waToday} />
        <Kpi icon="bot" label="ردود ذكية" value={aiToday} />
        <Kpi icon="cart" label="طلبات" value={ordersToday} hint={ordersValue._sum.total ? formatLyd(ordersValue._sum.total) : undefined} href="/admin/orders" />
        <Kpi icon="shield" label="مخفية" value={hiddenToday} />
        <Kpi icon="handoff" label="تحويل لموظف" value={handoffsToday} />
        <Kpi icon="x" label="فشل" value={failedToday} tone={failedToday ? "down" : undefined} hint={followToday ? `${followToday} متابعة` : undefined} href="/admin/events" />
      </div>

      <div className="mt-6 grid gap-3 lg:grid-cols-2">
        <div className="card">
          <div className="mb-3 font-bold"><Icon name="warning" /> يحتاج انتباهك {attention > 0 && <Badge tone="red">{attention}</Badge>}</div>
          <ul className="space-y-3 text-sm">
            {pendingManual.map((p) => <li key={p.id} className="flex items-center justify-between gap-2"><span><Icon name="card" /> <b>{p.user.name}</b> حوّل {formatLyd(p.amount)} ({p.kind === "wallet" ? "شحن محفظة" : p.kind === "boost" ? "تمويل" : "اشتراك"})</span><TextLink href="/admin/payments">تأكيد</TextLink></li>)}
            {boostsToRun.map((b) => <li key={b.id} className="flex items-center justify-between gap-2"><span><Icon name="megaphone" /> <b>{b.user.name}</b> دفع تمويل {b.packageName}، ينتظر الإطلاق</span><TextLink href="/admin/boosts">تنفيذ</TextLink></li>)}
            {brokenPages.map((p) => <li key={p.id} className="flex items-center justify-between gap-2"><span><Icon name="plug" /> <b>{p.user.name}</b>: «{p.name}» يحتاج إعادة ربط</span><TextLink href={`/admin/clients/${p.userId}`}>عرض</TextLink></li>)}
            {expiring.map((u) => <li key={u.id} className="flex items-center justify-between gap-2"><span><Icon name="hourglass" /> اشتراك <b>{u.name}</b> ينتهي {fmtDate(u.subscriptionEndsAt!)}</span><TextLink href={`/admin/clients/${u.id}`}>تواصل</TextLink></li>)}
            {openErrors.map((e) => <li key={e.id} className="flex items-center justify-between gap-2"><span className="min-w-0 truncate"><Icon name="dotRed" /> {e.user?.name ?? "النظام"}: {e.message}</span><TextLink href="/admin/events">عرض</TextLink></li>)}
            {!attention && <li className="muted"><Icon name="check" /> كل شيء تمام، لا يوجد ما يحتاجك الآن</li>}
          </ul>
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between font-bold"><span><Icon name="health" /> صحة النظام</span> <TextLink href="/admin/system">التفاصيل</TextLink></div>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {health.checks.map((c) => (
              <li key={c.label} className="flex items-start gap-2"><span>{c.ok ? <Icon name="dotGreen" /> : c.warn ? <Icon name="dotAmber" /> : <Icon name="dotRed" />}</span><span><b>{c.label}</b><span className="faint block text-xs">{c.detail}</span></span></li>
            ))}
          </ul>
          <p className="faint mt-3 text-xs">آخر تعليق وصل: {health.lastWebhook ? fmtDate(health.lastWebhook) : "لم يصل شيء بعد"} · آخر رسالة واتساب: {health.lastWa ? fmtDate(health.lastWa) : "—"}</p>
        </div>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="card">
          <div className="mb-3 font-bold"><Icon name="trophy" /> أنشط العملاء هذا الشهر</div>
          {topClients.length === 0 ? <p className="muted text-sm">لا يوجد نشاط بعد.</p> : (
            <ol className="space-y-2">
              {topClients.map((t, i) => {
                const u = topUsers.find((x) => x.id === t.userId);
                return (
                  <li key={t.userId}><Link href={`/admin/clients/${t.userId}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-[var(--surface-2)]">
                    <span className="faint w-4 text-sm">{i + 1}</span><Avatar src={u?.avatarUrl} name={u?.name ?? "?"} size={32} />
                    <span className="flex-1 truncate font-semibold">{u?.name}</span><span className="faint text-xs">{u?.plan ? PLANS[u.plan as PlanId]?.name : ""}</span>
                    <b className="tabular-nums">{t._count._all.toLocaleString("ar")} رد</b>
                  </Link></li>
                );
              })}
            </ol>
          )}
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between font-bold"><span><Icon name="userPlus" /> أحدث العملاء</span> <TextLink href="/admin/clients">الكل</TextLink></div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {recentUsers.map((u) => (
              <li key={u.id}><Link href={`/admin/clients/${u.id}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-[var(--surface-2)]">
                <Avatar src={u.avatarUrl} name={u.name} size={32} />
                <div className="min-w-0"><div className="truncate font-semibold">{u.name}</div><div className="faint text-xs">{SUB_STATUS_LABEL[u.subscriptionStatus]} · {fmtDate(u.createdAt)}</div></div>
              </Link></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
