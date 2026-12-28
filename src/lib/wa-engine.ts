import { featureOn } from "./feature-gate";
import { syncSettings } from "./settings";
/**
 * محرك الرد التلقائي في واتساب:
 * 1) زر ضغطه الزبون ← الرد المرتبط بالزر
 * 2) رسالة فيها كلمة مفتاحية ← أول رد يطابقها
 * 3) غير ذلك ← الرد الافتراضي (مرة واحدة لكل زبون خلال مدة التهدئة حتى لا نقاطع المحادثة)
 */
import type { WaRule } from "@prisma/client";
import { db } from "./db";
import { decrypt } from "./crypto";
import { logEvent } from "./events";
import { MetaError } from "./meta";
import { aiAvailable, generateAiChatReply } from "./ai";
import { hasActiveSubscription, limitsFor } from "./plans";
import { matchesKeywords, parseList, renderTemplate } from "./text";
import { aiRepliesUsed, repliesUsed } from "./usage";
import { afterReply, beforeReply } from "./conversation";
import { businessContext } from "./store";
import { markRead, parseButtonPayload, sendWaMessage, WaButton, WaIncoming } from "./whatsapp";

export function parseButtons(json: string): WaButton[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((b) => b && typeof b.title === "string" && typeof b.ruleId === "string") : [];
  } catch {
    return [];
  }
}

async function pickRule(numberId: string, m: WaIncoming): Promise<{ rule: WaRule | null; reason?: string }> {
  const fromButton = parseButtonPayload(m.buttonPayload);
  if (fromButton) {
    const rule = await db.waRule.findFirst({ where: { id: fromButton, numberId, enabled: true } });
    if (rule) return { rule };
  }
  const rules = await db.waRule.findMany({ where: { numberId, enabled: true }, orderBy: { createdAt: "asc" } });
  const byKeyword = m.text.trim() ? rules.find((r) => !r.isDefault && parseList(r.keywords).length && matchesKeywords(m.text, parseList(r.keywords))) : undefined;
  if (byKeyword) return { rule: byKeyword };

  const def = rules.find((r) => r.isDefault);
  if (!def) return { rule: null, reason: "no_match" };
  const since = new Date(Date.now() - def.cooldownHours * 3600e3);
  const recent = await db.waLog.findFirst({ where: { numberId, contactId: m.from, ruleId: def.id, status: "done", createdAt: { gte: since } } });
  return recent ? { rule: null, reason: "cooldown" } : { rule: def };
}

export async function handleWaMessage(m: WaIncoming) {
  const number = await db.whatsAppNumber.findUnique({ where: { phoneNumberId: m.phoneNumberId }, include: { user: true } });
  if (!number || !number.active) return { skipped: "no_number" };

  // messageId فريد: إعادة إرسال نفس الـ Webhook لا تُنتج رداً مكرراً
  const base = { userId: number.userId, numberId: number.id, messageId: m.messageId, contactId: m.from, contactName: m.name, text: m.text.slice(0, 2000) };
  let logId: string;
  try {
    logId = (await db.waLog.create({ data: { ...base, status: "processing" } })).id;
  } catch {
    return { skipped: "duplicate" };
  }
  const finish = (data: { status: string; skipReason?: string; ruleId?: string; replyText?: string; aiUsed?: boolean; error?: string }) =>
    db.waLog.update({ where: { id: logId }, data });

  if (!(await featureOn("whatsapp"))) return finish({ status: "skipped", skipReason: "feature_off" });
  if (number.user.status !== "active") return finish({ status: "skipped", skipReason: "account_suspended" });
  if (!hasActiveSubscription(number.user)) return finish({ status: "skipped", skipReason: "subscription_inactive" });
  await syncSettings();
  if ((await repliesUsed(number.userId)) >= limitsFor(number.user).repliesPerMonth) {
    await logEvent("warn", "whatsapp", "تم الوصول للحد الشهري من الردود", number.userId);
    return finish({ status: "skipped", skipReason: "quota_exceeded" });
  }

  const contact = { id: m.from, name: m.name };
  const typed = !!m.text.trim() && !parseButtonPayload(m.buttonPayload);
  if (typed) {
    const pre = await beforeReply(number.user, "whatsapp", number.id, contact, m.text);
    if (pre.stop) return pre.reply ? finish({ status: "done", replyText: pre.reply }) : finish({ status: "skipped", skipReason: pre.reason });
  }

  const { rule, reason } = await pickRule(number.id, m);
  if (!rule) {
    if (typed) await afterReply(number.user, "whatsapp", number.id, contact, m.text, false);
    return finish({ status: "skipped", skipReason: reason });
  }

  let text = renderTemplate(rule.replyText, { name: m.name });
  let aiUsed = false;
  await syncSettings();
  if (rule.aiMode && aiAvailable() && (await featureOn("ai")) && m.text.trim() && (await aiRepliesUsed(number.userId)) < limitsFor(number.user).aiRepliesPerMonth) {
    try {
      const ai = await generateAiChatReply({ businessInfo: await businessContext(number.user), tone: number.user.aiTone, contactName: m.name, message: m.text });
      aiUsed = true;
      if (!ai.shouldReply) return finish({ status: "skipped", skipReason: "ai_skipped", ruleId: rule.id, aiUsed });
      text = ai.reply;
    } catch (e) {
      await logEvent("warn", "whatsapp", `فشل الرد الذكي، استُخدم الرد الثابت: ${(e as Error).message}`, number.userId);
    }
  }
  if (!text.trim() && !rule.imageUrl) return finish({ status: "skipped", skipReason: "empty_reply", ruleId: rule.id });

  const token = decrypt(number.accessToken);
  try {
    await sendWaMessage(token, number.phoneNumberId, m.from, { text, imageUrl: rule.imageUrl, buttons: parseButtons(rule.buttons) });
    await markRead(token, number.phoneNumberId, m.messageId);
    await db.waRule.update({ where: { id: rule.id }, data: { sendCount: { increment: 1 } } });
    if (number.health !== "ok") await db.whatsAppNumber.update({ where: { id: number.id }, data: { health: "ok", lastError: null } });
    if (typed) await afterReply(number.user, "whatsapp", number.id, contact, m.text, true);
    return finish({ status: "done", ruleId: rule.id, replyText: text, aiUsed });
  } catch (e) {
    const msg = (e as Error).message;
    if (e instanceof MetaError && e.isAuthError) {
      await db.whatsAppNumber.update({ where: { id: number.id }, data: { health: "error", lastError: "انتهت صلاحية ربط واتساب. أعد ربط الرقم." } });
    }
    await logEvent("error", "whatsapp", `فشل الرد في واتساب (${number.displayPhone}): ${msg}`, number.userId);
    return finish({ status: "failed", ruleId: rule.id, replyText: text, aiUsed, error: msg.slice(0, 500) });
  }
}
