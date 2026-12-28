"use client";
import { Icon, type IconName } from "@/components/Icon";
import { useState, useTransition } from "react";
import { confirmLocalPayment } from "@/app/dashboard/payments";

export type Method = { id: "sadad" | "edfali" | "cards"; label: string; desc: string };
type StartResult = { error?: string; paymentId?: string; otpLength?: number; redirect?: string };
const ICON: Record<string, IconName> = { sadad: "mobile", edfali: "mobile", cards: "card", manual: "bank", wallet: "wallet" };
export const fmtLyd = (n: number) => `${n.toLocaleString("ar-LY")} د.ل`;

/**
 * نموذج دفع مبلغ ثابت: المحفظة، سداد، إدفع لي، البطاقات، أو تحويل يدوي.
 * المبلغ للعرض فقط: الخادم يحسبه دائماً من الطلب أو الباقة.
 */
export function PayMethods({ amount, methods, demo, start, wallet, manual, successHref, successText = "تم الدفع بنجاح" }: {
  amount: number; methods: Method[]; demo: boolean; successHref: string; successText?: string;
  start: (m: { method: Method["id"]; mobile: string; birthYear: number }) => Promise<StartResult>;
  wallet?: { balance: number; pay: () => Promise<{ error?: string; ok?: boolean }> };
  manual?: React.ReactNode;
}) {
  const tabs = [...(wallet ? ["wallet"] : []), ...methods.map((m) => m.id), ...(manual ? ["manual"] : [])];
  const [method, setMethod] = useState(wallet && wallet.balance >= amount ? "wallet" : methods[0]?.id ?? tabs[0]);
  const [mobile, setMobile] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [otp, setOtp] = useState<{ paymentId: string; length: number } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, run] = useTransition();
  const reset = () => { setOtp(null); setCode(""); setError(null); };
  const finish = () => { setDone(true); setTimeout(() => (window.location.href = successHref), 1000); };

  const pay = () => run(async () => {
    setError(null);
    const r = await start({ method: method as Method["id"], mobile, birthYear: Number(birthYear) });
    if (r.error) return setError(r.error);
    if (r.redirect) { window.location.href = r.redirect; return; }
    setOtp({ paymentId: r.paymentId!, length: r.otpLength ?? 6 });
  });
  const confirm = () => run(async () => {
    setError(null);
    const r = await confirmLocalPayment(otp!.paymentId, code);
    if (r.error) return setError(r.error);
    finish();
  });
  const payWallet = () => run(async () => {
    setError(null);
    const r = await wallet!.pay();
    if (r.error) return setError(r.error);
    finish();
  });

  if (done) return <div className="py-8 text-center"><div className="text-5xl"><Icon name="checkCircle" /></div><div className="mt-3 text-xl font-bold">{successText}</div></div>;

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {tabs.map((t) => (
          <button key={t} type="button" onClick={() => { setMethod(t); reset(); }}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium ${method === t ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
            style={method === t ? undefined : { borderColor: "var(--border)" }}>
            <Icon name={ICON[t]} className="text-lg" />
            {t === "wallet" ? <span>المحفظة <span className="faint text-xs">({fmtLyd(wallet!.balance)})</span></span> : methods.find((m) => m.id === t)?.label ?? "تحويل / إيداع"}
          </button>
        ))}
      </div>

      <div className="my-4 flex items-baseline justify-between rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
        <span className="font-bold">المبلغ</span><span className="text-2xl font-bold">{fmtLyd(amount)}</span>
      </div>

      {demo && (method === "sadad" || method === "edfali") && <p className="mb-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><Icon name="test" /> وضع تجريبي: رمز التحقق {method === "sadad" ? "123456" : "1234"}</p>}

      {method === "wallet" && wallet && (wallet.balance >= amount
        ? <button type="button" onClick={payWallet} disabled={pending} className="btn-primary w-full py-3">{pending ? "جارٍ الدفع…" : `ادفع ${fmtLyd(amount)} من المحفظة`}</button>
        : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">رصيدك {fmtLyd(wallet.balance)} لا يكفي. <a className="font-bold underline" href="/dashboard/wallet">اشحن المحفظة</a> أو اختر طريقة أخرى.</p>)}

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
          <button type="button" onClick={confirm} disabled={pending || code.length !== otp.length} className="btn-primary w-full py-3">{pending ? "جارٍ التأكيد…" : `ادفع ${fmtLyd(amount)}`}</button>
          <button type="button" onClick={reset} className="faint w-full text-xs hover:underline">تغيير الرقم</button>
        </div>
      )}
      {method === "cards" && <button type="button" onClick={pay} disabled={pending} className="btn-primary w-full py-3">{pending ? "جارٍ التحويل…" : `ادفع ${fmtLyd(amount)} بالبطاقة`}</button>}
      {method === "manual" && manual}
      {error && <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
    </div>
  );
}
