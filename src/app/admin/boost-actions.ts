"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/events";
import { requireAdmin } from "@/lib/session";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = () => revalidatePath("/admin", "layout");

/** إضافة أو تعديل باقة تمويل. السعر الذي يكتبه المدير هنا هو ما يدفعه العميل */
export async function saveBoostPackage(f: FormData) {
  await requireAdmin();
  const id = str(f, "id");
  const name = str(f, "name").slice(0, 80);
  const priceLyd = Math.round(Number(str(f, "priceLyd")) * 100) / 100;
  const days = Math.round(Number(str(f, "days")));
  if (!name || !(priceLyd > 0 && priceLyd <= 1_000_000) || !(days >= 1 && days <= 365)) redirect("/admin/boosts/packages?error=invalid");
  const data = {
    name, priceLyd, days,
    description: str(f, "description").slice(0, 500) || null,
    sortOrder: Math.round(Number(str(f, "sortOrder"))) || 0,
  };
  if (id) await db.boostPackage.update({ where: { id }, data });
  else await db.boostPackage.create({ data });
  done();
  redirect("/admin/boosts/packages?saved=1");
}

export async function toggleBoostPackage(f: FormData) {
  await requireAdmin();
  const p = await db.boostPackage.findUniqueOrThrow({ where: { id: str(f, "id") } });
  await db.boostPackage.update({ where: { id: p.id }, data: { active: !p.active } });
  done();
}

export async function deleteBoostPackage(f: FormData) {
  await requireAdmin();
  // الطلبات السابقة تحتفظ باسم الباقة وسعرها، فالحذف لا يغيّرها
  await db.boostPackage.delete({ where: { id: str(f, "id") } });
  done();
}

/** تحديث حالة طلب: بدء الإعلان، إنهاؤه، أو رفضه، مع ملاحظة تظهر للعميل */
async function updateBoostOrder(f: FormData, action: "note" | "start" | "complete" | "reject") {
  await requireAdmin();
  const order = await db.boostOrder.findUniqueOrThrow({ where: { id: str(f, "id") } });
  const adminNote = f.has("adminNote") ? str(f, "adminNote").slice(0, 1000) || null : order.adminNote;

  // التنبيهات السابقة لهذا العميل عولجت بفتح الطلب؛ قد يُسجَّل تنبيه جديد أدناه عند الرفض
  await db.systemEvent.updateMany({ where: { userId: order.userId, source: "boost", resolved: false }, data: { resolved: true } });
  if (action === "note") {
    await db.boostOrder.update({ where: { id: order.id }, data: { adminNote } });
  } else if (action === "start" && order.status === "paid") {
    const startedAt = new Date();
    const endsAt = new Date(startedAt.getTime() + order.days * 86_400_000);
    await db.boostOrder.update({ where: { id: order.id }, data: { status: "running", startedAt, endsAt, adminNote } });
    await logEvent("info", "boost", `بدأ تمويل منشور «${order.pageName}» (${order.packageName})`, order.userId);
  } else if (action === "complete" && order.status === "running") {
    await db.boostOrder.update({ where: { id: order.id }, data: { status: "completed", endsAt: order.endsAt && order.endsAt < new Date() ? order.endsAt : new Date(), adminNote } });
  } else if (action === "reject" && ["awaiting_payment", "paid"].includes(order.status)) {
    await db.boostOrder.update({ where: { id: order.id }, data: { status: "rejected", adminNote: adminNote ?? "تعذر تمويل هذا المنشور" } });
    await db.payment.updateMany({ where: { boostOrderId: order.id, status: "pending" }, data: { status: "canceled", error: "رُفض طلب التمويل" } });
    await logEvent("warn", "boost", `رفض طلب تمويل (${order.packageName} - ${order.amount} د.ل)${order.status === "paid" ? " بعد الدفع: يلزم استرجاع المبلغ" : ""}`, order.userId);
  }
  done();
}

export async function saveBoostNote(f: FormData) { await updateBoostOrder(f, "note"); }
export async function startBoost(f: FormData) { await updateBoostOrder(f, "start"); }
export async function completeBoost(f: FormData) { await updateBoostOrder(f, "complete"); }
export async function rejectBoost(f: FormData) { await updateBoostOrder(f, "reject"); }
