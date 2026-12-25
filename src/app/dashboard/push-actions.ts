"use server";
import { db } from "@/lib/db";
import { pushToUser, vapidKeys } from "@/lib/push";
import { requireUser } from "@/lib/session";

export async function pushPublicKey() {
  await requireUser();
  return (await vapidKeys()).publicKey;
}

export async function savePushSub(sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
  const user = await requireUser();
  if (!/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return { error: "invalid" };
  await db.pushSub.upsert({ where: { endpoint: sub.endpoint }, update: { userId: user.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, create: { userId: user.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
  await pushToUser(user.id, { title: "One Click", body: "✅ تم تفعيل الإشعارات على هذا الجهاز", url: "/dashboard/alerts" });
  return { ok: true };
}

export async function removePushSub(endpoint: string) {
  const user = await requireUser();
  await db.pushSub.deleteMany({ where: { endpoint, userId: user.id } });
  return { ok: true };
}
