import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { parseSignedRequest } from "@/lib/deletion";
import { logEvent } from "@/lib/events";

export const dynamic = "force-dynamic";

/** Deauthorize Callback: المستخدم أزال التطبيق من فيسبوك، فنحذف توكناته ونوقف حساباته */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const data = parseSignedRequest(String(form?.get("signed_request") ?? ""));
  if (!data?.user_id) return NextResponse.json({ error: "invalid signed_request" }, { status: 400 });
  const user = await db.user.findUnique({ where: { fbUserId: data.user_id } });
  if (user) {
    await db.user.update({ where: { id: user.id }, data: { fbUserToken: null } });
    await db.page.updateMany({ where: { userId: user.id, platform: { in: ["facebook", "instagram"] } }, data: { active: false, health: "error", lastError: "تمت إزالة التطبيق من فيسبوك. أعد تسجيل الدخول وربط الصفحة." } });
    await logEvent("warn", "auth", "أزال العميل التطبيق من إعدادات فيسبوك", user.id);
  }
  return NextResponse.json({ ok: true });
}
