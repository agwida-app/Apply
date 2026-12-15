/** تمويل المنشورات: المدير يحدد الباقات وأسعارها، والعميل يطلب تمويل منشور من صفحاته ويدفع، ثم ينفّذ المدير الإعلان */

export const BOOST_PLATFORMS = ["facebook", "instagram"] as const;

export const BOOST_STATUS: Record<string, { label: string; tone: "green" | "amber" | "red" | "gray" | "blue"; desc: string }> = {
  awaiting_payment: { label: "بانتظار الدفع", tone: "amber", desc: "أكمل الدفع ليبدأ فريقنا تجهيز الإعلان." },
  paid: { label: "مدفوع · قيد التجهيز", tone: "blue", desc: "وصلنا الدفع، وفريقنا يجهّز الإعلان الآن." },
  running: { label: "الإعلان يعمل", tone: "green", desc: "منشورك مموّل ويصل الآن لجمهور جديد." },
  completed: { label: "انتهى", tone: "gray", desc: "انتهت مدة التمويل." },
  rejected: { label: "مرفوض", tone: "red", desc: "لم نتمكن من تمويل هذا المنشور. راجع ملاحظة الإدارة." },
  canceled: { label: "ملغى", tone: "gray", desc: "تم إلغاء الطلب." },
};

/** حالات تعني أن الطلب ما زال مفتوحاً (يمنع تكرار طلب نفس المنشور) */
export const OPEN_BOOST_STATUSES = ["awaiting_payment", "paid", "running"];

export const daysLabel = (d: number) => (d === 1 ? "يوم واحد" : d === 2 ? "يومان" : d <= 10 ? `${d} أيام` : `${d} يوماً`);
