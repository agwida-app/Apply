import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { PublishEditor } from "@/components/PublishEditor";
import { db } from "@/lib/db";
import { featureFlags, requireFeature } from "@/lib/feature-gate";
import { requireUser } from "@/lib/session";
import { publishEditorData } from "../data";

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  await requireFeature("publish");
  const post = await db.scheduledPost.findFirst({ where: { id: (await params).id, userId: user.id, status: "scheduled" }, include: { targets: true } });
  if (!post || post.targets.some((t) => t.status !== "pending" || t.attempts)) redirect("/dashboard/publish");
  const props = await publishEditorData(user, await featureFlags());
  return (
    <div>
      <PageHeader icon="calendar" title="تعديل المنشور المجدول" desc="يمكنك التعديل حتى لحظة النشر" />
      <PublishEditor {...props} initial={{
        id: post.id, name: post.name ?? "", text: post.text, images: JSON.parse(post.images), pageIds: post.targets.map((t) => t.pageId),
        when: new Date(post.scheduledAt.getTime() + 2 * 3600e3).toISOString().slice(0, 16), reply: post.reply ? JSON.parse(post.reply) : null,
      }} />
    </div>
  );
}
