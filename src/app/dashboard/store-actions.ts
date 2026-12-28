"use server";
import { featureFlags, requireFeature } from "@/lib/feature-gate";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { createOrder, ORDER_STATUS } from "@/lib/store";
import { NICHES, NO_NICHE, nicheById } from "@/lib/niches";
import { DAYS } from "@/lib/automation";

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string) => { const v = Number(String(f.get(k) ?? "").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))); return Number.isFinite(v) ? v : NaN; };
const list = (s: string) => JSON.stringify(s.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean).slice(0, 50));
const on = (f: FormData, k: string) => f.get(k) === "on";

// ---------- المنتجات ----------
export async function saveProduct(f: FormData) {
  const user = await requireUser();
  await requireFeature("products");
  const id = str(f, "id", 40);
  const price = num(f, "price");
  const oldPrice = str(f, "oldPrice") ? num(f, "oldPrice") : null;
  const name = str(f, "name", 120);
  if (!name || !(price >= 0) || (oldPrice !== null && !(oldPrice > 0))) redirect("/dashboard/products?error=invalid");
  const data = { name, price, oldPrice, description: str(f, "description", 500) || null, options: str(f, "options", 200) || null, imageUrl: str(f, "imageUrl", 1000) || null, inStock: on(f, "inStock") };
  if (id) await db.product.updateMany({ where: { id, userId: user.id }, data });
  else {
    if ((await db.product.count({ where: { userId: user.id } })) >= 300) redirect("/dashboard/products?error=limit");
    await db.product.create({ data: { ...data, userId: user.id } });
  }
  revalidatePath("/dashboard/products");
  redirect("/dashboard/products?saved=1");
}
export async function toggleStock(f: FormData) {
  const user = await requireUser();
  const p = await db.product.findFirst({ where: { id: str(f, "id", 40), userId: user.id } });
  if (p) await db.product.update({ where: { id: p.id }, data: { inStock: !p.inStock } });
  revalidatePath("/dashboard/products");
}
export async function deleteProduct(f: FormData) {
  const user = await requireUser();
  await db.product.deleteMany({ where: { id: str(f, "id", 40), userId: user.id } });
  revalidatePath("/dashboard/products");
}

// ---------- التوصيل ----------
export async function saveZone(f: FormData) {
  const user = await requireUser();
  const city = str(f, "city", 60);
  const price = num(f, "price");
  if (!city || !(price >= 0)) redirect("/dashboard/products?error=zone#delivery");
  await db.deliveryZone.upsert({ where: { userId_city: { userId: user.id, city } }, update: { price, days: str(f, "days", 40) || null }, create: { userId: user.id, city, price, days: str(f, "days", 40) || null } });
  revalidatePath("/dashboard/products");
  redirect("/dashboard/products?saved=1#delivery");
}
export async function deleteZone(f: FormData) {
  const user = await requireUser();
  await db.deliveryZone.deleteMany({ where: { id: str(f, "id", 40), userId: user.id } });
  revalidatePath("/dashboard/products");
}

// ---------- الطلبات ----------
export async function setOrderStatus(f: FormData) {
  const user = await requireUser();
  const status = str(f, "status", 20);
  if (!ORDER_STATUS[status]) return;
  await db.order.updateMany({ where: { id: str(f, "id", 40), userId: user.id }, data: { status } });
  revalidatePath("/dashboard/orders");
}
export async function updateOrder(f: FormData) {
  const user = await requireUser();
  const total = str(f, "total") ? num(f, "total") : null;
  await db.order.updateMany({ where: { id: str(f, "id", 40), userId: user.id }, data: {
    contactName: str(f, "contactName", 80) || null, phone: str(f, "phone", 20) || null, city: str(f, "city", 60) || null,
    address: str(f, "address", 200) || null, items: str(f, "items", 500) || null, notes: str(f, "notes", 500) || null,
    total: total !== null && total >= 0 ? total : null,
  } });
  revalidatePath("/dashboard/orders");
}
export async function addManualOrder(f: FormData) {
  const user = await requireUser();
  await requireFeature("orders");
  const total = str(f, "total") ? num(f, "total") : null;
  await createOrder(user.id, { source: "manual", name: str(f, "contactName", 80) || null, phone: str(f, "phone", 20) || null, city: str(f, "city", 60) || null,
    address: str(f, "address", 200) || null, items: str(f, "items", 500) || null, total: total !== null && total >= 0 ? total : null });
  revalidatePath("/dashboard/orders");
  redirect("/dashboard/orders?added=1");
}

// ---------- الأتمتة ----------
export async function saveAutomation(f: FormData) {
  const user = await requireUser();
  const hours: Record<string, [string, string] | null> = {};
  DAYS.forEach((_, i) => {
    const mode = str(f, `d${i}`, 10);
    const from = str(f, `d${i}from`, 5), to = str(f, `d${i}to`, 5);
    if (mode === "closed") hours[i] = null;
    else if (mode === "hours" && /^\d\d:\d\d$/.test(from) && /^\d\d:\d\d$/.test(to)) hours[i] = [from, to];
  });
  const flags = await featureFlags(); // بطاقة الميزة المتوقفة غير معروضة، فلا نمسح إعداداتها
  const fh = Math.round(num(f, "followUpHours"));
  const ph = Math.round(num(f, "handoffPauseHours"));
  await db.user.update({ where: { id: user.id }, data: {
    ...(flags.orders ? { orderCapture: on(f, "orderCapture") } : {}),
    ...(flags.away ? { awayEnabled: on(f, "awayEnabled"), awayMessage: str(f, "awayMessage", 1000) || null, businessHours: JSON.stringify(hours) } : {}),
    ...(flags.followUp ? { followUpEnabled: on(f, "followUpEnabled"), followUpHours: fh >= 1 && fh <= 23 ? fh : 20, followUpMessage: str(f, "followUpMessage", 1000) || null } : {}),
    ...(flags.handoff ? { handoffEnabled: on(f, "handoffEnabled"), handoffKeywords: list(str(f, "handoffKeywords", 1000)), handoffPauseHours: ph >= 1 && ph <= 168 ? ph : 24 } : {}),
    alertPhone: str(f, "alertPhone", 20).replace(/[^\d+]/g, "") || null, ...(flags.dailySummary ? { dailySummary: on(f, "dailySummary") } : {}),
  } });
  revalidatePath("/dashboard/automation");
  redirect("/dashboard/automation?saved=1");
}

export async function saveProtection(f: FormData) {
  const user = await requireUser();
  await requireFeature("protection");
  await db.user.update({ where: { id: user.id }, data: {
    modHideInsults: on(f, "modHideInsults"), modHidePhones: on(f, "modHidePhones"), modHideLinks: on(f, "modHideLinks"), modBlockedWords: list(str(f, "modBlockedWords", 2000)),
  } });
  revalidatePath("/dashboard/protection");
  redirect("/dashboard/protection?saved=1");
}

// ---------- التنبيهات ----------
export async function markAllRead() {
  const user = await requireUser();
  await db.notification.updateMany({ where: { userId: user.id, read: false }, data: { read: true } });
  revalidatePath("/dashboard", "layout");
}
export async function resolveHandoff(f: FormData) {
  const user = await requireUser();
  await db.handoff.updateMany({ where: { id: str(f, "id", 40), userId: user.id }, data: { status: "resolved", pausedUntil: new Date() } });
  revalidatePath("/dashboard/alerts");
}

// ---------- القوالب ----------
export async function applyNiche(f: FormData) {
  const user = await requireUser();
  await requireFeature("templates");
  if (str(f, "niche", 30) === NO_NICHE) {
    // نمسح نص القالب السابق فقط إن بقي كما هو؛ ما كتبه أو عدّله العميل لا يُمس
    const info = user.businessInfo?.trim(), away = user.awayMessage?.trim();
    await db.user.update({ where: { id: user.id }, data: {
      niche: NO_NICHE,
      ...(info && NICHES.some((x) => x.info.trim() === info) ? { businessInfo: null } : {}),
      ...(away && NICHES.some((x) => x.away.trim() === away) ? { awayMessage: null } : {}),
    } });
    revalidatePath("/dashboard", "layout");
    redirect(`/dashboard/templates?applied=${NO_NICHE}`);
  }
  const n = nicheById(str(f, "niche", 30));
  if (!n) return;
  const overwrite = on(f, "overwrite") || !user.businessInfo?.trim();
  await db.user.update({ where: { id: user.id }, data: {
    niche: n.id, aiTone: n.tone, ...(overwrite ? { businessInfo: n.info } : {}), ...(!user.awayMessage ? { awayMessage: n.away } : {}),
  } });
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/templates?applied=${n.id}`);
}

// ---------- الوكالة ----------
export async function setClientLabel(f: FormData) {
  const user = await requireUser();
  await db.page.updateMany({ where: { id: str(f, "id", 40), userId: user.id }, data: { clientLabel: str(f, "clientLabel", 60) || null } });
  revalidatePath("/dashboard/accounts");
}

export async function dismissNotification(f: FormData) {
  const user = await requireUser();
  await db.notification.updateMany({ where: { id: String(f.get("id")), userId: user.id }, data: { read: true } });
  revalidatePath("/dashboard");
}
