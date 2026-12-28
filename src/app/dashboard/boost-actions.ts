"use server";
import { featureOn, requireFeature } from "@/lib/feature-gate";
import { FEATURE_OFF_MSG } from "@/lib/features";
import { alertManualPayment } from "@/lib/admin-alert";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { newInvoiceNo } from "@/lib/billing";
import { BOOST_PLATFORMS, OPEN_BOOST_STATUSES } from "@/lib/boost";
import { logEvent } from "@/lib/events";
import { listPostsFor } from "@/lib/platforms";
import { cardsCheckout, enabledMethods, LocalMethod, METHOD_INFO, PlutuError, validMobile, walletVerify } from "@/lib/plutu";
import { requireUser } from "@/lib/session";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** إنشاء طلب تمويل: المنشور يُجلب من الصفحة نفسها، والسعر من الباقة التي حددها المدير (لا يُقبل أي مبلغ من العميل) */
export async function createBoostOrder(f: FormData) {
  const user = await requireUser();
  await requireFeature("boost");
  const pageId = str(f, "pageId");
  const postId = str(f, "postId");
  const back = (e: string) => redirect(`/dashboard/boost/new?page=${encodeURIComponent(pageId)}&post=${encodeURIComponent(postId)}&error=${e}`);

  const page = await db.page.findFirst({ where: { id: pageId, userId: user.id, active: true } });
  if (!page || !(BOOST_PLATFORMS as readonly string[]).includes(page.platform)) redirect("/dashboard/boost?error=page");
  const pkg = await db.boostPackage.findFirst({ where: { id: str(f, "packageId"), active: true } });
  if (!pkg) back("package");

  let post;
  try {
    post = (await listPostsFor(page!)).find((p) => p.id === postId);
  } catch {
    back("posts");
  }
  if (!post) back("post");

  const open = await db.boostOrder.findFirst({ where: { userId: user.id, postId, status: { in: OPEN_BOOST_STATUSES } } });
  if (open) redirect(`/dashboard/boost/${open.id}?exists=1`);

  const order = await db.boostOrder.create({
    data: {
      userId: user.id, pageId: page!.id, pageName: page!.name, platform: page!.platform,
      postId, postText: post!.text.slice(0, 2000) || null, postImage: post!.image, postPermalink: post!.permalink,
      packageId: pkg!.id, packageName: pkg!.name, days: pkg!.days, amount: pkg!.priceLyd,
      notes: str(f, "notes").slice(0, 1000) || null,
    },
  });
  redirect(`/dashboard/boost/${order.id}`);
}

async function ownedOrder(orderId: string) {
  const user = await requireUser();
  const order = await db.boostOrder.findFirst({ where: { id: orderId, userId: user.id } });
  return { user, order };
}

async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
}

/** بدء الدفع الإلكتروني لطلب تمويل. التأكيد برمز التحقق يتم عبر confirmLocalPayment نفسها */
export async function startBoostPayment(input: { orderId: string; method: LocalMethod; mobile?: string; birthYear?: number }):
  Promise<{ error?: string; paymentId?: string; otpLength?: number; redirect?: string }> {
  const { user, order } = await ownedOrder(input.orderId);
  if (!(await featureOn("boost"))) return { error: FEATURE_OFF_MSG };
  if (!order || order.status !== "awaiting_payment") return { error: "الطلب غير متاح للدفع" };
  const { method } = input;
  if (!enabledMethods().includes(method)) return { error: "طريقة الدفع غير متاحة" };
  const amount = order.amount;
  const invoiceNo = newInvoiceNo();
  const base = { userId: user.id, kind: "boost", boostOrderId: order.id, plan: "boost", months: 0, amount, invoiceNo };

  try {
    if (method === "cards") {
      const payment = await db.payment.create({ data: { ...base, provider: "cards" } });
      const url = await cardsCheckout(amount, invoiceNo, `${process.env.APP_URL}/api/payments/plutu/return`, await clientIp());
      return { paymentId: payment.id, redirect: url };
    }
    const mobile = (input.mobile ?? "").replace(/\D/g, "").replace(/^218/, "0");
    if (!validMobile(method, mobile)) return { error: method === "sadad" ? "رقم سداد يجب أن يبدأ بـ 091 أو 093 ويتكون من 10 أرقام" : "رقم الهاتف يجب أن يبدأ بـ 09 ويتكون من 10 أرقام" };
    const year = Number(input.birthYear);
    if (method === "sadad" && !(year >= 1940 && year <= new Date().getFullYear() - 12)) return { error: "سنة الميلاد غير صحيحة" };
    const { processId } = await walletVerify(method, mobile, amount, year);
    const payment = await db.payment.create({ data: { ...base, provider: method, processId, mobile } });
    return { paymentId: payment.id, otpLength: METHOD_INFO[method].otpLength };
  } catch (e) {
    await logEvent("warn", "boost", `فشل بدء دفع تمويل (${METHOD_INFO[method].label}): ${(e as Error).message}`, user.id);
    return { error: e instanceof PlutuError ? e.message : "تعذر الاتصال ببوابة الدفع، حاول مرة أخرى." };
  }
}

/** تحويل يدوي: يُسجَّل كدفعة معلّقة وتؤكدها الإدارة */
export async function requestBoostManualPayment(f: FormData) {
  const { user, order } = await ownedOrder(str(f, "orderId"));
  await requireFeature("boost");
  if (!order || order.status !== "awaiting_payment") redirect("/dashboard/boost");
  const already = await db.payment.findFirst({ where: { boostOrderId: order!.id, provider: "manual", status: "pending" } });
  if (!already) {
    const ref = str(f, "ref").slice(0, 200);
    const mp = await db.payment.create({ data: { userId: user.id, kind: "boost", boostOrderId: order!.id, plan: "boost", months: 0, amount: order!.amount, provider: "manual", invoiceNo: newInvoiceNo(), reference: ref || null } });
    await alertManualPayment(mp.id);
    await logEvent("warn", "billing", `طلب تمويل منشور (${order!.packageName} - ${order!.amount} د.ل) بتحويل يدوي. المرجع: ${ref || "—"}`, user.id);
  }
  redirect(`/dashboard/boost/${order!.id}?requested=1`);
}

export async function cancelBoostOrder(f: FormData) {
  const { order } = await ownedOrder(str(f, "orderId"));
  if (!order || order.status !== "awaiting_payment") return;
  await db.boostOrder.update({ where: { id: order.id }, data: { status: "canceled" } });
  await db.payment.updateMany({ where: { boostOrderId: order.id, status: "pending" }, data: { status: "canceled", error: "ألغى العميل الطلب" } });
  revalidatePath("/dashboard/boost", "layout");
}
