/** بيانات الجهة المشغّلة للخدمة (تظهر في سياسة الخصوصية والشروط، ويجب أن تطابق توثيق Meta) */
export const legal = () => ({
  company: process.env.LEGAL_NAME || "كليك وان",
  companyEn: process.env.LEGAL_NAME_EN || "Click One",
  app: process.env.APP_NAME || "ون كليك",
  appEn: process.env.APP_NAME_EN || "One Click",
  email: process.env.CONTACT_EMAIL || "",
  address: process.env.BUSINESS_ADDRESS || "",
  addressEn: process.env.BUSINESS_ADDRESS_EN || process.env.BUSINESS_ADDRESS || "",
  whatsapp: process.env.SUPPORT_WHATSAPP || "",
  url: process.env.APP_URL || "",
  updated: "2026-12-15",
});
