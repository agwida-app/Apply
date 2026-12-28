import Link from "next/link";
import { RuleEditor } from "@/components/RuleEditor";
import { Empty, PageHeader } from "@/components/ui";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { NO_NICHE, nicheById } from "@/lib/niches";

export default async function NewRule() {
  const user = await requireUser();
  const [pages, templates] = await Promise.all([
    db.page.findMany({ where: { userId: user.id, active: true }, select: { id: true, name: true, platform: true } }),
    db.messageTemplate.findMany({ where: { userId: user.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="إضافة منشور" desc="اختر المنشور ثم حدد الرد والرسالة الخاصة" />
      {pages.length === 0
        ? <Empty title="اربط حساباً أولاً" desc="يجب ربط صفحة فيسبوك أو حساب إنستغرام قبل إضافة منشور." action={<Link href="/dashboard/accounts" className="btn-primary">ربط حساب</Link>} />
        : <RuleEditor pages={pages} templates={templates} blank={user.niche === NO_NICHE} suggest={(() => { const n = nicheById(user.niche); return n ? { replies: n.replies, dms: n.dms, keywords: n.keywords } : undefined; })()} />}
    </div>
  );
}
