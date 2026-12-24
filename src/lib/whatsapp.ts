/**
 * واتساب للأعمال (WhatsApp Cloud API).
 * - الربط عبر Embedded Signup: المتصفح يعيد code + waba_id + phone_number_id، والخادم يحوّل الـ code إلى توكن.
 * - الرسائل الحرة مسموحة فقط خلال 24 ساعة من آخر رسالة من الزبون، وهذا يكفي للرد التلقائي.
 * التوكنات التي تبدأ بـ "demo:" لا تتصل بـ Meta إطلاقاً.
 */
import { graph } from "./meta";

export const WA_LIMITS = { text: 4096, buttonText: 1024, buttons: 3, buttonTitle: 20 };
export type WaButton = { title: string; ruleId: string };

export const waConfigured = () => !!(process.env.META_APP_ID && process.env.META_APP_SECRET && process.env.META_WA_CONFIG_ID);
const isDemo = (t: string) => t.startsWith("demo:");
const cut = (s: string, n: number) => [...(s ?? "")].slice(0, n).join("");

/** تحويل الـ code القادم من Embedded Signup إلى توكن (لا يحتاج redirect_uri) */
export async function exchangeWaCode(code: string) {
  const r = await graph<{ access_token: string }>("/oauth/access_token", "", {
    query: { client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!, code },
  });
  return r.access_token;
}

export async function getPhoneInfo(token: string, phoneNumberId: string) {
  if (isDemo(token)) return { displayPhone: "+218 91 000 0000", verifiedName: "متجر تجريبي" };
  const r = await graph<{ display_phone_number: string; verified_name?: string }>(`/${phoneNumberId}`, token, {
    query: { fields: "display_phone_number,verified_name" },
  });
  return { displayPhone: r.display_phone_number, verifiedName: r.verified_name ?? null };
}

/** اشتراك تطبيقنا في أحداث حساب واتساب للأعمال (الرسائل الواردة) */
export async function subscribeWaba(token: string, wabaId: string) {
  if (isDemo(token)) return;
  await graph(`/${wabaId}/subscribed_apps`, token, { method: "POST" });
}

export async function unsubscribeWaba(token: string, wabaId: string) {
  if (isDemo(token)) return;
  await graph(`/${wabaId}/subscribed_apps`, token, { method: "DELETE" }).catch(() => {});
}

/** تسجيل الرقم في Cloud API (مطلوب بعد Embedded Signup). الرقم المسجّل مسبقاً يرجع خطأ نتجاهله */
export async function registerNumber(token: string, phoneNumberId: string, pin: string) {
  if (isDemo(token)) return;
  await graph(`/${phoneNumberId}/register`, token, { method: "POST", body: { messaging_product: "whatsapp", pin } }).catch((e) => {
    if (!/already registered/i.test((e as Error).message)) throw e;
  });
}

export type WaOutgoing = { text: string; imageUrl?: string | null; buttons?: WaButton[] };
export const buttonPayload = (ruleId: string) => `W:${ruleId}`;
export const parseButtonPayload = (p?: string | null) => p?.match(/^W:([a-z0-9]+)$/i)?.[1] ?? null;

/** يبني رسالة Cloud API: نص، صورة بتعليق، أو رسالة أزرار (مع صورة في الرأس إن وجدت) */
export function buildWaMessage(to: string, m: WaOutgoing): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  const buttons = (m.buttons ?? []).filter((b) => b.title.trim()).slice(0, WA_LIMITS.buttons);
  if (buttons.length) {
    return {
      ...base, type: "interactive",
      interactive: {
        type: "button",
        ...(m.imageUrl ? { header: { type: "image", image: { link: m.imageUrl } } } : {}),
        body: { text: cut(m.text.trim() || "اختر من القائمة 👇", WA_LIMITS.buttonText) },
        action: { buttons: buttons.map((b) => ({ type: "reply", reply: { id: buttonPayload(b.ruleId), title: cut(b.title, WA_LIMITS.buttonTitle) } })) },
      },
    };
  }
  if (m.imageUrl) return { ...base, type: "image", image: { link: m.imageUrl, ...(m.text.trim() ? { caption: cut(m.text, 1024) } : {}) } };
  return { ...base, type: "text", text: { preview_url: true, body: cut(m.text, WA_LIMITS.text) } };
}

export async function sendWaMessage(token: string, phoneNumberId: string, to: string, m: WaOutgoing) {
  if (isDemo(token)) return { id: "demo_" + Date.now() };
  const r = await graph<{ messages?: { id: string }[] }>(`/${phoneNumberId}/messages`, token, { method: "POST", body: buildWaMessage(to, m) });
  return { id: r.messages?.[0]?.id ?? null };
}

/** رسالة قالب معتمد (تصل حتى خارج نافذة 24 ساعة) */
export async function sendWaTemplate(token: string, phoneNumberId: string, to: string, name: string, lang: string, params: string[]) {
  if (isDemo(token)) return { id: "demo_" + Date.now() };
  const body = {
    messaging_product: "whatsapp", to, type: "template",
    template: { name, language: { code: lang }, ...(params.length ? { components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }] } : {}) },
  };
  const r = await graph<{ messages?: { id: string }[] }>(`/${phoneNumberId}/messages`, token, { method: "POST", body });
  return { id: r.messages?.[0]?.id ?? null };
}

/** علامة «تمت القراءة» (العلامتان الزرقاوان) على رسالة الزبون */
export async function markRead(token: string, phoneNumberId: string, messageId: string) {
  if (isDemo(token)) return;
  await graph(`/${phoneNumberId}/messages`, token, { method: "POST", body: { messaging_product: "whatsapp", status: "read", message_id: messageId } }).catch(() => {});
}

/** رسالة واردة من الـ Webhook (الحقل messages لكائن whatsapp_business_account) */
export type WaIncoming = {
  phoneNumberId: string;
  messageId: string;
  from: string;
  name: string | null;
  text: string;
  buttonPayload: string | null;
};

export function parseWaChange(value: Record<string, any>): WaIncoming[] {
  const phoneNumberId = value?.metadata?.phone_number_id;
  if (!phoneNumberId || !Array.isArray(value.messages)) return [];
  const names = new Map<string, string>((value.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name]));
  return value.messages.flatMap((m: any): WaIncoming[] => {
    if (!m?.id || !m.from) return [];
    const text = m.type === "text" ? m.text?.body
      : m.type === "interactive" ? (m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title)
      : m.type === "button" ? m.button?.text
      : m.type === "image" || m.type === "video" || m.type === "document" ? m[m.type]?.caption
      : null;
    const payload = m.interactive?.button_reply?.id ?? m.button?.payload ?? null;
    return [{ phoneNumberId, messageId: m.id, from: m.from, name: names.get(m.from) ?? null, text: text ?? "", buttonPayload: payload }];
  });
}
