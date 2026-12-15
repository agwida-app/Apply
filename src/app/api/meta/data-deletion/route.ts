import { NextRequest, NextResponse } from "next/server";
import { deleteUserData, parseSignedRequest } from "@/lib/deletion";

export const dynamic = "force-dynamic";

/** Data Deletion Request Callback: تستدعيه Meta عندما يطلب المستخدم حذف بياناته من إعدادات فيسبوك */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const data = parseSignedRequest(String(form?.get("signed_request") ?? ""));
  if (!data?.user_id) return NextResponse.json({ error: "invalid signed_request" }, { status: 400 });
  const code = await deleteUserData(data.user_id, "meta");
  return NextResponse.json({ url: `${process.env.APP_URL}/data-deletion?code=${code}`, confirmation_code: code });
}
