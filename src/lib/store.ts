/** معلومات المتجر للرد الذكي (الكتالوج + أسعار التوصيل) واستخراج الطلبات من رسائل الزبائن */
import { featureOn } from "./feature-gate";
import { db } from "./db";
import { notify } from "./notify";
import { hasIntent, normalizeArabic } from "./text";

export const LIBYAN_CITIES = ["طرابلس", "بنغازي", "مصراتة", "الزاوية", "زليتن", "الخمس", "البيضاء", "طبرق", "درنة", "سرت", "سبها", "غريان", "صبراتة", "زوارة", "اجدابيا", "المرج", "ترهونة", "بني وليد", "الزنتان", "يفرن", "نالوت", "غدامس", "هون", "اوباري", "مرزق", "الكفرة", "تاجوراء", "جنزور", "قصر بن غشير", "العجيلات", "صرمان", "الجميل", "رقدالين", "مسلاتة", "شحات", "القبة", "توكرة", "سوكنة", "ودان", "براك"];

export const fmtPrice = (n: number) => `${Number(n.toFixed(2)).toLocaleString("ar-LY")} د.ل`;

/** النص الذي يقرؤه الذكاء الاصطناعي: معلومات المتجر + المنتجات + التوصيل */
export async function businessContext(user: { id: string; businessInfo: string | null }) {
  if (!(await featureOn("products"))) return user.businessInfo?.trim() ?? "";
  const [products, zones] = await Promise.all([
    db.product.findMany({ where: { userId: user.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], take: 80 }),
    db.deliveryZone.findMany({ where: { userId: user.id }, orderBy: { price: "asc" } }),
  ]);
  const parts = [user.businessInfo?.trim() ?? ""];
  if (products.length) {
    parts.push("المنتجات والأسعار:\n" + products.map((p) =>
      `- ${p.name}: ${fmtPrice(p.price)}${p.oldPrice ? ` (بدل ${fmtPrice(p.oldPrice)})` : ""}${p.options ? ` · الخيارات: ${p.options}` : ""}${p.inStock ? "" : " · غير متوفر حالياً"}${p.description ? ` · ${p.description}` : ""}`).join("\n"));
  }
  if (zones.length) {
    parts.push("أسعار التوصيل:\n" + zones.map((z) => `- ${z.city}: ${fmtPrice(z.price)}${z.days ? ` (${z.days})` : ""}`).join("\n"));
  }
  return parts.filter(Boolean).join("\n\n");
}

export type OrderDraft = { name?: string | null; phone?: string | null; city?: string | null; address?: string | null; items?: string | null };

/** رقم ليبي: 09XXXXXXXX أو +2189XXXXXXXX */
export function findPhone(text: string) {
  const digits = text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const m = digits.replace(/[\s-]/g, "").match(/(?:\+?218|00218|0)?(9[1-6]\d{7})(?!\d)/);
  return m ? `0${m[1]}` : null;
}

export function findCity(text: string, extra: string[] = []) {
  const t = normalizeArabic(text);
  return [...extra, ...LIBYAN_CITIES].find((c) => t.includes(normalizeArabic(c))) ?? null;
}

/** استخراج بسيط بدون ذكاء اصطناعي: رقم الهاتف + المدينة + المنتجات المذكورة */
export async function extractOrderHeuristic(userId: string, text: string): Promise<OrderDraft> {
  const [products, zones] = await Promise.all([
    db.product.findMany({ where: { userId }, select: { name: true } }),
    db.deliveryZone.findMany({ where: { userId }, select: { city: true } }),
  ]);
  const t = normalizeArabic(text);
  const items = products.filter((p) => t.includes(normalizeArabic(p.name))).map((p) => p.name);
  const nameMatch = text.match(/(?:الاسم|اسمي|انا)\s*[:：]?\s*([^\n،,0-9]{2,30})/);
  const addrMatch = text.match(/(?:العنوان|عنواني|الحي|المنطقة)\s*[:：]?\s*([^\n]{3,80})/);
  return {
    phone: findPhone(text),
    city: findCity(text, zones.map((z) => z.city)),
    items: items.length ? items.join("، ") : null,
    name: nameMatch?.[1]?.trim() ?? null,
    address: addrMatch?.[1]?.trim() ?? null,
  };
}

/** الطلب يُسجَّل عندما نعرف كيف نتواصل مع الزبون وأين نوصل */
export const orderReady = (d: OrderDraft) => !!(d.phone && d.city);
export const looksLikeOrder = (text: string) => hasIntent(text, "order") || !!findPhone(text);

export async function createOrder(userId: string, o: OrderDraft & { source: string; contactId?: string | null; contactName?: string | null; rawText?: string; notes?: string | null; total?: number | null }) {
  const zone = o.city ? await db.deliveryZone.findFirst({ where: { userId, city: o.city } }) : null;
  const last = await db.order.findFirst({ where: { userId }, orderBy: { number: "desc" }, select: { number: true } });
  const order = await db.order.create({
    data: {
      userId, number: (last?.number ?? 1000) + 1, source: o.source, contactId: o.contactId ?? null, contactName: o.name || o.contactName || null,
      phone: o.phone ?? null, city: o.city ?? null, address: o.address ?? null, items: o.items ?? null, notes: o.notes ?? null,
      rawText: o.rawText?.slice(0, 2000), deliveryFee: zone?.price ?? null, total: o.total ?? null,
    },
  });
  await notify(userId, {
    kind: "order", title: `🛒 طلب جديد #${order.number} من ${order.contactName ?? "زبون"}`,
    body: [order.items, order.city, order.phone].filter(Boolean).join(" · "), href: `/dashboard/orders#o${order.id}`,
  });
  return order;
}

export function orderConfirmation(o: { number: number; city: string | null; deliveryFee: number | null }, name?: string | null) {
  const first = (name ?? "").split(/\s+/)[0];
  return `تم تسجيل طلبك${first ? ` يا ${first}` : ""} ✅ رقم الطلب #${o.number}${o.deliveryFee != null ? `\nالتوصيل إلى ${o.city}: ${fmtPrice(o.deliveryFee)}` : ""}\nسيتواصل معك فريقنا لتأكيد الطلب قريباً 🌷`;
}

export const ORDER_ASK = "باهي 🌷 باش نسجلو طلبك ابعتلنا:\n1) الاسم\n2) رقم الهاتف\n3) المدينة والعنوان\n4) المنتج والمقاس/اللون";

export const ORDER_STATUS: Record<string, { label: string; tone: "blue" | "amber" | "green" | "gray" | "red" }> = {
  new: { label: "جديد", tone: "blue" },
  confirmed: { label: "مؤكد", tone: "amber" },
  shipped: { label: "خرج للتوصيل", tone: "amber" },
  delivered: { label: "تم التسليم", tone: "green" },
  canceled: { label: "ملغى", tone: "gray" },
};
export const ORDER_SOURCE: Record<string, string> = { comment: "تعليق", messenger: "ماسنجر", instagram: "إنستغرام", whatsapp: "واتساب", manual: "يدوي" };
