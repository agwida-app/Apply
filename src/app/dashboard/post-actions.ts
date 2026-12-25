"use server";
import { requireUser } from "@/lib/session";
import { writePosts, PostInput } from "@/lib/postwriter";

export async function generatePosts(input: PostInput) {
  const user = await requireUser();
  if (!input.product?.trim() || !input.price?.trim()) return { error: "اكتب اسم المنتج وسعره" };
  const style = (["libyan", "fusha", "offer"] as const).includes(input.style) ? input.style : "libyan";
  return writePosts({ ...input, style, shop: user.name });
}
