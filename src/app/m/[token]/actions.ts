"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { affiliateBalance } from "@/lib/promo";
import { getSettings } from "@/lib/settings";
import { adminAlert } from "@/lib/admin-alert";

export async function requestPayout(f: FormData) {
  const token = String(f.get("token") ?? "");
  const a = await db.affiliate.findUnique({ where: { token } });
  if (!a?.active) redirect("/");
  const back = (q: string) => redirect(`/m/${token}?${q}`);
  if (await db.payout.findFirst({ where: { affiliateId: a.id, status: "requested" } })) back("error=" + encodeURIComponent("لديك طلب سحب قيد المعالجة"));
  const balance = await affiliateBalance(a.id);
  const { minPayout } = (await getSettings()).affiliate;
  if (balance < minPayout || balance <= 0) back("error=" + encodeURIComponent(`الحد الأدنى للسحب ${minPayout} د.ل`));
  const method = String(f.get("method") ?? "").slice(0, 40) || "سداد";
  const details = String(f.get("details") ?? "").trim().slice(0, 200);
  if (!details) back("error=" + encodeURIComponent("أدخل رقم الهاتف أو الحساب"));
  await db.payout.create({ data: { affiliateId: a.id, amount: balance, method, details } });
  await adminAlert("manual", `🤝 طلب سحب أرباح\n${a.name} يطلب ${balance} د.ل عبر ${method}: ${details}`, { href: "/admin/affiliates" });
  back("requested=1");
}
