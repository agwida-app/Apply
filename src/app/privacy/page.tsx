import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage } from "@/components/LegalPage";
import { legal } from "@/lib/legal";

export const metadata: Metadata = { title: "سياسة الخصوصية — Privacy Policy" };

export default function Privacy() {
  const l = legal();
  return (
    <LegalPage
      titleAr="سياسة الخصوصية"
      titleEn="Privacy Policy"
      ar={<>
        <p>«{l.app}» خدمة تديرها {l.company}، ترد تلقائياً على تعليقات ورسائل زبائن أصحاب الأعمال في فيسبوك وماسنجر وإنستغرام وواتساب وتيك توك. توضح هذه السياسة البيانات التي نجمعها، ولماذا، وكيف نحميها، وكيف تحذفها.</p>

        <h2>1. البيانات التي نجمعها</h2>
        <ul>
          <li><b>بيانات حسابك (صاحب العمل):</b> الاسم والبريد الإلكتروني وصورة الملف الشخصي ومعرّف فيسبوك عند تسجيل الدخول بفيسبوك، ورقم الهاتف إن أضفته.</li>
          <li><b>الحسابات التي تربطها:</b> اسم ومعرّف صفحات فيسبوك وحسابات إنستغرام التجارية وتيك توك وأرقام واتساب للأعمال، وتوكنات الوصول التي تمنحها Meta وتيك توك.</li>
          <li><b>محتوى التفاعل:</b> نص التعليقات والرسائل التي يرسلها زبائنك إلى حساباتك المربوطة، واسم المرسل ومعرّفه (أو رقم هاتفه في واتساب)، والردود التي نرسلها نيابة عنك.</li>
          <li><b>إعداداتك:</b> الردود والكلمات المفتاحية والرسائل التفاعلية والصور التي ترفعها، و«معلومات المتجر» التي تكتبها للرد الذكي.</li>
          <li><b>الدفع:</b> الباقة والمبلغ ورقم العملية. لا نخزّن أرقام البطاقات؛ يعالجها مزوّد الدفع مباشرة.</li>
        </ul>

        <h2>2. كيف نستخدم البيانات</h2>
        <ul>
          <li>لتشغيل الخدمة فقط: استقبال التعليقات والرسائل الجديدة، وإرسال الرد العلني والرسالة الخاصة التي حددتها أنت.</li>
          <li>لعرض سجل النشاط والإحصائيات في لوحتك، ولإدارة اشتراكك والدعم الفني.</li>
          <li>لا نبيع البيانات، ولا نستخدمها للإعلانات، ولا نرسل رسائل لزبائنك إلا رداً على تعليق أو رسالة منهم وبالإعدادات التي وضعتها.</li>
        </ul>

        <h2>3. الرد الذكي (الذكاء الاصطناعي)</h2>
        <p>إذا فعّلت الرد الذكي، يُرسل نص تعليق أو رسالة الزبون مع «معلومات المتجر» إلى Anthropic (مزوّد نموذج Claude) لكتابة الرد. لا تُستخدم هذه البيانات لتدريب النماذج وفق شروط Anthropic التجارية.</p>

        <h2>4. مع من نشارك البيانات</h2>
        <ul>
          <li><b>Meta</b> (فيسبوك، ماسنجر، إنستغرام، واتساب) و<b>تيك توك</b>: لإرسال الردود عبر واجهاتها الرسمية.</li>
          <li><b>Anthropic</b>: للرد الذكي فقط عند تفعيله.</li>
          <li><b>مزودو الدفع</b> (Plutu وStripe) لمعالجة المدفوعات، و<b>مزود الاستضافة وقاعدة البيانات</b> لتشغيل الخدمة.</li>
          <li>الجهات الرسمية إذا طلب القانون ذلك.</li>
        </ul>

        <h2>5. الحماية والاحتفاظ</h2>
        <ul>
          <li>توكنات الوصول مشفّرة (AES-256-GCM)، والاتصال مشفّر (HTTPS)، ونتحقق من توقيع كل إشعار يصلنا من المنصات.</li>
          <li>نحتفظ بسجل التعليقات والرسائل ما دام حسابك فعّالاً لعرضه لك، ونحذفه عند حذف حسابك.</li>
          <li>عند فصل صفحة أو رقم، نتوقف فوراً عن استقبال تعليقاته ورسائله ونحذف توكن الوصول الخاص به.</li>
        </ul>

        <h2>6. حقوقك وحذف البيانات</h2>
        <p>يمكنك فصل أي حساب من لوحة التحكم في أي وقت، أو حذف حسابك وكل بياناته نهائياً. الطريقة موضحة في <Link href="/data-deletion">صفحة حذف البيانات</Link>. ويمكنك أيضاً إزالة التطبيق من إعدادات فيسبوك (التطبيقات ومواقع الويب)، فنحذف بياناتك تلقائياً.</p>
        <p>الزبائن الذين يعلّقون أو يراسلون صفحة تستخدم الخدمة يمكنهم طلب حذف بياناتهم عبر التواصل معنا على البريد أدناه.</p>

        <h2>7. الأطفال</h2>
        <p>الخدمة موجهة لأصحاب الأعمال، وليست موجهة لمن هم دون 18 عاماً.</p>

        <h2>8. التعديلات</h2>
        <p>قد نحدّث هذه السياسة، ونبلغك بأي تغيير جوهري عبر لوحة التحكم أو البريد.</p>

        <h2>9. التواصل</h2>
        <Contact />
      </>}
      en={<>
        <p>{l.appEn} (&quot;the Service&quot;) is operated by {l.companyEn}. It automatically replies to comments and messages that customers send to businesses on Facebook, Messenger, Instagram, WhatsApp and TikTok. This policy explains what data we collect, why, how we protect it, and how you can delete it.</p>

        <h2>1. Data we collect</h2>
        <ul>
          <li><b>Your account (the business user):</b> name, email address, profile picture and Facebook user ID when you log in with Facebook, and a phone number if you add one.</li>
          <li><b>Connected accounts:</b> names and IDs of the Facebook Pages, Instagram professional accounts, TikTok accounts and WhatsApp Business phone numbers you connect, and the access tokens that Meta and TikTok grant to the Service.</li>
          <li><b>Interaction content:</b> the text of comments and messages that customers send to your connected accounts, the sender&apos;s name and ID (or phone number on WhatsApp), and the replies we send on your behalf.</li>
          <li><b>Your settings:</b> replies, keywords, interactive messages, uploaded images, and the business information you write for AI replies.</li>
          <li><b>Payments:</b> plan, amount and transaction reference. We do not store card numbers; payment providers process them directly.</li>
        </ul>

        <h2>2. How we use data</h2>
        <ul>
          <li>Only to provide the Service: receive new comments and messages on your connected accounts and send the public reply and private message that you configured.</li>
          <li>To show you activity logs and statistics, manage your subscription, and provide support.</li>
          <li>We do not sell data, do not use it for advertising, and only message your customers in response to a comment or message they sent, using your settings.</li>
        </ul>

        <h2>3. AI replies</h2>
        <p>If you enable AI replies, the customer&apos;s comment or message and your business information are sent to Anthropic (provider of the Claude model) to draft the reply. Under Anthropic&apos;s commercial terms this data is not used to train models.</p>

        <h2>4. Who we share data with</h2>
        <ul>
          <li><b>Meta</b> (Facebook, Messenger, Instagram, WhatsApp) and <b>TikTok</b>, to send replies through their official APIs.</li>
          <li><b>Anthropic</b>, for AI replies, only when enabled.</li>
          <li><b>Payment providers</b> (Plutu, Stripe) and our <b>hosting and database providers</b>, to run the Service.</li>
          <li>Authorities, when required by law.</li>
        </ul>

        <h2>5. Security and retention</h2>
        <ul>
          <li>Access tokens are encrypted at rest (AES-256-GCM), all traffic uses HTTPS, and every webhook signature is verified.</li>
          <li>We keep comment and message logs while your account is active so you can see them, and delete them when your account is deleted.</li>
          <li>When you disconnect a Page or number, we stop receiving its events immediately and delete its access token.</li>
        </ul>

        <h2>6. Your rights and data deletion</h2>
        <p>You can disconnect any account from the dashboard at any time, or permanently delete your account and all its data. See the <Link href="/data-deletion">data deletion page</Link>. You can also remove the app from your Facebook settings (Apps and Websites) and we will delete your data automatically.</p>
        <p>Customers who comment on or message a business using the Service can ask us to delete their data by contacting us below.</p>

        <h2>7. Children</h2>
        <p>The Service is intended for businesses and is not directed to anyone under 18.</p>

        <h2>8. Changes</h2>
        <p>We may update this policy and will notify you of material changes in the dashboard or by email.</p>

        <h2>9. Contact</h2>
        <Contact en />
      </>}
    />
  );
}
