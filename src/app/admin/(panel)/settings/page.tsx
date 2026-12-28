import Link from "next/link";
import { Icon, IconTile } from "@/components/Icon";
import { Alert, PageHeader } from "@/components/ui";
import { PLANS, PlanId } from "@/lib/plans";
import { getSettings } from "@/lib/settings";
import { saveRenewal, savePricing } from "../../growth-actions";

export const dynamic = "force-dynamic";

const Num = ({ name, value, suffix, step = "1" }: { name: string; value: number; suffix?: string; step?: string }) => (
  <div className="flex items-center gap-1"><input name={name} type="number" step={step} min="0" defaultValue={value} className="input" dir="ltr" required />{suffix && <span className="faint shrink-0 text-sm">{suffix}</span>}</div>
);
const L = ({ t, children, hint }: { t: string; children: React.ReactNode; hint?: string }) => <label className="block min-w-0"><span className="label">{t}</span>{children}{hint && <span className="faint mt-1 block text-xs">{hint}</span>}</label>;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { saved } = await searchParams;
  const s = await getSettings(true);
  const ex = PLANS.pro.priceLyd;
  return (
    <div>
      <PageHeader icon="percent" title="الأسعار والنسب" desc="أي تغيير يظهر فوراً في الموقع وصفحة الدفع، دون برمجة" />
      {saved && <div className="mb-4"><Alert tone="green"><Icon name="check" /> تم الحفظ</Alert></div>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {([["/admin/coupons", "tag", "كوبونات الخصم", "أكواد ونسب خصم"], ["/admin/broadcasts", "send", "العروض", "عرض بعدّاد يصل العملاء"], ["/admin/affiliates", "partners", "نسبة كل مسوّق", "عمولة خاصة لكل واحد"], ["/admin/boosts/packages", "megaphone", "أسعار التمويل", "باقات تمويل المنشورات"]] as const).map(([href, icon, t, d]) => (
          <Link key={href} href={href} className="card flex items-center gap-3 p-4 transition hover:shadow-soft"><IconTile name={icon} /><span><b className="block text-sm">{t}</b><span className="faint text-xs">{d}</span></span></Link>
        ))}
      </div>
      <form action={savePricing} className="space-y-4">
        <div className="card">
          <div className="mb-3 font-bold"><Icon name="card" /> الباقات</div>
          <div className="grid gap-3 lg:grid-cols-2">
            {(Object.keys(PLANS) as PlanId[]).map((id) => {
              const p = PLANS[id];
              return (
                <div key={id} className="rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>
                  <div className="mb-2 font-bold">{p.name}</div>
                  <div className="grid grid-cols-2 gap-2">
                    <L t="السعر الشهري"><Num name={`${id}_priceLyd`} value={p.priceLyd} suffix="د.ل" step="0.5" /></L>
                    <L t="بالدولار (Stripe)"><Num name={`${id}_price`} value={p.price} suffix="$" /></L>
                    <L t="صفحات/حسابات"><Num name={`${id}_pages`} value={p.pages} /></L>
                    <L t="منشورات نشطة"><Num name={`${id}_rules`} value={p.rules} /></L>
                    <L t="ردود شهرياً"><Num name={`${id}_replies`} value={p.repliesPerMonth} /></L>
                    <L t="ردود ذكية شهرياً"><Num name={`${id}_ai`} value={p.aiRepliesPerMonth} /></L>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 font-bold">خصم المدد الأطول</div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <L t="3 أشهر"><Num name="d3" value={s.durations["3"]} suffix="%" /></L>
            <L t="6 أشهر"><Num name="d6" value={s.durations["6"]} suffix="%" /></L>
            <L t="سنة"><Num name="d12" value={s.durations["12"]} suffix="%" /></L>
          </div>
          <p className="faint mt-2 text-xs">سعر Stripe الفعلي يُحدد في حساب Stripe نفسه؛ هذا الرقم للعرض فقط.</p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card space-y-3">
            <div className="font-bold"><Icon name="gift" /> الإحالة (عميل يدعو عميلاً)</div>
            <div className="grid grid-cols-2 gap-2">
              <L t="مكافأة المُحيل" hint="من أول دفعة للعميل الجديد"><Num name="refPercent" value={s.referral.percent} suffix="%" /></L>
              <L t="هدية العميل الجديد" hint="تُضاف لتجربته المجانية"><Num name="refDays" value={s.referral.bonusDays} suffix="أيام" /></L>
            </div>
            <div className="rounded-xl bg-brand-50 p-3 text-xs text-brand-800 dark:bg-brand-900/40 dark:text-brand-200">مثال: صديق يشترك بالاحترافية ({ex} د.ل) ← المُحيل يحصل على <b>{Math.round(ex * s.referral.percent) / 100} د.ل</b> في محفظته.</div>
          </div>
          <div className="card space-y-3">
            <div className="font-bold"><Icon name="partners" /> المسوّقون بالعمولة</div>
            <div className="grid grid-cols-2 gap-2">
              <L t="العمولة الافتراضية" hint="من كل دفعة"><Num name="affPercent" value={s.affiliate.percent} suffix="%" /></L>
              <L t="لمدة"><Num name="affMonths" value={s.affiliate.months} suffix="شهر" /></L>
              <L t="خصم الزبون بكود المسوّق"><Num name="affDiscount" value={s.affiliate.customerDiscount} suffix="%" /></L>
              <L t="الحد الأدنى للسحب"><Num name="affMin" value={s.affiliate.minPayout} suffix="د.ل" /></L>
            </div>
            <p className="faint text-xs">تستطيع تغيير النسبة لكل مسوّق وحده من صفحة المسوّقين.</p>
          </div>
        </div>
        <button className="btn-primary w-full sm:w-auto">حفظ الأسعار والنسب</button>
      </form>

      <form id="renewal" action={saveRenewal} className="card mt-6 space-y-3">
        <div className="font-bold"><Icon name="alarm" /> تذكير التجديد</div>
        <p className="faint text-xs">يصل العميل داخل لوحته، وعلى واتساب من رقم الشركة إن ضبطته في «تنبيهات واتساب»، وكإشعار على الهاتف.</p>
        {[["before", "قبل الانتهاء بـ 3 أيام", s.renewal.before], ["onDay", "يوم الانتهاء", s.renewal.onDay], ["after", "بعد الانتهاء بـ 3 أيام (مع كوبون العودة)", s.renewal.after]].map(([n, l, on]) => (
          <label key={n as string} className="flex items-center gap-3 text-sm"><input type="checkbox" name={n as string} defaultChecked={on as boolean} className="h-4 w-4 accent-brand-600" />{l}</label>
        ))}
        <L t="نص الرسالة" hint="{name} اسم العميل · {when} «ينتهي بعد 3 أيام» أو «انتهى» · {link} رابط التجديد · {coupon} كوبون العودة"><textarea name="message" defaultValue={s.renewal.message} className="input h-28 text-sm" /></L>
        <L t="كوبون العودة (اختياري)" hint="يُرسل مع رسالة ما بعد الانتهاء. أنشئه أولاً من صفحة الكوبونات."><input name="comebackCoupon" defaultValue={s.renewal.comebackCoupon} className="input uppercase" dir="ltr" placeholder="BACK10" /></L>
        <button className="btn-primary">حفظ التذكيرات</button>
      </form>
    </div>
  );
}
