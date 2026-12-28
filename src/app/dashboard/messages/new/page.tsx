import { requireFeature } from "@/lib/feature-gate";
import { TemplateEditor } from "@/components/TemplateEditor";
import { PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { toTemplateData } from "@/lib/messenger";
import { requireUser } from "@/lib/session";

export default async function NewTemplate() {
  const user = await requireUser();  await requireFeature("messages");
  const [others, pages] = await Promise.all([
    db.messageTemplate.findMany({ where: { userId: user.id } }),
    db.page.findMany({ where: { userId: user.id, platform: { not: "tiktok" } }, select: { id: true, name: true, platform: true }, orderBy: { createdAt: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="رسالة تفاعلية جديدة" />
      <TemplateEditor others={others.map(toTemplateData)} pages={pages} />
    </div>
  );
}
