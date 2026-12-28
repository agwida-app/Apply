import Link from "next/link";
import { Empty, PageHeader } from "@/components/ui";
import { PublishEditor } from "@/components/PublishEditor";
import { featureFlags, requireFeature } from "@/lib/feature-gate";
import { requireUser } from "@/lib/session";
import { publishEditorData } from "../data";

export const maxDuration = 60; // إنستغرام يجهّز الصور قبل النشر

export default async function NewPost() {
  const user = await requireUser();
  await requireFeature("publish");
  const props = await publishEditorData(user, await featureFlags());
  return (
    <div>
      <PageHeader icon="calendar" title="منشور جديد" desc="اكتبه، اختر موعده، وجهّز رده التلقائي من الآن" />
      {props.pages.length ? <PublishEditor {...props} /> : <Empty title="اربط حساباً أولاً" desc="النشر متاح لصفحات فيسبوك وحسابات إنستغرام المربوطة." action={<Link href="/dashboard/accounts" className="btn-primary">ربط حساب</Link>} />}
    </div>
  );
}
