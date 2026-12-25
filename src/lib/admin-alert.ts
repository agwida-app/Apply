/**
 * تنبيهات المدير على واتساب: دفعات، تحويلات بانتظار التأكيد، عملاء جدد، تمويل للتنفيذ، دعم، أخطاء، وملخص يومي.
 * الإرسال من رقم واتساب الشركة المربوط في التطبيق (يُختار من إعدادات المدير)، أو من متغيرات ADMIN_WA_*.
 * لا يرمي أخطاء أبداً: فشل التنبيه لا يجب أن يُفشل عملية الدفع أو التسجيل.
 */
import { db } from "./db";
import { decrypt } from "./crypto";
import { sendWaMessage, sendWaTemplate } from "./whatsapp";
import { libyaNow } from "./automation";

export const ALERT_KINDS = {
  payment: { label: "💰 دفعة ناجحة", desc: "كل اشتراك أو شحن محفظة يُدفع" },
  manual: { label: "⏳ تحويل يدوي ينتظر تأكيدك", desc: "عميل أرسل رقم عملية تحويل", urgent: true },
  boost: { label: "📣 تمويل مدفوع ينتظر الإطلاق", desc: "عليك إطلاق الإعلان", urgent: true },
  signup: { label: "🆕 عميل جديد", desc: "عند كل تسجيل" },
  ticket: { label: "✉️ رسالة دعم", desc: "رسالة جديدة أو رد من عميل" },
  error: { label: "🚨 مشكلة في النظام", desc: "أخطاء الربط والإرسال (مرة كل ساعة لكل مشكلة كحد أقصى)", urgent: true },
  daily: { label: "📊 ملخص يومي", desc: "إيرادات وتسجيلات ونشاط اليوم، 9 مساءً" },
} as const;
export type AlertKind = keyof typeof ALERT_KINDS;

export async function getAdminConfig() {
  return (await db.adminConfig.findUnique({ where: { id: "main" } })) ?? (await db.adminConfig.create({ data: { id: "main" } }));
}
export function alertsOn(cfg: { alerts: string }): Record<AlertKind, boolean> {
  let a: Partial<Record<AlertKind, boolean>> = {};
  try { a = JSON.parse(cfg.alerts || "{}"); } catch {}
  return Object.fromEntries((Object.keys(ALERT_KINDS) as AlertKind[]).map((k) => [k, a[k] ?? true])) as Record<AlertKind, boolean>;
}

const normPhone = (p: string) => p.replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "218");

/** من أين نرسل: رقم مختار من الأرقام المربوطة، أو متغيرات البيئة */
export async function alertSender(cfg?: { senderNumberId: string | null }) {
  const c = cfg ?? (await getAdminConfig());
  if (c.senderNumberId) {
    const n = await db.whatsAppNumber.findUnique({ where: { id: c.senderNumberId } });
    if (n?.active) return { token: decrypt(n.accessToken), phoneNumberId: n.phoneNumberId, label: `${n.verifiedName ?? ""} ${n.displayPhone}`.trim() };
  }
  if (process.env.ADMIN_WA_TOKEN && process.env.ADMIN_WA_PHONE_ID) return { token: process.env.ADMIN_WA_TOKEN, phoneNumberId: process.env.ADMIN_WA_PHONE_ID, label: "من إعدادات Vercel" };
  return null;
}

/** معامل القالب لا يقبل أسطراً جديدة ولا أكثر من 4 مسافات متتالية */
const templateParam = (s: string) => s.replace(/\s*\n+\s*/g, " · ").replace(/\s{4,}/g, "   ").slice(0, 1000);

/** رسالة من رقم واتساب الشركة إلى أي رقم (تذكيرات العملاء والعروض) */
export async function sendCompanyWhatsApp(phone: string, text: string) {
  const cfg = await getAdminConfig();
  const to = normPhone(phone);
  if (to.length < 9) throw new Error("رقم غير صالح");
  const s = await alertSender(cfg);
  if (!s) throw new Error("لا يوجد رقم واتساب للشركة");
  if (cfg.templateName) await sendWaTemplate(s.token, s.phoneNumberId, to, cfg.templateName, cfg.templateLang || "ar", [templateParam(text)]);
  else await sendWaMessage(s.token, s.phoneNumberId, to, { text: text.slice(0, 4000) });
}

async function deliver(text: string, cfg: Awaited<ReturnType<typeof getAdminConfig>>) {
  const to = cfg.alertPhone ? normPhone(cfg.alertPhone) : "";
  if (!to) throw new Error("لم يُحدد رقم المدير");
  const s = await alertSender(cfg);
  if (!s) throw new Error("لا يوجد رقم واتساب للإرسال");
  if (cfg.templateName) await sendWaTemplate(s.token, s.phoneNumberId, to, cfg.templateName, cfg.templateLang || "ar", [templateParam(text)]);
  else await sendWaMessage(s.token, s.phoneNumberId, to, { text });
}

function inQuiet(cfg: { quietFrom: number | null; quietTo: number | null }) {
  if (cfg.quietFrom == null || cfg.quietTo == null || cfg.quietFrom === cfg.quietTo) return false;
  const h = Math.floor(libyaNow().minutes / 60);
  return cfg.quietFrom < cfg.quietTo ? h >= cfg.quietFrom && h < cfg.quietTo : h >= cfg.quietFrom || h < cfg.quietTo;
}

export async function adminAlert(kind: AlertKind, text: string, opts: { href?: string; key?: string; force?: boolean } = {}) {
  try {
    const cfg = await getAdminConfig();
    if (!opts.force && !alertsOn(cfg)[kind]) return false;
    if (opts.key && (await db.adminAlert.findFirst({ where: { kind, key: opts.key, createdAt: { gte: new Date(Date.now() - 3600e3) } } }))) return false;
    const body = `${text}${opts.href ? `\n${process.env.APP_URL ?? ""}${opts.href}` : ""}`.slice(0, 3500);
    if (!opts.force && inQuiet(cfg) && !("urgent" in ALERT_KINDS[kind])) {
      await db.adminAlert.create({ data: { kind, text: body, key: opts.key, status: "skipped", error: "ساعات الهدوء" } });
      return false;
    }
    try {
      await deliver(body, cfg);
      await db.adminAlert.create({ data: { kind, text: body, key: opts.key, status: "sent" } });
      return true;
    } catch (e) {
      await db.adminAlert.create({ data: { kind, text: body, key: opts.key, status: "failed", error: (e as Error).message.slice(0, 500) } });
      return false;
    }
  } catch (e) {
    console.error("adminAlert", e);
    return false;
  }
}

const lyd = (n: number) => `${Math.round(n * 100) / 100} د.ل`;
const KIND_LABEL: Record<string, string> = { subscription: "اشتراك", boost: "تمويل منشور", wallet: "شحن محفظة" };
const PROV: Record<string, string> = { sadad: "سداد", edfali: "إدفع لي", cards: "بطاقة", manual: "تحويل", stripe: "Stripe", wallet: "المحفظة" };

/** تنبيه الدفع: يُستدعى بعد markPaymentPaid */
export async function alertPayment(paymentId: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { user: { select: { name: true, isDemo: true } } } });
  if (!p || p.user.isDemo) return;
  const amount = p.currency === "LYD" ? lyd(p.amount) : `${p.amount} ${p.currency}`;
  if (p.kind === "boost") return adminAlert("boost", `📣 تمويل مدفوع ينتظر الإطلاق\n${p.user.name} دفع ${amount} (${PROV[p.provider] ?? p.provider})`, { href: "/admin/boosts" });
  if (p.provider === "wallet") return; // الدفع من المحفظة ليس دخلاً جديداً
  return adminAlert("payment", `💰 دفعة ناجحة ${amount}\n${p.user.name} · ${KIND_LABEL[p.kind] ?? p.kind} · ${PROV[p.provider] ?? p.provider}`, { href: `/admin/clients/${p.userId}` });
}

export async function alertManualPayment(paymentId: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { user: { select: { name: true } } } });
  if (!p) return;
  return adminAlert("manual", `⏳ تحويل ينتظر تأكيدك\n${p.user.name} حوّل ${lyd(p.amount)} (${KIND_LABEL[p.kind] ?? p.kind})${p.reference ? `\nرقم العملية: ${p.reference}` : ""}`, { href: "/admin/payments" });
}

/** ملخص المدير اليومي */
export async function adminDailySummary() {
  const { startOfLibyaDay } = await import("./summary");
  const since = startOfLibyaDay();
  const paid = { status: "paid", currency: "LYD", provider: { not: "wallet" }, paidAt: { gte: since } };
  const [rev, pays, signups, replies, orders, pending, boosts, errors, active] = await Promise.all([
    db.payment.aggregate({ where: paid, _sum: { amount: true } }),
    db.payment.count({ where: paid }),
    db.user.count({ where: { isDemo: false, createdAt: { gte: since } } }),
    db.replyLog.count({ where: { status: { in: ["done", "partial"] }, createdAt: { gte: since } } }),
    db.order.count({ where: { createdAt: { gte: since } } }),
    db.payment.count({ where: { provider: "manual", status: "pending" } }),
    db.boostOrder.count({ where: { status: "paid" } }),
    db.systemEvent.count({ where: { level: "error", createdAt: { gte: since } } }),
    db.user.count({ where: { isDemo: false, subscriptionStatus: "active", subscriptionEndsAt: { gt: new Date() } } }),
  ]);
  const lines = [
    "📊 ملخص One Click اليوم",
    `💰 الإيرادات: ${lyd(rev._sum.amount ?? 0)} (${pays} دفعة)`,
    `🆕 عملاء جدد: ${signups} · مشتركون: ${active}`,
    `💬 ردود: ${replies.toLocaleString("en")} · 🛒 طلبات: ${orders}`,
  ];
  if (pending || boosts) lines.push(`⚠️ ينتظرك: ${pending} تحويل، ${boosts} تمويل`);
  if (errors) lines.push(`🚨 أخطاء اليوم: ${errors}`);
  return adminAlert("daily", lines.join("\n"), { href: "/admin" });
}
