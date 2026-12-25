import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/session";

/** ضغطة على زر عرض/إشعار: تُسجَّل ثم تفتح الوجهة */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSession();
  const n = s?.role === "client" ? await db.notification.findFirst({ where: { id, userId: s.userId } }) : null;
  if (n) await db.notification.update({ where: { id: n.id }, data: { read: true, clickedAt: n.clickedAt ?? new Date() } });
  const href = n?.href?.startsWith("/") ? n.href : "/dashboard";
  return NextResponse.redirect(new URL(href, req.url));
}
