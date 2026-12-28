import { Icon } from "@/components/Icon";
import { Badge, PageHeader, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { ALERT_KINDS, AlertKind, alertSender, alertsOn, getAdminConfig } from "@/lib/admin-alert";
import { saveAdminAlerts, testAdminAlert } from "../../actions";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; tone: "green" | "red" | "gray" }> = { sent: { label: "وصل", tone: "green" }, failed: { label: "فشل", tone: "red" }, skipped: { label: "مؤجل", tone: "gray" } };

export default async function AdminAlerts({ searchParams }: { searchParams: Promise<{ saved?: string; test?: string }> }) {
  const { saved, test } = await searchParams;
  const cfg = await getAdminConfig();
  const [numbers, log, sender] = await Promise.all([
    db.whatsAppNumber.findMany({ where: { active: true }, include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" } }),
    db.adminAlert.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
    alertSender(cfg),
  ]);
  const on = alertsOn(cfg);
  const lastFail = log.find((l) => l.status === "failed");
  const hours = Array.from({ length: 24 }, (_, h) => h);

  return (
    <div>
      <PageHeader icon="bell" title="تنبيهات واتساب" desc="تصلك على هاتفك عند كل حدث مهم في One Click" />
      {saved && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><Icon name="check" /> تم الحفظ</div>}
      {test === "ok" && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"><Icon name="check" /> أُرسلت رسالة تجريبية، تفقد واتساب على هاتفك.</div>}
      {test === "fail" && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200"><Icon name="x" /> تعذر الإرسال: {lastFail?.error ?? "راجع الإعدادات"}</div>}

      <div className="grid gap-4 lg:grid-cols-3">
        <form action={saveAdminAlerts} className="card min-w-0 space-y-5 lg:col-span-2">
          <div>
            <label className="mb-1 block font-bold">رقمك الذي تصله التنبيهات</label>
            <input name="alertPhone" defaultValue={cfg.alertPhone ?? ""} className="input" dir="ltr" placeholder="0912345678 أو 218912345678" />
          </div>

          <div>
            <label className="mb-1 block font-bold">الرقم الذي يُرسل التنبيهات</label>
            <select name="senderNumberId" defaultValue={cfg.senderNumberId ?? ""} className="input">
              <option value="">{process.env.ADMIN_WA_PHONE_ID ? "من إعدادات Vercel (ADMIN_WA_*)" : "— اختر رقماً مربوطاً —"}</option>
              {numbers.map((n) => <option key={n.id} value={n.id}>{n.verifiedName ?? n.displayPhone} · {n.displayPhone} (حساب: {n.user.name})</option>)}
            </select>
            <p className="faint mt-1 text-xs">
              {numbers.length === 0
                ? "لا يوجد رقم واتساب مربوط بعد. أنشئ حساباً عادياً للشركة في التطبيق، واربط رقم واتساب «كليك وان» من صفحة واتساب، ثم اختره هنا."
                : "اختر رقم واتساب الشركة. يجب أن يكون مختلفاً عن رقمك الشخصي الذي تصله التنبيهات."}
            </p>
          </div>

          <div>
            <div className="mb-2 font-bold">ماذا يصلك؟</div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(ALERT_KINDS) as AlertKind[]).map((k) => (
                <label key={k} className="flex cursor-pointer items-start gap-3 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
                  <input type="checkbox" name={`a_${k}`} defaultChecked={on[k]} className="mt-1 h-4 w-4 accent-brand-600" />
                  <span><b className="text-sm">{ALERT_KINDS[k].label}</b><span className="faint block text-xs">{ALERT_KINDS[k].desc}</span></span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1 font-bold"><Icon name="moon" /> ساعات الهدوء (اختياري)</div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              من
              <select name="quietFrom" defaultValue={cfg.quietFrom ?? ""} className="input !w-24"><option value="">—</option>{hours.map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
              إلى
              <select name="quietTo" defaultValue={cfg.quietTo ?? ""} className="input !w-24"><option value="">—</option>{hours.map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
              <span className="faint text-xs">بتوقيت ليبيا. يصلك فيها العاجل فقط (تحويلات، تمويل، مشاكل).</span>
            </div>
          </div>

          <details className="rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
            <summary className="cursor-pointer font-bold">قالب واتساب (لضمان وصول التنبيهات دائماً)</summary>
            <div className="mt-3 space-y-3 text-sm">
              <p className="muted">واتساب يسمح بالرسائل العادية فقط خلال 24 ساعة من آخر رسالة أرسلتها أنت لرقم الشركة. لتصلك التنبيهات في أي وقت، أنشئ قالباً في Meta Business Suite ← واتساب ← قوالب الرسائل:</p>
              <ul className="muted list-disc space-y-1 ps-5">
                <li>الاسم: <code dir="ltr">oneclick_alert</code> · الفئة: <b>Utility</b> · اللغة: العربية</li>
                <li>النص: <code>تنبيه One Click: {"{{1}}"}</code></li>
              </ul>
              <p className="muted">بعد اعتماده (عادة دقائق) اكتب اسمه هنا. اتركه فارغاً لإرسال رسائل عادية.</p>
              <div className="flex gap-2">
                <input name="templateName" defaultValue={cfg.templateName ?? ""} className="input" dir="ltr" placeholder="oneclick_alert" />
                <input name="templateLang" defaultValue={cfg.templateLang} className="input w-24" dir="ltr" />
              </div>
            </div>
          </details>

          <button className="btn-primary w-full sm:w-auto">حفظ</button>
        </form>

        <div className="min-w-0 space-y-4">
          <div className="card space-y-2 text-sm">
            <div className="font-bold">الحالة</div>
            <div>{cfg.alertPhone ? <Icon name="dotGreen" /> : <Icon name="dotRed" />} رقمك: <b dir="ltr">{cfg.alertPhone ?? "غير محدد"}</b></div>
            <div>{sender ? <Icon name="dotGreen" /> : <Icon name="dotRed" />} المُرسل: <b>{sender?.label ?? "غير محدد"}</b></div>
            <div>{cfg.templateName ? <Icon name="dotGreen" /> : <Icon name="dotAmber" />} القالب: <b dir="ltr">{cfg.templateName ?? "بدون (نافذة 24 ساعة)"}</b></div>
            <form action={testAdminAlert}><button className="btn-ghost mt-2 w-full" disabled={!cfg.alertPhone || !sender}><Icon name="send" /> أرسل رسالة تجريبية</button></form>
          </div>
          <div className="card">
            <div className="mb-2 font-bold">آخر التنبيهات</div>
            {log.length === 0 ? <p className="muted text-sm">لم يُرسل شيء بعد.</p> : (
              <ul className="space-y-3">
                {log.map((l) => (
                  <li key={l.id} className="text-sm">
                    <div className="flex items-center gap-2"><Badge tone={STATUS[l.status]?.tone}>{STATUS[l.status]?.label ?? l.status}</Badge><span className="faint text-xs">{fmtDate(l.createdAt)}</span></div>
                    <div className="muted mt-1 line-clamp-2 whitespace-pre-line">{l.text}</div>
                    {l.error && <div className="mt-0.5 text-xs text-red-600">{l.error}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
