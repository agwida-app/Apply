/** حذف بيانات العميل نهائياً: عند طلب Meta (Data Deletion Callback) أو من لوحة العميل */
import crypto from "node:crypto";
import { db } from "./db";
import { decrypt } from "./crypto";
import { logEvent } from "./events";
import { unsubscribePage } from "./meta";
import { unsubscribeWaba } from "./whatsapp";

/** فك signed_request الذي ترسله Meta والتحقق من توقيعه بـ META_APP_SECRET */
export function parseSignedRequest(signed: string): { user_id?: string } | null {
  const secret = process.env.META_APP_SECRET;
  const [sig, payload] = signed.split(".");
  if (!secret || !sig || !payload) return null;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data?.algorithm?.toUpperCase() === "HMAC-SHA256" ? data : null;
  } catch {
    return null;
  }
}

export async function deleteUserData(fbUserId: string, source: "meta" | "user") {
  const code = crypto.randomBytes(8).toString("hex");
  const user = await db.user.findUnique({ where: { fbUserId }, include: { pages: true, waNumbers: true } });
  if (user) {
    // نوقف استقبال الأحداث قبل الحذف (أفضل جهد: التوكن قد يكون أُلغي مسبقاً)
    await Promise.all([
      ...user.pages.filter((p) => p.platform !== "tiktok").map((p) => unsubscribePage(p.fbPageId, decrypt(p.accessToken)).catch(() => {})),
      ...user.waNumbers.map((n) => unsubscribeWaba(decrypt(n.accessToken), n.wabaId).catch(() => {})),
    ]);
    await db.user.delete({ where: { id: user.id } }); // الحذف المتسلسل يزيل الصفحات والقواعد والسجلات والصور والمدفوعات
    await logEvent("info", "auth", `حُذفت بيانات عميل (${source === "meta" ? "طلب من فيسبوك" : "طلب من العميل"})`);
  }
  // نحفظ معرّفاً مُجزّأً فقط، لعرض حالة الطلب دون الاحتفاظ بمعرّف المستخدم
  const hashed = crypto.createHash("sha256").update(fbUserId).digest("hex").slice(0, 16);
  await db.deletionRequest.create({ data: { code, fbUserId: hashed, source, status: user ? "done" : "not_found" } });
  return code;
}
