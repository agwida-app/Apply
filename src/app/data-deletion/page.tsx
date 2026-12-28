import { Icon } from "@/components/Icon";
import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/LegalPage";
import { db } from "@/lib/db";
import { legal } from "@/lib/legal";

export const metadata: Metadata = { title: "حذف البيانات — Data Deletion" };
export const dynamic = "force-dynamic";

export default async function DataDeletion({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  const req = code && /^[a-f0-9]{16}$/.test(code) ? await db.deletionRequest.findUnique({ where: { code } }) : null;
  const l = legal();
  const status = code && (
    <div className="card my-6 text-sm">
      {req
        ? <>رقم الطلب <b dir="ltr">{req.code}</b> · Request <b dir="ltr">{req.code}</b><br />
            <Icon name="check" /> تم حذف البيانات بتاريخ {req.createdAt.toISOString().slice(0, 10)}. · Data deleted on {req.createdAt.toISOString().slice(0, 10)}.</>
        : <>لم نجد طلباً بهذا الرقم. · No request found with this code.</>}
    </div>
  );
  return (
    <LegalPage
      titleAr="حذف البيانات"
      titleEn="Data Deletion Instructions"
      ar={<>
        {status}
        <p>يمكنك حذف حسابك في «{l.app}» وكل البيانات المرتبطة به (الحسابات المربوطة، التوكنات، الردود، سجل التعليقات والرسائل، الصور) بإحدى الطرق التالية:</p>
        <h2>1. من لوحة التحكم</h2>
        <p>سجّل الدخول، ثم <Link href="/dashboard/accounts">الحسابات المربوطة</Link> ← «حذف حسابي نهائياً». يتم الحذف فوراً.</p>
        <h2>2. من إعدادات فيسبوك</h2>
        <ul>
          <li>افتح فيسبوك ← الإعدادات والخصوصية ← الإعدادات ← التطبيقات ومواقع الويب.</li>
          <li>اختر «{l.appEn}» ثم «إزالة»، وفعّل خيار حذف النشاط/البيانات.</li>
          <li>تصلنا رسالة من فيسبوك فنحذف بياناتك تلقائياً، وتحصل على رقم طلب تتابع حالته في هذه الصفحة.</li>
        </ul>
        <h2>3. بالتواصل معنا</h2>
        <p>أرسل طلب الحذف من البريد أو الرقم المرتبط بحسابك، ونحذف البيانات خلال 7 أيام. وكذلك إن كنت زبوناً علّقت أو راسلت صفحة تستخدم خدمتنا.</p>
        <Contact />
      </>}
      en={<>
        <p>You can delete your {l.appEn} account and all associated data (connected accounts, access tokens, replies, comment and message logs, uploaded images) in any of these ways:</p>
        <h2>1. From the dashboard</h2>
        <p>Log in, open <Link href="/dashboard/accounts">Connected accounts</Link> and choose &quot;Delete my account permanently&quot;. Deletion is immediate.</p>
        <h2>2. From Facebook settings</h2>
        <ul>
          <li>Go to Facebook → Settings &amp; privacy → Settings → Apps and Websites.</li>
          <li>Select &quot;{l.appEn}&quot;, click &quot;Remove&quot; and choose to delete your activity/data.</li>
          <li>Facebook notifies us and we delete your data automatically. You receive a confirmation code you can check on this page.</li>
        </ul>
        <h2>3. Contact us</h2>
        <p>Send a deletion request from the email or phone linked to your account and we will delete the data within 7 days. This also applies to customers who commented on or messaged a business that uses the Service.</p>
        <Contact en />
      </>}
    />
  );
}
