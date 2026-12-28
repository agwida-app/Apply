/** فحص إعدادات الرد وتجهيزها للحفظ: مشترك بين «إضافة منشور» و«النشر والجدولة» */
import { db } from "./db";
import { replyMaxLength, supportsPrivateReply } from "./platforms";

export type ReplyInput = {
  name?: string; publicReply: boolean; replyVariants: string[]; privateReply: boolean; dmMessage: string;
  keywords: string[]; oncePerUser: boolean; delaySeconds: number; aiMode?: boolean; dmTemplateId?: string | null;
};

export async function buildRuleData(userId: string, platform: string, input: ReplyInput) {
  const variants = input.replyVariants.map((v) => v.trim()).filter(Boolean).slice(0, 10);
  const privateReply = input.privateReply && supportsPrivateReply(platform);
  const dm = input.dmMessage.trim();
  const max = replyMaxLength(platform);
  if (variants.some((v) => [...v].length > max)) return { error: `الرد في ${platform === "tiktok" ? "تيك توك" : "هذه المنصة"} لا يتجاوز ${max} حرفاً.` };
  if (input.publicReply && !variants.length) return { error: "اكتب نص الرد العلني أو أوقف خيار الرد العلني." };
  const tplId = input.dmTemplateId && supportsPrivateReply(platform)
    ? (await db.messageTemplate.findFirst({ where: { id: input.dmTemplateId, userId }, select: { id: true } }))?.id ?? null
    : null;
  if (privateReply && !dm && !tplId) return { error: "اكتب نص الرسالة الخاصة أو اختر رسالة تفاعلية، أو أوقف خيار الرسالة الخاصة." };
  if (!input.publicReply && !privateReply) return { error: "فعّل الرد العلني أو الرسالة الخاصة على الأقل." };
  if (dm.length > 2000 || variants.some((v) => v.length > 2000)) return { error: "النص طويل جداً (الحد 2000 حرف)." };
  return { data: {
    name: input.name?.trim() || null, publicReply: input.publicReply, replyVariants: JSON.stringify(variants),
    privateReply, dmMessage: dm || null,
    keywords: JSON.stringify(input.keywords.map((k) => k.trim()).filter(Boolean).slice(0, 30)),
    aiMode: !!input.aiMode, dmTemplateId: tplId,
    oncePerUser: input.oncePerUser, delaySeconds: Math.max(0, Math.min(3600, Math.round(input.delaySeconds) || 0)),
  } };
}
