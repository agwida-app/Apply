"use server";
import { featureOn, requireFeature } from "@/lib/feature-gate";
import { FEATURE_OFF_MSG } from "@/lib/features";
import { quote } from "@/lib/promo";
import { syncSettings } from "@/lib/settings";
import { alertManualPayment } from "@/lib/admin-alert";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { markPaymentPaid, newInvoiceNo } from "@/lib/billing";
import { logEvent } from "@/lib/events";
import { DURATIONS, PLANS, PlanId, priceLydFor } from "@/lib/plans";
import { cardsCheckout, enabledMethods, LocalMethod, METHOD_INFO, PlutuError, validMobile, walletVerify } from "@/lib/plutu";
import { requireUser } from "@/lib/session";
import { debit, WALLET_MAX, WALLET_MIN } from "@/lib/wallet";

const clientIp = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
const validAmount = (a: number) => Number.isInteger(a) && a >= WALLET_MIN && a <= WALLET_MAX;

/** شحن المحفظة بسداد / إدفع لي / البطاقات المحلية */
export async function startWalletTopup(input: { amount: number; method: LocalMethod; mobile?: string; birthYear?: number }):
  Promise<{ error?: string; paymentId?: string; otpLength?: number; redirect?: string }> {
  const user = await requireUser();
  if (!(await featureOn("wallet"))) return { error: FEATURE_OFF_MSG };
  await syncSettings();
  const amount = Math.round(Number(input.amount));
  if (!validAmount(amount)) return { error: `المبلغ بين ${WALLET_MIN} و ${WALLET_MAX} د.ل` };
  const { method } = input;
  if (!enabledMethods().includes(method)) return { error: "طريقة الدفع غير متاحة" };
  const invoiceNo = newInvoiceNo();
  const base = { userId: user.id, kind: "wallet", plan: "wallet", months: 0, amount, invoiceNo };
  try {
    if (method === "cards") {
      const payment = await db.payment.create({ data: { ...base, provider: "cards" } });
      return { paymentId: payment.id, redirect: await cardsCheckout(amount, invoiceNo, `${process.env.APP_URL}/api/payments/plutu/return`, await clientIp()) };
    }
    const mobile = (input.mobile ?? "").replace(/\D/g, "").replace(/^218/, "0");
    if (!validMobile(method, mobile)) return { error: method === "sadad" ? "رقم سداد يجب أن يبدأ بـ 091 أو 093 ويتكون من 10 أرقام" : "رقم الهاتف يجب أن يبدأ بـ 09 ويتكون من 10 أرقام" };
    const year = Number(input.birthYear);
    if (method === "sadad" && !(year >= 1940 && year <= new Date().getFullYear() - 12)) return { error: "سنة الميلاد غير صحيحة" };
    const { processId } = await walletVerify(method, mobile, amount, year);
    const payment = await db.payment.create({ data: { ...base, provider: method, processId, mobile } });
    return { paymentId: payment.id, otpLength: METHOD_INFO[method].otpLength };
  } catch (e) {
    await logEvent("warn", "billing", `فشل بدء شحن المحفظة (${METHOD_INFO[method].label}): ${(e as Error).message}`, user.id);
    return { error: e instanceof PlutuError ? e.message : "تعذر الاتصال ببوابة الدفع، حاول مرة أخرى." };
  }
}

export async function requestWalletManual(f: FormData) {
  const user = await requireUser();
  await requireFeature("wallet");
  await syncSettings();
  const amount = Math.round(Number(f.get("amount")));
  if (!validAmount(amount)) redirect("/dashboard/wallet?error=amount");
  const ref = String(f.get("ref") ?? "").trim().slice(0, 200);
  const pending = await db.payment.count({ where: { userId: user.id, kind: "wallet", provider: "manual", status: "pending" } });
  if (pending < 3) {
    const mp = await db.payment.create({ data: { userId: user.id, kind: "wallet", plan: "wallet", months: 0, amount, provider: "manual", invoiceNo: newInvoiceNo(), reference: ref || null } });
    await alertManualPayment(mp.id);
    await logEvent("warn", "billing", `طلب شحن محفظة ${amount} د.ل بتحويل يدوي. المرجع: ${ref || "—"}`, user.id);
  }
  redirect("/dashboard/wallet?requested=1");
}

/** دفع داخلي من الرصيد: يُخصم أولاً ثم تُسجّل دفعة «المحفظة» وتُعالج كأي دفعة ناجحة */
async function payFromWallet(userId: string, data: { kind: string; plan: string; months: number; amount: number; boostOrderId?: string; couponCode?: string | null; discount?: number | null }, note: string) {
  if (!(await debit(userId, data.amount, data.kind, note))) return false;
  const p = await db.payment.create({ data: { ...data, userId, provider: "wallet", invoiceNo: newInvoiceNo() } });
  await markPaymentPaid(p.id);
  return true;
}

export async function payBoostFromWallet(orderId: string): Promise<{ error?: string; ok?: boolean }> {
  const user = await requireUser();
  if (!(await featureOn("boost"))) return { error: FEATURE_OFF_MSG };
  await syncSettings();
  const order = await db.boostOrder.findFirst({ where: { id: orderId, userId: user.id } });
  if (!order || order.status !== "awaiting_payment") return { error: "الطلب غير متاح للدفع" };
  const ok = await payFromWallet(user.id, { kind: "boost", plan: "boost", months: 0, amount: order.amount, boostOrderId: order.id }, `تمويل: ${order.packageName}`);
  return ok ? { ok: true } : { error: "رصيد المحفظة لا يكفي" };
}

export async function paySubscriptionFromWallet(input: { plan: PlanId; months: number; coupon?: string }): Promise<{ error?: string; ok?: boolean }> {
  const user = await requireUser();
  await syncSettings();
  if (!PLANS[input.plan] || !DURATIONS.some((d) => d.months === input.months)) return { error: "اختيار غير صالح" };
  const q = await quote(user.id, input.plan, input.months, input.coupon);
  if (q.error) return { error: q.error };
  const amount = q.amount;
  const ok = await payFromWallet(user.id, { kind: "subscription", plan: input.plan, months: input.months, amount, couponCode: q.code, discount: q.discount || null }, `${PLANS[input.plan].name} · ${input.months} شهر`);
  return ok ? { ok: true } : { error: "رصيد المحفظة لا يكفي" };
}
