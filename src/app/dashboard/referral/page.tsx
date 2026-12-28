import { requireFeature } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import { CopyButton } from "@/components/CopyButton";
import { Badge, PageHeader, Stat, fmtDate } from "@/components/ui";
import { db } from "@/lib/db";
import { formatLyd, hasActiveSubscription } from "@/lib/plans";
import { ensureReferralCode } from "@/lib/referral";
import { getSettings } from "@/lib/settings";
import { requireUser } from "@/lib/session";

export default async function Referral() {
  const user = await requireUser();  await requireFeature("referral");
  const code = await ensureReferralCode(user.id);
  const link = `${process.env.APP_URL}/r/${code}`;
  const [refs, earned] = await Promise.all([
    db.user.findMany({ where: { referredById: user.id }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, createdAt: true, referralRewarded: true, subscriptionStatus: true, subscriptionEndsAt: true } }),
    db.walletTx.aggregate({ where: { userId: user.id, kind: "referral" }, _sum: { amount: true } }),
  ]);
  const { referral } = await getSettings();
  const REFERRED_BONUS_DAYS = referral.bonusDays;
  const pct = referral.percent;
  const msg = `جرّب One Click: يرد على تعليقات ورسائل صفحتك تلقائياً ويسجّل الطلبات 24 ساعة 🔥\nسجّل من رابطي وخذ ${REFERRED_BONUS_DAYS} أيام تجربة إضافية:\n${link}`;

  return (
    <div>
      <PageHeader icon="gift" title="ادعُ صديقاً واكسب" desc={`كل صاحب متجر يشترك من رابطك، نضيف لمحفظتك ${pct}% من أول دفعة له`} />
      <div className="card mb-4 bg-gradient-to-br from-amber-50 to-rose-50 dark:from-amber-950/30 dark:to-rose-950/30">
        <div className="grid items-center gap-4 md:grid-cols-3">
          {[["1️⃣", "شارك رابطك", "مع التجار وأصحاب الصفحات اللي تعرفهم"], ["2️⃣", `ياخذوا ${REFERRED_BONUS_DAYS} أيام إضافية`, "تجربة مجانية أطول عند التسجيل"], ["3️⃣", `تاخذ ${pct}% من دفعته`, pct >= 100 ? "في محفظتك أول ما يشترك = اشتراكه الأول مجاناً لك" : "في محفظتك أول ما يشترك"]].map(([n, t, d]) => (
            <div key={t} className="text-center"><div className="text-3xl">{n}</div><div className="mt-1 font-bold">{t}</div><div className="faint text-xs">{d}</div></div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="card space-y-3 lg:col-span-3">
          <div className="font-bold">رابطك الخاص</div>
          <div className="flex gap-2"><input readOnly value={link} className="input flex-1" dir="ltr" /><CopyButton text={link} /></div>
          <div className="flex flex-wrap gap-2">
            <a className="btn-primary bg-emerald-600 hover:bg-emerald-700" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(msg)}`}>مشاركة على واتساب</a>
            <a className="btn-ghost" target="_blank" rel="noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`}>مشاركة على فيسبوك</a>
          </div>
          <div className="faint text-xs">رمزك: <b dir="ltr">{code}</b></div>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:col-span-2">
          <Stat label="سجّلوا برابطك" value={refs.length} />
          <Stat label="كسبت" value={formatLyd(earned._sum.amount ?? 0)} hint={`${refs.filter((r) => r.referralRewarded).length} اشتراك`} />
        </div>
      </div>

      {refs.length > 0 && (
        <div className="card mt-4">
          <div className="mb-3 font-bold">أصدقاؤك</div>
          <ul className="space-y-2 text-sm">
            {refs.map((r) => (
              <li key={r.id} className="flex items-center justify-between">
                <span><b>{r.name}</b> <span className="faint text-xs">· {fmtDate(r.createdAt)}</span></span>
                {r.referralRewarded ? <Badge tone="green"><Icon name="check" /> اشترك · مكافأة أُضيفت</Badge> : <Badge tone={hasActiveSubscription(r) ? "blue" : "gray"}>{r.subscriptionStatus === "trialing" ? "في التجربة" : "لم يشترك بعد"}</Badge>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
