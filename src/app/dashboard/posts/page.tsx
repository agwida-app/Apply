import { featureOn, requireFeature } from "@/lib/feature-gate";
import { PageHeader } from "@/components/ui";
import { PostWriter } from "@/components/PostWriter";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function Posts() {
  const user = await requireUser();  await requireFeature("postWriter");
  const products = await db.product.findMany({ where: { userId: user.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true, name: true, price: true, oldPrice: true, description: true, options: true }, take: 100 });
  return (
    <div>
      <PageHeader icon="write" title="كاتب المنشورات" desc="اكتب اسم المنتج وسعره، وخذ منشور بيع جاهزاً للنشر" />
      <PostWriter products={products} canPublish={await featureOn("publish")} />
    </div>
  );
}
