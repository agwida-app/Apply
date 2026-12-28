import { NextRequest, NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { sendDailySummaries } from "@/lib/summary";
import { adminDailySummary } from "@/lib/admin-alert";
import { runRenewalReminders } from "@/lib/renewal";
import { processScheduledBroadcasts } from "@/lib/broadcast";
import { processScheduledPosts } from "@/lib/publish";

export const dynamic = "force-dynamic";

/** الملخص اليومي (Vercel Cron يرسل Authorization: Bearer CRON_SECRET) */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new NextResponse("unauthorized", { status: 401 });
  const sent = await sendDailySummaries();
  const reminders = await runRenewalReminders().catch(() => -1);
  await processScheduledBroadcasts().catch(() => 0);
  await processScheduledPosts().catch(() => 0);
  const admin = await adminDailySummary();
  return NextResponse.json({ sent, reminders, admin });
}
