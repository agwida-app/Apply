"use client";
/**
 * ربط رقم واتساب عبر Embedded Signup من Meta:
 * نافذة فيسبوك ← يختار العميل حسابه التجاري ورقمه ← نستلم code + waba_id + phone_number_id ← الخادم يكمل الربط.
 */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { connectWhatsApp } from "@/app/dashboard/whatsapp-actions";

declare global {
  interface Window { FB?: any; fbAsyncInit?: () => void }
}

export function WaConnect({ appId, configId, version, disabled, label = "ربط رقم واتساب" }: { appId: string; configId: string; version: string; disabled?: boolean; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const session = useRef<{ wabaId?: string; phoneNumberId?: string }>({});

  useEffect(() => {
    if (!document.getElementById("facebook-jssdk")) {
      window.fbAsyncInit = () => window.FB.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      const s = document.createElement("script");
      s.id = "facebook-jssdk"; s.async = true; s.defer = true; s.crossOrigin = "anonymous";
      s.src = "https://connect.facebook.net/en_US/sdk.js";
      document.body.appendChild(s);
    }
    // بيانات الحساب والرقم تصل كرسالة من نافذة فيسبوك
    const onMessage = (e: MessageEvent) => {
      if (!/(^|\.)facebook\.com$/.test(new URL(e.origin).hostname)) return;
      try {
        const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
        if (d?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (d.event === "FINISH" || d.event === "FINISH_ONLY_WABA") session.current = { wabaId: d.data?.waba_id, phoneNumberId: d.data?.phone_number_id };
        else if (d.event === "CANCEL") setErr(d.data?.current_step ? "تم إلغاء الربط قبل اكتماله." : null);
      } catch { /* رسائل أخرى من فيسبوك */ }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [appId, version]);

  const start = () => {
    setErr(null);
    if (!window.FB) return setErr("لم يكتمل تحميل فيسبوك بعد، حاول بعد ثوانٍ.");
    setBusy(true);
    window.FB.login((resp: any) => {
      const code = resp?.authResponse?.code;
      // رسالة FINISH قد تصل بعد استدعاء الرد بلحظات
      setTimeout(async () => {
        const { wabaId, phoneNumberId } = session.current;
        if (!code) { setBusy(false); return setErr("لم يكتمل الربط. أعد المحاولة ووافق على كل الخطوات."); }
        if (!wabaId || !phoneNumberId) { setBusy(false); return setErr("لم يتم اختيار رقم هاتف. أعد المحاولة واختر الرقم في الخطوة الأخيرة."); }
        const r = await connectWhatsApp({ code, wabaId, phoneNumberId });
        setBusy(false);
        if (r.error) setErr(r.error); else router.refresh();
      }, 800);
    }, {
      config_id: configId,
      response_type: "code",
      override_default_response_type: true,
      extras: { setup: {}, featureType: "", sessionInfoVersion: "3" },
    });
  };

  return (
    <div>
      <button type="button" onClick={start} disabled={disabled || busy} className="btn-primary py-2">{busy ? "جارٍ الربط…" : label}</button>
      {err && <p className="mt-2 text-sm text-rose-600">{err}</p>}
    </div>
  );
}
