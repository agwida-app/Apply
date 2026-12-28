/** كاتب المنشورات: بالذكاء الاصطناعي إن كان مفعّلاً، وإلا بقوالب جاهزة بالعامية الليبية */
import { featureOn } from "./feature-gate";
import { aiConfigured, writePostsAi } from "./ai";

export type PostInput = { product: string; price: string; oldPrice?: string; details?: string; options?: string; style: "libyan" | "fusha" | "offer"; shop?: string };

const pick = <T,>(a: T[], i: number) => a[i % a.length];

export function templatePosts(p: PostInput): string[] {
  const price = `${p.price} د.ل`;
  const old = p.oldPrice ? ` بدل ${p.oldPrice} د.ل` : "";
  const details = (p.details ?? "").split(/[\n،,]+/).map((x) => x.trim()).filter(Boolean).slice(0, 3);
  const opts = p.options?.trim();
  const tags = "#طرابلس #بنغازي #مصراتة #ليبيا";
  if (p.style === "fusha") {
    return [0, 1, 2].map((i) => [
      pick([`✨ وصل حديثاً: ${p.product}`, `🌟 ${p.product} — جودة تستحق`, `🛍 اكتشف ${p.product}`], i),
      ...details.map((d) => `✔️ ${d}`),
      opts ? `📏 المتوفر: ${opts}` : "",
      `💰 السعر: ${price}${old}`,
      "🚚 التوصيل متاح لجميع المدن",
      pick(["للطلب اكتب «السعر» في التعليقات أو راسلنا على الخاص 👇", "اترك تعليقاً «تم» وسنتواصل معك فوراً 👇", "راسلنا الآن لحجز قطعتك 📩"], i),
      tags,
    ].filter(Boolean).join("\n"));
  }
  if (p.style === "offer") {
    return [0, 1, 2].map((i) => [
      pick([`🔥🔥 عرض ما يتعاودش! 🔥🔥`, `⏰ تخفيض لفترة محدودة!`, `💥 الحق روحك قبل ما يخلص!`], i),
      `${p.product} ${p.oldPrice ? `من ${p.oldPrice} د.ل ` : ""}بـ ${price} بس!`,
      ...details.map((d) => `✅ ${d}`),
      opts ? `📏 ${opts}` : "",
      "🚚 توصيل لكل المدن",
      pick(["الكمية محدودة، علّق «السعر» توا 👇", "اكتب «نبي» في التعليقات ونحجزلك 👇", "ابعتلنا على الخاص قبل ما يخلص 📩"], i),
      tags,
    ].filter(Boolean).join("\n"));
  }
  return [0, 1, 2].map((i) => [
    pick([`🔥 وصل الجديد! 🔥`, `😍 ${p.product} وصل وبكميات محدودة`, `✨ شن رايكم في هذا؟ ✨`], i),
    i === 1 ? "" : `${p.product} 👌`,
    ...details.map((d) => `✅ ${d}`),
    opts ? `📏 المتوفر: ${opts}` : "",
    `💰 السعر: ${price}${old} بس!`,
    "🚚 توصيل لكل المدن",
    pick(["علّق «السعر» أو ابعتلنا على الخاص 👇", "اللي يبي يكتب «تم» ونتواصلوا معاه 👇", "ابعتلنا على الخاص ونسجلولك طلبك 📩"], i),
    tags,
  ].filter(Boolean).join("\n"));
}

export async function writePosts(p: PostInput): Promise<{ posts: string[]; ai: boolean }> {
  if (aiConfigured() && (await featureOn("ai"))) {
    try { const posts = await writePostsAi(p); if (posts.length) return { posts, ai: true }; } catch { /* نرجع للقوالب */ }
  }
  return { posts: templatePosts(p), ai: false };
}
