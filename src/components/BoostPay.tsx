"use client";
import { Icon } from "@/components/Icon";
import { requestBoostManualPayment, startBoostPayment } from "@/app/dashboard/boost-actions";
import { payBoostFromWallet } from "@/app/dashboard/wallet-actions";
import { Method, PayMethods } from "./PayMethods";

/** دفع مبلغ ثابت لطلب تمويل (السعر يأتي من الخادم ولا يغيّره العميل) */
export function BoostPay({ orderId, amount, methods, bankInfo, demo, manualPending, walletBalance }: {
  orderId: string; amount: number; methods: Method[]; bankInfo?: string; demo: boolean; manualPending: boolean; walletBalance: number;
}) {
  if (manualPending) return <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><Icon name="hourglass" /> استلمنا إشعار التحويل، وسيتم تأكيده من الإدارة ثم يبدأ تجهيز الإعلان.</p>;
  return (
    <PayMethods amount={amount} methods={methods} demo={demo} successHref={`/dashboard/boost/${orderId}?paid=1`}
      start={(m) => startBoostPayment({ orderId, ...m })}
      wallet={{ balance: walletBalance, pay: () => payBoostFromWallet(orderId) }}
      manual={
        <form action={requestBoostManualPayment} className="space-y-3 text-sm">
          <input type="hidden" name="orderId" value={orderId} />
          <p className="faint text-xs">حوّل المبلغ ثم أرسل رقم العملية، وسيبدأ التجهيز بعد تأكيد الإدارة.</p>
          {bankInfo && <div className="whitespace-pre-wrap rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{bankInfo}</div>}
          <input name="ref" className="input" placeholder="رقم العملية / اسم المحوِّل" required />
          <button className="btn-primary w-full py-3">أرسلت التحويل</button>
        </form>
      } />
  );
}
