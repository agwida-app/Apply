import Link from "next/link";
import { legal } from "@/lib/legal";

/** صفحة قانونية بالعربية ثم الإنجليزية (مراجعو Meta يقرؤون الإنجليزية) */
export function LegalPage({ titleAr, titleEn, ar, en }: { titleAr: string; titleEn: string; ar: React.ReactNode; en: React.ReactNode }) {
  const l = legal();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <header className="mb-8 flex items-center justify-between">
        <Link href="/" className="text-2xl font-bold text-brand-600">{l.app}</Link>
        <a href="#en" className="btn-ghost py-1.5 text-sm">English</a>
      </header>
      <article className="legal">
        <h1>{titleAr}</h1>
        <p className="faint text-sm">آخر تحديث: {l.updated}</p>
        {ar}
      </article>
      <hr className="my-12" style={{ borderColor: "var(--border)" }} />
      <article id="en" dir="ltr" lang="en" className="legal text-left">
        <h1>{titleEn}</h1>
        <p className="faint text-sm">Last updated: {l.updated}</p>
        {en}
      </article>
      <LegalFooter />
    </div>
  );
}

export function LegalFooter() {
  const l = legal();
  return (
    <footer className="faint mt-12 flex flex-wrap justify-center gap-x-5 gap-y-2 border-t pt-6 text-sm" style={{ borderColor: "var(--border)" }}>
      <span>© {new Date().getFullYear()} {l.company}</span>
      <Link href="/privacy" className="hover:underline">سياسة الخصوصية</Link>
      <Link href="/terms" className="hover:underline">شروط الاستخدام</Link>
      <Link href="/data-deletion" className="hover:underline">حذف البيانات</Link>
    </footer>
  );
}

export function Contact({ en = false }: { en?: boolean }) {
  const l = legal();
  return (
    <ul>
      <li>{en ? "Operator" : "الجهة المشغّلة"}: {en ? l.companyEn : l.company}</li>
      {l.email && <li>{en ? "Email" : "البريد"}: <a href={`mailto:${l.email}`}>{l.email}</a></li>}
      {l.whatsapp && <li>WhatsApp: <span dir="ltr">{l.whatsapp}</span></li>}
      {(en ? l.addressEn : l.address) && <li>{en ? "Address" : "العنوان"}: {en ? l.addressEn : l.address}</li>}
    </ul>
  );
}
