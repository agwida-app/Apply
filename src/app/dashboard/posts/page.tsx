import { PageHeader } from "@/components/ui";
import { PostWriter } from "@/components/PostWriter";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function Posts() {
  const user = await requireUser();
  const products = await db.product.findMany({ where: { userId: user.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }], select: { id: true, name: true, price: true, oldPrice: true, description: true, options: true }, take: 100 });
  return (
    <div>
      <PageHeader title="✍️ كاتب المنشورات" desc="اكتب اسم المنتج وسعره، وخذ منشور بيع جاهزاً للنشر" />
      <PostWriter products={products} />
    </div>
  );
}
