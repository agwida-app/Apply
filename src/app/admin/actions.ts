"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/events";
import { PLANS, PlanId } from "@/lib/plans";
import { activatePlan, markPaymentPaid } from "@/lib/billing";
import { clearSession, requireAdmin, setSession } from "@/lib/session";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = (userId?: string) => { revalidatePath("/admin", "layout"); if (userId) revalidatePath(`/admin/clients/${userId}`); };

export async function activateSubscription(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  const plan = str(f, "plan") as PlanId;
  const months = Math.max(1, Math.min(24, Number(str(f, "months")) || 1));
  if (!PLANS[plan]) return;
  await activatePlan(userId, plan, months);
  await db.systemEvent.updateMany({ where: { userId, source: "billing", resolved: false }, data: { resolved: true } });
  await logEvent("info", "admin", `تفعيل باقة ${PLANS[plan].name} لمدة ${months} شهر`, userId);
  done(userId);
}

export async function extendTrial(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  const days = Math.max(1, Math.min(90, Number(str(f, "days")) || 7));
  await db.user.update({ where: { id: userId }, data: { subscriptionStatus: "trialing", subscriptionEndsAt: new Date(Date.now() + days * 86400e3) } });
  await logEvent("info", "admin", `منح فترة تجريبية ${days} يوم`, userId);
  done(userId);
}

export async function cancelSubscription(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  await db.user.update({ where: { id: userId }, data: { subscriptionStatus: "canceled" } });
  await logEvent("warn", "admin", "إلغاء الاشتراك من الإدارة", userId);
  done(userId);
}

export async function toggleSuspend(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  await db.user.update({ where: { id: userId }, data: { status: u.status === "active" ? "suspended" : "active" } });
  await logEvent("warn", "admin", u.status === "active" ? "تم إيقاف الحساب" : "تم إعادة تفعيل الحساب", userId);
  done(userId);
}

export async function saveNote(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  await db.user.update({ where: { id: userId }, data: { adminNote: str(f, "note").slice(0, 5000) || null } });
  done(userId);
}

/** رسالة من الإدارة للعميل: تظهر في قسم الدعم لديه مع إشعار */
export async function messageClient(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  const subject = str(f, "subject").slice(0, 150) || "رسالة من فريق الدعم";
  const body = str(f, "body").slice(0, 5000);
  if (!body) return;
  const t = await db.ticket.create({ data: { userId, subject, status: "answered", unreadByUser: true, unreadByAdmin: false, messages: { create: { fromAdmin: true, body } } } });
  redirect(`/admin/tickets/${t.id}`);
}

export async function adminReplyTicket(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const body = str(f, "body").slice(0, 5000);
  if (!body) return;
  await db.ticket.update({ where: { id }, data: { status: "answered", unreadByUser: true, unreadByAdmin: false, messages: { create: { fromAdmin: true, body } } } });
  done();
  revalidatePath(`/admin/tickets/${id}`);
}

export async function closeTicket(f: FormData) {
  await requireAdmin();
  await db.ticket.update({ where: { id: str(f, "id") }, data: { status: "closed", unreadByAdmin: false } });
  done();
}

export async function resolveEvent(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  if (id === "all") await db.systemEvent.updateMany({ where: { resolved: false }, data: { resolved: true } });
  else await db.systemEvent.update({ where: { id }, data: { resolved: true } });
  done();
}

export async function retryLog(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  await db.replyLog.updateMany({ where: { id, status: { in: ["failed", "partial"] } }, data: { status: "pending", attempts: 0, runAt: new Date() } });
  const { processLog } = await import("@/lib/engine");
  await processLog(id);
  done(str(f, "userId"));
}

/** الدخول كعميل لمساعدته (يُسجّل في الأحداث) */
export async function adminLogout() {
  await clearSession();
  redirect("/admin/login");
}

/** تأكيد دفعة يدوية (تحويل بنكي) أو دفعة محلية علقت: يفعّل الاشتراك */
export async function confirmPayment(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const p = await db.payment.findUniqueOrThrow({ where: { id } });
  await markPaymentPaid(id, str(f, "tx") || p.transactionId);
  await db.systemEvent.updateMany({ where: { userId: p.userId, source: "billing", resolved: false }, data: { resolved: true } });
  done(p.userId);
}

export async function rejectPayment(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const p = await db.payment.update({ where: { id }, data: { status: "canceled", error: str(f, "reason").slice(0, 300) || "رفض من الإدارة" } });
  const user = await db.user.findUniqueOrThrow({ where: { id: p.userId } });
  if (p.kind === "subscription" && user.subscriptionStatus === "pending") await db.user.update({ where: { id: user.id }, data: { subscriptionStatus: "none" } });
  await logEvent("warn", "admin", `رفض دفعة ${p.invoiceNo}`, p.userId);
  done(p.userId);
}

/** تعديل رصيد محفظة عميل يدوياً (هدية، تعويض، أو تصحيح) */
export async function adjustWallet(f: FormData) {
  await requireAdmin();
  const { credit, debit } = await import("@/lib/wallet");
  const userId = str(f, "userId");
  const amount = Math.round(Number(str(f, "amount")) * 100) / 100;
  const note = str(f, "note") || "تعديل من الإدارة";
  if (!userId || !amount || Math.abs(amount) > 10000) return;
  if (amount > 0) await credit(userId, amount, "admin", note);
  else if (!(await debit(userId, -amount, "admin", note))) return;
  await logEvent("info", "admin", `تعديل المحفظة ${amount > 0 ? "+" : ""}${amount} د.ل: ${note}`, userId);
  revalidatePath("/admin/wallets");
  done(userId);
}

/** إعدادات تنبيهات واتساب للمدير */
export async function saveAdminAlerts(f: FormData) {
  await requireAdmin();
  const { ALERT_KINDS } = await import("@/lib/admin-alert");
  const alerts = Object.fromEntries(Object.keys(ALERT_KINDS).map((k) => [k, f.get(`a_${k}`) === "on"]));
  const hour = (k: string) => { const v = str(f, k); return v === "" ? null : Math.max(0, Math.min(23, Number(v) | 0)); };
  const data = {
    alertPhone: str(f, "alertPhone").replace(/[^\d+]/g, "") || null,
    senderNumberId: str(f, "senderNumberId") || null,
    templateName: str(f, "templateName").replace(/[^a-z0-9_]/gi, "").toLowerCase() || null,
    templateLang: str(f, "templateLang").replace(/[^a-zA-Z_]/g, "") || "ar",
    alerts: JSON.stringify(alerts),
    quietFrom: hour("quietFrom"),
    quietTo: hour("quietTo"),
  };
  await db.adminConfig.upsert({ where: { id: "main" }, update: data, create: { id: "main", ...data } });
  revalidatePath("/admin/alerts");
  redirect("/admin/alerts?saved=1");
}

export async function testAdminAlert() {
  await requireAdmin();
  const { adminAlert } = await import("@/lib/admin-alert");
  const ok = await adminAlert("payment", "✅ رسالة تجريبية من One Click\nتنبيهات المدير تعمل.", { force: true });
  revalidatePath("/admin/alerts");
  redirect(`/admin/alerts?test=${ok ? "ok" : "fail"}`);
}

/** الدخول كعميل لمساعدته: جلسة عميل مع علامة imp، ويعود المدير بزر في الشريط */
export async function impersonate(f: FormData) {
  await requireAdmin();
  const userId = str(f, "userId");
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true } });
  if (!u) return;
  await logEvent("info", "admin", `دخول المدير إلى حساب ${u.name}`, u.id);
  await setSession({ role: "client", userId: u.id, imp: true });
  redirect("/dashboard");
}
