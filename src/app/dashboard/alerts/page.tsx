import Link from "next/link";
import { Badge, Empty, PageHeader, fmtDate } from "@/components/ui";
import { PushToggle } from "@/components/PushToggle";
import { HANDOFF_REASON } from "@/lib/automation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { markAllRead, resolveHandoff } from "../store-actions";

const ICON: Record<string, string> = { order: "🛒", handoff: "🙋", boost: "📣", summary: "📊", referral: "🎁", wallet: "👛" };
const CH: Record<string, string> = { facebook: "ماسنجر", instagram: "إنستغرام", tiktok: "تيك توك", whatsapp: "واتساب" };

export default async function Alerts() {
  const user = await requireUser();
  const [handoffs, notes] = await Promise.all([
    db.handoff.findMany({ where: { userId: user.id, status: "open" }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 60 }),
  ]);
  const unread = notes.some((n) => !n.read);

  return (
    <div>
      <PageHeader title="🔔 التنبيهات" desc="الطلبات الجديدة، الزبائن اللي يحتاجوك، وملخص يومك"
        action={unread ? <form action={markAllRead}><button className="btn-ghost">تعليم الكل كمقروء</button></form> : undefined} />
      <div className="mb-4"><PushToggle /></div>

      {handoffs.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-2 font-bold">🙋 زبائن ينتظرون ردك ({handoffs.length})</h2>
          <div className="space-y-2">
            {handoffs.map((h) => (
              <div key={h.id} className="card flex flex-wrap items-center justify-between gap-3 border-amber-300 p-4 dark:border-amber-700">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><b>{h.contactName ?? "زبون"}</b><Badge tone="amber">{HANDOFF_REASON[h.reason]}</Badge><Badge>{CH[h.channel] ?? h.channel}</Badge></div>
                  <p className="muted mt-1 text-sm">«{h.text}»</p>
                  <div className="faint text-xs">{fmtDate(h.createdAt)} · الرد الآلي متوقف معه حتى {fmtDate(h.pausedUntil)}</div>
                </div>
                <form action={resolveHandoff}><input type="hidden" name="id" value={h.id} /><button className="btn-primary">✓ رديت عليه، رجّع الرد الآلي</button></form>
              </div>
            ))}
          </div>
        </div>
      )}

      {notes.length === 0 ? <Empty title="لا توجد تنبيهات بعد" desc="ستظهر هنا الطلبات الجديدة والزبائن الذين يحتاجون رداً منك." /> : (
        <div className="card p-0">
          <ul>
            {notes.map((n) => (
              <li key={n.id} className={`flex gap-3 border-b px-5 py-3 last:border-0 ${n.read ? "" : "bg-brand-50/50 dark:bg-brand-950/20"}`} style={{ borderColor: "var(--border)" }}>
                <span className="text-xl">{ICON[n.kind] ?? "🔔"}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex justify-between gap-2">{n.kind === "broadcast" && n.href ? <a href={`/go/${n.id}`} className="font-bold hover:underline">{n.title}</a> : n.href ? <Link href={n.href} className="font-bold hover:underline">{n.title}</Link> : <b>{n.title}</b>}<span className="faint shrink-0 text-xs">{fmtDate(n.createdAt)}</span></div>
                  {n.body && <p className="muted mt-0.5 whitespace-pre-line text-sm">{n.body}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
