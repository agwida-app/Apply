import { featureOn } from "@/lib/feature-gate";
import { NextRequest, NextResponse } from "next/server";

/** رابط الإحالة: يحفظ الرمز 30 يوماً ثم يفتح صفحة الدخول */
export async function GET(_: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = NextResponse.redirect(`${process.env.APP_URL}/login?ref=1`);
  if (/^[A-Za-z0-9]{6}$/.test(code) && (await featureOn("referral"))) res.cookies.set("ref", code.toUpperCase(), { httpOnly: true, sameSite: "lax", maxAge: 30 * 86400, path: "/", secure: process.env.NODE_ENV === "production" });
  return res;
}
