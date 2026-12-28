"use server";
import { featureOn } from "@/lib/feature-gate";
import { FEATURE_OFF_MSG } from "@/lib/features";
import { requireUser } from "@/lib/session";
import { writePosts, PostInput } from "@/lib/postwriter";

export async function generatePosts(input: PostInput) {
  const user = await requireUser();
  if (!(await featureOn("postWriter"))) return { error: FEATURE_OFF_MSG };
  if (!input.product?.trim() || !input.price?.trim()) return { error: "اكتب اسم المنتج وسعره" };
  const style = (["libyan", "fusha", "offer"] as const).includes(input.style) ? input.style : "libyan";
  return writePosts({ ...input, style, shop: user.name });
}
