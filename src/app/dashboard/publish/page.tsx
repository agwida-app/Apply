import Link from "next/link";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Icon } from "@/components/Icon";
import { Alert, Badge, Empty, PageHeader, PlatformIcon, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { requireFeature } from "@/lib/feature-gate";
import { missingPublishScopes } from "@/lib/meta";
import type { PostImage } from "@/lib/publish-rules";
import { requireUser } from "@/lib/session";
import { deletePost, publishNow, retryPost } from "../publish-actions";

export const maxDuration = 60;
const T = { pending: ["بانتظار الموعد", "blue"], publishing: ["جارٍ النشر", "amber"], published: ["نُشر", "green"], failed: ["لم يُنشر", "red"] } as const;

export default async function Publish({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requireUser();
  await requireFeature("publish");
  const q = await searchParams;
  const [posts, pages] = await Promise.all([
    db.scheduledPost.findMany({ where: { userId: user.id }, orderBy: { scheduledAt: "desc" }, take: 100, include: { targets: { include: { page: { select: { name: true, platform: true } } } } } }),
    db.page.findMany({ where: { userId: user.id, platform: { in: ["facebook", "instagram"] } }, select: { platform: true } }),
  ]);
  const missing = user.fbUserToken && pages.length ? await missingPublishScopes(decrypt(user.fbUserToken), pages.map((p) => p.platform)) : [];
  const wait = posts.filter((p) => p.status === "scheduled" || p.status === "publishing").reverse();
  const past = posts.filter((p) => !wait.includes(p));

  const card = (p: (typeof posts)[number]) => {
    const images: PostImage[] = JSON.parse(p.images);
    const waiting = p.status === "scheduled";
    const editable = waiting && p.targets.every((t) => t.status === "pending" && !t.attempts);
    const failed = p.targets.some((t) => t.status === "failed");
    return (
      <div key={p.id} className="card p-4">
        <div className="flex gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {images[0] ? <img src={images[0].url} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" /> : <span className="faint grid h-20 w-20 shrink-0 place-items-center rounded-xl text-2xl" style={{ background: "var(--surface-2)" }}><Icon name="post" /></span>}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold"><Icon name={waiting ? "clock" : "calendar"} className="text-brand-600" /> {fmtDate(p.publishedAt ?? p.scheduledAt)}{p.reply && <Badge tone="blue"><Icon name="zap" /> برد تلقائي</Badge>}{images.length > 1 && <Badge>{images.length} صور</Badge>}</div>
            {p.name && <div className="mt-1 font-bold">{p.name}</div>}
            <p className="muted mt-1 line-clamp-2 whitespace-pre-line text-sm">{p.text || "(صورة بدون نص)"}</p>
          </div>
        </div>
        <ul className="mt-3 space-y-2 border-t pt-3 text-sm" style={{ borderColor: "var(--border)" }}>
          {p.targets.map((t) => { const [l, tone] = T[t.status as keyof typeof T] ?? T.pending; return (
            <li key={t.id}>
              <div className="flex flex-wrap items-center gap-2"><PlatformIcon platform={t.page.platform} /><span className="min-w-0 flex-1 truncate">{t.page.name}</span>
                {t.permalink && <a href={t.permalink} target="_blank" rel="noreferrer" className="text-xs font-bold text-brand-600 hover:underline">فتح المنشور</a>}
                {t.ruleId && <Link href={`/dashboard/rules/${t.ruleId}`} className="text-xs font-bold text-brand-600 hover:underline">الرد التلقائي</Link>}
                <Badge tone={tone}>{l}</Badge></div>
              {t.error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{t.status === "pending" && "سنعيد المحاولة خلال دقيقة: "}{t.error}</p>}
            </li>); })}
        </ul>
        {p.status !== "publishing" && <div className="mt-3 flex flex-wrap gap-2">
          {editable && <Link href={`/dashboard/publish/${p.id}`} className="chip"><Icon name="edit" /> تعديل</Link>}
          {waiting && <form action={publishNow}><input type="hidden" name="id" value={p.id} /><button className="chip"><Icon name="send" /> انشره الآن</button></form>}
          {failed && !waiting && <form action={retryPost}><input type="hidden" name="id" value={p.id} /><button className="chip chip-on"><Icon name="retry" /> إعادة المحاولة</button></form>}
          <form action={deletePost}><input type="hidden" name="id" value={p.id} /><button className="chip text-red-600">{waiting ? "إلغاء النشر" : "إزالة من القائمة"}</button></form>
        </div>}
      </div>
    );
  };

  return (
    <div>
      {wait.some((p) => p.status === "publishing" || p.scheduledAt.getTime() < Date.now() + 120_000) && <AutoRefresh seconds={20} />}
      <PageHeader icon="calendar" title="النشر والجدولة" desc="اكتب منشورك هنا، ويُنشر في موعده ومعه رده التلقائي"
        action={<Link href="/dashboard/publish/new" className="btn-primary"><Icon name="plus" /> منشور جديد</Link>} />
      {q.scheduled && <Alert tone="green"><Icon name="check" /> تمت الجدولة. سيُنشر في موعده، ويصلك تنبيه بعد النشر.</Alert>}
      {q.posted && past[0]?.status === "done" && <Alert tone="green"><Icon name="check" /> نُشر المنشور.</Alert>}
      {q.granted && !missing?.length && <Alert tone="green"><Icon name="check" /> تم منح إذن النشر.</Alert>}
      {q.error === "denied" && <Alert tone="red">لم يُمنح إذن النشر من فيسبوك.</Alert>}
      {!!missing?.length && <Alert tone="amber"><div className="flex flex-wrap items-center justify-between gap-3"><span><Icon name="key" /> يحتاج التطبيق إذناً من فيسبوك لينشر في صفحتك. مرة واحدة فقط.</span><a href="/api/auth/facebook?publish=1" className="btn-primary py-2">منح إذن النشر</a></div></Alert>}
      {posts.length === 0 && <Empty title="لا توجد منشورات بعد" desc="اكتب منشورك الأول، وانشره الآن أو في موعد تختاره." action={<Link href="/dashboard/publish/new" className="btn-primary">منشور جديد</Link>} />}
      {wait.length > 0 && <><h2 className="mb-3 font-bold">القادمة ({wait.length})</h2><div className="mb-8 grid gap-3 lg:grid-cols-2">{wait.map(card)}</div></>}
      {past.length > 0 && <><h2 className="mb-3 font-bold">السابقة</h2><div className="grid gap-3 lg:grid-cols-2">{past.map(card)}</div></>}
    </div>
  );
}
