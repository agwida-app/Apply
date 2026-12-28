import { IconTile } from "@/components/Icon";
import { Badge, PageHeader } from "@/components/ui";
import { FEATURE_GROUPS, FEATURES } from "@/lib/features";
import { getSettings } from "@/lib/settings";
import { toggleFeature } from "../../growth-actions";

export const dynamic = "force-dynamic";

export default async function FeaturesPage() {
  const { features } = await getSettings(true);
  const offCount = FEATURES.filter((f) => !features[f.id]).length;
  return (
    <div>
      <PageHeader icon="toggles" title="تشغيل المزايا" desc="شغّل أو أوقف أي ميزة لكل العملاء. يسري التغيير خلال نصف دقيقة، ولا تُحذف أي بيانات."
        action={offCount ? <Badge tone="amber">{offCount} متوقفة</Badge> : <Badge tone="green">كل المزايا تعمل</Badge>} />
      {FEATURE_GROUPS.map((g) => (
        <section key={g.id} className="mb-6">
          <h2 className="mb-2 font-bold">{g.label}</h2>
          <div className="grid gap-3 lg:grid-cols-2">
            {FEATURES.filter((f) => f.group === g.id).map((f) => {
              const on = features[f.id];
              return (
                <form key={f.id} action={toggleFeature} className={`card flex items-start gap-3 p-4 ${on ? "" : "border-dashed"}`}>
                  <input type="hidden" name="id" value={f.id} /><input type="hidden" name="on" value={on ? "0" : "1"} />
                  <span className={on ? "" : "opacity-50 grayscale"}><IconTile name={f.icon} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 font-bold">{f.label}{!on && <Badge tone="amber">متوقفة</Badge>}</div>
                    <p className="muted mt-0.5 text-sm">{f.desc}</p>
                    <p className="faint mt-1 text-xs">{on ? "عند الإيقاف" : "الآن"}: {f.off}.</p>
                  </div>
                  <button role="switch" aria-checked={on} aria-label={`${on ? "إيقاف" : "تشغيل"} ${f.label}`} className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-600"}`}>
                    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "right-0.5" : "right-[1.375rem]"}`} />
                  </button>
                </form>
              );
            })}
          </div>
        </section>
      ))}
      <p className="faint text-xs">الصفحة الرئيسية والحسابات وسجل النشاط والاشتراك والدعم تبقى دائماً. تذكير التجديد يُضبط من «الأسعار والنسب».</p>
    </div>
  );
}
