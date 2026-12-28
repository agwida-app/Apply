import { featureOn } from "@/lib/feature-gate";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/** رابط المسوّق: يحفظ الكود 60 يوماً، ويُحتسب في صفحة الدفع كخصم للزبون */
export async function GET(_: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toUpperCase();
  const res = NextResponse.redirect(`${process.env.APP_URL}/login?aff=1`);
  if (/^[A-Z0-9_-]{2,30}$/.test(code) && (await featureOn("affiliates"))) {
    const a = await db.affiliate.updateMany({ where: { code, active: true }, data: { clicks: { increment: 1 } } }).catch(() => ({ count: 0 }));
    if (a.count) res.cookies.set("aff", code, { httpOnly: true, sameSite: "lax", maxAge: 60 * 86400, path: "/", secure: process.env.NODE_ENV === "production" });
  }
  return res;
}
