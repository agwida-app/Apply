/** نشر المنشورات المجدولة وإنشاء ردها التلقائي */
import type { Page, PostTarget, ScheduledPost, User } from "@prisma/client";
import { db } from "./db";
import { encrypt } from "./crypto";
import { logEvent } from "./events";
import { featureOn } from "./feature-gate";
import { getManagedAccounts, NotPublishedError, publishPost, UncertainPublishError } from "./meta";
import { notify } from "./notify";
import { hasActiveSubscription, limitsFor } from "./plans";
import { accessTokenFor } from "./platforms";
import type { PostImage } from "./publish-rules";
import { buildRuleData, type ReplyInput } from "./rule-input";
import { syncSettings } from "./settings";

const MAX_ATTEMPTS = 4;
const STUCK_MS = 10 * 60_000;
/** منشور تأخر أكثر من هذا (توقف الخدمة مثلاً) لا يُنشر فجأة، بل يُنبَّه صاحبه */
const TOO_LATE_MS = 6 * 3600_000;

type FullPost = ScheduledPost & { user: User; targets: (PostTarget & { page: Page })[] };
const include = { user: true, targets: { include: { page: true } } } as const;

/** رموز الصفحات لا تحمل الصلاحيات الجديدة إلا إذا استُخرجت من رمز المستخدم الجديد */
export async function refreshPageTokens(userId: string, userToken: string) {
  for (const a of await getManagedAccounts(userToken)) {
    await db.page.updateMany({ where: { userId, platform: a.platform, externalId: a.externalId }, data: { accessToken: encrypt(a.accessToken), health: "ok", lastError: null } });
  }
}

const isAuth = (e: unknown) => e instanceof NotPublishedError && e.auth;

function friendly(e: unknown) {
  if (e instanceof UncertainPublishError) return "انقطع الاتصال أثناء النشر. افتح صفحتك وتأكد: إن لم يظهر المنشور اضغط «إعادة المحاولة».";
  const m = e instanceof Error ? e.message : String(e);
  return isAuth(e) ? `لا توجد صلاحية نشر على هذا الحساب. اضغط «منح إذن النشر» ثم أعد المحاولة. (${m})` : m;
}

async function createRule(post: FullPost, page: Page, externalId: string, permalink: string | null) {
  if (!post.reply) return null;
  const built = await buildRuleData(post.userId, page.platform, JSON.parse(post.reply) as ReplyInput);
  if ("error" in built) { await logEvent("warn", "publish", `نُشر المنشور دون رد تلقائي: ${built.error}`, post.userId); return null; }
  const active = await db.rule.count({ where: { userId: post.userId, enabled: true } });
  const enabled = active < limitsFor(post.user).rules;
  const images: PostImage[] = JSON.parse(post.images);
  const rule = await db.rule.upsert({
    where: { pageId_postId: { pageId: page.id, postId: externalId } }, update: {},
    create: { ...built.data, name: post.name ?? built.data.name, enabled, userId: post.userId, pageId: page.id, postId: externalId, postUrl: permalink, postPreview: post.text.slice(0, 500) || null, postImage: images[0]?.url ?? null },
  });
  if (!enabled) await notify(post.userId, { kind: "publish", title: "نُشر منشورك، لكن رده التلقائي متوقف", body: "وصلت للحد الأقصى من المنشورات النشطة في باقتك. أوقف رداً آخر ثم شغّل هذا.", href: `/dashboard/rules/${rule.id}` });
  return rule.id;
}

async function publishTarget(post: FullPost, target: FullPost["targets"][number], wait?: number) {
  const claimed = await db.postTarget.updateMany({ where: { id: target.id, status: "pending" }, data: { status: "publishing", attempts: { increment: 1 }, error: null } });
  if (!claimed.count) return;
  const { page } = target;
  try {
    if (!page.active) throw new NotPublishedError("هذا الحساب متوقف في «الحسابات المربوطة». شغّله ثم أعد المحاولة.", false);
    const images: PostImage[] = JSON.parse(post.images);
    const r = await publishPost({ platform: page.platform, externalId: page.externalId, accessToken: await accessTokenFor(page) }, { text: post.text, images: images.map((i) => i.url) }, wait);
    // نحفظ النجاح أولاً: أي خطأ بعده يجب ألا يعيد النشر
    await db.postTarget.update({ where: { id: target.id }, data: { status: "published", externalId: r.id, permalink: r.permalink } });
    const ruleId = await createRule(post, page, r.id, r.permalink).catch(async (e) => { await logEvent("error", "publish", `تعذر إنشاء الرد التلقائي بعد النشر: ${(e as Error).message}`, post.userId); return null; });
    if (ruleId) await db.postTarget.update({ where: { id: target.id }, data: { ruleId } });
  } catch (e) {
    const retry = e instanceof NotPublishedError && e.retryable && !e.auth && target.attempts + 1 < MAX_ATTEMPTS;
    await db.postTarget.update({ where: { id: target.id }, data: { status: retry ? "pending" : "failed", error: friendly(e).slice(0, 500) } });
    if (!retry) await logEvent(isAuth(e) ? "warn" : "error", "publish", `فشل النشر في ${page.name}: ${(e as Error).message}`, post.userId);
  }
}

/** يحسب حالة المنشور من حالات الحسابات، ويُنبه صاحبه مرة واحدة عند الانتهاء */
async function settle(post: FullPost) {
  const t = await db.postTarget.findMany({ where: { postId: post.id }, include: { page: { select: { name: true } } } });
  const ok = t.filter((x) => x.status === "published"), bad = t.filter((x) => x.status === "failed");
  if (ok.length + bad.length < t.length) { // بقي ما يُعاد بعد دقيقة
    await db.scheduledPost.update({ where: { id: post.id }, data: { status: "scheduled" } });
    return;
  }
  const status = !bad.length ? "done" : ok.length ? "partial" : "failed";
  await db.scheduledPost.update({ where: { id: post.id }, data: { status, ...(ok.length && !post.publishedAt ? { publishedAt: new Date() } : {}) } });
  const label = post.name || post.text.slice(0, 40) || "منشور بصورة";
  await notify(post.userId, bad.length
    ? { kind: "publish", title: `تعذر نشر «${label}» في ${bad.map((x) => x.page.name).join("، ")}`, body: bad[0].error ?? undefined, href: "/dashboard/publish" }
    : { kind: "publish", title: `نُشر «${label}»`, body: `في ${ok.map((x) => x.page.name).join("، ")}${post.reply ? " · الرد التلقائي يعمل" : ""}`, href: "/dashboard/publish", whatsapp: false });
}

async function failAll(post: FullPost, error: string) {
  await db.postTarget.updateMany({ where: { postId: post.id, status: "pending" }, data: { status: "failed", error } });
  await settle(post);
}

/** ينشر منشوراً واحداً. الحجز يمنع النشر المزدوج إن اشتغل المؤقّت مرتين معاً */
export async function runPost(id: string, wait?: number) {
  const claimed = await db.scheduledPost.updateMany({ where: { id, status: "scheduled" }, data: { status: "publishing" } });
  if (!claimed.count) return false;
  const post = await db.scheduledPost.findUniqueOrThrow({ where: { id }, include });
  await syncSettings();
  if (post.user.status !== "active" || !hasActiveSubscription(post.user)) await failAll(post, "الاشتراك غير نشط وقت النشر. جدّد الاشتراك ثم أعد المحاولة.");
  else if (Date.now() - post.scheduledAt.getTime() > TOO_LATE_MS) await failAll(post, "فات موعد هذا المنشور ولم يُنشر. اضغط «إعادة المحاولة» لنشره الآن.");
  else {
    await Promise.all(post.targets.map((t) => publishTarget(post, t, wait)));
    await settle(post);
  }
  return true;
}

export async function processScheduledPosts(limit = 5) {
  // توقف الخادم أثناء النشر: لا نعرف هل ظهر المنشور، فلا نكرره
  const stuck = await db.scheduledPost.findMany({ where: { status: "publishing", updatedAt: { lt: new Date(Date.now() - STUCK_MS) } }, include, take: limit });
  for (const p of stuck) {
    await db.postTarget.updateMany({ where: { postId: p.id, status: "publishing" }, data: { status: "failed", error: friendly(new UncertainPublishError()) } });
    await settle(p);
  }
  if (!(await featureOn("publish"))) return 0;
  const due = await db.scheduledPost.findMany({ where: { status: "scheduled", scheduledAt: { lte: new Date() } }, orderBy: { scheduledAt: "asc" }, take: limit, select: { id: true } });
  await Promise.all(due.map((p) => runPost(p.id).catch((e) => logEvent("error", "publish", `runPost ${p.id}: ${(e as Error).message}`))));
  return due.length;
}
