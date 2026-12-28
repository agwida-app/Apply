/** حدود المنشورات: تُستخدم في المحرر وفي الخادم */
export type PostImage = { url: string; w: number; h: number };
export const MAX_IMAGES = 10;
export const IG_CAPTION_MAX = 2200;
export const FB_TEXT_MAX = 5000;
/** إنستغرام يقبل النسب بين 4:5 و 1.91:1 */
export const igRatioOk = (i: { w: number; h: number }) => i.w / i.h >= 0.795 && i.w / i.h <= 1.915;

export function postProblem(p: { text: string; images: PostImage[]; platforms: string[] }): string | null {
  const ig = p.platforms.includes("instagram");
  if (!p.platforms.length) return "اختر حساباً واحداً على الأقل.";
  if (!p.text.trim() && !p.images.length) return "اكتب نص المنشور أو أضف صورة.";
  if (ig && !p.images.length) return "إنستغرام لا يقبل منشوراً بلا صورة. أضف صورة أو ألغِ اختيار حساب إنستغرام.";
  if (p.images.length > MAX_IMAGES) return `الحد ${MAX_IMAGES} صور في المنشور.`;
  if (p.text.length > (ig ? IG_CAPTION_MAX : FB_TEXT_MAX)) return `النص طويل: الحد ${ig ? `${IG_CAPTION_MAX} حرف في إنستغرام` : `${FB_TEXT_MAX} حرف`}.`;
  if (ig && (p.text.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0) > 30) return "إنستغرام يسمح بـ 30 هاشتاغ كحد أقصى.";
  if (ig && p.images.some((i) => !igRatioOk(i))) return "إحدى الصور أطول أو أعرض مما يقبله إنستغرام. اضغط «ضبط المقاس».";
  return null;
}
