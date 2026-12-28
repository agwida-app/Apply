import { featureOn, requireFeature } from "@/lib/feature-gate";
import { notFound } from "next/navigation";
import { PageHeader, TextLink } from "@/components/ui";
import { WaRuleEditor } from "@/components/WaRuleEditor";
import { aiAvailable } from "@/lib/ai";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { parseList } from "@/lib/text";
import { parseButtons } from "@/lib/wa-engine";

export default async function EditWaRule({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();  await requireFeature("whatsapp");
  const { id } = await params;
  const r = await db.waRule.findFirst({ where: { id, userId: user.id }, include: { number: { include: { rules: { select: { id: true, name: true } } } } } });
  if (!r) notFound();
  return (
    <div>
      <PageHeader title={r.name} desc={r.number.displayPhone} action={<TextLink href="/dashboard/whatsapp">→ رجوع</TextLink>} />
      <WaRuleEditor numberId={r.numberId} others={r.number.rules.filter((x) => x.id !== r.id)} aiReady={aiAvailable() && (await featureOn("ai"))}
        initial={{ id: r.id, numberId: r.numberId, name: r.name, isDefault: r.isDefault, keywords: parseList(r.keywords), replyText: r.replyText,
          imageUrl: r.imageUrl, buttons: parseButtons(r.buttons), aiMode: r.aiMode, cooldownHours: r.cooldownHours }} />
    </div>
  );
}
