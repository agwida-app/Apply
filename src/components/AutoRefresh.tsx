"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** يحدّث بيانات الصفحة كل فترة (لوحة المراقبة) دون إعادة تحميل كاملة */
export function AutoRefresh({ seconds = 60 }: { seconds?: number }) {
  const router = useRouter();
  const [at, setAt] = useState<string>("");
  useEffect(() => {
    const stamp = () => setAt(new Date().toLocaleTimeString("ar-LY", { hour: "2-digit", minute: "2-digit" }));
    stamp();
    const t = setInterval(() => { if (document.visibilityState === "visible") { router.refresh(); stamp(); } }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return <span className="faint inline-flex items-center gap-1.5 text-xs"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />مباشر · آخر تحديث {at}</span>;
}
