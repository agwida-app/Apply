import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/LegalPage";
import { legal } from "@/lib/legal";

export const metadata: Metadata = { title: "شروط الاستخدام — Terms of Service" };

export default function Terms() {
  const l = legal();
  return (
    <LegalPage
      titleAr="شروط الاستخدام"
      titleEn="Terms of Service"
      ar={<>
        <p>باستخدامك «{l.app}» (الخدمة التي تديرها {l.company}) فأنت توافق على هذه الشروط.</p>
        <h2>1. الخدمة</h2>
        <p>ترد الخدمة تلقائياً على التعليقات والرسائل التي تصل لحساباتك المربوطة، بالردود التي تحددها أنت أو التي يكتبها الذكاء الاصطناعي بناءً على معلوماتك.</p>
        <h2>2. التزاماتك</h2>
        <ul>
          <li>أن تكون مسؤولاً عن الصفحات والحسابات والأرقام التي تربطها، أو مخوّلاً بإدارتها.</li>
          <li>الالتزام بسياسات Meta (بما فيها سياسة واتساب للأعمال وسياسة التجارة) وسياسات تيك توك.</li>
          <li>عدم استخدام الخدمة للرسائل المزعجة (سبام)، أو المحتوى المضلل أو المخالف للقانون، أو بيع منتجات ممنوعة.</li>
          <li>صحة المعلومات التي تكتبها (الأسعار والعروض)، فالردود تُرسل باسمك.</li>
        </ul>
        <h2>3. حدود المنصات</h2>
        <p>تعمل الخدمة عبر واجهات Meta وتيك توك الرسمية وتخضع لحدودها، مثل: رسالة خاصة واحدة لكل تعليق خلال 7 أيام، والرد في واتساب خلال 24 ساعة من آخر رسالة للزبون. لسنا مسؤولين عن توقف أو تغيير هذه الواجهات.</p>
        <h2>4. الاشتراك والدفع</h2>
        <p>الاشتراك مدفوع مسبقاً حسب الباقة والمدة المختارة، ويُفعّل بعد تأكيد الدفع. لكل باقة حد شهري من الردود والحسابات. لا تُسترد المبالغ عن المدة المستخدمة.</p>
        <h2>5. الإيقاف</h2>
        <p>يحق لنا إيقاف الحساب عند مخالفة هذه الشروط أو سياسات المنصات. ويمكنك إلغاء حسابك وحذف بياناتك في أي وقت (<Link href="/data-deletion">حذف البيانات</Link>).</p>
        <h2>6. إخلاء المسؤولية</h2>
        <p>تُقدّم الخدمة «كما هي». نبذل جهدنا لتعمل باستمرار، لكن لا نضمن عدم انقطاعها، ولا نتحمل الخسائر غير المباشرة الناتجة عن استخدامها.</p>
        <h2>7. التواصل</h2>
        <Contact />
      </>}
      en={<>
        <p>By using {l.appEn} (the &quot;Service&quot;, operated by {l.companyEn}) you agree to these terms.</p>
        <h2>1. The Service</h2>
        <p>The Service automatically replies to comments and messages received by your connected accounts, using replies you define or replies drafted by AI from your business information.</p>
        <h2>2. Your obligations</h2>
        <ul>
          <li>You must own, or be authorized to manage, every Page, account and phone number you connect.</li>
          <li>You must follow Meta&apos;s policies (including the WhatsApp Business Messaging Policy and Commerce Policy) and TikTok&apos;s policies.</li>
          <li>You may not use the Service for spam, misleading or unlawful content, or restricted goods.</li>
          <li>You are responsible for the accuracy of the information you provide (prices, offers), since replies are sent on your behalf.</li>
        </ul>
        <h2>3. Platform limits</h2>
        <p>The Service uses Meta&apos;s and TikTok&apos;s official APIs and is subject to their limits, such as one private reply per comment within 7 days and WhatsApp replies within 24 hours of the customer&apos;s last message. We are not responsible for changes to or outages of those APIs.</p>
        <h2>4. Subscription and payment</h2>
        <p>Plans are prepaid for the chosen period and activated after payment is confirmed. Each plan has monthly reply and account limits. Fees for periods already used are not refunded.</p>
        <h2>5. Suspension</h2>
        <p>We may suspend accounts that violate these terms or platform policies. You may close your account and delete your data at any time (<Link href="/data-deletion">data deletion</Link>).</p>
        <h2>6. Disclaimer</h2>
        <p>The Service is provided &quot;as is&quot;. We work to keep it running but do not guarantee uninterrupted operation and are not liable for indirect losses.</p>
        <h2>7. Contact</h2>
        <Contact en />
      </>}
    />
  );
}
