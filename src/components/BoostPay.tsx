"use client";
import { useState, useTransition } from "react";
import { confirmLocalPayment } from "@/app/dashboard/payments";
import { requestBoostManualPayment, startBoostPayment } from "@/app/dashboard/boost-actions";

type Method = { id: "sadad" | "edfali" | "cards"; label: string; desc: string };
const ICON: Record<string, string> = { sadad: "📱", edfali: "📲", cards: "💳", manual: "🏦" };
const fmt = (n: number) => `${n.toLocaleString("ar-LY")} د.ل`;

/** دفع مبلغ ثابت لطلب تمويل (السعر يأتي من الخادم ولا يغيّره العميل) */
export function BoostPay({ orderId, amount, methods, bankInfo, demo, manualPending }: {
  orderId: string; amount: number; methods: Method[]; bankInfo?: string; demo: boolean; manualPending: boolean;
}) {
  const tabs = [...methods.map((m) => m.id), "manual"] as string[];
  const [method, setMethod] = useState(tabs[0]);
  const [mobile, setMobile] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [otp, setOtp] = useState<{ paymentId: string; length: number } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const reset = () => { setOtp(null); setCode(""); setError(null); };

  const pay = () => start(async () => {
    setError(null);
    const r = await startBoostPayment({ orderId, method: method as Method["id"], mobile, birthYear: Number(birthYear) });
    if (r.error) return setError(r.error);
    if (r.redirect) { window.location.href = r.redirect; return; }
    setOtp({ paymentId: r.paymentId!, length: r.otpLength ?? 6 });
  });
  const confirm = () => start(async () => {
    setError(null);
    const r = await confirmLocalPayment(otp!.paymentId, code);
    if (r.error) return setError(r.error);
    setDone(true);
    setTimeout(() => (window.location.href = `/dashboard/boost/${orderId}?paid=1`), 1000);
  });

  if (done) return <div className="py-8 text-center"><div className="text-5xl">✅</div><div className="mt-3 text-xl font-bold">تم الدفع بنجاح</div></div>;
  if (manualPending) return <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">⏳ استلمنا إشعار التحويل، وسيتم تأكيده من الإدارة ثم يبدأ تجهيز الإعلان.</p>;

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {tabs.map((t) => (
          <button key={t} type="button" onClick={() => { setMethod(t); reset(); }}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium ${method === t ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
            style={method === t ? undefined : { borderColor: "var(--border)" }}>
            <span className="text-lg">{ICON[t]}</span>{methods.find((m) => m.id === t)?.label ?? "تحويل / إيداع"}
          </button>
        ))}
      </div>

      <div className="my-4 flex items-baseline justify-between rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
        <span className="font-bold">المبلغ</span><span className="text-2xl font-bold">{fmt(amount)}</span>
      </div>

      {demo && method !== "manual" && <p className="mb-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">🧪 وضع تجريبي: رمز التحقق {method === "sadad" ? "123456" : "1234"}</p>}

      {(method === "sadad" || method === "edfali") && !otp && (
        <div className="space-y-3">
          <div><label className="label">رقم الهاتف</label><input className="input" dir="ltr" inputMode="numeric" placeholder="09XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value)} /></div>
          {method === "sadad" && <div><label className="label">سنة الميلاد</label><input className="input" dir="ltr" inputMode="numeric" placeholder="1990" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} /></div>}
          <button type="button" onClick={pay} disabled={pending} className="btn-primary w-full py-3">{pending ? "جارٍ الإرسال…" : "إرسال رمز التحقق"}</button>
        </div>
      )}
      {otp && (
        <div className="space-y-3">
          <p className="text-sm">أرسلنا رمز تحقق من {otp.length} أرقام إلى <b dir="ltr">{mobile}</b></p>
          <input className="input text-center text-2xl tracking-[0.5em]" dir="ltr" inputMode="numeric" autoFocus maxLength={otp.length} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <button type="button" onClick={confirm} disabled={pending || code.length !== otp.length} className="btn-primary w-full py-3">{pending ? "جارٍ التأكيد…" : `ادفع ${fmt(amount)}`}</button>
          <button type="button" onClick={reset} className="faint w-full text-xs hover:underline">تغيير الرقم</button>
        </div>
      )}
      {method === "cards" && <button type="button" onClick={pay} disabled={pending} className="btn-primary w-full py-3">{pending ? "جارٍ التحويل…" : `ادفع ${fmt(amount)} بالبطاقة`}</button>}
      {method === "manual" && (
        <form action={requestBoostManualPayment} className="space-y-3 text-sm">
          <input type="hidden" name="orderId" value={orderId} />
          <p className="faint text-xs">حوّل المبلغ ثم أرسل رقم العملية، وسيبدأ التجهيز بعد تأكيد الإدارة.</p>
          {bankInfo && <div className="whitespace-pre-wrap rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{bankInfo}</div>}
          <input name="ref" className="input" placeholder="رقم العملية / اسم المحوِّل" required />
          <button className="btn-primary w-full py-3">أرسلت التحويل</button>
        </form>
      )}
      {error && <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
    </div>
  );
}
