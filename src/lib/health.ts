/** فحوصات جاهزية المنصة: ما المضبوط وما الناقص قبل الإطلاق */
import { db } from "./db";
import { aiConfigured } from "./ai";
import { plutuConfigured } from "./plutu";

export type Check = { label: string; ok: boolean; warn?: boolean; detail: string };

export async function systemChecks(): Promise<{ checks: Check[]; lastWebhook: Date | null; lastWa: Date | null }> {
  const [lastComment, lastWa, dbOk] = await Promise.all([
    db.replyLog.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.waLog.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    db.$queryRaw`select 1`.then(() => true).catch(() => false),
  ]);
  const env = (k: string) => !!process.env[k];
  const demo = process.env.DEMO_MODE === "true";
  const checks: Check[] = [
    { label: "قاعدة البيانات", ok: dbOk, detail: dbOk ? "متصلة وتعمل" : "تعذر الاتصال" },
    { label: "تطبيق Meta (فيسبوك/إنستغرام)", ok: env("META_APP_ID") && env("META_APP_SECRET"), detail: env("META_APP_ID") ? (env("META_APP_SECRET") ? "مربوط" : "ينقص App Secret") : "لم يُضف App ID بعد" },
    { label: "واتساب للأعمال", ok: env("META_WA_CONFIG_ID"), warn: !env("META_WA_CONFIG_ID"), detail: env("META_WA_CONFIG_ID") ? "مضبوط" : "ينقص META_WA_CONFIG_ID" },
    { label: "تيك توك", ok: env("TIKTOK_CLIENT_KEY"), warn: true, detail: env("TIKTOK_CLIENT_KEY") ? "مضبوط" : "غير مربوط (اختياري)" },
    { label: "الذكاء الاصطناعي", ok: aiConfigured(), detail: aiConfigured() ? "مفتاح Anthropic مضبوط" : demo ? "يعمل بردود تجريبية فقط" : "غير مفعّل" },
    { label: "الدفع المحلي (Plutu)", ok: plutuConfigured(), detail: plutuConfigured() ? "مربوط بحساب حقيقي" : "وضع تجريبي — لا تُقبض أموال حقيقية" },
    { label: "الوضع التجريبي", ok: !demo, detail: demo ? "مفعّل: يجب إيقافه قبل مراجعة Meta والإطلاق" : "متوقف ✓" },
    { label: "مهام التشغيل الدوري", ok: env("CRON_SECRET"), detail: env("CRON_SECRET") ? "الملخص اليومي 9 مساءً · المتابعات تحتاج تشغيلاً كل دقيقة" : "ينقص CRON_SECRET" },
    { label: "معلومات التحويل البنكي", ok: env("BANK_TRANSFER_INFO"), warn: true, detail: env("BANK_TRANSFER_INFO") ? "تظهر للعملاء" : "لم تُضف بعد (تظهر في الدفع اليدوي)" },
  ];
  return { checks, lastWebhook: lastComment?.createdAt ?? null, lastWa: lastWa?.createdAt ?? null };
}
