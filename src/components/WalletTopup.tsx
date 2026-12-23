"use client";
import { useState } from "react";
import { requestWalletManual, startWalletTopup } from "@/app/dashboard/wallet-actions";
import { Method, PayMethods } from "./PayMethods";

export function WalletTopup({ methods, demo, bankInfo, amounts, min, max }: { methods: Method[]; demo: boolean; bankInfo?: string; amounts: number[]; min: number; max: number }) {
  const [amount, setAmount] = useState(amounts[1] ?? amounts[0]);
  return (
    <div>
      <label className="label">المبلغ</label>
      <div className="mb-2 grid grid-cols-4 gap-2">
        {amounts.map((a) => (
          <button key={a} type="button" onClick={() => setAmount(a)}
            className={`rounded-xl border py-2.5 text-sm font-bold ${amount === a ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
            style={amount === a ? undefined : { borderColor: "var(--border)" }}>{a}</button>
        ))}
      </div>
      <input className="input mb-4" dir="ltr" inputMode="numeric" value={amount || ""} onChange={(e) => setAmount(Math.min(max, Number(e.target.value.replace(/\D/g, "")) || 0))} placeholder={`${min} - ${max}`} />
      {amount >= min ? (
        <PayMethods key={amount} amount={amount} methods={methods} demo={demo} successHref="/dashboard/wallet?topped=1" successText="تم شحن المحفظة"
          start={(m) => startWalletTopup({ amount, ...m })}
          manual={
            <form action={requestWalletManual} className="space-y-3 text-sm">
              <input type="hidden" name="amount" value={amount} />
              <p className="faint text-xs">حوّل المبلغ ثم أرسل رقم العملية، ويُضاف الرصيد بعد تأكيد الإدارة.</p>
              {bankInfo && <div className="whitespace-pre-wrap rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{bankInfo}</div>}
              <input name="ref" className="input" placeholder="رقم العملية / اسم المحوِّل" required />
              <button className="btn-primary w-full py-3">أرسلت التحويل</button>
            </form>
          } />
      ) : <p className="faint text-sm">أقل مبلغ للشحن {min} د.ل</p>}
    </div>
  );
}
