import { featureOn, requireFeature } from "@/lib/feature-gate";
import { notFound } from "next/navigation";
import { PageHeader, TextLink } from "@/components/ui";
import { WaRuleEditor } from "@/components/WaRuleEditor";
import { aiAvailable } from "@/lib/ai";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export default async function NewWaRule({ searchParams }: { searchParams: Promise<{ number?: string }> }) {
  const user = await requireUser();  await requireFeature("whatsapp");
  const { number } = await searchParams;
  const n = await db.whatsAppNumber.findFirst({ where: { id: number ?? "", userId: user.id }, include: { rules: { select: { id: true, name: true, isDefault: true } } } });
  if (!n) notFound();
  return (
    <div>
      <PageHeader title="رد جديد في واتساب" desc={n.displayPhone} action={<TextLink href="/dashboard/whatsapp">→ رجوع</TextLink>} />
      <WaRuleEditor numberId={n.id} others={n.rules} aiReady={aiAvailable() && (await featureOn("ai"))}
        initial={n.rules.some((r) => r.isDefault) ? undefined : { id: "", numberId: n.id, name: "الترحيب", isDefault: true, keywords: [], replyText: "أهلاً {name} 👋 شكراً لتواصلك معنا! كيف نقدر نساعدك؟", imageUrl: null, buttons: [], aiMode: false, cooldownHours: 12 }} />
    </div>
  );
}
