"use client";
import { Icon } from "@/components/Icon";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveWaRule, type WaRuleInput } from "@/app/dashboard/whatsapp-actions";
import { ImageInput } from "./ImageInput";

const SAMPLES = [
  "أهلاً {name} 👋 شكراً لتواصلك معنا! كيف نقدر نساعدك؟",
  "السعر ___ د.ل والتوصيل متاح لكل المدن 🚚 للطلب أرسل الاسم والعنوان.",
  "أوقات العمل: من 9 صباحاً حتى 10 مساءً، كل أيام الأسبوع ما عدا الجمعة.",
];
const COOLDOWNS = [[0, "كل رسالة"], [1, "ساعة"], [12, "12 ساعة"], [24, "يوم"], [168, "أسبوع"]] as const;

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: React.ReactNode; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-start gap-3 text-start text-sm">
      <span className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-600"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "right-0.5" : "right-[1.375rem]"}`} />
      </span>
      <span><b>{label}</b>{hint && <span className="faint block text-xs">{hint}</span>}</span>
    </button>
  );
}

export function WaRuleEditor({ numberId, others, initial, aiReady }: {
  numberId: string;
  others: { id: string; name: string }[];
  initial?: WaRuleInput & { id: string };
  aiReady: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [isDefault, setIsDefault] = useState(initial?.isDefault ?? false);
  const [keywords, setKeywords] = useState((initial?.keywords ?? []).join("، "));
  const [text, setText] = useState(initial?.replyText ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? "");
  const [buttons, setButtons] = useState(initial?.buttons ?? []);
  const [aiMode, setAiMode] = useState(initial?.aiMode ?? false);
  const [cooldown, setCooldown] = useState(initial?.cooldownHours ?? 12);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const save = () => start(async () => {
    setErr(null);
    const r = await saveWaRule({
      id: initial?.id, numberId, name, isDefault, aiMode, cooldownHours: cooldown, imageUrl: imageUrl || null, replyText: text,
      keywords: keywords.split(/[,،\n]/), buttons: buttons.filter((b) => b.title.trim() && b.ruleId),
    });
    if (r.error) setErr(r.error); else router.push("/dashboard/whatsapp");
  });

  const preview = text.replace(/\{name\}|\{الاسم\}/g, "أحمد");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <section className="card space-y-4">
          <label className="block"><span className="mb-1 block text-sm font-bold">اسم الرد (لك فقط)</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً: الأسعار" /></label>
          <Switch on={isDefault} onChange={setIsDefault} label="الرد الافتراضي"
            hint="يُرسل عندما لا تطابق رسالة الزبون أي كلمة مفتاحية. يوجد رد افتراضي واحد لكل رقم." />
          {isDefault ? (
            <label className="block"><span className="mb-1 block text-sm font-bold">لا تكرر الرد الافتراضي لنفس الزبون قبل</span>
              <select className="input" value={cooldown} onChange={(e) => setCooldown(Number(e.target.value))}>
                {COOLDOWNS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <span className="faint mt-1 block text-xs">حتى لا يقاطع الرد الآلي محادثتك مع الزبون.</span></label>
          ) : (
            <label className="block"><span className="mb-1 block text-sm font-bold">الكلمات المفتاحية</span>
              <input className="input" value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="السعر، بكم، كم سعر" />
              <span className="faint mt-1 block text-xs">افصل بينها بفاصلة. يكفي أن تحتوي الرسالة إحداها (لا يهم الهمزات والتشكيل).</span></label>
          )}
        </section>

        <section className="card space-y-4">
          <Switch on={aiMode} onChange={setAiMode} label={<><Icon name="bot" /> رد ذكي بالذكاء الاصطناعي</>}
            hint={aiReady ? "يقرأ رسالة الزبون ومعلومات متجرك ويكتب رداً يجيب عليها. النص بالأسفل يبقى احتياطاً." : "غير مفعّل على الخادم بعد."} />
          <label className="block"><span className="mb-1 block text-sm font-bold">نص الرد {aiMode && <span className="faint font-normal">(احتياطي)</span>}</span>
            <textarea className="input min-h-32" value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب الرد… استخدم {name} لاسم الزبون" /></label>
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((s) => <button key={s} type="button" onClick={() => setText(s)} className="btn-ghost py-1 text-xs">{s.slice(0, 28)}…</button>)}
          </div>
          <div><span className="mb-1 block text-sm font-bold">صورة (اختياري)</span><ImageInput value={imageUrl} onChange={setImageUrl} /></div>
        </section>

        <section className="card space-y-3">
          <div className="text-sm font-bold">أزرار (حتى 3)</div>
          <p className="faint text-xs">عند ضغط الزبون على الزر يصله الرد الذي تختاره، فتبني قائمة كاملة: المنتجات ← الأسعار ← التوصيل.</p>
          {buttons.map((b, i) => (
            <div key={i} className="flex gap-2">
              <input className="input" maxLength={20} value={b.title} placeholder="نص الزر" onChange={(e) => setButtons(buttons.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <select className="input" value={b.ruleId} onChange={(e) => setButtons(buttons.map((x, j) => (j === i ? { ...x, ruleId: e.target.value } : x)))}>
                <option value="">يفتح الرد…</option>
                {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
              <button type="button" className="btn-ghost px-3" onClick={() => setButtons(buttons.filter((_, j) => j !== i))}><Icon name="x" /></button>
            </div>
          ))}
          {buttons.length < 3 && (others.length
            ? <button type="button" className="btn-ghost py-1.5 text-sm" onClick={() => setButtons([...buttons, { title: "", ruleId: "" }])}>+ إضافة زر</button>
            : <p className="faint text-xs">أنشئ ردوداً أخرى أولاً لتربطها بالأزرار.</p>)}
        </section>

        {err && <p className="text-sm font-bold text-rose-600">{err}</p>}
        <button onClick={save} disabled={pending} className="btn-primary px-6 py-3">{pending ? "جارٍ الحفظ…" : "حفظ الرد"}</button>
      </div>

      {/* معاينة بشكل محادثة واتساب */}
      <aside className="lg:sticky lg:top-10 lg:self-start">
        <div className="faint mb-2 text-sm font-bold">المعاينة</div>
        <div className="space-y-2 rounded-2xl p-4" style={{ background: "#e5ddd5" }}>
          <div className="max-w-[80%] rounded-xl rounded-tr-none bg-white px-3 py-2 text-sm text-slate-900 shadow-sm">
            {isDefault ? "السلام عليكم" : (keywords.split(/[,،]/)[0]?.trim() || "رسالة الزبون")}
          </div>
          <div className="ms-auto max-w-[85%] overflow-hidden rounded-xl rounded-tl-none bg-[#d9fdd3] text-sm text-slate-900 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {imageUrl && <img src={imageUrl} alt="" className="max-h-48 w-full object-cover" />}
            <div className="whitespace-pre-wrap px-3 py-2">{aiMode ? <><Icon name="bot" /> رد يكتبه الذكاء الاصطناعي حسب سؤال الزبون</> : preview || "…"}</div>
            {buttons.filter((b) => b.title.trim()).map((b, i) => (
              <div key={i} className="border-t border-black/10 py-2 text-center font-semibold text-[#027eb5]"><Icon name="reply" /> {b.title}</div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
