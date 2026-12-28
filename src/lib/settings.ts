/**
 * إعدادات يعدلها المدير من لوحته: أسعار الباقات وحدودها، خصومات المدد، الإحالة، المسوقون، تذكيرات التجديد.
 * تُخزن في AppSetting وتُطبق على كائن PLANS في الذاكرة (تحديث كل 30 ثانية) حتى يبقى باقي الكود كما هو.
 */
import { db } from "./db";
import { ALL_ON, FeatureFlags } from "./features";
import { DURATIONS, PLANS, PlanId } from "./plans";

export type PlanOverride = { priceLyd: number; price: number; pages: number; rules: number; repliesPerMonth: number; aiRepliesPerMonth: number };
export type Settings = {
  plans: Partial<Record<PlanId, Partial<PlanOverride>>>;
  durations: Record<"3" | "6" | "12", number>; // نسبة الخصم %
  referral: { percent: number; bonusDays: number };
  affiliate: { percent: number; months: number; minPayout: number; customerDiscount: number };
  renewal: { before: boolean; onDay: boolean; after: boolean; message: string; comebackCoupon: string };
  /** تشغيل وإيقاف المزايا لكل العملاء */
  features: FeatureFlags;
};

export const DEFAULT_RENEWAL_MSG = "مرحباً {name} 👋 اشتراكك في One Click {when}. جدّد الآن حتى لا تتوقف الردود على زبائنك:\n{link}";

const BASE: Record<PlanId, PlanOverride & { features: string[] }> = JSON.parse(JSON.stringify(PLANS));
export const DEFAULTS: Settings = {
  plans: {},
  durations: { "3": 5, "6": 10, "12": 20 },
  referral: { percent: 100, bonusDays: 7 },
  affiliate: { percent: 20, months: 12, minPayout: 100, customerDiscount: 10 },
  renewal: { before: true, onDay: true, after: true, message: DEFAULT_RENEWAL_MSG, comebackCoupon: "" },
  features: ALL_ON,
};

let cache: { at: number; value: Settings } | null = null;

export async function getSettings(fresh = false): Promise<Settings> {
  if (!fresh && cache && Date.now() - cache.at < 30_000) return cache.value;
  let stored: Partial<Settings> = {};
  try {
    const row = await db.appSetting.findUnique({ where: { key: "main" } });
    if (row) stored = JSON.parse(row.value);
  } catch { /* الجدول غير موجود بعد: القيم الافتراضية */ }
  const value: Settings = {
    plans: stored.plans ?? {},
    durations: { ...DEFAULTS.durations, ...stored.durations },
    referral: { ...DEFAULTS.referral, ...stored.referral },
    affiliate: { ...DEFAULTS.affiliate, ...stored.affiliate },
    renewal: { ...DEFAULTS.renewal, ...stored.renewal },
    features: { ...ALL_ON, ...stored.features },
  };
  apply(value);
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(patch: Partial<Settings>) {
  const cur = await getSettings(true);
  const next = { ...cur, ...patch };
  await db.appSetting.upsert({ where: { key: "main" }, update: { value: JSON.stringify(next) }, create: { key: "main", value: JSON.stringify(next) } });
  cache = null;
  return getSettings(true);
}

const n = (x: number) => x.toLocaleString("en");
function planLines(id: PlanId, p: PlanOverride, on: FeatureFlags) {
  const pages = p.pages === 1 ? "صفحة واحدة" : `${p.pages} صفحات`;
  const ai = on.ai && p.aiRepliesPerMonth ? `${n(p.aiRepliesPerMonth)} رد ذكي` : null;
  const lines: Record<PlanId, (string | null)[]> = {
    starter: [pages, `${p.rules} منشورات نشطة`, `${n(p.repliesPerMonth)} رد شهرياً`, "رد علني + رسالة خاصة", ai],
    pro: [`${p.pages} حسابات (${on.tiktok ? "فيسبوك، إنستغرام، تيك توك" : "فيسبوك، إنستغرام"})`, `${p.rules} منشور نشط`, `${n(p.repliesPerMonth)} رد شهرياً`, "كلمات مفتاحية وردود متعددة", ai && `${ai} بالذكاء الاصطناعي`],
    business: [pages, `${p.rules} منشور نشط`, `${n(p.repliesPerMonth)} رد شهرياً`, ai, "دعم أولوية"],
    agency: ["لمديري الصفحات والمسوقين", `${p.pages} صفحة لعملائك من حساب واحد`, "تصنيف الصفحات حسب العميل", `${n(p.rules)} منشور نشط`, ai, "دعم أولوية على واتساب"],
  };
  return lines[id].filter(Boolean) as string[];
}

function apply(s: Settings) {
  for (const id of Object.keys(BASE) as PlanId[]) {
    const o = s.plans[id] ?? {};
    const merged: PlanOverride = { ...BASE[id], ...Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === "number" && v >= 0)) };
    Object.assign(PLANS[id], merged, { features: Object.keys(o).length || !s.features.ai || !s.features.tiktok ? planLines(id, merged, s.features) : BASE[id].features });
  }
  for (const d of DURATIONS) if (d.months > 1) d.discount = Math.min(90, Math.max(0, s.durations[String(d.months) as "3"] ?? 0)) / 100;
}

/** يُستدعى في بداية الصفحات والإجراءات التي تعتمد على الأسعار أو الحدود */
export const syncSettings = () => getSettings().then(() => undefined);
