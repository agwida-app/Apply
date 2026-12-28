"use server";
import { featureOn, requireFeature } from "@/lib/feature-gate";
import { FEATURE_OFF_MSG } from "@/lib/features";
import { syncSettings } from "@/lib/settings";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { logEvent } from "@/lib/events";
import { isDemoMode } from "@/lib/meta";
import { hasActiveSubscription, limitsFor } from "@/lib/plans";
import { requireUser } from "@/lib/session";
import { accountsCount } from "@/lib/usage";
import { handleWaMessage } from "@/lib/wa-engine";
import { exchangeWaCode, getPhoneInfo, registerNumber, subscribeWaba, unsubscribeWaba, WA_LIMITS } from "@/lib/whatsapp";

const PATH = "/dashboard/whatsapp";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function saveNumber(userId: string, d: { phoneNumberId: string; wabaId: string; token: string; displayPhone: string; verifiedName: string | null }) {
  const existing = await db.whatsAppNumber.findUnique({ where: { phoneNumberId: d.phoneNumberId } });
  if (existing && existing.userId !== userId) return { error: "هذا الرقم مربوط بحساب آخر في النظام. تواصل مع الدعم إن كان رقمك." };
  const data = { wabaId: d.wabaId, accessToken: encrypt(d.token), displayPhone: d.displayPhone, verifiedName: d.verifiedName, health: "ok", lastError: null, active: true };
  if (existing) await db.whatsAppNumber.update({ where: { id: existing.id }, data });
  else await db.whatsAppNumber.create({ data: { ...data, userId, phoneNumberId: d.phoneNumberId } });
  return {};
}

/** يُستدعى من المتصفح بعد انتهاء نافذة Embedded Signup */
export async function connectWhatsApp(input: { code: string; wabaId: string; phoneNumberId: string }): Promise<{ error?: string }> {
  const user = await requireUser();
  if (!(await featureOn("whatsapp"))) return { error: FEATURE_OFF_MSG };
  await syncSettings();
  if (!hasActiveSubscription(user)) return { error: "يجب تفعيل الاشتراك قبل ربط الحسابات." };
  if (!/^\d+$/.test(input.wabaId) || !/^\d+$/.test(input.phoneNumberId) || !input.code) return { error: "بيانات الربط غير مكتملة. أعد المحاولة." };
  const exists = await db.whatsAppNumber.findUnique({ where: { phoneNumberId: input.phoneNumberId } });
  if (!exists && (await accountsCount(user.id)) >= limitsFor(user).pages) return { error: "وصلت للحد الأقصى من الحسابات في باقتك. رقِّ الباقة لإضافة المزيد." };

  try {
    const token = await exchangeWaCode(input.code);
    await subscribeWaba(token, input.wabaId);
    await registerNumber(token, input.phoneNumberId, String(crypto.randomInt(100000, 1000000)));
    const info = await getPhoneInfo(token, input.phoneNumberId);
    const r = await saveNumber(user.id, { ...input, token, ...info });
    if (r.error) return r;
    await logEvent("info", "auth", `تم ربط رقم واتساب ${info.displayPhone}`, user.id);
  } catch (e) {
    await logEvent("error", "auth", `فشل ربط واتساب: ${errMsg(e)}`, user.id);
    return { error: "تعذر ربط رقم واتساب: " + errMsg(e) };
  }
  revalidatePath("/dashboard", "layout");
  return {};
}

/** الوضع التجريبي: رقم وهمي لتجربة الردود بدون Meta */
export async function connectDemoWhatsApp() {
  await requireFeature("whatsapp");
  const user = await requireUser();
  await syncSettings();
  if (!isDemoMode()) return;
  const phoneNumberId = "demo" + user.id;
  await saveNumber(user.id, { phoneNumberId, wabaId: "demo", token: "demo:wa", displayPhone: "+218 91 000 0000", verifiedName: "متجر تجريبي" });
  revalidatePath("/dashboard", "layout");
}

async function ownedNumber(id: string) {
  const user = await requireUser();
  await syncSettings();
  const n = await db.whatsAppNumber.findFirst({ where: { id, userId: user.id } });
  return n ? { user, n } : null;
}

export async function toggleWhatsApp(form: FormData) {
  const o = await ownedNumber(String(form.get("id")));
  if (!o) return;
  await db.whatsAppNumber.update({ where: { id: o.n.id }, data: { active: !o.n.active } });
  revalidatePath(PATH);
}

export async function removeWhatsApp(form: FormData) {
  const o = await ownedNumber(String(form.get("id")));
  if (!o) return;
  const others = await db.whatsAppNumber.count({ where: { wabaId: o.n.wabaId, id: { not: o.n.id } } });
  if (!others) await unsubscribeWaba(decrypt(o.n.accessToken), o.n.wabaId);
  await db.whatsAppNumber.delete({ where: { id: o.n.id } });
  revalidatePath("/dashboard", "layout");
  redirect(PATH);
}

// ---------- الردود ----------
export type WaRuleInput = {
  id?: string; numberId: string; name: string; keywords: string[]; isDefault: boolean; replyText: string;
  imageUrl?: string | null; buttons: { title: string; ruleId: string }[]; aiMode: boolean; cooldownHours: number;
};

export async function saveWaRule(input: WaRuleInput): Promise<{ error?: string; id?: string }> {
  if (!(await featureOn("whatsapp"))) return { error: FEATURE_OFF_MSG };
  const o = await ownedNumber(input.numberId);
  if (!o) return { error: "الرقم غير موجود" };
  const keywords = input.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 30);
  if (!input.isDefault && !keywords.length) return { error: "أضف كلمة مفتاحية واحدة على الأقل، أو اجعله الرد الافتراضي." };
  const text = input.replyText.trim();
  const img = input.imageUrl?.trim() && /^https?:\/\/\S+$/i.test(input.imageUrl.trim()) ? input.imageUrl.trim() : null;
  if (!text && !img && !input.aiMode) return { error: "اكتب نص الرد." };
  if ([...text].length > WA_LIMITS.text) return { error: `الرد لا يتجاوز ${WA_LIMITS.text} حرفاً.` };

  const own = new Set((await db.waRule.findMany({ where: { numberId: o.n.id }, select: { id: true } })).map((r) => r.id));
  const buttons = input.buttons
    .map((b) => ({ title: [...b.title.trim()].slice(0, WA_LIMITS.buttonTitle).join(""), ruleId: b.ruleId }))
    .filter((b) => b.title && own.has(b.ruleId) && b.ruleId !== input.id).slice(0, WA_LIMITS.buttons);
  if (buttons.length && [...text].length > WA_LIMITS.buttonText) return { error: `مع الأزرار لا يتجاوز النص ${WA_LIMITS.buttonText} حرفاً.` };

  const data = {
    name: input.name.trim().slice(0, 80) || (input.isDefault ? "الرد الافتراضي" : keywords[0]),
    keywords: JSON.stringify(keywords), isDefault: input.isDefault, replyText: text, imageUrl: img,
    buttons: JSON.stringify(buttons), aiMode: input.aiMode, cooldownHours: Math.max(0, Math.min(168, Math.round(input.cooldownHours) || 0)),
  };
  // رد افتراضي واحد فقط لكل رقم
  if (input.isDefault) await db.waRule.updateMany({ where: { numberId: o.n.id, isDefault: true, id: { not: input.id ?? "" } }, data: { isDefault: false } });

  if (input.id) {
    if (!own.has(input.id)) return { error: "الرد غير موجود" };
    await db.waRule.update({ where: { id: input.id }, data });
    revalidatePath(PATH);
    return { id: input.id };
  }
  const rule = await db.waRule.create({ data: { ...data, userId: o.user.id, numberId: o.n.id } });
  revalidatePath(PATH);
  return { id: rule.id };
}

export async function toggleWaRule(form: FormData) {
  const user = await requireUser();
  await syncSettings();
  const r = await db.waRule.findFirst({ where: { id: String(form.get("id")), userId: user.id } });
  if (!r) return;
  await db.waRule.update({ where: { id: r.id }, data: { enabled: !r.enabled } });
  revalidatePath(PATH);
}

export async function deleteWaRule(form: FormData) {
  const user = await requireUser();
  await syncSettings();
  await db.waRule.deleteMany({ where: { id: String(form.get("id")), userId: user.id } });
  revalidatePath(PATH);
}

/** الوضع التجريبي: محاكاة رسالة زبون على الرقم التجريبي */
export async function simulateWaMessage(form: FormData) {
  const o = await ownedNumber(String(form.get("numberId")));
  if (!o || !decrypt(o.n.accessToken).startsWith("demo:")) return;
  await handleWaMessage({
    phoneNumberId: o.n.phoneNumberId, messageId: "sim_" + crypto.randomUUID(),
    from: String(form.get("sameUser")) === "on" ? "218910000001" : "2189" + crypto.randomInt(10000000, 99999999),
    name: String(form.get("name") || "زبون تجريبي").slice(0, 60), text: String(form.get("text") || "").slice(0, 1000),
    buttonPayload: null,
  });
  revalidatePath(PATH);
}
