/** قائمة المزايا التي يشغّلها المدير أو يوقفها لكل العملاء من /admin/features */
import type { IconName } from "@/components/Icon";

export const FEATURE_GROUPS = [
  { id: "replies", label: "الردود" },
  { id: "automation", label: "الأتمتة" },
  { id: "store", label: "المتجر" },
  { id: "growth", label: "النمو والدفع" },
] as const;
type GroupId = (typeof FEATURE_GROUPS)[number]["id"];
type Def = { id: string; group: GroupId; label: string; icon: IconName; desc: string; off: string };

export const FEATURES = [
  { id: "comments", group: "replies", label: "الرد على التعليقات", icon: "comments", desc: "الرد العلني والرسالة الخاصة على منشورات فيسبوك وإنستغرام وتيك توك.", off: "تتوقف كل الردود على التعليقات وتختفي صفحة المنشورات" },
  { id: "publish", group: "replies", label: "النشر والجدولة", icon: "calendar", desc: "كتابة منشور لفيسبوك وإنستغرام ونشره فوراً أو في موعد محدد مع رده التلقائي.", off: "لا نشر ولا جدولة، والمنشورات المجدولة تنتظر. ما يتأخر أكثر من 6 ساعات لا يُنشر ويُنبَّه صاحبه" },
  { id: "whatsapp", group: "replies", label: "واتساب", icon: "whatsapp", desc: "ربط أرقام واتساب والرد التلقائي على رسائلها.", off: "لا رد على رسائل واتساب ولا ربط لأرقام جديدة" },
  { id: "tiktok", group: "replies", label: "تيك توك", icon: "tiktok", desc: "ربط حسابات تيك توك والرد على تعليقات الفيديوهات.", off: "لا رد على تعليقات تيك توك ولا ربط لحسابات جديدة" },
  { id: "ai", group: "replies", label: "الرد الذكي", icon: "bot", desc: "ردود يكتبها الذكاء الاصطناعي حسب سؤال الزبون.", off: "تُستخدم الردود الثابتة التي كتبها العميل، ولا يُستهلك رصيد الذكاء الاصطناعي" },
  { id: "messages", group: "replies", label: "الرسائل التفاعلية", icon: "bag", desc: "رسائل فيها صور ومنتجات وأزرار.", off: "تُرسل الرسالة النصية بدلها إن كتبها العميل" },
  { id: "protection", group: "replies", label: "حماية التعليقات", icon: "shield", desc: "إخفاء السب والأرقام والروابط تلقائياً.", off: "لا يُخفى أي تعليق" },
  { id: "orders", group: "automation", label: "صيد الطلبات", icon: "cart", desc: "تسجيل طلبات الزبائن من الرسائل، وصفحة الطلبات.", off: "لا تُسجَّل طلبات جديدة وتختفي صفحة الطلبات. الطلبات السابقة محفوظة" },
  { id: "away", group: "automation", label: "رسالة خارج أوقات العمل", icon: "moon", desc: "رد تلقائي عندما يكون المتجر مغلقاً.", off: "لا تُرسل رسائل الغياب" },
  { id: "followUp", group: "automation", label: "متابعة من لم يكمل الشراء", icon: "repeat", desc: "رسالة تذكير لمن سأل عن السعر ولم يطلب.", off: "تُلغى المتابعات عند حلول موعدها ولا تُجدول متابعات جديدة" },
  { id: "handoff", group: "automation", label: "التحويل لموظف", icon: "handoff", desc: "إيقاف الرد الآلي وتنبيه صاحب المتجر عند طلب شخص أو شكوى.", off: "يستمر الرد الآلي مع كل الزبائن" },
  { id: "dailySummary", group: "automation", label: "الملخص اليومي", icon: "chart", desc: "ملخص مسائي لكل صاحب متجر.", off: "لا يُرسل الملخص للعملاء. ملخصك أنت لا يتأثر" },
  { id: "push", group: "automation", label: "إشعارات الهاتف", icon: "mobile", desc: "إشعارات تظهر على شاشة هاتف العميل.", off: "لا إشعارات على الهاتف. التنبيهات داخل اللوحة تستمر" },
  { id: "products", group: "store", label: "المنتجات والتوصيل", icon: "package", desc: "قائمة المنتجات وأسعار التوصيل التي يقرؤها الرد الذكي.", off: "تختفي الصفحة ولا يقرأ الرد الذكي القائمة" },
  { id: "boost", group: "store", label: "تمويل المنشورات", icon: "megaphone", desc: "طلب إعلان ممول ودفع ثمنه.", off: "لا طلبات ولا مدفوعات تمويل جديدة. الطلبات المدفوعة تبقى عندك للتنفيذ" },
  { id: "postWriter", group: "store", label: "كاتب المنشورات", icon: "write", desc: "كتابة منشور بيع من اسم المنتج وسعره.", off: "تختفي الصفحة" },
  { id: "templates", group: "store", label: "القوالب الجاهزة", icon: "template", desc: "ردود ومعلومات جاهزة حسب نوع النشاط.", off: "تختفي الصفحة. ما طبّقه العملاء سابقاً يبقى" },
  { id: "wallet", group: "growth", label: "المحفظة", icon: "wallet", desc: "شحن رصيد والدفع منه.", off: "لا شحن جديد. من لديه رصيد يراه ويستطيع صرفه" },
  { id: "referral", group: "growth", label: "ادعُ صديقاً", icon: "gift", desc: "رابط دعوة ومكافأة في المحفظة.", off: "لا تُحسب دعوات ولا مكافآت جديدة" },
  { id: "coupons", group: "growth", label: "كوبونات الخصم", icon: "tag", desc: "أكواد الخصم في صفحة الدفع.", off: "لا يُقبل أي كوبون" },
  { id: "affiliates", group: "growth", label: "المسوّقون بالعمولة", icon: "partners", desc: "روابط وأكواد المسوّقين وعمولاتهم.", off: "لا أكواد ولا عمولات جديدة. الأرباح السابقة تبقى قابلة للسحب" },
] as const satisfies readonly Def[];

export type FeatureId = (typeof FEATURES)[number]["id"];
export type FeatureFlags = Record<FeatureId, boolean>;

export const ALL_ON = Object.fromEntries(FEATURES.map((f) => [f.id, true])) as FeatureFlags;
export const featureById = (id?: string | null) => FEATURES.find((f) => f.id === id);
export const FEATURE_OFF_MSG = "هذه الميزة غير متاحة حالياً.";
