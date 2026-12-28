import { Icon } from "@/components/Icon";
/** طمأنة العميل: نموّل منشوره بصلاحية «الإعلانات فقط» دون أن نصبح مسؤولين على صفحته */
const CAN = [["تمويل منشوراتك التي تطلبها", true], ["النشر باسم صفحتك", false], ["حذف أو تعديل منشوراتك", false], ["قراءة رسائلك", false], ["تغيير الإعدادات أو حذف الصفحة أو إزالتك منها", false]] as const;

export function BoostTrust({ businessId, open = false }: { businessId?: string; open?: boolean }) {
  return (
    <div className="card mb-6 border-emerald-200 dark:border-emerald-900/60">
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-100 text-2xl dark:bg-emerald-900/40"><Icon name="lock" /></div>
        <div>
          <div className="text-lg font-bold">صفحتك تبقى ملكك وحدك</div>
          <p className="muted mt-0.5 text-sm">لا نطلب أن نكون مسؤولين (Admin) على صفحتك. نحتاج فقط صلاحية <b>«الإعلانات»</b> لنموّل المنشور باسم صفحتك.</p>
        </div>
      </div>

      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {CAN.map(([t, ok]) => (
          <li key={t} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm" style={{ background: "var(--surface-2)" }}>
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white ${ok ? "bg-emerald-500" : "bg-red-500"}`}>{ok ? <Icon name="check" /> : <Icon name="x" />}</span>
            <span>{ok ? "نستطيع: " : "لا نستطيع: "}{t}</span>
          </li>
        ))}
      </ul>
      <p className="faint mt-3 text-xs"><Icon name="stop" /> تستطيع سحب الصلاحية في أي وقت بضغطة واحدة، وتظهر لك دائماً في إعدادات صفحتك.</p>

      <details className="mt-4 rounded-xl border p-3" style={{ borderColor: "var(--border)" }} open={open}>
        <summary className="cursor-pointer font-bold">كيف أعطي صلاحية «الإعلانات فقط»؟ (دقيقة واحدة)</summary>
        <ol className="mt-3 space-y-3 text-sm">
          <li className="flex gap-3"><Num n={1} /><span>افتح <b>Meta Business Suite</b> (business.facebook.com) واختر صفحتك.</span></li>
          <li className="flex gap-3"><Num n={2} /><span>ادخل <b>الإعدادات</b> ← <b>الشركاء</b> (Partners) ← <b>إضافة شريك</b>.</span></li>
          <li className="flex gap-3"><Num n={3} /><span>اكتب رقم نشاطنا: <b dir="ltr" className="rounded bg-brand-50 px-1.5 py-0.5 font-mono text-brand-700 dark:bg-brand-900/40 dark:text-brand-200">{businessId || "ـــــــــــــــ"}</b> <span className="faint">(كليك وان)</span></span></li>
          <li className="flex gap-3"><Num n={4} /><span>فعّل <b>الإعلانات (Ads)</b> فقط، واترك كل الصلاحيات الأخرى <b>مغلقة</b>، ثم احفظ.</span></li>
        </ol>
      </details>
      <details className="mt-2 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
        <summary className="cursor-pointer font-bold">كيف أسحب الصلاحية بعد انتهاء التمويل؟</summary>
        <p className="mt-3 text-sm">من نفس المكان: <b>الإعدادات</b> ← <b>الشركاء</b> ← اختر <b>كليك وان</b> ← <b>إزالة</b>. يتوقف وصولنا فوراً.</p>
      </details>
    </div>
  );
}

function Num({ n }: { n: number }) {
  return <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{n}</span>;
}
