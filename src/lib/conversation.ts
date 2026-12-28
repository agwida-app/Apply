import { featureOn } from "./feature-gate";
import { syncSettings } from "./settings";
/**
 * خطوات مشتركة لكل رسالة نصية يرسلها زبون (ماسنجر، إنستغرام، واتساب) قبل الردود العادية:
 * إلغاء المتابعة، احترام التحويل لموظف، صيد الطلبات. وبعدها: رسالة الغياب وجدولة المتابعة.
 */
import type { User } from "@prisma/client";
import { aiConfigured, extractOrderAi } from "./ai";
import { cancelFollowUps, checkHandoff, isPaused, maybeAway, scheduleFollowUp, sendOnce, sendToContact } from "./automation";
import { logEvent } from "./events";
import { limitsFor } from "./plans";
import { businessContext, createOrder, extractOrderHeuristic, looksLikeOrder, ORDER_ASK, orderConfirmation, orderReady, OrderDraft } from "./store";
import { hasIntent } from "./text";
import { aiRepliesUsed } from "./usage";

export type Contact = { id: string; name?: string | null };
export type PreResult = { stop: true; reason: "paused" | "handoff" | "order" | "order_ask"; reply?: string } | { stop: false };

const SOURCE: Record<string, string> = { facebook: "messenger", instagram: "instagram", whatsapp: "whatsapp" };

export async function beforeReply(user: User, channel: string, accountId: string, contact: Contact, text: string): Promise<PreResult> {
  await cancelFollowUps(channel, accountId, contact.id);
  if (await isPaused(channel, accountId, contact.id)) return { stop: true, reason: "paused" };
  if (await checkHandoff(user, channel, accountId, contact, text)) return { stop: true, reason: "handoff" };

  if (user.orderCapture && text.trim() && looksLikeOrder(text) && (await featureOn("orders"))) {
    let draft: OrderDraft = await extractOrderHeuristic(user.id, text);
    await syncSettings();
    if (aiConfigured() && (await featureOn("ai")) && (await aiRepliesUsed(user.id)) < limitsFor(user).aiRepliesPerMonth) {
      try {
        const ai = await extractOrderAi(await businessContext(user), text);
        draft = { name: ai.name ?? draft.name, phone: ai.phone ?? draft.phone, city: ai.city ?? draft.city, address: ai.address ?? draft.address, items: ai.items ?? draft.items };
      } catch (e) {
        await logEvent("warn", "orders", `تعذر استخراج الطلب بالذكاء الاصطناعي: ${(e as Error).message}`, user.id);
      }
    }
    if (orderReady(draft)) {
      const order = await createOrder(user.id, { ...draft, source: SOURCE[channel] ?? channel, contactId: contact.id, contactName: contact.name, rawText: text });
      const reply = orderConfirmation(order, draft.name || contact.name);
      try {
        await sendToContact(channel, accountId, contact.id, reply);
      } catch (e) {
        await logEvent("warn", "orders", `سُجّل الطلب #${order.number} لكن تعذر إرسال التأكيد للزبون: ${(e as Error).message}`, user.id);
      }
      return { stop: true, reason: "order", reply };
    }
    if (hasIntent(text, "order") && (await sendOnce(user, "order_ask", channel, accountId, contact, ORDER_ASK, 6))) {
      return { stop: true, reason: "order_ask", reply: ORDER_ASK };
    }
  }
  return { stop: false };
}

/** بعد معالجة الرسالة: رسالة الغياب إن لم نرد بشيء، ومتابعة من سأل عن السعر */
export async function afterReply(user: User, channel: string, accountId: string, contact: Contact, text: string, replied: boolean) {
  if (!replied) await maybeAway(user, channel, accountId, contact);
  if (hasIntent(text, "price") || hasIntent(text, "available") || hasIntent(text, "delivery")) await scheduleFollowUp(user, channel, accountId, contact);
}
