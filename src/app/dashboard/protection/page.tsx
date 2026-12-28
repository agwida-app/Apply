import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import { Alert, PageHeader, Stat, Switch, fmtDate } from "@/components/ui";
import { MOD_REASON } from "@/lib/automation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseList } from "@/lib/text";
import { saveProtection } from "../store-actions";

export default async function Protection({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();  await requireFeature("protection");
  const since = new Date(Date.now() - 30 * 86400e3);
  const [hidden, recent] = await Promise.all([
    db.replyLog.groupBy({ by: ["skipReason"], where: { userId: user.id, status: "hidden", createdAt: { gte: since } }, _count: { _all: true } }),
    db.replyLog.findMany({ where: { userId: user.id, status: "hidden" }, orderBy: { createdAt: "desc" }, take: 15, include: { page: { select: { name: true } } } }),
  ]);
  const c = (r: string) => hidden.find((h) => h.skipReason === `hidden_${r}`)?._count._all ?? 0;
  const total = hidden.reduce((a, h) => a + h._count._all, 0);

  return (
    <div>
      <PageHeader icon="shield" title="حماية التعليقات" desc="إخفاء تلقائي للتعليقات المسيئة، ومن ينشر رقمه أو رابط متجر آخر ليسرق زبائنك. يعمل على كل منشورات صفحاتك في فيسبوك وإنستغرام." />
      {q.saved && <Alert tone="green"><Icon name="check" /> تم الحفظ. الحماية تعمل على التعليقات الجديدة.</Alert>}
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="أُخفي خلال 30 يوماً" value={total} />
        <Stat label="إساءات" value={c("insult")} />
        <Stat label="أرقام هواتف" value={c("phone")} />
        <Stat label="روابط وكلمات محظورة" value={c("link") + c("blocked")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <form action={saveProtection} className="card space-y-4">
          <Switch name="modHideInsults" defaultChecked={user.modHideInsults} label="إخفاء السب والإساءات" desc="الشتائم والكلام البذيء بالعربي واللهجة الليبية" />
          <Switch name="modHidePhones" defaultChecked={user.modHidePhones} label="إخفاء أرقام الهواتف" desc="المنافسون والسماسرة اللي يكتبوا أرقامهم تحت منشوراتك" />
          <Switch name="modHideLinks" defaultChecked={user.modHideLinks} label="إخفاء الروابط" desc="روابط متاجر أخرى، wa.me، تيليغرام، والروابط المختصرة" />
          <div>
            <label className="label">كلمات محظورة</label>
            <textarea name="modBlockedWords" className="input min-h-20" defaultValue={parseList(user.modBlockedWords).join("، ")} placeholder="اسم متجر منافس، كلمة معينة… (افصل بفاصلة)" />
          </div>
          <div className="rounded-xl bg-brand-50 p-3 text-xs text-brand-900 dark:bg-brand-950/40 dark:text-brand-100">
            <Icon name="tip" /> التعليق المخفي في فيسبوك يبقى ظاهراً لكاتبه وأصدقائه فقط، فلا يعرف أنه أُخفي ولا يعود للمشاكل. تقدر تُظهره من فيسبوك في أي وقت.
          </div>
          <button className="btn-primary w-full">حفظ</button>
        </form>

        <div className="card">
          <div className="mb-3 font-bold">آخر التعليقات المخفية</div>
          {recent.length === 0 ? <p className="muted text-sm">لا توجد تعليقات مخفية بعد.</p> : (
            <ul className="space-y-3 text-sm">
              {recent.map((r) => (
                <li key={r.id} className="border-b pb-2 last:border-0" style={{ borderColor: "var(--border)" }}>
                  <div className="flex justify-between gap-2"><b>{r.commenterName ?? "زائر"}</b><span className="badge bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300">{MOD_REASON[r.skipReason?.replace("hidden_", "") ?? ""] ?? "مخفي"}</span></div>
                  <p className="muted mt-0.5 line-clamp-2 blur-[3px] transition hover:blur-0">{r.commentText}</p>
                  <div className="faint text-xs">{r.page.name} · {fmtDate(r.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
