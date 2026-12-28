/**
 * الأتمتة: ساعات العمل ورسالة الغياب، التحويل لموظف، حماية التعليقات، ومتابعة من لم يكمل الشراء.
 * القناة (channel) = facebook | instagram | tiktok | whatsapp، و accountId = Page.id أو WhatsAppNumber.id
 */
import { featureOn } from "./feature-gate";
import type { User } from "@prisma/client";
import { db } from "./db";
import { decrypt } from "./crypto";
import { logEvent } from "./events";
import { notify } from "./notify";
import { sendTextToUser } from "./platforms";
import { normalizeLoose, parseList, renderTemplate } from "./text";
import { sendWaMessage } from "./whatsapp";

// ---------- ساعات العمل (بتوقيت ليبيا UTC+2) ----------
export const DAYS = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
export type Hours = Record<string, [string, string] | null>;

export function parseHours(json: string): Hours {
  try {
    const v = JSON.parse(json);
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function libyaNow(d = new Date()) {
  const t = new Date(d.getTime() + 2 * 3600e3);
  return { day: t.getUTCDay(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}
const toMin = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + (m || 0); };

/** مفتوح الآن؟ يوم بدون إعداد = مفتوح طوال اليوم، null = مغلق. يدعم الدوام بعد منتصف الليل */
export function isOpen(hours: Hours, d = new Date()) {
  const { day, minutes } = libyaNow(d);
  if (!(String(day) in hours)) return true;
  const h = hours[String(day)];
  if (!h) return false;
  const [from, to] = [toMin(h[0]), toMin(h[1])];
  return from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
}

// ---------- التحويل لموظف ----------
const ASK_HUMAN = ["نبي نكلم حد", "نبي نكلم موظف", "نبي نكلم انسان", "كلمني", "اتصلو بي", "اتصلوا بيا", "كلموني", "موظف", "شخص حقيقي", "انسان حقيقي", "مش روبوت", "انت روبوت", "بوت", "المسؤول", "المدير", "خدمة العملاء", "رد علي حد"];
const ANGRY = ["نصب", "نصابين", "نصاب", "حرامية", "سرقة", "سرقتوني", "غش", "غشاشين", "مزيف", "تقليد", "شكوى", "نشتكي", "تاخر", "تأخر", "ما وصلني", "ماوصلني", "ما وصلش", "ماوصلش", "فاشلين", "خايب", "تعبتوني", "مقرف", "ارجعولي فلوسي", "رجعولي فلوسي", "استرجاع", "مشكلة كبيرة", "حسبي الله"];

export function detectHandoff(text: string, extra: string[] = []): "asked_human" | "angry" | "keyword" | null {
  const t = ` ${normalizeLoose(text)} `;
  const has = (w: string) => t.includes(` ${normalizeLoose(w)} `) || t.includes(` ${normalizeLoose(w)}`);
  if (extra.some((w) => w.trim() && has(w))) return "keyword";
  if (ASK_HUMAN.some(has)) return "asked_human";
  if (ANGRY.some(has)) return "angry";
  return null;
}
export const HANDOFF_REASON: Record<string, string> = { asked_human: "طلب التحدث مع موظف", angry: "زبون غاضب أو لديه شكوى", keyword: "كلمة تحويل حددتها" };
const CHANNEL_LABEL: Record<string, string> = { facebook: "فيسبوك", instagram: "إنستغرام", tiktok: "تيك توك", whatsapp: "واتساب" };

export async function isPaused(channel: string, accountId: string, contactId: string | null | undefined) {
  if (!contactId || !(await featureOn("handoff"))) return false;
  return !!(await db.handoff.findFirst({ where: { channel, accountId, contactId, status: "open", pausedUntil: { gt: new Date() } }, select: { id: true } }));
}

/** يتحقق إن كانت الرسالة تحتاج موظفاً؛ إن نعم يوقف الرد الآلي لهذا الزبون وينبّه صاحب المتجر */
export async function checkHandoff(user: User, channel: string, accountId: string, contact: { id?: string | null; name?: string | null }, text: string) {
  if (!user.handoffEnabled || !contact.id || !(await featureOn("handoff"))) return null;
  const reason = detectHandoff(text, parseList(user.handoffKeywords));
  if (!reason) return null;
  const h = await db.handoff.create({
    data: { userId: user.id, channel, accountId, contactId: contact.id, contactName: contact.name ?? null, text: text.slice(0, 1000), reason, pausedUntil: new Date(Date.now() + user.handoffPauseHours * 3600e3) },
  });
  await notify(user.id, {
    kind: "handoff", title: `🙋 ${contact.name ?? "زبون"} يحتاج رداً منك (${CHANNEL_LABEL[channel] ?? channel})`,
    body: `${HANDOFF_REASON[reason]}: «${text.slice(0, 140)}»`, href: "/dashboard/alerts",
  });
  return h;
}

// ---------- حماية التعليقات ----------
const INSULTS = ["كلب", "حمار", "حيوان", "زبالة", "تافه", "تافهين", "وسخ", "وسخين", "قذر", "حقير", "حقيرين", "منيك", "عاهرة", "شرموط", "شرموطة", "قحبة", "زامل", "طز", "يلعن", "لعنة", "خرا", "خره", "ابن الكلب", "يا كلب"];
export const MOD_REASON: Record<string, string> = { insult: "إساءة أو سب", phone: "رقم هاتف (منافس أو سبام)", link: "رابط خارجي", blocked: "كلمة محظورة" };

export function moderationReason(user: Pick<User, "modHideInsults" | "modHidePhones" | "modHideLinks" | "modBlockedWords">, text: string): string | null {
  const t = ` ${normalizeLoose(text)} `;
  const has = (w: string) => t.includes(` ${normalizeLoose(w)} `);
  const blocked = parseList(user.modBlockedWords);
  if (blocked.some((w) => t.includes(normalizeLoose(w)))) return "blocked";
  if (user.modHideInsults && INSULTS.some(has)) return "insult";
  const digits = text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\s.-]/g, "");
  if (user.modHidePhones && /(?:\+?218|0)?9[1-6]\d{7}|\d{9,}/.test(digits)) return "phone";
  if (user.modHideLinks && /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|ly|me|link|shop|store)\b|wa\.me|bit\.ly|t\.me)/i.test(text)) return "link";
  return null;
}
export const moderationOn = (u: Pick<User, "modHideInsults" | "modHidePhones" | "modHideLinks" | "modBlockedWords">) =>
  u.modHideInsults || u.modHidePhones || u.modHideLinks || parseList(u.modBlockedWords).length > 0;

// ---------- رسائل مرة واحدة كل فترة (الغياب / طلب بيانات الطلب) ----------
async function sentRecently(kind: string, channel: string, accountId: string, contactId: string, hours: number) {
  return !!(await db.followUp.findFirst({ where: { kind, channel, accountId, contactId, status: "sent", sentAt: { gte: new Date(Date.now() - hours * 3600e3) } }, select: { id: true } }));
}

export async function sendToContact(channel: string, accountId: string, contactId: string, text: string) {
  if (channel === "whatsapp") {
    const n = await db.whatsAppNumber.findUniqueOrThrow({ where: { id: accountId } });
    await sendWaMessage(decrypt(n.accessToken), n.phoneNumberId, contactId, { text });
  } else {
    const page = await db.page.findUniqueOrThrow({ where: { id: accountId } });
    await sendTextToUser(page, contactId, text);
  }
}

/** إرسال رسالة لمرة واحدة كل `hours` ساعة لنفس الزبون. يرجع true إن أُرسلت */
export async function sendOnce(user: User, kind: "away" | "order_ask", channel: string, accountId: string, contact: { id: string; name?: string | null }, text: string, hours: number) {
  if (await sentRecently(kind, channel, accountId, contact.id, hours)) return false;
  try {
    await sendToContact(channel, accountId, contact.id, text);
    await db.followUp.create({ data: { userId: user.id, kind, channel, accountId, contactId: contact.id, contactName: contact.name ?? null, message: text, status: "sent", runAt: new Date(), sentAt: new Date() } });
    return true;
  } catch (e) {
    await logEvent("warn", "automation", `تعذر إرسال ${kind === "away" ? "رسالة الغياب" : "طلب بيانات الطلب"}: ${(e as Error).message}`, user.id);
    return false;
  }
}

export const DEFAULT_AWAY = "أهلاً {name} 🌙 شكراً لرسالتك! نحن خارج أوقات العمل حالياً، وسنرد عليك أول ما نفتح.";
export async function maybeAway(user: User, channel: string, accountId: string, contact: { id: string; name?: string | null }) {
  if (!user.awayEnabled || isOpen(parseHours(user.businessHours)) || !(await featureOn("away"))) return false;
  return sendOnce(user, "away", channel, accountId, contact, renderTemplate(user.awayMessage || DEFAULT_AWAY, { name: contact.name }), 12);
}

// ---------- متابعة من لم يكمل الشراء ----------
export const DEFAULT_FOLLOW_UP = "أهلاً {name} 🌷 لاحظنا إنك سألت على المنتج، لسه مهتم؟ لو تبي نسجلو طلبك ابعتلنا المدينة ورقم الهاتف وتوصلك لين الباب 🚚";

/** يُلغى عند أي رسالة جديدة من الزبون أو عند تسجيل طلبه */
export async function cancelFollowUps(channel: string, accountId: string, contactId: string) {
  await db.followUp.updateMany({ where: { kind: "followup", channel, accountId, contactId, status: "pending" }, data: { status: "canceled" } });
}

export async function scheduleFollowUp(user: User, channel: string, accountId: string, contact: { id: string; name?: string | null }) {
  if (!user.followUpEnabled || !(await featureOn("followUp"))) return;
  // Meta وواتساب يسمحان بالرد خلال 24 ساعة من آخر رسالة للزبون، فلا نتجاوز 23 ساعة
  const hours = Math.min(Math.max(user.followUpHours, 1), 23);
  await cancelFollowUps(channel, accountId, contact.id);
  await db.followUp.create({
    data: { userId: user.id, kind: "followup", channel, accountId, contactId: contact.id, contactName: contact.name ?? null,
      message: renderTemplate(user.followUpMessage || DEFAULT_FOLLOW_UP, { name: contact.name }), runAt: new Date(Date.now() + hours * 3600e3) },
  });
}

export async function processFollowUps(limit = 50) {
  const due = await db.followUp.findMany({ where: { kind: "followup", status: "pending", runAt: { lte: new Date() } }, take: limit, include: { user: true } });
  for (const f of due) {
    const claimed = await db.followUp.updateMany({ where: { id: f.id, status: "pending" }, data: { status: "sending" } });
    if (!claimed.count) continue;
    if (!f.user.followUpEnabled || !(await featureOn("followUp")) || (f.channel === "whatsapp" && !(await featureOn("whatsapp"))) || (await isPaused(f.channel, f.accountId, f.contactId))) {
      await db.followUp.update({ where: { id: f.id }, data: { status: "canceled" } });
      continue;
    }
    try {
      await sendToContact(f.channel, f.accountId, f.contactId, f.message);
      await db.followUp.update({ where: { id: f.id }, data: { status: "sent", sentAt: new Date() } });
    } catch (e) {
      await db.followUp.update({ where: { id: f.id }, data: { status: "failed", error: (e as Error).message.slice(0, 500) } });
    }
  }
  return due.length;
}
