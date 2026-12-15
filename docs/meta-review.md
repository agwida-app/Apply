# دليل توثيق Meta ومراجعة الصلاحيات (فيسبوك، ماسنجر، إنستغرام، واتساب)

الترتيب مهم: كل مرحلة تعتمد على التي قبلها.

| # | المرحلة | من ينفذها | المتطلب |
|---|---|---|---|
| 1 | شراء النطاق ونشر الموقع | نحن | لازم قبل كل شيء: Meta تزور روابط الخصوصية وتختبر التطبيق |
| 2 | حساب أعمال (Business Portfolio) + **توثيق النشاط** | أنت | السجل التجاري لـ «كليك وان» |
| 3 | إنشاء تطبيق Meta وإعداده | أنت (بمساعدتي) | النطاق + الصفحات القانونية |
| 4 | Tech Provider لواتساب | أنت | التوثيق مكتمل |
| 5 | تسجيل فيديوهات المراجعة وتقديمها | أنت (بالنصوص الجاهزة أدناه) | التطبيق منشور ويعمل |

> المدد التقريبية: توثيق النشاط من يومين إلى أسبوعين. مراجعة الصلاحيات حوالي 5 أيام عمل لكل تقديم. الرفض شائع في المرة الأولى، وغالباً بسبب الفيديو.

---

## 1) النطاق والنشر (قبل التقديم)

- النطاق: `oneclick.com.ly` (مسجّل عبر Libyan Spider، ومربوط بـ Vercel).
- أنشئ بريداً على نفس النطاق (مثل `support@oneclick.com.ly`). Meta تثق أكثر في بريد يطابق الموقع، ويمكن أن ترسل رمز التوثيق عليه.
- انشر التطبيق على `https://oneclick.com.ly` واضبط في الإعدادات:
  `DEMO_MODE="false"`، `APP_URL`، `CONTACT_EMAIL`، `BUSINESS_ADDRESS`، `BUSINESS_ADDRESS_EN`، `SUPPORT_WHATSAPP`.
- تأكد أن هذه الروابط تفتح بدون تسجيل دخول:
  - `https://oneclick.com.ly/privacy`
  - `https://oneclick.com.ly/terms`
  - `https://oneclick.com.ly/data-deletion`

## 2) حساب الأعمال وتوثيق النشاط (Business Verification)

1. من [business.facebook.com](https://business.facebook.com) أنشئ **Business Portfolio** باسم **كليك وان**، مكتوباً **حرفياً كما في السجل التجاري**. أي اختلاف ولو بحرف يسبب الرفض.
2. الإعدادات ← معلومات النشاط (Business info): الاسم القانوني، العنوان، رقم الهاتف، والموقع `https://oneclick.com.ly`.
3. **تحقق النطاق (Domain verification)**: من Brand safety ← Domains، أضف النطاق وتحقق منه بسجل DNS من نوع TXT (أضيفه لك عند ربط النطاق)، أو بوسم meta في الصفحة الرئيسية.
4. Security Center ← **Start verification**، ثم ارفع مستنداً واحداً يظهر فيه الاسم القانوني والعنوان:
   - مستخرج السجل التجاري، أو
   - الترخيص التجاري/شهادة مزاولة النشاط، أو
   - شهادة التسجيل الضريبي.
   ومستنداً يثبت العنوان أو الهاتف إن طُلب، مثل فاتورة خدمات باسم الشركة أو كشف حساب مصرفي.
5. اختر طريقة استلام رمز التأكيد. البريد على نفس النطاق هو الأسرع.

> نصائح: المستند بالعربية مقبول عادةً. إن رُفض، أرفق ترجمة رسمية. يجب أن يظهر الاسم والعنوان كاملين وواضحين، والمستند ساري المفعول.

## 3) إنشاء تطبيق Meta وإعداده

1. [developers.facebook.com/apps](https://developers.facebook.com/apps) ← Create app ← النوع **Business** ← اربطه بـ Business Portfolio «كليك وان».
2. **App settings ← Basic**:
   | الحقل | القيمة |
   |---|---|
   | Display name | `One Click`. لا تستخدم كلمات Facebook أو Meta أو WhatsApp أو Instagram في الاسم |
   | App icon | 1024×1024 PNG |
   | Privacy Policy URL | `https://oneclick.com.ly/privacy` |
   | Terms of Service URL | `https://oneclick.com.ly/terms` |
   | User data deletion | اختر **Data deletion callback URL**: `https://oneclick.com.ly/api/meta/data-deletion` |
   | Category | Business and pages |
   | App domains | `oneclick.com.ly` |
   | Contact email | بريد النطاق |
   ثم ضع `META_APP_ID` و `META_APP_SECRET` في إعدادات الخادم.
3. أضف المنتجات التالية:
   - **Facebook Login for Business**
     - Valid OAuth Redirect URIs: `https://oneclick.com.ly/api/auth/facebook/callback`
     - Deauthorize callback URL: `https://oneclick.com.ly/api/meta/deauthorize`
     - **Configurations ← Create**: إعداد ثانٍ لواتساب من نوع *WhatsApp Embedded Signup*، بالصلاحيتين `whatsapp_business_management` و `whatsapp_business_messaging`. ضع الـ Configuration ID في `META_WA_CONFIG_ID`.
   - **Webhooks**: الرابط `https://oneclick.com.ly/api/webhooks/meta`، و Verify token = قيمة `META_VERIFY_TOKEN`.
     - Page: `feed`, `messages`, `messaging_postbacks`
     - Instagram: `comments`, `messages`
     - WhatsApp Business Account: `messages`
   - **Messenger**، و **Instagram** (Instagram API with Facebook Login)، و **WhatsApp**.
4. **Allowed domains للـ JavaScript SDK** (Facebook Login ← Settings): أضف `https://oneclick.com.ly`. نافذة ربط واتساب تحتاجه.

## 4) واتساب: Tech Provider

لكي يربط **عملاؤك** أرقامهم بتطبيقك عبر نافذة Embedded Signup، يجب أن يكون تطبيقك **Tech Provider**:
- من لوحة التطبيق ← WhatsApp ← اتبع خطوات *Become a Tech Provider* (تتطلب توثيق النشاط في الخطوة 2).
- اطلب `whatsapp_business_management` و `whatsapp_business_messaging` بمستوى **Advanced access** في المراجعة (القسم 5).
- لتجربة الربط قبل الموافقة: أنشئ رقماً تجريبياً من WhatsApp ← API Setup، واستخدم حسابك أنت كمسؤول.

قيود يجب أن يعرفها العملاء (مكتوبة في الواجهة أيضاً):
- الرقم يجب **ألا يكون مستخدماً في تطبيق واتساب على الهاتف**. إن كان مستخدماً، يُحذف الحساب منه أولاً، أو يُستخدم ميزة الربط المشترك مع تطبيق واتساب للأعمال إن كانت متاحة في بلده.
- الرد الحر مسموح خلال **24 ساعة** من آخر رسالة للزبون. الرد التلقائي يعمل دائماً ضمنها لأنه يرد على رسالة واردة.
- رسائل الخدمة (الرد على الزبون) مجانية حالياً، والرسائل التي يبدأها النشاط (قوالب تسويقية) مدفوعة. الأسعار تتغير، فراجع صفحة WhatsApp pricing.

## 5) مراجعة الصلاحيات (App Review)

من App Review ← Permissions and features، اطلب **Advanced access** لكل صلاحية في الجدول. كل صلاحية تحتاج:
1. **وصف الاستخدام** بالإنجليزية (النصوص الجاهزة بالأسفل)،
2. **فيديو شاشة** (screencast) يُظهر تسجيل الدخول ومنح الصلاحية ثم استخدامها فعلياً داخل التطبيق،
3. **تعليمات اختبار** للمراجع.

### إعدادات عامة قبل التسجيل
- اجعل لغة واجهة فيسبوك **English** أثناء التسجيل، فالمراجعون يطلبون ذلك. واجهة تطبيقنا عربية، فأضف ترجمة على الفيديو أو اشرح بالنص.
- استخدم صفحة فيسبوك تجريبية، وحساب إنستغرام تجاري مربوطاً بها، ورقم واتساب تجريبياً.
- الفيديو بدقة 1080p، مدته 1 إلى 3 دقائق لكل صلاحية، بدون موسيقى، ويُظهر المؤشر بوضوح. يمكن تسجيل فيديو واحد شامل واستخدامه لعدة صلاحيات.
- يجب أن يظهر في الفيديو: (أ) زر Continue with Facebook، (ب) نافذة الصلاحيات من Meta، (ج) نتيجة الصلاحية: تعليق يصل فيرد التطبيق تلقائياً.

### نص «تعليمات الاختبار» (Testing instructions)
```
One Click auto-replies to comments and messages on a business's Facebook Page, Instagram account and WhatsApp Business number.

How to test:
1. Open https://oneclick.com.ly/login and click "Continue with Facebook" (المتابعة باستخدام فيسبوك). Grant all permissions and select your test Page.
   New accounts get a free trial automatically, so no payment is needed.
2. Go to "Connected accounts" (الحسابات المربوطة) and click "Connect" (ربط) next to your Page / Instagram account.
3. Go to "Posts & replies" (المنشورات والردود) → "+ Add post", choose a post, write a public reply and a private message, and save.
4. From another Facebook account, comment on that post. Within seconds the Page replies to the comment and sends the commenter a private message in Messenger.
5. Instagram: repeat steps 3-4 with a post from the connected Instagram account; the reply arrives under the comment and in Instagram Direct.
6. WhatsApp: go to "WhatsApp" (واتساب) → "Connect WhatsApp number" (ربط رقم واتساب), complete Embedded Signup, add a reply for keyword "price", then send "price" to the number from any WhatsApp account. The auto-reply arrives within seconds.

The interface is in Arabic; English labels are given in brackets above.
```

### الصلاحيات ووصف الاستخدام (انسخ النص كما هو)

**`pages_show_list`**
```
After the business owner logs in with Facebook, we list the Pages they manage so they can choose which Page to connect to One Click for automatic comment replies. We only display the Page name and picture in our dashboard ("Connected accounts" screen).
```
الفيديو: تسجيل الدخول ← صفحة «الحسابات المربوطة» تعرض الصفحات ← الضغط على «ربط».

**`pages_manage_metadata`**
```
When the business owner connects a Page, we subscribe our app to that Page's webhooks (feed, messages, messaging_postbacks) so we are notified of new comments and messages in real time. When they disconnect the Page, we unsubscribe. Without this permission we cannot receive comments to reply to.
```
الفيديو: الضغط على «ربط» ← نجاح الربط ← تعليق جديد يصل ويظهر في «سجل النشاط».

**`pages_read_engagement`**
```
We read the Page's recent posts (text, picture, link) so the business owner can pick the post they want auto-replies for, and we read the details of new comments (text, author name) delivered by the webhook to decide which reply to send.
```
الفيديو: «+ إضافة منشور» ← قائمة المنشورات تظهر ← اختيار منشور.

**`pages_read_user_content`**
```
We read the content of comments that users leave on the Page's posts (comment text and commenter name) to match the business owner's keywords (e.g. "price") and to personalize the reply with the commenter's first name. Comments are shown to the Page owner in the activity log.
```
الفيديو: تعليق «price» من حساب آخر ← يظهر في سجل النشاط مع الرد.

**`pages_manage_engagement`**
```
We post the public reply that the business owner configured under each new comment on the selected post (for example "Thanks Sara, we sent you the details in a private message"). This is the core feature of the app.
```
الفيديو: تعليق من حساب آخر ← يظهر رد الصفحة تحت التعليق خلال ثوانٍ (اعرض المنشور في فيسبوك).

**`pages_messaging`**
```
We send the commenter one private reply in Messenger (via the Private Replies API) with the details the business owner configured, such as price and how to order. We also reply when a customer taps a button in that message or sends a keyword configured by the business. We only message users who first commented on or messaged the Page, and we respect the one-private-reply-per-comment and 24-hour messaging window rules.
```
الفيديو: التعليق ← وصول رسالة خاصة في ماسنجر للمعلّق ← ضغط زر في الرسالة ← وصول الرد التالي.

**`instagram_basic`**
```
We read the basic profile (username, profile picture) of the Instagram professional account linked to the business owner's Page, and its media list, so the owner can connect the account and choose which post should get automatic comment replies.
```

**`instagram_manage_comments`**
```
We receive new comments on the connected Instagram account's posts through webhooks and post the public reply the business owner configured under each comment. We ignore the account's own comments to avoid loops.
```
الفيديو: تعليق على منشور إنستغرام ← رد الحساب يظهر تحته.

**`instagram_manage_messages`**
```
We send one private reply in Instagram Direct to users who commented on the business's post, containing the details the business configured, and we answer button taps and keyword messages in Direct. Messages are only sent in response to a user's comment or message.
```
الفيديو: التعليق ← وصول رسالة في Direct.

**`business_management`**
```
Required to list and access Pages and Instagram accounts that the business owner manages through their Business Portfolio, so they can connect those assets to One Click.
```

**`whatsapp_business_management`**
```
Businesses connect their WhatsApp Business number to One Click through Embedded Signup. We use this permission to read the connected WhatsApp Business Account and phone number (display number, verified name) and to subscribe our app to the account's message webhooks so we can auto-reply. When the business disconnects the number we unsubscribe.
```
الفيديو: صفحة «واتساب» ← «ربط رقم واتساب» ← نافذة Meta كاملة ← الرقم يظهر في اللوحة.

**`whatsapp_business_messaging`**
```
When a customer sends a message to the business's WhatsApp number, we reply automatically within the 24-hour customer service window with the reply the business configured for that keyword (text, image, or up to 3 reply buttons), or a welcome reply, or an AI-drafted answer based on the business's own information. We never start conversations or send marketing messages.
```
الفيديو: إنشاء رد للكلمة «price» ← إرسال «price» من هاتف آخر ← وصول الرد ← ضغط زر ← وصول الرد المرتبط.

**`email`** و **`public_profile`**
```
We use the business owner's name, email and profile picture to create their One Click account, show who is logged in, and contact them about their subscription and support requests.
```

### أسباب الرفض الشائعة وكيف نتجنبها
- **الفيديو لا يُظهر تسجيل الدخول ومنح الصلاحية**: ابدأ كل فيديو من صفحة الدخول.
- **الفيديو لا يُظهر النتيجة داخل فيسبوك أو إنستغرام نفسه**: اعرض الرد تحت التعليق في المنصة، وليس في لوحتنا فقط.
- **طلب صلاحية لا يظهر استخدامها**: لا تطلب أي صلاحية غير موجودة في القائمة أعلاه.
- **المراجع لم يستطع الدخول**: تأكد أن `DEMO_MODE=false`، وأن التجربة المجانية مفعّلة (`TRIAL_DAYS`)، وأن التطبيق في وضع **Live**.
- **رابط الخصوصية لا يعمل أو لا يذكر حذف البيانات**: الصفحات الثلاث جاهزة وتفتح بدون تسجيل دخول.

---

## ما تم تجهيزه في الكود
- [x] صفحة الخصوصية `/privacy` وصفحة الشروط `/terms` وصفحة حذف البيانات `/data-deletion` (عربي + إنجليزي) باسم «كليك وان».
- [x] Data Deletion Callback (`/api/meta/data-deletion`) يتحقق من توقيع Meta ويحذف كل بيانات المستخدم ويعيد رقم تأكيد.
- [x] Deauthorize Callback (`/api/meta/deauthorize`).
- [x] زر «حذف حسابي نهائياً» في صفحة الحسابات المربوطة.
- [x] الرد التلقائي في واتساب: ربط الرقم عبر Embedded Signup، وردود بالكلمات المفتاحية، ورد افتراضي مع مدة تهدئة، وأزرار تفتح ردوداً أخرى، وصور، ورد ذكي، وسجل الرسائل.
- [x] الرسائل والتعليقات في فيسبوك وماسنجر وإنستغرام: كانت جاهزة من قبل.

## ما يحتاجه منك
- [ ] السجل التجاري لـ «كليك وان»، مع العنوان ورقم الهاتف كما في المستند.
- [x] شراء النطاق `oneclick.com.ly` وربطه ونشر التطبيق عليه.
- [ ] أيقونة التطبيق 1024×1024.
- [ ] صفحة فيسبوك تجريبية، وحساب إنستغرام تجاري مربوط بها، ورقم هاتف غير مستخدم في واتساب لتسجيل الفيديوهات.
