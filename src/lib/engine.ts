import { featureOn } from "./feature-gate";
import { syncSettings } from "./settings";
import { db } from "./db";
import { logEvent } from "./events";
import { accessTokenFor, classifyError, replyMaxLength, sendPrivateReply, sendPrivateTemplate, sendPublicReply, supportsPrivateReply } from "./platforms";
import { personalize, toTemplateData } from "./messenger";
import { aiAvailable, generateAiReply } from "./ai";
import { hasActiveSubscription, limitsFor } from "./plans";
import { aiRepliesUsed, repliesUsed } from "./usage";
import { matchesKeywords, parseList, pick, renderTemplate } from "./text";
import { checkHandoff, isPaused, MOD_REASON, moderationOn, moderationReason } from "./automation";
import { hideComment } from "./meta";
import { notify } from "./notify";
import { businessContext } from "./store";

export type IncomingComment = {
  platform: "facebook" | "instagram" | "tiktok";
  accountId: string; // Page ID أو IG ID أو TikTok open_id
  commentId: string;
  postId: string;
  parentId?: string | null;
  fromId?: string | null;
  fromName?: string | null;
  text: string;
};

const MAX_ATTEMPTS = 3;

export { startOfMonth } from "./usage";

/** يُستدعى لكل تعليق جديد يصل من الـ Webhook (أو من المحاكاة في الوضع التجريبي) */
export async function handleIncomingComment(c: IncomingComment) {
  if (c.platform === "tiktok" && !(await featureOn("tiktok"))) return { skipped: "feature_off" };
  const page = await db.page.findUnique({
    where: { platform_externalId: { platform: c.platform, externalId: c.accountId } },
    include: { user: true },
  });
  if (!page || !page.active) return { skipped: "no_page" };

  // تجاهل تعليقات الصفحة نفسها (يمنع الحلقات اللانهائية)
  if (c.fromId && (c.fromId === page.externalId || c.fromId === page.fbPageId)) return { skipped: "own_comment" };

  // حماية التعليقات: إخفاء السب وأرقام المنافسين والروابط على كل منشورات الصفحة
  if (c.platform !== "tiktok" && moderationOn(page.user) && (await featureOn("protection")) && page.user.status === "active" && hasActiveSubscription(page.user)) {
    const why = moderationReason(page.user, c.text);
    if (why) {
      const data = { userId: page.userId, pageId: page.id, commentId: c.commentId, commenterId: c.fromId ?? null, commenterName: c.fromName ?? null, commentText: c.text.slice(0, 2000), processedAt: new Date() };
      try {
        await hideComment({ platform: page.platform, accessToken: await accessTokenFor(page) }, c.commentId);
        await db.replyLog.upsert({ where: { commentId: c.commentId }, update: {}, create: { ...data, status: "hidden", skipReason: `hidden_${why}` } });
        return { hidden: why };
      } catch (e) {
        await logEvent("warn", "moderation", `تعذر إخفاء تعليق (${MOD_REASON[why]}) في ${page.name}: ${(e as Error).message}`, page.userId);
      }
    }
  }

  // تجاهل الردود داخل سلسلة تعليق (نرد فقط على التعليقات الرئيسية)
  if (c.parentId && c.parentId !== c.postId) return { skipped: "nested_reply" };

  const rule = await db.rule.findUnique({ where: { pageId_postId: { pageId: page.id, postId: c.postId } } });
  if (!rule || !rule.enabled) return { skipped: "no_rule" };

  const base = {
    userId: page.userId, pageId: page.id, ruleId: rule.id, commentId: c.commentId,
    commenterId: c.fromId ?? null, commenterName: c.fromName ?? null, commentText: c.text.slice(0, 2000),
  };
  const skip = async (reason: string) => {
    await db.replyLog.upsert({ where: { commentId: c.commentId }, update: {}, create: { ...base, status: "skipped", skipReason: reason, processedAt: new Date() } });
    return { skipped: reason };
  };

  if (!(await featureOn("comments"))) return skip("feature_off");
  if (page.user.status !== "active") return skip("account_suspended");
  if (!hasActiveSubscription(page.user)) {
    await logEvent("warn", "engine", `تعليق تم تجاهله لأن الاشتراك غير نشط (${page.name})`, page.userId);
    return skip("subscription_inactive");
  }
  const used = await repliesUsed(page.userId);
  await syncSettings();
  if (used >= limitsFor(page.user).repliesPerMonth) {
    await logEvent("warn", "engine", `تم الوصول للحد الشهري من الردود`, page.userId);
    return skip("quota_exceeded");
  }
  if (await isPaused(c.platform, page.id, c.fromId)) return skip("handoff_paused");
  if (await checkHandoff(page.user, c.platform, page.id, { id: c.fromId, name: c.fromName }, c.text)) return skip("handoff");
  if (!matchesKeywords(c.text, parseList(rule.keywords))) return skip("keyword_mismatch");
  if (rule.oncePerUser && c.fromId) {
    const prev = await db.replyLog.findFirst({ where: { ruleId: rule.id, commenterId: c.fromId, status: { in: ["done", "partial", "pending", "processing"] } } });
    if (prev) return skip("already_replied");
  }

  // commentId فريد: إعادة إرسال نفس الـ Webhook من فيسبوك لا تُنتج رداً مكرراً
  const existing = await db.replyLog.findUnique({ where: { commentId: c.commentId } });
  if (existing) return { skipped: "duplicate" };
  const log = await db.replyLog.create({ data: { ...base, status: "pending", runAt: new Date(Date.now() + rule.delaySeconds * 1000) } });

  if (rule.delaySeconds === 0) await processLog(log.id);
  return { queued: log.id };
}

/** تنفيذ الرد لسجل واحد. آمن ضد التنفيذ المزدوج عبر "حجز" السجل أولاً */
export async function processLog(id: string) {
  const claimed = await db.replyLog.updateMany({ where: { id, status: "pending" }, data: { status: "processing", attempts: { increment: 1 } } });
  if (claimed.count === 0) return;
  const log = await db.replyLog.findUniqueOrThrow({ where: { id }, include: { rule: { include: { dmTemplate: true } }, page: { include: { user: true } } } });
  const { rule, page } = log;
  if (!rule) {
    await db.replyLog.update({ where: { id }, data: { status: "skipped", skipReason: "rule_deleted", processedAt: new Date() } });
    return;
  }

  // أوقف المدير الميزة بعد جدولة الرد
  if (!(await featureOn("comments")) || (page.platform === "tiktok" && !(await featureOn("tiktok")))) {
    await db.replyLog.update({ where: { id }, data: { status: "skipped", skipReason: "feature_off", processedAt: new Date() } });
    return;
  }

  const vars = { name: log.commenterName };
  const errors: string[] = [];
  let authError = false;
  let retryable = false;

  const run = async (enabled: boolean, done: string | null, fn: () => Promise<void>) => {
    if (!enabled) return "off";
    if (done === "sent") return "sent"; // لا تُعِد إرسال ما نجح في محاولة سابقة
    try {
      await fn();
      return "sent";
    } catch (e) {
      const c = classifyError(e);
      errors.push(c.message);
      if (c.auth) authError = true;
      else if (c.retryable) retryable = true;
      return "failed";
    }
  };

  const wantPublic = rule.publicReply;
  const wantDm = rule.privateReply && supportsPrivateReply(page.platform);

  // الرد الذكي: نولّده مرة واحدة ونحفظه، فإعادة المحاولة ترسل نفس النص
  let aiPublic = log.aiPublicText, aiDm = log.aiDmText;
  if (rule.aiMode && !log.aiUsed && aiAvailable() && (await featureOn("ai"))) {
    const used = await aiRepliesUsed(log.userId);
    await syncSettings();
    if (used < limitsFor(page.user).aiRepliesPerMonth) {
      try {
        const ai = await generateAiReply({
          platform: page.platform, businessInfo: await businessContext(page.user), tone: page.user.aiTone,
          postText: rule.postPreview, commenterName: log.commenterName, comment: log.commentText ?? "",
          wantPublic, wantDm, publicMax: replyMaxLength(page.platform),
        });
        if (!ai.shouldReply) {
          await db.replyLog.update({ where: { id }, data: { status: "skipped", skipReason: "ai_skipped", aiUsed: true, processedAt: new Date() } });
          return;
        }
        if (ai.needsHuman && page.user.handoffEnabled && (await featureOn("handoff"))) {
          await notify(page.userId, { kind: "handoff", title: `🙋 ${log.commenterName ?? "زبون"} يحتاج رداً منك`, body: `«${(log.commentText ?? "").slice(0, 140)}»`, href: "/dashboard/activity" });
        }
        aiPublic = ai.publicReply || null;
        aiDm = ai.dmMessage || null;
        await db.replyLog.update({ where: { id }, data: { aiUsed: true, aiPublicText: aiPublic, aiDmText: aiDm } });
      } catch (e) {
        await logEvent("warn", "ai", `تعذر الرد الذكي، تم استخدام الرد الثابت: ${(e as Error).message}`, log.userId);
      }
    }
  }

  const template = pick(parseList(rule.replyVariants));
  const publicText = aiPublic ?? (template ? renderTemplate(template, vars) : null);
  const dmText = aiDm ?? (rule.dmMessage?.trim() ? renderTemplate(rule.dmMessage, vars) : null);
  const publicStatus = await run(wantPublic && !!publicText, log.publicStatus, () => sendPublicReply(page, rule.postId, log.commentId, publicText!));
  // رسالة تفاعلية (صور/بطاقات/أزرار) إن اختارها العميل، والنص الذكي يصبح مقدمتها
  const tpl = rule.dmTemplate && (await featureOn("messages")) ? personalize(toTemplateData(rule.dmTemplate), log.commenterName) : null;
  const privateStatus = await run(wantDm && (!!tpl || !!dmText), log.privateStatus, () =>
    tpl ? sendPrivateTemplate(page, log.commentId, tpl, aiDm) : sendPrivateReply(page, log.commentId, dmText!));
  if (tpl && privateStatus === "sent") await db.messageTemplate.update({ where: { id: tpl.id }, data: { sendCount: { increment: 1 } } });

  const sent = [publicStatus, privateStatus].filter((s) => s === "sent").length;
  const failed = [publicStatus, privateStatus].filter((s) => s === "failed").length;

  if (failed && retryable && !authError && log.attempts < MAX_ATTEMPTS) {
    await db.replyLog.update({
      where: { id },
      data: { status: "pending", publicStatus, privateStatus, error: errors.join(" | "), runAt: new Date(Date.now() + 60_000 * log.attempts) },
    });
    return;
  }

  const status = failed === 0 ? "done" : sent > 0 ? "partial" : "failed";
  await db.replyLog.update({
    where: { id },
    data: { status, publicStatus, privateStatus, error: errors.length ? errors.join(" | ") : null, processedAt: new Date() },
  });

  if (authError) {
    await db.page.update({ where: { id: page.id }, data: { health: "error", lastError: "انتهت صلاحية الربط أو تم سحب الأذونات. أعد ربط الحساب." } });
    await logEvent("error", "engine", `خطأ صلاحيات في ${page.name}: ${errors.join(" | ")}`, page.userId);
  } else if (failed) {
    await logEvent("error", "engine", `فشل الرد على تعليق في ${page.name}: ${errors.join(" | ")}`, page.userId);
  } else if (page.health !== "ok") {
    await db.page.update({ where: { id: page.id }, data: { health: "ok", lastError: null } });
  }
}

/** معالجة المهام المؤجلة المستحقة (يستدعيها الـ cron أو الـ worker) */
export async function processDue(limit = 50) {
  // استرجاع المهام العالقة (توقف السيرفر أثناء المعالجة)
  await db.replyLog.updateMany({
    where: { status: "processing", runAt: { lt: new Date(Date.now() - 10 * 60_000) }, attempts: { lt: MAX_ATTEMPTS } },
    data: { status: "pending" },
  });
  const due = await db.replyLog.findMany({ where: { status: "pending", runAt: { lte: new Date() } }, orderBy: { runAt: "asc" }, take: limit, select: { id: true } });
  for (const { id } of due) {
    try {
      await processLog(id);
    } catch (e) {
      await logEvent("error", "engine", `processLog ${id}: ${(e as Error).message}`);
    }
  }
  return due.length;
}
