import { NextRequest, NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { sendDailySummaries } from "@/lib/summary";

export const dynamic = "force-dynamic";

/** الملخص اليومي (Vercel Cron يرسل Authorization: Bearer CRON_SECRET) */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new NextResponse("unauthorized", { status: 401 });
  return NextResponse.json({ sent: await sendDailySummaries() });
}
