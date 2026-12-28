import { featureFlags } from "@/lib/feature-gate";
import { Icon, IconTile, type IconName } from "@/components/Icon";
import { Alert, PageHeader, Switch } from "@/components/ui";
import { DAYS, DEFAULT_AWAY, DEFAULT_FOLLOW_UP, isOpen, parseHours } from "@/lib/automation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { SYNONYM_GROUPS, parseList } from "@/lib/text";
import { saveAutomation } from "../store-actions";

function Card({ icon, title, desc, children }: { icon: IconName; title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold"><IconTile name={icon} />{title}</h2>
      <p className="faint mb-4 mt-1 text-sm">{desc}</p>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export default async function Automation({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const q = await searchParams;
  const user = await requireUser();
  const hours = parseHours(user.businessHours);
  const flags = await featureFlags();
  const openNow = isOpen(hours);
  const [followSent, waNumbers] = await Promise.all([
    db.followUp.count({ where: { userId: user.id, kind: "followup", status: "sent", sentAt: { gte: new Date(Date.now() - 30 * 86400e3) } } }),
    db.whatsAppNumber.count({ where: { userId: user.id, active: true } }),
  ]);

  return (
    <form action={saveAutomation}>
      <PageHeader icon="zap" title="الأتمتة" desc="خلّي التطبيق يشتغل بدالك: يسجّل الطلبات، يرد وأنت مسكّر، يتابع الزبائن، ويحوّل لك المحادثات المهمة"
        action={<button className="btn-primary">حفظ الإعدادات</button>} />
      {q.saved && <Alert tone="green"><Icon name="check" /> تم حفظ الإعدادات.</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        {flags.orders && <Card icon="cart" title="صيد الطلبات" desc="لما الزبون يكتب «نبي نطلب» يطلب منه التطبيق البيانات، ولما يبعت رقمه ومدينته يُسجَّل الطلب في صفحة الطلبات ويصلك تنبيه.">
          <Switch name="orderCapture" defaultChecked={user.orderCapture} label="تفعيل صيد الطلبات" desc="في ماسنجر وإنستغرام وواتساب" />
          <div className="rounded-xl p-3 text-sm" style={{ background: "var(--surface-2)" }}>
            <div className="faint mb-1 text-xs">مثال:</div>
            <p><Icon name="user" /> نبي نطلب الفستان الأحمر مقاس M، رقمي 0912345678 طرابلس حي الأندلس</p>
            <p className="mt-1"><Icon name="bot" /> تم تسجيل طلبك · رقم الطلب #1001 · التوصيل إلى طرابلس: 10 د.ل</p>
          </div>
        </Card>}

        {flags.away && <Card icon="moon" title="رسالة خارج أوقات العمل" desc="رد تلقائي لمن يراسلك وأنت مسكّر، مرة واحدة لكل زبون كل 12 ساعة. بتوقيت ليبيا.">
          <Switch name="awayEnabled" defaultChecked={user.awayEnabled} label="تفعيل رسالة الغياب" desc={<>الحالة الآن: <b className={openNow ? "text-emerald-600" : "text-amber-600"}>{openNow ? "مفتوح" : "مسكّر"}</b></>} />
          <textarea name="awayMessage" className="input min-h-20" defaultValue={user.awayMessage ?? DEFAULT_AWAY} />
          <div className="space-y-1.5">
            {DAYS.map((d, i) => {
              const h = hours[i];
              const mode = !(String(i) in hours) ? "all" : h ? "hours" : "closed";
              return (
                <div key={d} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="w-20 font-semibold">{d}</span>
                  <select name={`d${i}`} defaultValue={mode} className="input w-auto py-1.5">
                    <option value="all">مفتوح طول اليوم</option><option value="hours">من - إلى</option><option value="closed">مسكّر</option>
                  </select>
                  <input type="time" name={`d${i}from`} defaultValue={h?.[0] ?? "09:00"} className="input w-auto py-1.5" dir="ltr" />
                  <input type="time" name={`d${i}to`} defaultValue={h?.[1] ?? "22:00"} className="input w-auto py-1.5" dir="ltr" />
                </div>
              );
            })}
          </div>
        </Card>}

        {flags.followUp && <Card icon="repeat" title="متابعة من لم يكمل الشراء" desc="زبون سأل على السعر أو التوصيل وسكت؟ نبعتوله رسالة لطيفة بعد مدة. تُلغى تلقائياً لو رد أو طلب.">
          <Switch name="followUpEnabled" defaultChecked={user.followUpEnabled} label="تفعيل المتابعة" desc={`أُرسلت ${followSent} متابعة خلال 30 يوماً`} />
          <div className="flex items-center gap-2 text-sm">بعد <input name="followUpHours" type="number" min={1} max={23} defaultValue={user.followUpHours} className="input w-20 py-1.5" dir="ltr" /> ساعة من آخر رسالة</div>
          <textarea name="followUpMessage" className="input min-h-20" defaultValue={user.followUpMessage ?? DEFAULT_FOLLOW_UP} />
          <p className="faint text-xs">سياسة فيسبوك وواتساب تسمح بالرد خلال 24 ساعة من آخر رسالة للزبون، لذلك الحد الأقصى 23 ساعة.</p>
        </Card>}

        {flags.handoff && <Card icon="handoff" title="التحويل لموظف حقيقي" desc="لما الزبون يطلب يكلم شخص، أو يكون غاضب أو عنده شكوى، يتوقف الرد الآلي معاه ويصلك تنبيه فوري.">
          <Switch name="handoffEnabled" defaultChecked={user.handoffEnabled} label="تفعيل التحويل لموظف" desc="يكتشف تلقائياً: «نبي نكلم حد»، «نصب»، «ما وصلني»، «ارجعولي فلوسي»…" />
          <div className="flex items-center gap-2 text-sm">إيقاف الرد الآلي لهذا الزبون <input name="handoffPauseHours" type="number" min={1} max={168} defaultValue={user.handoffPauseHours} className="input w-20 py-1.5" dir="ltr" /> ساعة</div>
          <div><label className="label">كلمات إضافية تحوّل المحادثة لك</label><input name="handoffKeywords" className="input" defaultValue={parseList(user.handoffKeywords).join("، ")} placeholder="جملة، استرجاع، ضمان" /></div>
        </Card>}

        <Card icon="mobile" title="التنبيهات والملخص اليومي" desc="كل مساء الساعة 9 يوصلك ملخص يومك: كم رد، كم طلب، وأكثر منشور تفاعلاً.">
          {flags.dailySummary && <Switch name="dailySummary" defaultChecked={user.dailySummary} label="الملخص اليومي" />}
          <div>
            <label className="label">رقم واتساب للتنبيهات</label>
            <input name="alertPhone" className="input" dir="ltr" defaultValue={user.alertPhone ?? ""} placeholder="0912345678" />
            <p className="faint mt-1 text-xs">{waNumbers ? "تصلك التنبيهات من رقم واتساب الأعمال المربوط." : "اربط رقم واتساب للأعمال من صفحة واتساب لتصلك التنبيهات عليه. وإلا تظهر في صفحة التنبيهات فقط."}</p>
          </div>
        </Card>

        <Card icon="language" title="فهم اللهجة الليبية" desc="الكلمات المفتاحية تفهم المعنى، مش الكلمة حرفياً. لو حطيت «السعر» يرد على كل هذه الصيغ:">
          <div className="space-y-2 text-sm">
            {SYNONYM_GROUPS.slice(0, 5).map((g) => (
              <div key={g.id}><b>{g.label}:</b> <span className="muted">{g.words.filter((w) => /[\u0600-\u06FF]/.test(w)).slice(0, 9).join("، ")}…</span></div>
            ))}
          </div>
          <p className="faint text-xs">ويتسامح مع تكرار الحروف والأخطاء البسيطة: «سعرررر» = «سعر».</p>
        </Card>
      </div>
      <div className="mt-4 flex justify-end"><button className="btn-primary">حفظ الإعدادات</button></div>
    </form>
  );
}
