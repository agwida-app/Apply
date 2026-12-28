import { Icon } from "@/components/Icon";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Badge, PageHeader, Stat, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { systemChecks } from "@/lib/health";

export const dynamic = "force-dynamic";

export default async function SystemPage() {
  const dayAgo = new Date(Date.now() - 86400e3);
  const [health, queue, stuck, fuPending, fuFailed, pagesByHealth, waNumbers, errors24, eventsBySource] = await Promise.all([
    systemChecks(),
    db.replyLog.count({ where: { status: "pending" } }),
    db.replyLog.count({ where: { status: "pending", runAt: { lt: new Date(Date.now() - 15 * 60e3) } } }),
    db.followUp.count({ where: { status: "pending" } }),
    db.followUp.count({ where: { status: "failed", createdAt: { gte: dayAgo } } }),
    db.page.groupBy({ by: ["health"], _count: { _all: true } }),
    db.whatsAppNumber.count(),
    db.systemEvent.count({ where: { level: "error", createdAt: { gte: dayAgo } } }),
    db.systemEvent.groupBy({ by: ["source"], where: { level: "error", createdAt: { gte: dayAgo } }, _count: { _all: true } }),
  ]);
  const h = (k: string) => pagesByHealth.find((p) => p.health === k)?._count._all ?? 0;
  const ready = health.checks.filter((c) => c.ok).length;
  return (
    <div>
      <PageHeader icon="health" title="صحة النظام" desc="هل كل شيء مضبوط ويعمل؟" action={<AutoRefresh seconds={30} />} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="جاهزية الإعدادات" value={`${ready}/${health.checks.length}`} />
        <Stat label="ردود في الطابور" value={queue} hint={stuck ? `${stuck} متأخرة أكثر من 15 دقيقة` : "لا تأخير"} />
        <Stat label="متابعات مجدولة" value={fuPending} hint={fuFailed ? `${fuFailed} فشلت اليوم` : undefined} />
        <Stat label="أخطاء آخر 24 ساعة" value={errors24} hint={eventsBySource.map((e) => `${e.source}: ${e._count._all}`).join(" · ") || "لا أخطاء"} />
      </div>
      <div className="card mt-4">
        <div className="mb-3 font-bold">الإعدادات والربط</div>
        <ul className="divide-y" style={{ borderColor: "var(--border)" }}>
          {health.checks.map((c) => (
            <li key={c.label} className="flex items-center justify-between gap-3 py-3">
              <div><div className="font-semibold">{c.ok ? <Icon name="dotGreen" /> : c.warn ? <Icon name="dotAmber" /> : <Icon name="dotRed" />} {c.label}</div><div className="muted text-sm">{c.detail}</div></div>
              <Badge tone={c.ok ? "green" : c.warn ? "amber" : "red"}>{c.ok ? "يعمل" : c.warn ? "اختياري" : "ناقص"}</Badge>
            </li>
          ))}
        </ul>
        <p className="faint mt-3 text-xs">المفاتيح السرية تُضاف من إعدادات Vercel ← Environment Variables ثم يُعاد النشر.</p>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card">
          <div className="mb-2 font-bold">الحسابات المربوطة</div>
          <ul className="space-y-1 text-sm">
            <li><Icon name="dotGreen" /> سليمة: <b>{h("ok")}</b></li>
            <li><Icon name="dotRed" /> تحتاج إعادة ربط: <b>{h("error")}</b></li>
            <li><Icon name="whatsapp" /> أرقام واتساب: <b>{waNumbers}</b></li>
          </ul>
        </div>
        <div className="card">
          <div className="mb-2 font-bold">آخر إشارة من Meta</div>
          <ul className="space-y-1 text-sm">
            <li><Icon name="chat" /> آخر تعليق وصل: <b>{health.lastWebhook ? fmtDate(health.lastWebhook) : "لم يصل شيء بعد"}</b></li>
            <li><Icon name="whatsapp" /> آخر رسالة واتساب: <b>{health.lastWa ? fmtDate(health.lastWa) : "لم يصل شيء بعد"}</b></li>
          </ul>
          <p className="faint mt-2 text-xs">إذا كان العملاء نشطين ولم يصل شيء منذ ساعات، فقد يكون Webhook فيسبوك متوقفاً.</p>
        </div>
      </div>
    </div>
  );
}
