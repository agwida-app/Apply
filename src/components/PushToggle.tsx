"use client";
import { Icon } from "@/components/Icon";
import { useEffect, useState } from "react";
import { pushPublicKey, removePushSub, savePushSub } from "@/app/dashboard/push-actions";

const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

/** زر تفعيل إشعارات الهاتف (يعمل في أندرويد، وفي آيفون بعد تثبيت التطبيق على الشاشة الرئيسية) */
export function PushToggle({ compact }: { compact?: boolean }) {
  const [state, setState] = useState<"loading" | "unsupported" | "ios-install" | "off" | "on" | "denied">("loading");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);
  const enable = async () => {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(await pushPublicKey()) });
      await savePushSub(sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } });
      setState("on");
    } finally { setBusy(false); }
  };
  const disable = async () => {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) { await removePushSub(sub.endpoint); await sub.unsubscribe(); }
      setState("off");
    } finally { setBusy(false); }
  };
  if (state === "loading" || (compact && state !== "off" && state !== "ios-install")) return null;
  const text: Record<string, string> = {
    "ios-install": "في آيفون: ثبّت التطبيق على الشاشة الرئيسية أولاً (زر المشاركة ثم «إضافة إلى الشاشة الرئيسية»)، ثم افتحه منها وفعّل الإشعارات.",
    unsupported: "هذا المتصفح لا يدعم إشعارات الهاتف.",
    denied: "الإشعارات محظورة لهذا الموقع. فعّلها من إعدادات المتصفح ثم أعد المحاولة.",
    off: "تصلك الطلبات الجديدة والتنبيهات والعروض على شاشة هاتفك حتى والتطبيق مغلق.",
    on: "الإشعارات مفعّلة على هذا الجهاز.",
  };
  return (
    <div className={`card flex flex-wrap items-center gap-3 ${compact ? "mb-4 border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-950/30" : ""}`}>
      <div className="min-w-0 flex-1"><div className="font-bold"><Icon name="mobile" /> إشعارات الهاتف</div><div className="faint text-xs">{text[state]}</div></div>
      {state === "off" && <button className="btn-primary" disabled={busy} onClick={enable}>{busy ? "…" : "تفعيل"}</button>}
      {state === "on" && <button className="btn-ghost" disabled={busy} onClick={disable}>إيقاف</button>}
    </div>
  );
}
