/** توحيد النص العربي للمطابقة: إزالة التشكيل وتوحيد الألف والياء والتاء المربوطة */
export function normalizeArabic(s: string) {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/** مطابقة متسامحة: تتجاهل تكرار الحروف (سعرررر) وعلامات الترقيم */
export function normalizeLoose(s: string) {
  return normalizeArabic(s).replace(/[^\p{L}\p{N} ]/gu, " ").replace(/(\p{L})\1+/gu, "$1").replace(/\s+/g, " ").trim();
}

/**
 * مجموعات المعاني باللهجة الليبية والعربية: إذا كتب العميل كلمة من مجموعة كلمة مفتاحية،
 * تُقبل كل صيغها. مثال: الكلمة «السعر» تطابق «بكم» و«قداش» و«كم سومه».
 */
export const SYNONYM_GROUPS: { id: string; label: string; words: string[] }[] = [
  { id: "price", label: "السعر", words: ["سعر", "السعر", "الاسعار", "اسعار", "بكم", "بكام", "قداش", "قديش", "كم سعر", "كم سعره", "كم سعرها", "سومه", "سومها", "السوم", "كم سوم", "شحال", "الثمن", "ثمن", "كم ثمن", "تمن", "price", "prix", "how much"] },
  { id: "order", label: "الطلب", words: ["نبي نطلب", "نبي نشري", "نبي نشريه", "نبيه", "نبيها", "نبي واحد", "نطلب", "اطلب", "طلب", "نحجز", "احجز", "حجز", "نشري", "اشتري", "نشتري", "order", "نبي نوصي", "نوصي"] },
  { id: "delivery", label: "التوصيل", words: ["توصيل", "التوصيل", "يوصل", "توصلو", "توصلوا", "توصلون", "شحن", "الشحن", "delivery", "دليفري", "يجي لين", "توصل لين"] },
  { id: "available", label: "التوفر", words: ["متوفر", "متوفره", "موجود", "موجوده", "فيه", "فيها", "كاين", "متاح", "متاحه", "باقي", "ما زال", "مازال", "available"] },
  { id: "size", label: "المقاسات", words: ["مقاس", "مقاسات", "المقاس", "قياس", "القياس", "نمره", "size", "سايز"] },
  { id: "location", label: "المكان", words: ["وين", "وين مكانكم", "مكانكم", "العنوان", "عنوانكم", "موقعكم", "الموقع", "location", "لوكيشن", "فين"] },
  { id: "details", label: "التفاصيل", words: ["تفاصيل", "التفاصيل", "معلومات", "details", "info", "خاص", "الخاص", "انبوكس", "inbox"] },
];

const groupOf = (k: string) => {
  const n = normalizeLoose(k);
  return SYNONYM_GROUPS.find((g) => g.words.some((w) => normalizeLoose(w) === n));
};

/** هل يحتوي النص على كلمة من مجموعة معينة (مثلاً سؤال عن السعر)؟ */
export function hasIntent(text: string, groupId: string) {
  const t = ` ${normalizeLoose(text)} `;
  const g = SYNONYM_GROUPS.find((x) => x.id === groupId);
  return !!g?.words.some((w) => t.includes(` ${normalizeLoose(w)} `) || t.includes(` ${normalizeLoose(w).replace(/^ال/, "")} `));
}

export function matchesKeywords(text: string, keywords: string[]) {
  if (keywords.length === 0) return true;
  const t = normalizeArabic(text);
  const loose = ` ${normalizeLoose(text)} `;
  return keywords.some((k) => {
    if (!k.trim()) return false;
    if (t.includes(normalizeArabic(k)) || loose.includes(normalizeLoose(k))) return true;
    const g = groupOf(k);
    return !!g && g.words.some((w) => loose.includes(` ${normalizeLoose(w)} `) || loose.includes(` ${normalizeLoose(w)}`));
  });
}

/** استبدال المتغيرات في نص الرد: {name} = الاسم الأول للمعلّق */
export function renderTemplate(tpl: string, vars: { name?: string | null }) {
  const first = (vars.name ?? "").trim().split(/\s+/)[0] || "";
  // نحافظ على الأسطر الفارغة التي كتبها العميل، ونزيل فقط الفراغ الذي يتركه غياب الاسم
  let out = tpl.replace(/\{name\}|\{الاسم\}/g, first);
  if (!first) out = out.replace(/[ \t]+([،,.!؟:])/g, "$1");
  return out.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function parseList(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim()) : [];
  } catch {
    return [];
  }
}

export function pick<T>(arr: T[]): T | undefined {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** إزالة الرموز التعبيرية من نص يُعرض داخل الواجهة */
export const stripEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+ ?/gu, "").trim();
