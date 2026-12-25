import { NextRequest, NextResponse } from "next/server";
import { processDue } from "@/lib/engine";
import { processFollowUps } from "@/lib/automation";
import { safeEqual } from "@/lib/crypto";
import { processScheduledBroadcasts } from "@/lib/broadcast";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new NextResponse("unauthorized", { status: 401 });
  const n = await processDue();
  const f = await processFollowUps();
  const b = await processScheduledBroadcasts().catch(() => 0);
  return NextResponse.json({ processed: n, followUps: f, broadcasts: b });
}
