"use client";
import { Icon } from "@/components/Icon";
import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

/** بطاقة «ثبّت التطبيق على هاتفك»: زر تثبيت في أندرويد/كروم، وتعليمات في آيفون */
export function InstallApp() {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    if (standalone || localStorage.getItem("pwa-dismissed")) return;
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    setHidden(false);
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    addEventListener("beforeinstallprompt", h);
    return () => removeEventListener("beforeinstallprompt", h);
  }, []);
  if (hidden) return null;
  const close = () => { localStorage.setItem("pwa-dismissed", "1"); setHidden(true); };
  return (
    <div className="card mb-4 flex flex-wrap items-center gap-3 border-brand-200 bg-brand-50/60 p-4 dark:border-brand-800 dark:bg-brand-950/30">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-xl" />
      <div className="min-w-0 flex-1">
        <div className="font-bold"><Icon name="mobile" /> ثبّت One Click على هاتفك</div>
        <div className="faint text-xs">{ios ? <>في سفاري: اضغط زر المشاركة <Icon name="upload" /> ثم «إضافة إلى الشاشة الرئيسية»</> : "يفتح كتطبيق من الشاشة الرئيسية، وتتابع الطلبات والتنبيهات بسرعة"}</div>
      </div>
      {evt && <button className="btn-primary" onClick={async () => { await evt.prompt(); await evt.userChoice; close(); }}>تثبيت التطبيق</button>}
      <button className="faint text-xs hover:underline" onClick={close}>لاحقاً</button>
    </div>
  );
}
