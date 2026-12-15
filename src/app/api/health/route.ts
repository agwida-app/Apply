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
    return NextResponse.json({ ok: false, db: /reach|connect|timed? ?out/i.test(msg) ? "unreachable" : "error" }, { status: 503 });
  }
}
