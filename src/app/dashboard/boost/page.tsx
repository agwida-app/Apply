import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { BoostTrust } from "@/components/BoostTrust";
import { Alert, Badge, Empty, PageHeader, PlatformIcon, fmtDate } from "@/components/ui";
import { BOOST_PLATFORMS, BOOST_STATUS, daysLabel } from "@/lib/boost";
import { db } from "@/lib/db";
import type { Post } from "@/lib/meta";
import { formatLyd } from "@/lib/plans";
import { listPostsFor } from "@/lib/platforms";
import { requireUser } from "@/lib/session";

export default async function Boost({ searchParams }: { searchParams: Promise<{ page?: string; error?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();  await requireFeature("boost");
  const [pages, orders, cheapest] = await Promise.all([
    db.page.findMany({ where: { userId: user.id, active: true, platform: { in: [...BOOST_PLATFORMS] } }, orderBy: { createdAt: "asc" } }),
    db.boostOrder.findMany({ where: { userId: user.id, NOT: { status: "canceled" } }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.boostPackage.findFirst({ where: { active: true }, orderBy: { priceLyd: "asc" } }),
  ]);
  const page = pages.find((p) => p.id === q.page) ?? pages[0];
  let posts: Post[] = [];
  let postsError = false;
  if (page && cheapest) {
    try { posts = await listPostsFor(page); } catch { postsError = true; }
  }
  const boosted = new Set(orders.filter((o) => ["awaiting_payment", "paid", "running"].includes(o.status)).map((o) => o.postId));

  return (
    <div>
      <PageHeader title="تمويل المنشورات" desc="اختر منشوراً من صفحتك ونحن نموّله ليصل لعدد أكبر من الزبائن" />
      {q.error === "page" && <div className="mb-4"><Alert tone="red">الصفحة غير متاحة. اختر صفحة أخرى.</Alert></div>}

      {orders.length > 0 && (
        <div className="card mb-6">
          <div className="mb-3 font-bold">طلباتي</div>
          <div className="divide-y" style={{ borderColor: "var(--border)" }}>
            {orders.map((o) => (
              <Link key={o.id} href={`/dashboard/boost/${o.id}`} className="flex items-center gap-3 py-3 hover:opacity-80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {o.postImage ? <img src={o.postImage} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" /> : <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg text-xl" style={{ background: "var(--surface-2)" }}><Icon name="post" /></div>}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{o.postText || "منشور بدون نص"}</div>
                  <div className="faint text-xs">{o.packageName} · {daysLabel(o.days)} · {formatLyd(o.amount)} · {fmtDate(o.createdAt)}</div>
                </div>
                <Badge tone={BOOST_STATUS[o.status]?.tone}>{BOOST_STATUS[o.status]?.label}</Badge>
              </Link>
            ))}
          </div>
        </div>
      )}

      {cheapest && pages.length > 0 && <BoostTrust businessId={process.env.META_BUSINESS_ID} />}

      {!cheapest ? (
        <Empty title="التمويل غير متاح حالياً" desc="سنعلن عن باقات التمويل قريباً." />
      ) : pages.length === 0 ? (
        <Empty title="اربط صفحتك أولاً" desc="يجب ربط صفحة فيسبوك أو حساب إنستغرام لتظهر منشوراتك هنا." action={<Link href="/dashboard/accounts" className="btn-primary">ربط حساب</Link>} />
      ) : (
        <div className="card">
          <div className="mb-1 font-bold">اختر المنشور الذي تريد تمويله</div>
          <p className="faint mb-4 text-xs">الباقات تبدأ من {formatLyd(cheapest.priceLyd)}</p>
          {pages.length > 1 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {pages.map((p) => (
                <Link key={p.id} href={`/dashboard/boost?page=${p.id}`} className={`chip flex items-center gap-2 ${p.id === page.id ? "chip-on" : ""}`}>
                  <PlatformIcon platform={p.platform} />{p.name}
                </Link>
              ))}
            </div>
          )}
          {postsError ? <Alert tone="red">تعذر جلب منشورات «{page.name}». تأكد أن الحساب ما زال مربوطاً من صفحة الحسابات.</Alert>
            : posts.length === 0 ? <p className="muted text-sm">لا توجد منشورات في هذه الصفحة.</p>
            : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {posts.map((p) => (
                  <div key={p.id} className="flex flex-col overflow-hidden rounded-xl border" style={{ borderColor: "var(--border)" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.image ? <img src={p.image} alt="" className="aspect-video w-full object-cover" /> : <div className="grid aspect-video place-items-center text-4xl" style={{ background: "var(--surface-2)" }}><Icon name="post" /></div>}
                    <div className="flex flex-1 flex-col p-3">
                      <p className="line-clamp-3 flex-1 whitespace-pre-line text-sm">{p.text || <span className="faint">بدون نص</span>}</p>
                      <div className="faint mt-2 text-xs">{fmtDate(new Date(p.createdAt))}</div>
                      {boosted.has(p.id)
                        ? <span className="mt-3 rounded-xl py-2 text-center text-sm font-medium text-emerald-700 dark:text-emerald-300" style={{ background: "var(--surface-2)" }}><Icon name="check" /> عليه طلب تمويل</span>
                        : <Link href={`/dashboard/boost/new?page=${page.id}&post=${encodeURIComponent(p.id)}`} className="btn-primary mt-3 w-full"><Icon name="megaphone" /> موّل هذا المنشور</Link>}
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}
    </div>
  );
}
