/** إشعارات الهاتف (Web Push). مفاتيح VAPID تُنشأ تلقائياً أول مرة وتُحفظ (الخاص مشفّراً) في AppSetting. */
import { featureOn } from "./feature-gate";
import webpush from "web-push";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";

let keys: { publicKey: string; privateKey: string } | null = null;

export async function vapidKeys() {
  if (keys) return keys;
  const row = await db.appSetting.findUnique({ where: { key: "vapid" } });
  if (row) {
    const v = JSON.parse(row.value);
    keys = { publicKey: v.publicKey, privateKey: decrypt(v.privateKey) };
  } else {
    const k = webpush.generateVAPIDKeys();
    try {
      await db.appSetting.create({ data: { key: "vapid", value: JSON.stringify({ publicKey: k.publicKey, privateKey: encrypt(k.privateKey) }) } });
      keys = k;
    } catch { return vapidKeys(); } // أنشأها طلب آخر في نفس اللحظة
  }
  return keys!;
}

export type PushMsg = { title: string; body?: string; url?: string; tag?: string };

export async function pushToUser(userId: string, msg: PushMsg) {
  if (!(await featureOn("push"))) return 0;
  const subs = await db.pushSub.findMany({ where: { userId } });
  if (!subs.length) return 0;
  const k = await vapidKeys();
  webpush.setVapidDetails(process.env.APP_URL || "https://oneclick.com.ly", k.publicKey, k.privateKey);
  let ok = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 86400 });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.pushSub.delete({ where: { id: s.id } }).catch(() => {}); // اشتراك منتهٍ
    }
  }));
  return ok;
}
