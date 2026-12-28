import type { User } from "@prisma/client";
import { db } from "@/lib/db";
import type { FeatureFlags } from "@/lib/features";
import { NO_NICHE, nicheById } from "@/lib/niches";

/** ما يحتاجه محرر النشر من بيانات العميل */
export async function publishEditorData(user: User, flags: FeatureFlags) {
  const [pages, templates] = await Promise.all([
    db.page.findMany({ where: { userId: user.id, active: true, platform: { in: ["facebook", "instagram"] } }, select: { id: true, name: true, platform: true }, orderBy: { platform: "asc" } }),
    db.messageTemplate.findMany({ where: { userId: user.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const n = flags.templates ? nicheById(user.niche) : undefined;
  return { pages, templates, ai: flags.ai, interactive: flags.messages, replyAllowed: flags.comments, blank: user.niche === NO_NICHE, suggest: n ? { replies: n.replies, dms: n.dms, keywords: n.keywords } : undefined };
}
