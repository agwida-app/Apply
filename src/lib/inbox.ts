/** الرسائل الواردة في ماسنجر/إنستغرام: الضغط على الأزرار والخيارات السريعة، الطلبات، والكلمات المفتاحية */
import { featureOn } from "./feature-gate";
import { db } from "./db";
import { logEvent } from "./events";
import { afterReply, beforeReply } from "./conversation";
import { parsePayload, toTemplateData } from "./messenger";
import { hasActiveSubscription } from "./plans";
import { sendTemplateToUser } from "./platforms";
import { matchesKeywords, parseList } from "./text";

export type MessagingEvent = {
  sender?: { id: string };
  postback?: { payload?: string };
  message?: { text?: string; is_echo?: boolean; quick_reply?: { payload?: string } };
};

export async function handleMessagingEvent(platform: "facebook" | "instagram", accountId: string, ev: MessagingEvent) {
  if (!ev.sender?.id || ev.message?.is_echo || ev.sender.id === accountId) return;
  const page = await db.page.findUnique({ where: { platform_externalId: { platform, externalId: accountId } }, include: { user: true } });
  if (!page || !page.active || page.user.status !== "active" || !hasActiveSubscription(page.user)) return;
  const contact = { id: ev.sender.id };

  let template = null;
  let from = 0;
  const payload = parsePayload(ev.postback?.payload ?? ev.message?.quick_reply?.payload);
  const text = ev.message?.text ?? "";
  const messagesOn = await featureOn("messages");
  if (payload) {
    if (!messagesOn) return;
    template = await db.messageTemplate.findFirst({ where: { id: payload.templateId, userId: page.userId } });
    from = payload.from;
  } else if (text) {
    const pre = await beforeReply(page.user, platform, page.id, contact, text);
    if (pre.stop) return;
    // نرد فقط عندما تطابق الرسالة كلمات مفتاحية حددها العميل، حتى لا نقاطع المحادثات العادية
    const all = !messagesOn ? [] : await db.messageTemplate.findMany({ where: { userId: page.userId, keywords: { not: "[]" } } });
    // رسالة مخصصة لهذه الصفحة تسبق الرسالة العامة لكل الصفحات
    const here = all.map((t) => ({ t, pages: parseList(t.pageIds) })).filter((x) => !x.pages.length || x.pages.includes(page.id))
      .sort((a, b) => Number(!a.pages.length) - Number(!b.pages.length));
    template = here.find((x) => matchesKeywords(text, parseList(x.t.keywords)))?.t ?? null;
  }

  let replied = false;
  if (template) {
    try {
      await sendTemplateToUser(page, ev.sender.id, toTemplateData(template), from);
      await db.messageTemplate.update({ where: { id: template.id }, data: { sendCount: { increment: 1 } } });
      replied = true;
    } catch (e) {
      await logEvent("error", "inbox", `فشل إرسال «${template.name}» في ${page.name}: ${(e as Error).message}`, page.userId);
    }
  }
  if (text && !payload) await afterReply(page.user, platform, page.id, contact, text, replied);
}
