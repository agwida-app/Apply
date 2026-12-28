import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { oauthUrl, PUBLISH_SCOPES } from "@/lib/meta";

/** ?publish=1 يطلب صلاحيات النشر أيضاً ويعيد العميل لصفحة النشر */
export function GET(req: NextRequest) {
  const publish = req.nextUrl.searchParams.get("publish") === "1";
  if (!process.env.META_APP_ID) return NextResponse.redirect(`${process.env.APP_URL}/login?error=not_configured`);
  const state = (publish ? "p" : "") + crypto.randomBytes(16).toString("hex");
  const res = NextResponse.redirect(oauthUrl(state, publish ? PUBLISH_SCOPES : []));
  res.cookies.set("fb_oauth_state", state, { httpOnly: true, sameSite: "lax", maxAge: 600, path: "/", secure: process.env.NODE_ENV === "production" });
  return res;
}
