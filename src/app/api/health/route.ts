import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** فحص الحالة: هل يعمل الخادم وقاعدة البيانات؟ (للمراقبة، بدون أي بيانات حساسة) */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ ok: true, db: "ok" });
  } catch (e) {
    const msg = (e as Error).message;
    console.error("[health] db error:", msg);
    // رمز الخطأ فقط (مثلاً P1000 = بيانات دخول خاطئة، P1001 = تعذر الوصول)، بدون تفاصيل الاتصال
    const code = (e as { errorCode?: string; code?: string }).errorCode ?? (e as { code?: string }).code ?? null;
    const hint = /tenant or user not found/i.test(msg) ? "tenant_not_found" : /password authentication failed/i.test(msg) ? "auth_failed" : /reach|connect|timed? ?out/i.test(msg) ? "unreachable" : "error";
    return NextResponse.json({ ok: false, db: hint, code }, { status: 503 });
  }
}
