import { requireFeature } from "@/lib/feature-gate";
import { Icon, IconTile } from "@/components/Icon";
import Link from "next/link";
import { Alert, PageHeader } from "@/components/ui";
import { NICHES, NO_NICHE, nicheById } from "@/lib/niches";
import { requireUser } from "@/lib/session";
import { applyNiche } from "../store-actions";

export default async function Templates({ searchParams }: { searchParams: Promise<{ applied?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();  await requireFeature("templates");
  const applied = nicheById(q.applied);
  return (
    <div>
      <PageHeader icon="sparkles" title="قوالب جاهزة حسب نشاطك" desc="اختر نوع متجرك، ونجهّز لك معلومات الرد الذكي، والردود والكلمات المفتاحية المناسبة، ورسالة الغياب، في ثوانٍ" />
      {applied && (
        <Alert tone="green">
          <Icon name="check" /> تم تجهيز قالب «{applied.label}». أكمل الفراغات (___) في <Link className="font-bold underline" href="/dashboard/ai">معلومات المتجر</Link>، ثم <Link className="font-bold underline" href="/dashboard/rules/new">أضف منشوراً</Link> وستجد الردود جاهزة.
        </Alert>
      )}
      {q.applied === NO_NICHE && (
        <Alert tone="green">
          <Icon name="check" /> اخترت «بلا قالب». <Link className="font-bold underline" href="/dashboard/rules/new">أضف منشوراً</Link> وستجد كل الخانات فارغة لتكتب فيها ما تريد.
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <form action={applyNiche} className={`card flex flex-col border-2 border-dashed ${user.niche === NO_NICHE ? "ring-4 ring-brand-200 dark:ring-brand-800" : ""}`}>
          <input type="hidden" name="niche" value={NO_NICHE} />
          <div className="flex items-center gap-3"><IconTile name="edit" size="lg" /><div><div className="text-lg font-bold">بلا قالب</div><div className="faint text-xs">ابدأ بخانات فارغة واكتب كل شيء بنفسك</div></div></div>
          <div className="mt-3 space-y-2 text-sm">
            <div className="rounded-xl p-2.5" style={{ background: "var(--surface-2)" }}>لا ردود جاهزة، ولا كلمات مفتاحية، ولا رسالة خاصة.</div>
            <div className="faint text-xs">ما كتبته بنفسك في معلومات متجرك يبقى كما هو.</div>
          </div>
          <div className="mt-auto pt-4">
            {user.niche === NO_NICHE ? <div className="btn-ghost w-full text-center"><Icon name="check" /> اختيارك الحالي</div> : <button className="btn-primary w-full">ابدأ بلا قالب</button>}
          </div>
        </form>
        {NICHES.map((n) => {
          const current = user.niche === n.id;
          return (
            <form key={n.id} action={applyNiche} className={`card flex flex-col ${current ? "ring-4 ring-brand-200 dark:ring-brand-800" : ""}`}>
              <input type="hidden" name="niche" value={n.id} />
              <div className="flex items-center gap-3"><IconTile name={n.icon} size="lg" /><div><div className="text-lg font-bold">{n.label}</div><div className="faint text-xs">{n.desc}</div></div></div>
              <div className="mt-3 space-y-2 text-sm">
                <div className="rounded-xl p-2.5" style={{ background: "var(--surface-2)" }}><Icon name="chat" /> {n.replies[0].replace("{name}", "سارة")}</div>
                <div className="faint text-xs">كلمات مفتاحية: {n.keywords.join("، ")}</div>
              </div>
              <div className="mt-auto pt-4">
                {user.businessInfo?.trim() && <label className="faint mb-2 flex items-center gap-2 text-xs"><input type="checkbox" name="overwrite" /> استبدال معلومات متجري الحالية</label>}
                <button className={current ? "btn-ghost w-full" : "btn-primary w-full"}>{current ? <><Icon name="check" /> القالب الحالي (إعادة تطبيق)</> : "استخدم هذا القالب"}</button>
              </div>
            </form>
          );
        })}
      </div>
    </div>
  );
}
