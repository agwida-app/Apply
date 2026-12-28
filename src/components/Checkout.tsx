"use client";
import { Icon, type IconName } from "@/components/Icon";
import { useEffect, useMemo, useState, useTransition } from "react";
import { confirmLocalPayment, previewCoupon, startLocalPayment } from "@/app/dashboard/payments";
import { paySubscriptionFromWallet } from "@/app/dashboard/wallet-actions";

type Plan = { id: "starter" | "pro" | "business" | "agency"; name: string; priceLyd: number; price: number; features: string[] };
type Method = { id: "sadad" | "edfali" | "cards"; label: string; desc: string };
type Props = {
  plans: Plan[];
  durations: { months: number; discount: number }[];
  methods: Method[];
  stripeOn: boolean;
  bankInfo?: string;
  currentPlan?: string | null;
  demo: boolean;
  manualAction: (f: FormData) => void;
  stripeAction: (f: FormData) => void;
  walletBalance?: number;
  initialCoupon?: string;
  couponsOn?: boolean;
};

const fmt = (n: number) => `${n.toLocaleString("ar-LY")} د.ل`;
const METHOD_ICON: Record<string, IconName> = { wallet: "wallet", sadad: "mobile", edfali: "mobile", cards: "card", manual: "bank", stripe: "globe" };

export function Checkout({ plans, durations, methods, stripeOn, bankInfo, currentPlan, demo, manualAction, stripeAction, walletBalance = 0, initialCoupon = "", couponsOn = true }: Props) {
  const [plan, setPlan] = useState<Plan["id"]>((currentPlan as Plan["id"]) ?? "pro");
  const [months, setMonths] = useState(1);
  const tabs = [...(walletBalance > 0 ? ["wallet"] : []), ...methods.map((m) => m.id), "manual", ...(stripeOn ? ["stripe"] : [])] as string[];
  const [method, setMethod] = useState(tabs[0]);
  const [mobile, setMobile] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [otp, setOtp] = useState<{ paymentId: string; length: number } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const p = plans.find((x) => x.id === plan)!;
  const d = durations.find((x) => x.months === months)!;
  const total = useMemo(() => Math.round(p.priceLyd * months * (1 - d.discount)), [p, months, d]);
  const full = p.priceLyd * months;
  const resetOtp = () => { setOtp(null); setCode(""); setError(null); };
  const [coupon, setCoupon] = useState(initialCoupon);
  const [applied, setApplied] = useState<{ code: string; percent: number; discount: number; amount: number } | null>(null);
  const [couponErr, setCouponErr] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const applyCoupon = (c = coupon) => startCheck(async () => {
    setCouponErr(null);
    if (!c.trim()) { setApplied(null); return; }
    const r = await previewCoupon({ plan, months, coupon: c });
    if ("error" in r && r.error) { setApplied(null); setCouponErr(r.error); return; }
    setApplied(r as { code: string; percent: number; discount: number; amount: number });
  });
  // أعد حساب الخصم عند تغيير الباقة أو المدة
  useEffect(() => { if (coupon.trim()) applyCoupon(); }, [plan, months]); // eslint-disable-line react-hooks/exhaustive-deps
  const payable = applied ? applied.amount : total;
  const sentCoupon = applied?.code ?? undefined;

  const pay = () => start(async () => {
    setError(null);
    const r = await startLocalPayment({ method: method as Method["id"], plan, months, mobile, birthYear: Number(birthYear), coupon: sentCoupon });
    if (r.error) return setError(r.error);
    if (r.redirect) { window.location.href = r.redirect; return; }
    setOtp({ paymentId: r.paymentId!, length: r.otpLength ?? 6 });
  });
  const confirm = () => start(async () => {
    setError(null);
    const r = await confirmLocalPayment(otp!.paymentId, code);
    if (r.error) return setError(r.error);
    setDone(true);
    setTimeout(() => (window.location.href = "/dashboard/billing?paid=1"), 1200);
  });

  if (done) return <div className="card py-12 text-center"><div className="text-5xl"><Icon name="checkCircle" /></div><div className="mt-3 text-xl font-bold">تم الدفع بنجاح</div><p className="muted mt-1">جارٍ تفعيل اشتراكك…</p></div>;

  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        {/* الباقة */}
        <div className="card">
          <div className="mb-3 font-bold">1. اختر الباقة</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {plans.map((x) => (
              <button key={x.id} type="button" onClick={() => { setPlan(x.id); resetOtp(); }}
                className={`rounded-xl border p-3 text-start ${plan === x.id ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
                style={plan === x.id ? undefined : { borderColor: "var(--border)" }}>
                <div className="font-bold">{x.name} {currentPlan === x.id && <span className="text-xs text-brand-600">(باقتك)</span>}</div>
                <div className="mt-1 text-lg font-bold">{fmt(x.priceLyd)}<span className="muted text-xs font-medium"> / شهر</span></div>
                <ul className="muted mt-2 space-y-0.5 text-xs">{x.features.map((f) => <li key={f}><Icon name="check" /> {f}</li>)}</ul>
              </button>
            ))}
          </div>
        </div>
        {/* المدة */}
        <div className="card">
          <div className="mb-3 font-bold">2. المدة</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {durations.map((x) => (
              <button key={x.months} type="button" onClick={() => { setMonths(x.months); resetOtp(); }}
                className={`rounded-xl border p-3 text-center ${months === x.months ? "chip-on" : ""}`}
                style={months === x.months ? undefined : { borderColor: "var(--border)" }}>
                <div className="font-bold">{x.months === 12 ? "سنة" : `${x.months} ${x.months === 1 ? "شهر" : "أشهر"}`}</div>
                {x.discount > 0 && <div className={`text-xs font-medium text-emerald-600 dark:text-emerald-400`}>وفّر {Math.round(x.discount * 100)}%</div>}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* الدفع */}
      <div className="card lg:col-span-2 lg:self-start">
        <div className="mb-3 font-bold">3. طريقة الدفع</div>
        <div className="grid grid-cols-2 gap-2">
          {tabs.map((t) => {
            const m = methods.find((x) => x.id === t);
            const label = m?.label ?? (t === "wallet" ? `المحفظة (${fmt(walletBalance)})` : t === "manual" ? "تحويل / إيداع" : "بطاقة دولية");
            return (
              <button key={t} type="button" onClick={() => { setMethod(t); resetOtp(); }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium ${method === t ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
                style={method === t ? undefined : { borderColor: "var(--border)" }}>
                <Icon name={METHOD_ICON[t]} className="text-lg" />{label}
              </button>
            );
          })}
        </div>

        <div className="my-4 rounded-xl p-3" style={{ background: "var(--surface-2)" }}>
          <div className="flex justify-between text-sm"><span className="muted">{p.name} × {months} {months === 1 ? "شهر" : "أشهر"}</span>{d.discount > 0 && <s className="faint">{fmt(full)}</s>}</div>
          {applied && method !== "stripe" && <div className="mt-1 flex justify-between text-sm text-emerald-700 dark:text-emerald-400"><span>كوبون {applied.code} (−{applied.percent}%)</span><span>−{fmt(applied.discount)}</span></div>}
          <div className="mt-1 flex items-baseline justify-between"><span className="font-bold">الإجمالي</span><span className="text-2xl font-bold">{method === "stripe" ? `$${p.price * months}` : fmt(payable)}</span></div>
        </div>

        {method !== "stripe" && couponsOn && (
          <div className="mb-4">
            <div className="flex gap-2">
              <input className="input font-bold uppercase tracking-widest" dir="ltr" placeholder="كود خصم" value={coupon} onChange={(e) => { setCoupon(e.target.value); if (applied) setApplied(null); }} />
              <button type="button" className="btn-ghost shrink-0" disabled={checking || !coupon.trim()} onClick={() => applyCoupon()}>{checking ? "…" : "تطبيق"}</button>
            </div>
            {applied && <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400"><Icon name="check" /> تم تطبيق خصم {applied.percent}%</p>}
            {couponErr && <p className="mt-1 text-xs text-red-600">{couponErr}</p>}
          </div>
        )}

        {demo && methods.length > 0 && !["manual", "stripe"].includes(method) && (
          <p className="mb-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><Icon name="test" /> وضع تجريبي: رمز التحقق {method === "sadad" ? "123456" : "1234"}</p>
        )}

        {(method === "sadad" || method === "edfali") && !otp && (
          <div className="space-y-3">
            <p className="faint text-xs">{methods.find((m) => m.id === method)?.desc}</p>
            <div><label className="label">رقم الهاتف</label><input className="input" dir="ltr" inputMode="numeric" placeholder="09XXXXXXXX" value={mobile} onChange={(e) => setMobile(e.target.value)} /></div>
            {method === "sadad" && <div><label className="label">سنة الميلاد</label><input className="input" dir="ltr" inputMode="numeric" placeholder="1990" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} /></div>}
            <button type="button" onClick={pay} disabled={pending} className="btn-primary w-full py-3">{pending ? "جارٍ الإرسال…" : "إرسال رمز التحقق"}</button>
          </div>
        )}
        {otp && (
          <div className="space-y-3">
            <p className="text-sm">أرسلنا رمز تحقق من {otp.length} أرقام إلى <b dir="ltr">{mobile}</b></p>
            <input className="input text-center text-2xl tracking-[0.5em]" dir="ltr" inputMode="numeric" autoFocus maxLength={otp.length} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            <button type="button" onClick={confirm} disabled={pending || code.length !== otp.length} className="btn-primary w-full py-3">{pending ? "جارٍ التأكيد…" : `ادفع ${fmt(payable)}`}</button>
            <button type="button" onClick={resetOtp} className="faint w-full text-xs hover:underline">تغيير الرقم</button>
          </div>
        )}
        {method === "wallet" && (walletBalance >= payable
          ? <button type="button" disabled={pending} className="btn-primary w-full py-3" onClick={() => start(async () => {
              setError(null);
              const r = await paySubscriptionFromWallet({ plan, months, coupon: sentCoupon });
              if (r.error) return setError(r.error);
              setDone(true);
              setTimeout(() => (window.location.href = "/dashboard/billing?paid=1"), 1200);
            })}>{pending ? "جارٍ الدفع…" : `ادفع ${fmt(payable)} من المحفظة`}</button>
          : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">رصيدك لا يكفي لهذه المدة. <a className="font-bold underline" href="/dashboard/wallet">اشحن المحفظة</a></p>)}
        {method === "cards" && (
          <div className="space-y-3">
            <p className="faint text-xs">{methods.find((m) => m.id === "cards")?.desc}</p>
            <button type="button" onClick={pay} disabled={pending} className="btn-primary w-full py-3">{pending ? "جارٍ التحويل…" : `ادفع ${fmt(payable)} بالبطاقة`}</button>
          </div>
        )}
        {method === "manual" && (
          <form action={manualAction} className="space-y-3 text-sm">
            <input type="hidden" name="plan" value={plan} /><input type="hidden" name="months" value={months} /><input type="hidden" name="coupon" value={sentCoupon ?? ""} />
            <p className="faint text-xs">حوّل المبلغ ثم أرسل رقم العملية، وسيتم تفعيل اشتراكك بعد التحقق.</p>
            {bankInfo && <div className="whitespace-pre-wrap rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{bankInfo}</div>}
            <input name="ref" className="input" placeholder="رقم العملية / اسم المحوِّل" required />
            <button className="btn-primary w-full py-3">أرسلت التحويل</button>
          </form>
        )}
        {method === "stripe" && (
          <form action={stripeAction}><input type="hidden" name="plan" value={plan} /><button className="btn-primary w-full py-3"><Icon name="card" /> ادفع بالبطاقة الدولية (اشتراك شهري)</button></form>
        )}
        {error && <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        <p className="faint mt-4 text-center text-xs"><Icon name="lock" /> الدفع عبر بوابة آمنة. لا نحتفظ ببيانات بطاقتك.</p>
      </div>
    </div>
  );
}
