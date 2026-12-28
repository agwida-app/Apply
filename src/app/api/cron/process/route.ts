import { NextRequest, NextResponse } from "next/server";
import { processDue } from "@/lib/engine";
import { processFollowUps } from "@/lib/automation";
import { safeEqual } from "@/lib/crypto";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/events";
import { processScheduledBroadcasts } from "@/lib/broadcast";
import { processScheduledPosts } from "@/lib/publish";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** يستدعيه مؤقّت قاعدة البيانات (pg_cron) كل دقيقة برمز محفوظ في AppSetting، أو أي مؤقّت خارجي بـ CRON_SECRET */
async function authorized(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || auth.length < 24) return false;
  const secret = process.env.CRON_SECRET;
  if (secret && safeEqual(auth, `Bearer ${secret}`)) return true;
  const row = await db.appSetting.findUnique({ where: { key: "cron_token" } });
  return !!row && row.value.length >= 32 && safeEqual(auth, `Bearer ${row.value}`);
}

export async function GET(req: NextRequest) {
  if (!(await authorized(req))) return new NextResponse("unauthorized", { status: 401 });
  // خطأ في مهمة لا يوقف بقية المهام
  const run = (name: string, fn: () => Promise<unknown>) => fn().catch(async (e) => { await logEvent("error", "cron", `${name}: ${(e as Error).message}`); return -1; });
  const [processed, followUps, broadcasts, posts] = await Promise.all([
    run("replies", () => processDue()), run("followUps", () => processFollowUps()), run("broadcasts", () => processScheduledBroadcasts()), run("posts", () => processScheduledPosts()),
  ]);
  return NextResponse.json({ processed, followUps, broadcasts, posts });
}
