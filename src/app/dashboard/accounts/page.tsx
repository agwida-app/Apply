import { featureFlags } from "@/lib/feature-gate";
import { Icon } from "@/components/Icon";
import { Alert, Avatar, Badge, Empty, PageHeader, PlatformIcon, TextLink } from "@/components/ui";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { getManagedAccounts, ManagedAccount } from "@/lib/meta";
import { hasActiveSubscription, limitsFor } from "@/lib/plans";
import { requireUser } from "@/lib/session";
import { connectAccount, deleteMyAccount, removeAccount, toggleAccount } from "../actions";
import { setClientLabel } from "../store-actions";

const ERR: Record<string, string> = {
  limit: "وصلت للحد الأقصى من الحسابات في باقتك. رقِّ الباقة لإضافة المزيد.",
  taken: "هذا الحساب مربوط بعميل آخر في النظام. تواصل مع الدعم إن كان ملكك.",
  not_found: "لم نجد هذا الحساب ضمن صفحاتك. أعد تسجيل الدخول بفيسبوك ومنح الصلاحيات.",
  subscribe: "تعذر تفعيل استقبال التعليقات لهذه الصفحة. تأكد أنك مسؤول (Admin) عن الصفحة ومنحت كل الصلاحيات.",
  tiktok_oauth: "تعذر ربط حساب تيك توك. حاول مرة أخرى.",
  tiktok_scopes: "لم يتم منح صلاحيات قراءة التعليقات والرد عليها. أعد الربط ووافق على كل الصلاحيات.",
  tiktok_not_configured: "ربط تيك توك غير مُعدّ بعد (TIKTOK_APP_ID).",
  confirm_delete: "لم يتم الحذف: اكتب كلمة «حذف» في الخانة للتأكيد.",
};

export default async function Accounts({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { error, ok } = await searchParams;
  const user = await requireUser();
  const pages = await db.page.findMany({ where: { userId: user.id }, include: { _count: { select: { rules: true } } }, orderBy: { createdAt: "asc" } });
  // باقة الوكالة: تصنيف الصفحات حسب العميل
  const agency = user.plan === "agency" && user.subscriptionStatus === "active";
  const clients = Object.entries(pages.reduce<Record<string, number>>((a, p) => (p.clientLabel ? { ...a, [p.clientLabel]: (a[p.clientLabel] ?? 0) + 1 } : a), {}));

  let available: ManagedAccount[] = [];
  let fetchError: string | null = null;
  if (user.fbUserToken) {
    try {
      available = await getManagedAccounts(decrypt(user.fbUserToken));
    } catch {
      fetchError = "انتهت صلاحية تسجيل الدخول بفيسبوك. سجّل الدخول مرة أخرى لعرض صفحاتك.";
    }
  }
  const linked = new Set(pages.map((p) => `${p.platform}:${p.externalId}`));
  const notLinked = available.filter((a) => !linked.has(`${a.platform}:${a.externalId}`));
  const hasTikTok = pages.some((p) => p.platform === "tiktok");
  const active = hasActiveSubscription(user);
  const flags = await featureFlags();

  return (
    <div>
      <PageHeader title="الحسابات المربوطة" desc={`صفحات فيسبوك وحسابات إنستغرام التي يعمل عليها الرد التلقائي (${pages.length} من ${limitsFor(user).pages})`} />
      {error && <Alert tone="red">{ERR[error] ?? "حدث خطأ"}</Alert>}
      {ok && <Alert tone="green"><Icon name="check" /> تم ربط الحساب بنجاح. الآن أضف منشوراً لتبدأ الردود.</Alert>}

      {agency && clients.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm"><span className="faint">عملاؤك:</span>{clients.map(([c, n]) => <span key={c} className="chip"><Icon name="user" /> {c} · {n}</span>)}</div>
      )}
      {pages.length === 0 ? (
        <Empty title="لا توجد حسابات مربوطة" desc="اختر من صفحاتك بالأسفل لربطها." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {[...pages].sort((a, b) => (a.clientLabel ?? "\uffff").localeCompare(b.clientLabel ?? "\uffff", "ar")).map((p) => (
            <div key={p.id} className="card">
              <div className="flex items-center gap-3">
                <Avatar src={p.pictureUrl} name={p.name} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 font-bold"><PlatformIcon platform={p.platform} /> <span className="truncate">{p.name}</span></div>
                  <div className="faint text-xs">{p._count.rules} منشور مضاف{p.clientLabel && <> · <Icon name="user" /> {p.clientLabel}</>}</div>
                </div>
                {p.health === "error" ? <Badge tone="red"><Icon name="warning" /> يحتاج إعادة ربط</Badge> : p.active ? <Badge tone="green"><Icon name="dotGreen" /> يعمل</Badge> : <Badge>متوقف</Badge>}
              </div>
              {p.health === "error" && (
                <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">
                  {p.lastError}{" "}
                  {p.platform === "tiktok"
                    ? <a href="/api/auth/tiktok" className="font-bold underline">إعادة ربط تيك توك</a>
                    : <><a href="/api/auth/facebook" className="font-bold underline">إعادة تسجيل الدخول بفيسبوك</a> ثم اضغط «ربط» على الحساب من القائمة بالأسفل.</>}
                </div>
              )}
              {agency && (
                <form action={setClientLabel} className="mt-3 flex gap-2">
                  <input type="hidden" name="id" value={p.id} />
                  <input name="clientLabel" className="input py-1.5 text-sm" placeholder="اسم العميل (باقة الوكالة)" defaultValue={p.clientLabel ?? ""} />
                  <button className="btn-ghost py-1.5 text-xs">حفظ</button>
                </form>
              )}
              <div className="mt-4 flex gap-2">
                <form action={toggleAccount}><input type="hidden" name="id" value={p.id} /><button className="btn-ghost py-2 text-xs">{p.active ? <><Icon name="pause" /> إيقاف مؤقت</> : <><Icon name="play" /> تشغيل</>}</button></form>
                {p.health === "error" && p.platform !== "tiktok" && (
                  <form action={connectAccount}><input type="hidden" name="platform" value={p.platform} /><input type="hidden" name="externalId" value={p.externalId} /><button className="btn-primary py-2 text-xs"><Icon name="retry" /> إعادة الربط</button></form>
                )}
                <form action={removeAccount} className="ms-auto"><input type="hidden" name="id" value={p.id} /><button className="py-2 text-xs font-bold text-red-600 hover:underline">فصل الحساب</button></form>
              </div>
            </div>
          ))}
        </div>
      )}

      <h2 className="mb-3 mt-10 text-lg font-bold">إضافة حساب</h2>
      {flags.tiktok && <div className="card mb-4 flex flex-wrap items-center gap-3">
        <PlatformIcon platform="tiktok" />
        <div className="min-w-0 flex-1">
          <div className="font-bold">تيك توك</div>
          <div className="faint text-xs">رد علني تلقائي على تعليقات فيديوهاتك. يتطلب حساب تيك توك تجاري (Business).</div>
        </div>
        {active
          ? <a href="/api/auth/tiktok" className="btn-primary py-2">{hasTikTok ? "ربط حساب آخر" : "ربط تيك توك"}</a>
          : <button disabled className="btn-primary py-2">ربط تيك توك</button>}
      </div>}
      <div className="faint mb-2 text-sm font-bold">صفحات فيسبوك وحسابات إنستغرام</div>
      {!active && <Alert>يجب تفعيل الاشتراك قبل ربط الحسابات. <TextLink href="/dashboard/billing">الاشتراك</TextLink></Alert>}
      {fetchError ? (
        <Alert tone="red">{fetchError} <a href="/api/auth/facebook" className="font-bold underline">تسجيل الدخول بفيسبوك</a></Alert>
      ) : notLinked.length === 0 ? (
        <div className="card muted text-sm">
          لا توجد حسابات أخرى متاحة. إن لم تظهر صفحتك: تأكد أنك مسؤول عنها، ثم <a href="/api/auth/facebook" className="font-bold text-brand-600 underline">أعد تسجيل الدخول</a> واختر الصفحة في نافذة فيسبوك.
          لربط إنستغرام يجب أن يكون الحساب «تجارياً» ومربوطاً بصفحة فيسبوك.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {notLinked.map((a) => (
            <form key={`${a.platform}:${a.externalId}`} action={connectAccount} className="card flex items-center gap-3">
              <input type="hidden" name="platform" value={a.platform} /><input type="hidden" name="externalId" value={a.externalId} />
              <Avatar src={a.picture} name={a.name} size={40} />
              <div className="flex min-w-0 flex-1 items-center gap-2 font-bold"><PlatformIcon platform={a.platform} /><span className="truncate">{a.name}</span></div>
              <button disabled={!active} className="btn-primary py-2">ربط</button>
            </form>
          ))}
        </div>
      )}
    
      <details className="card mt-12 border-red-200 dark:border-red-900">
        <summary className="cursor-pointer text-sm font-bold text-red-600">حذف حسابي نهائياً</summary>
        <p className="muted mt-3 text-sm">يحذف حسابك وكل الحسابات المربوطة والردود وسجل التعليقات والرسائل والصور فوراً، ولا يمكن التراجع. الاشتراك المتبقي لا يُسترد.</p>
        <form action={deleteMyAccount} className="mt-3 flex flex-wrap gap-2">
          <input name="confirm" className="input w-48" placeholder="اكتب: حذف" autoComplete="off" />
          <button className="btn bg-red-600 py-2 text-white hover:bg-red-700">حذف نهائي</button>
        </form>
      </details>
    </div>
  );
}
