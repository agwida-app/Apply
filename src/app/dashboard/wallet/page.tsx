import { redirect } from "next/navigation";
import { featureOn } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import { WalletTopup } from "@/components/WalletTopup";
import { Alert, PageHeader, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { formatLyd } from "@/lib/plans";
import { enabledMethods, METHOD_INFO, plutuDemo } from "@/lib/plutu";
import { requireUser } from "@/lib/session";
import { TOPUP_AMOUNTS, WALLET_KIND, WALLET_MAX, WALLET_MIN } from "@/lib/wallet";

export default async function Wallet({ searchParams }: { searchParams: Promise<{ topped?: string; requested?: string; error?: string; pay?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();
  const topupOn = await featureOn("wallet");
  if (!topupOn && user.walletBalance <= 0) redirect("/dashboard?off=wallet"); // من لديه رصيد يبقى قادراً على رؤيته
  const [txs, pending] = await Promise.all([
    db.walletTx.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.payment.findMany({ where: { userId: user.id, kind: "wallet", provider: "manual", status: "pending" } }),
  ]);
  const methods = enabledMethods().map((m) => ({ id: m, label: METHOD_INFO[m].label, desc: METHOD_INFO[m].desc }));

  return (
    <div>
      <PageHeader icon="wallet" title="المحفظة" desc="اشحن رصيدك مرة واحدة، وادفع منه الاشتراك وتمويل المنشورات بضغطة زر بدون رمز تحقق كل مرة" />
      {q.topped && <Alert tone="green"><Icon name="check" /> تم شحن المحفظة.</Alert>}
      {q.requested && <Alert tone="blue">استلمنا إشعار التحويل، ويُضاف الرصيد بعد التأكيد.</Alert>}
      {q.error === "amount" && <Alert tone="red">المبلغ غير صالح.</Alert>}
      {q.pay && q.pay !== "canceled" && <Alert tone="red">لم يكتمل الدفع.</Alert>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <div className="card bg-gradient-to-br from-brand-600 to-brand-800 text-white">
            <div className="text-sm opacity-80">رصيدك الحالي</div>
            <div className="mt-1 text-4xl font-bold tabular-nums">{formatLyd(user.walletBalance)}</div>
            {pending.length > 0 && <div className="mt-2 text-xs opacity-80"><Icon name="hourglass" /> {pending.length} تحويل بانتظار التأكيد ({formatLyd(pending.reduce((a, p) => a + p.amount, 0))})</div>}
          </div>
          <div className="card">
            <div className="mb-3 font-bold">السجل</div>
            {txs.length === 0 ? <p className="muted text-sm">لا توجد حركات بعد.</p> : (
              <ul className="space-y-2 text-sm">
                {txs.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2">
                    <div><div className="font-semibold">{WALLET_KIND[t.kind] ?? t.kind}</div><div className="faint text-xs">{t.note ? `${t.note} · ` : ""}{fmtDate(t.createdAt)}</div></div>
                    <b className={`tabular-nums ${t.amount > 0 ? "text-emerald-600" : ""}`} dir="ltr">{t.amount > 0 ? "+" : ""}{t.amount.toLocaleString("ar-LY")}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {topupOn && <div className="card lg:col-span-3 lg:self-start">
          <div className="mb-3 font-bold">شحن الرصيد</div>
          <WalletTopup methods={methods} demo={plutuDemo()} bankInfo={process.env.BANK_TRANSFER_INFO} amounts={TOPUP_AMOUNTS} min={WALLET_MIN} max={WALLET_MAX} />
        </div>}
      </div>
    </div>
  );
}
