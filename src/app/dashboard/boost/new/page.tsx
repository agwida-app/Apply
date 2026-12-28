import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Alert, PageHeader, PlatformIcon, fmtDate } from "@/components/ui";
import { BOOST_PLATFORMS, daysLabel } from "@/lib/boost";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { listPostsFor } from "@/lib/platforms";
import { requireUser } from "@/lib/session";
import { createBoostOrder } from "../../boost-actions";

const ERRORS: Record<string, string> = {
  package: "اختر باقة من الباقات المتاحة.",
  post: "لم نجد هذا المنشور في صفحتك.",
  posts: "تعذر جلب منشورات الصفحة، حاول مرة أخرى.",
};

export default async function NewBoost({ searchParams }: { searchParams: Promise<{ page?: string; post?: string; error?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();  await requireFeature("boost");
  const page = await db.page.findFirst({ where: { id: q.page ?? "", userId: user.id, active: true, platform: { in: [...BOOST_PLATFORMS] } } });
  if (!page || !q.post) redirect("/dashboard/boost");
  const [packages, posts] = await Promise.all([
    db.boostPackage.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { priceLyd: "asc" }] }),
    listPostsFor(page).catch(() => null),
  ]);
  const post = posts?.find((p) => p.id === q.post);
  if (posts && !post) redirect("/dashboard/boost");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="تمويل منشور" desc="اختر الباقة المناسبة، ونتولى نحن إعداد الإعلان ونشره" action={<Link href={`/dashboard/boost?page=${page.id}`} className="btn-ghost">رجوع</Link>} />
      {q.error && <div className="mb-4"><Alert tone="red">{ERRORS[q.error] ?? "حدث خطأ"}</Alert></div>}

      <form action={createBoostOrder} className="space-y-4">
        <input type="hidden" name="pageId" value={page.id} />
        <input type="hidden" name="postId" value={q.post} />

        <div className="card flex gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {post?.image ? <img src={post.image} alt="" className="h-24 w-24 shrink-0 rounded-xl object-cover" /> : <div className="grid h-24 w-24 shrink-0 place-items-center rounded-xl text-3xl" style={{ background: "var(--surface-2)" }}><Icon name="post" /></div>}
          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2 text-sm font-bold"><PlatformIcon platform={page.platform} />{page.name}</div>
            <p className="line-clamp-4 whitespace-pre-line text-sm">{post ? post.text || "بدون نص" : "تعذر عرض المنشور الآن"}</p>
            {post && <div className="faint mt-1 text-xs">{fmtDate(new Date(post.createdAt))}{post.permalink && <> · <a href={post.permalink} target="_blank" rel="noreferrer" className="hover:underline">فتح المنشور</a></>}</div>}
          </div>
        </div>

        <div className="card">
          <div className="mb-3 font-bold">1. اختر الباقة</div>
          {packages.length === 0 ? <p className="muted text-sm">لا توجد باقات متاحة حالياً.</p> : (
            <div className="grid gap-2 sm:grid-cols-2">
              {packages.map((p, i) => (
                <label key={p.id} className="flex cursor-pointer gap-3 rounded-xl border p-3 has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50/60 has-[:checked]:ring-4 has-[:checked]:ring-brand-100 dark:has-[:checked]:bg-brand-900/30 dark:has-[:checked]:ring-brand-900/40" style={{ borderColor: "var(--border)" }}>
                  <input type="radio" name="packageId" value={p.id} defaultChecked={i === 0} required className="mt-1" />
                  <div className="flex-1">
                    <div className="flex items-baseline justify-between gap-2"><span className="font-bold">{p.name}</span><span className="text-lg font-bold">{formatLyd(p.priceLyd)}</span></div>
                    <div className="muted text-sm">لمدة {daysLabel(p.days)}</div>
                    {p.description && <div className="faint mt-1 whitespace-pre-line text-xs">{p.description}</div>}
                  </div>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="mb-1 font-bold">2. لمن تريد أن يصل الإعلان؟ <span className="faint text-xs font-normal">(اختياري)</span></div>
          <p className="faint mb-3 text-xs">مثال: طرابلس وبنغازي، نساء من 20 إلى 40 سنة، الهدف رسائل على الخاص</p>
          <textarea name="notes" className="input min-h-24" maxLength={1000} placeholder="المدينة، الفئة العمرية، الجنس، الهدف…" />
        </div>

        <button className="btn-primary w-full py-3 text-base" disabled={packages.length === 0}>متابعة للدفع</button>
        <p className="faint text-center text-xs">بعد الدفع يجهّز فريقنا الإعلان ويطلقه، وتتابع حالته من هنا.</p>
      </form>
    </div>
  );
}
