import { featureFlags } from "@/lib/feature-gate";
import { Icon, IconTile, type IconName } from "@/components/Icon";
import Link from "next/link";
import { LegalFooter } from "@/components/LegalPage";
import { PLANS, PlanId } from "@/lib/plans";
import { legal } from "@/lib/legal";

const STEPS: { icon: IconName; title: string; desc: string }[] = [
  { icon: "link", title: "اربط صفحتك", desc: "اربط صفحة فيسبوك أو حساب إنستغرام أو تيك توك بضغطة زر." },
  { icon: "post", title: "اختر المنشور", desc: "الصق رابط المنشور أو الفيديو، أو اختره من القائمة مباشرة." },
  { icon: "write", title: "اكتب الرد والرسالة", desc: "حدد التعليق العلني والرسالة الخاصة التي تصل للزبون في الماسنجر." },
  { icon: "zap", title: "اترك الباقي علينا", desc: "كل من يعلّق يحصل على رد فوري ورسالة خاصة على مدار الساعة." },
];

const FEATURES: [IconName, string, string][] = [
  ["chat", "رد علني + رسالة خاصة", "رد على التعليق وأرسل التفاصيل في الخاص بنقرة واحدة."],
  ["shuffle", "ردود متنوعة", "اكتب عدة صيغ للرد ويختار النظام إحداها عشوائياً ليبدو طبيعياً."],
  ["key", "كلمات مفتاحية", "رد فقط على من يكتب «السعر» أو «تم» أو أي كلمة تختارها."],
  ["user", "اسم الزبون", "استخدم {name} ليظهر اسم المعلّق في الرد تلقائياً."],
  ["clock", "تأخير ذكي", "أخّر الرد دقائق ليبدو بشرياً بدل الرد في نفس الثانية."],
  ["whatsapp", "واتساب للأعمال", "رد تلقائي على رسائل واتساب بالكلمات المفتاحية والأزرار والذكاء الاصطناعي."],
  ["chart", "إحصائيات وسجل", "تابع كل تعليق وكل رد ونسبة النجاح من لوحتك."],
];

export const revalidate = 60;

export default async function Home() {
  const flags = await featureFlags();
  const steps = flags.tiktok ? STEPS : STEPS.map((s) => ({ ...s, desc: s.desc.replace(" أو تيك توك", "").replace(" أو الفيديو", "") }));
  const channels = ["فيسبوك", "ماسنجر", "إنستغرام", flags.whatsapp && "واتساب", flags.tiktok && "تيك توك"].filter(Boolean).join(" + ");
  return (
    <div>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <span dir="ltr" className="text-2xl font-bold text-brand-600">{legal().appEn}</span>
        <div className="flex gap-2">
          <Link href="/login" className="btn-ghost">تسجيل الدخول</Link>
          <Link href="/login" className="btn-primary hidden sm:inline-flex">ابدأ مجاناً</Link>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-4 pb-16 pt-10 text-center sm:pt-20">
        <span className="badge bg-brand-100 text-brand-800 dark:bg-brand-900/50 dark:text-brand-200">{channels}</span>
        <h1 className="mt-4 text-4xl font-bold leading-tight sm:text-6xl">
          كل تعليق على منشورك<br /><span className="text-brand-600">يحصل على رد فوري</span>
        </h1>
        <p className="muted mx-auto mt-5 max-w-2xl text-lg">
          {legal().app} يرد تلقائياً على تعليقات زبائنك ويرسل لهم رسالة خاصة بالتفاصيل — لا تضيّع أي زبون بعد اليوم.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="btn-primary px-6 py-3 text-base">جرّب مجاناً {process.env.TRIAL_DAYS && Number(process.env.TRIAL_DAYS) > 0 ? `${process.env.TRIAL_DAYS} أيام` : ""}</Link>
          <a href="#pricing" className="btn-ghost px-6 py-3 text-base">الأسعار</a>
        </div>

        {/* مثال حي */}
        <div className="card mx-auto mt-14 max-w-md text-start">
          <div className="flex gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-300 dark:bg-slate-600"><Icon name="user" /></span>
            <div className="rounded-2xl px-3 py-2" style={{ background: "var(--surface-2)" }}><b className="text-sm">سارة</b><div>كم السعر؟</div></div>
          </div>
          <div className="mt-3 flex gap-3 ps-12">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-600 text-sm text-white">ر</span>
            <div className="rounded-2xl px-3 py-2" style={{ background: "var(--surface-2)" }}><b className="text-sm">متجرك</b><div>أهلاً سارة، أرسلنا لك التفاصيل على الخاص</div></div>
          </div>
          <div className="mt-4 rounded-2xl bg-brand-600 px-4 py-3 text-sm text-white">
            <Icon name="mail" /> رسالة خاصة: السعر 120 د.ل والتوصيل متاح لكل المدن. للطلب أرسل عنوانك 
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-8 text-center text-3xl font-bold">كيف يعمل؟</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <div key={s.title} className="card">
              <IconTile name={s.icon} />
              <div className="mt-3 font-bold">{i + 1}. {s.title}</div>
              <p className="muted mt-1 text-sm">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-8 text-center text-3xl font-bold">المزايا</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.filter(([icon]) => icon !== "whatsapp" || flags.whatsapp).map(([icon, t, d]) => (
            <div key={t} className="card flex gap-4">
              <IconTile name={icon} />
              <div><div className="font-bold">{t}</div><p className="muted mt-1 text-sm">{d}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-4 py-12">
        <h2 className="mb-2 text-center text-3xl font-bold">الأسعار</h2>
        <p className="muted mb-8 text-center">ادفع بسداد، إدفع لي، البطاقات المصرفية المحلية أو التحويل — وخصم حتى 20% عند الاشتراك السنوي</p>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(PLANS) as PlanId[]).map((id) => {
            const p = PLANS[id];
            const featured = id === "pro";
            return (
              <div key={id} className={`card flex flex-col ${featured ? "ring-2 ring-brand-600" : ""}`}>
                {featured && <span className="badge mb-3 w-fit bg-brand-600 text-white">الأكثر طلباً</span>}
                <div className="text-lg font-bold">{p.name}</div>
                <div className="mt-2 text-4xl font-bold">{p.priceLyd} <span className="text-2xl">د.ل</span><span className="muted text-base font-medium"> / شهرياً</span></div>
                <ul className="mt-5 flex-1 space-y-2 text-sm">
                  {p.features.map((f) => <li key={f}><Icon name="check" /> {f}</li>)}
                </ul>
                <Link href="/login" className={`mt-6 ${featured ? "btn-primary" : "btn-ghost"}`}>اشترك الآن</Link>
              </div>
            );
          })}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 pb-10"><LegalFooter /></div>
    </div>
  );
}
