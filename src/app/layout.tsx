import type { Metadata, Viewport } from "next";
import "./globals.css";
import { legal } from "@/lib/legal";

export const metadata: Metadata = {
  title: `${legal().appEn} — الرد التلقائي على التعليقات والرسائل`,
  description: "رد تلقائي على تعليقات ورسائل فيسبوك وماسنجر وإنستغرام وواتساب وتيك توك",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        {/* تطبيق الوضع الليلي/النهاري قبل الرسم لتجنب الوميض */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen font-sans" style={{ ["--font-tajawal" as string]: "'Tajawal'" }}>{children}</body>
    </html>
  );
}
