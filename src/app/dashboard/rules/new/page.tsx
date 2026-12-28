import { featureFlags, requireFeature } from "@/lib/feature-gate";
import Link from "next/link";
import { RuleEditor } from "@/components/RuleEditor";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { NO_NICHE, nicheById } from "@/lib/niches";

export default async function NewRule() {
  const user = await requireUser();  await requireFeature("comments");
  const flags = await featureFlags();
  const [pages, templates] = await Promise.all([
    db.page.findMany({ where: { userId: user.id, active: true, ...(flags.tiktok ? {} : { platform: { not: "tiktok" } }) }, select: { id: true, name: true, platform: true } }),
    db.messageTemplate.findMany({ where: { userId: user.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="إضافة منشور" desc="اختر المنشور ثم حدد الرد والرسالة الخاصة" />
      {pages.length === 0
        ? <Empty title="اربط حساباً أولاً" desc="يجب ربط صفحة فيسبوك أو حساب إنستغرام قبل إضافة منشور." action={<Link href="/dashboard/accounts" className="btn-primary">ربط حساب</Link>} />
        : <RuleEditor pages={pages} templates={templates} ai={flags.ai} interactive={flags.messages} blank={user.niche === NO_NICHE} suggest={(() => { const n = flags.templates ? nicheById(user.niche) : undefined; return n ? { replies: n.replies, dms: n.dms, keywords: n.keywords } : undefined; })()} />}
    </div>
  );
}
