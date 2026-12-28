import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { Alert, Badge, Empty, fmtDate, PageHeader, TextLink } from "@/components/ui";
import { WaConnect } from "@/components/WaConnect";
import { db } from "@/lib/db";
import { isDemoMode } from "@/lib/meta";
import { hasActiveSubscription, limitsFor } from "@/lib/plans";
import { requireUser } from "@/lib/session";
import { parseList } from "@/lib/text";
import { accountsCount } from "@/lib/usage";
import { parseButtons } from "@/lib/wa-engine";
import { waConfigured } from "@/lib/whatsapp";
import { connectDemoWhatsApp, deleteWaRule, removeWhatsApp, simulateWaMessage, toggleWaRule, toggleWhatsApp } from "../whatsapp-actions";

const WA_STATUS: Record<string, { label: string; tone: "green" | "red" | "gray" | "blue" }> = {
  done: { label: "تم الرد", tone: "green" }, failed: { label: "فشل", tone: "red" },
  skipped: { label: "– بدون رد", tone: "gray" }, processing: { label: "… جارٍ", tone: "blue" },
};
const WA_SKIP: Record<string, string> = {
  no_match: "لا توجد كلمة مفتاحية مطابقة ولا رد افتراضي",
  cooldown: "تم إرسال الرد الافتراضي لهذا الزبون مؤخراً",
  quota_exceeded: "تجاوز الحد الشهري", subscription_inactive: "الاشتراك غير نشط",
  account_suspended: "الحساب موقوف", ai_skipped: "الذكاء الاصطناعي اعتبرها سبام/إساءة", empty_reply: "الرد فارغ",
};

export default async function WhatsApp() {
  const user = await requireUser();  await requireFeature("whatsapp");
  const numbers = await db.whatsAppNumber.findMany({
    where: { userId: user.id }, orderBy: { createdAt: "asc" },
    include: { rules: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] } },
  });
  const logs = await db.waLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 20, include: { rule: { select: { name: true } } } });
  const active = hasActiveSubscription(user);
  const canAdd = active && (await accountsCount(user.id)) < limitsFor(user).pages;
  const demo = isDemoMode();

  return (
    <div>
      <PageHeader title="واتساب" desc="رد تلقائي على رسائل زبائنك في واتساب للأعمال: بالكلمات المفتاحية، أو بالأزرار، أو بالذكاء الاصطناعي" />
      {!active && <Alert>يجب تفعيل الاشتراك قبل ربط رقم واتساب. <TextLink href="/dashboard/billing">الاشتراك</TextLink></Alert>}

      {numbers.length === 0 && (
        <Empty title="لا يوجد رقم واتساب مربوط" desc="اربط رقم واتساب للأعمال (WhatsApp Business) ليبدأ الرد التلقائي على الرسائل. الرقم يجب ألا يكون مستخدماً في تطبيق واتساب على الهاتف، أو انقله لواتساب للأعمال أولاً." />
      )}

      {numbers.map((n) => {
        const others = n.rules;
        return (
          <section key={n.id} className="mb-8">
            <div className="card mb-3 flex flex-wrap items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[#25d366] text-xl text-white">✆</span>
              <div className="min-w-0 flex-1">
                <div className="font-bold" dir="ltr" style={{ textAlign: "right" }}>{n.displayPhone}</div>
                <div className="faint text-xs">{n.verifiedName ?? "—"} · {n.rules.length} رد</div>
              </div>
              {n.health === "error" ? <Badge tone="red"><Icon name="warning" /> يحتاج إعادة ربط</Badge> : n.active ? <Badge tone="green"><Icon name="dotGreen" /> يعمل</Badge> : <Badge>متوقف</Badge>}
              <form action={toggleWhatsApp}><input type="hidden" name="id" value={n.id} /><button className="btn-ghost py-2 text-xs">{n.active ? <><Icon name="pause" /> إيقاف</> : <><Icon name="play" /> تشغيل</>}</button></form>
              <form action={removeWhatsApp}><input type="hidden" name="id" value={n.id} /><button className="py-2 text-xs font-bold text-red-600 hover:underline">فصل الرقم</button></form>
            </div>
            {n.health === "error" && <Alert tone="red">{n.lastError}</Alert>}

            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-bold">الردود التلقائية</h2>
              <Link href={`/dashboard/whatsapp/rules/new?number=${n.id}`} className="btn-primary py-2 text-sm">+ رد جديد</Link>
            </div>
            {n.rules.length === 0 ? (
              <div className="card muted text-sm">لا توجد ردود بعد. ابدأ بـ<b>رد افتراضي</b> يرحّب بكل من يراسلك، ثم أضف ردوداً للكلمات مثل «السعر» و«التوصيل».</div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {n.rules.map((r) => {
                  const kw = parseList(r.keywords);
                  const btns = parseButtons(r.buttons);
                  return (
                    <div key={r.id} className={`card ${r.enabled ? "" : "opacity-60"}`}>
                      <div className="flex items-start gap-2">
                        <Link href={`/dashboard/whatsapp/rules/${r.id}`} className="min-w-0 flex-1 font-semibold hover:underline">{r.name}</Link>
                        {r.isDefault && <Badge tone="blue">افتراضي</Badge>}
                        {r.aiMode && <Badge tone="blue"><Icon name="bot" /></Badge>}
                      </div>
                      <div className="muted mt-1 line-clamp-2 text-sm">{r.replyText || "—"}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {kw.slice(0, 4).map((k) => <Badge key={k} tone="amber">{k}</Badge>)}
                        {btns.map((b) => <Badge key={b.ruleId}><Icon name="reply" /> {b.title}</Badge>)}
                      </div>
                      <div className="mt-3 flex items-center gap-3 text-xs">
                        <span className="faint flex-1">أُرسل {r.sendCount.toLocaleString("ar")} مرة</span>
                        <form action={toggleWaRule}><input type="hidden" name="id" value={r.id} /><button className="font-bold hover:underline">{r.enabled ? "إيقاف" : "تشغيل"}</button></form>
                        <form action={deleteWaRule}><input type="hidden" name="id" value={r.id} /><button className="font-bold text-red-600 hover:underline">حذف</button></form>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {n.phoneNumberId.startsWith("demo") && others.length > 0 && (
              <form action={simulateWaMessage} className="card mt-3 flex flex-wrap items-end gap-2" style={{ background: "var(--surface-2)" }}>
                <input type="hidden" name="numberId" value={n.id} />
                <div className="w-full text-sm font-bold"><Icon name="test" /> جرّب: أرسل رسالة كأنك زبون</div>
                <input name="name" className="input w-40" placeholder="اسم الزبون" defaultValue="أحمد" />
                <input name="text" className="input min-w-48 flex-1" placeholder="مثلاً: بكم السعر؟" required />
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="sameUser" defaultChecked /> نفس الزبون</label>
                <button className="btn-primary py-2">إرسال</button>
              </form>
            )}
          </section>
        );
      })}

      <h2 className="mb-3 mt-6 text-lg font-bold">{numbers.length ? "إضافة رقم آخر" : "ربط رقم"}</h2>
      <div className="card flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-[#25d366] text-white">✆</span>
        <div className="min-w-0 flex-1">
          <div className="font-bold">واتساب للأعمال</div>
          <div className="faint text-xs">ستفتح نافذة من Meta: سجّل الدخول، اختر حسابك التجاري أو أنشئه، ثم أضف رقمك وأكّده برمز SMS.</div>
        </div>
        {waConfigured()
          ? <WaConnect appId={process.env.META_APP_ID!} configId={process.env.META_WA_CONFIG_ID!} version={process.env.META_GRAPH_VERSION || "v21.0"} disabled={!canAdd} />
          : demo
            ? <form action={connectDemoWhatsApp}><button disabled={!canAdd} className="btn-primary py-2">ربط رقم تجريبي</button></form>
            : <span className="faint text-sm">ربط واتساب غير مُعدّ بعد على الخادم.</span>}
      </div>
      {active && !canAdd && <p className="faint mt-2 text-sm">وصلت للحد الأقصى من الحسابات في باقتك. <TextLink href="/dashboard/billing">رقِّ الباقة</TextLink></p>}

      {logs.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-lg font-bold">آخر الرسائل</h2>
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="faint text-xs"><tr className="border-b" style={{ borderColor: "var(--border)" }}>
                <th className="p-3 text-start">الزبون</th><th className="p-3 text-start">الرسالة</th><th className="p-3 text-start">الرد</th><th className="p-3 text-start">الحالة</th><th className="p-3 text-start">الوقت</th>
              </tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b align-top last:border-0" style={{ borderColor: "var(--border)" }}>
                    <td className="p-3"><div className="font-semibold">{l.contactName ?? "—"}</div><div className="faint text-xs" dir="ltr">+{l.contactId}</div></td>
                    <td className="max-w-56 p-3">{l.text || "—"}</td>
                    <td className="max-w-64 p-3"><div className="line-clamp-3 whitespace-pre-wrap">{l.replyText ?? "—"}</div>{l.rule && <div className="faint text-xs">{l.rule.name}</div>}</td>
                    <td className="p-3">
                      <Badge tone={WA_STATUS[l.status]?.tone}>{WA_STATUS[l.status]?.label ?? l.status}</Badge>
                      {l.aiUsed && <div className="mt-1"><Badge tone="blue"><Icon name="bot" /> ذكي</Badge></div>}
                      {l.skipReason && <div className="faint mt-1 text-xs">{WA_SKIP[l.skipReason] ?? l.skipReason}</div>}
                      {l.error && <div className="mt-1 text-xs text-red-600">{l.error}</div>}
                    </td>
                    <td className="faint whitespace-nowrap p-3 text-xs">{fmtDate(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
