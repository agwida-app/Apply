"use client";
import { Icon } from "@/components/Icon";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { fetchPosts, findPost, saveRule, type RuleInput } from "@/app/dashboard/actions";
import type { Post } from "@/lib/meta";
import { normalizeLoose } from "@/lib/text";
import { SearchBox } from "./SearchBox";
import type { ReplyInput } from "@/lib/rule-input";
import { PlatformIcon } from "./ui";

type PageOpt = { id: string; name: string; platform: string };

/** وضع «منشور جديد»: محرر النشر يعرض خاناته مكان اختيار المنشور، ويستلم إعدادات الرد عند الحفظ */
export type ComposeMode = {
  sections: React.ReactNode; preview: React.ReactNode; platform: string; ready: boolean; submitLabel: React.ReactNode;
  replyOn: boolean; setReplyOn: (v: boolean) => void; replyAllowed: boolean;
  onSubmit: (reply: ReplyInput | null) => Promise<{ error?: string }>;
};

const BASE_REPLY_TEMPLATES = [
  "شكراً على تعليقك {name} 🌷 أرسلنا لك التفاصيل على الخاص",
  "أهلاً {name}! تفقّد رسائلك الخاصة 📩",
  "تم الرد عليك في الخاص ✅",
  "شكراً لتفاعلك، سنرد عليك حالاً 🙏",
];
const BASE_DM_TEMPLATES = [
  "أهلاً {name} 👋 شكراً لاهتمامك! السعر: ___ والتوصيل متاح لكل المدن. للطلب أرسل الاسم والعنوان ورقم الهاتف.",
  "مرحباً {name}! هذا رابط الكتالوج الكامل: ___ \nلأي استفسار نحن هنا 🌷",
  "شكراً لتعليقك {name} 🎁 تم تسجيل مشاركتك في المسابقة. سنعلن الفائز قريباً!",
];
const DELAYS = [[0, "فوراً"], [15, "15 ثانية"], [60, "دقيقة"], [180, "3 دقائق"], [600, "10 دقائق"]] as const;

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: React.ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex items-center gap-3 text-sm font-bold">
      <span className={`relative h-6 w-11 rounded-full transition ${on ? "bg-brand-600" : "bg-slate-300 dark:bg-slate-600"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "right-0.5" : "right-[1.375rem]"}`} />
      </span>
      {label}
    </button>
  );
}

export function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-4 flex items-center gap-2 font-bold">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-sm text-white">{n}</span>{title}
      </h2>
      {children}
    </section>
  );
}

export function RuleEditor({ pages, initial, templates = [], suggest, blank = false, ai = true, interactive = true, compose }: {
  pages: PageOpt[]; initial?: RuleInput & { id: string; pageName: string; platform: string }; templates?: { id: string; name: string }[];
  /** ردود جاهزة حسب نوع النشاط (القوالب) */
  suggest?: { replies: string[]; dms: string[]; keywords: string[] };
  /** «بلا قالب»: خانات فارغة دون أي نص أو اقتراح جاهز */
  blank?: boolean;
  /** مزايا يشغّلها المدير: الرد الذكي والرسائل التفاعلية */
  ai?: boolean; interactive?: boolean;
  compose?: ComposeMode;
}) {
  const REPLY_TEMPLATES = blank ? [] : suggest?.replies.length ? [...suggest.replies, ...BASE_REPLY_TEMPLATES] : BASE_REPLY_TEMPLATES;
  const DM_TEMPLATES = blank ? [] : suggest?.dms.length ? [...suggest.dms, ...BASE_DM_TEMPLATES] : BASE_DM_TEMPLATES;
  const router = useRouter();
  const editing = !!initial && !compose;
  const [pageId, setPageId] = useState(initial?.pageId ?? pages[0]?.id ?? "");
  const [mode, setMode] = useState<"list" | "url">("list");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [postsErr, setPostsErr] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [find, setFind] = useState("");
  const shownPosts = posts?.filter((p) => normalizeLoose(p.text ?? "").includes(normalizeLoose(find)));
  const [post, setPost] = useState<Post | null>(initial ? { id: initial.postId, text: initial.postPreview ?? "", image: initial.postImage ?? null, permalink: initial.postUrl ?? null, createdAt: "" } : null);
  const [name, setName] = useState(initial?.name ?? "");
  const [publicReply, setPublicReply] = useState(initial?.publicReply ?? true);
  const [variants, setVariants] = useState<string[]>(initial?.replyVariants.length ? initial.replyVariants : [REPLY_TEMPLATES[0] ?? ""]);
  const [privateReply, setPrivateReply] = useState(initial?.privateReply ?? true);
  const [dm, setDm] = useState(initial?.dmMessage ?? (suggest?.dms[0] ?? ""));
  const [keywords, setKeywords] = useState((initial?.keywords ?? suggest?.keywords ?? []).join("، "));
  const [oncePerUser, setOncePerUser] = useState(initial?.oncePerUser ?? true);
  const [delay, setDelay] = useState(initial?.delaySeconds ?? 0);
  const [aiWanted, setAiMode] = useState(initial?.aiMode ?? false);
  const aiMode = ai && aiWanted; // إيقاف الميزة لا يمسح اختيار العميل
  const [tplWanted, setTplId] = useState<string>(initial?.dmTemplateId ?? "");
  const tplId = interactive ? tplWanted : "";
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [searching, startSearch] = useTransition();

  const platform = compose?.platform ?? pages.find((p) => p.id === pageId)?.platform ?? initial?.platform ?? "facebook";
  const isTikTok = platform === "tiktok";
  const maxLen = isTikTok ? 150 : 2000;
  const postWord = isTikTok ? "الفيديو" : "المنشور";

  const composing = !!compose;
  const showReply = !compose || compose.replyOn;
  const n0 = compose ? 1 : 0; // أقسام الرد تلي أقسام النشر

  useEffect(() => {
    if (composing || editing || !pageId) return;
    setPosts(null); setPostsErr(null); setPost(null);
    fetchPosts(pageId).then((r) => (r.error ? setPostsErr(r.error) : setPosts(r.posts ?? [])));
  }, [pageId, editing, composing]);

  const search = () => startSearch(async () => {
    setPostsErr(null);
    const r = await findPost(pageId, url);
    if (r.post) setPost(r.post); else setPostsErr(r.error ?? "غير موجود");
  });

  const submit = () => start(async () => {
    setError(null);
    const kw = keywords.split(/[,،\n]/).map((k) => k.trim()).filter(Boolean);
    const reply: ReplyInput = { name, publicReply, replyVariants: variants, privateReply: privateReply && !isTikTok, dmMessage: dm, keywords: kw, oncePerUser, delaySeconds: delay, aiMode: aiWanted, dmTemplateId: tplWanted || null };
    if (compose) { const r = await compose.onSubmit(compose.replyOn ? reply : null); if (r.error) setError(r.error); return; }
    if (!post) return setError("اختر المنشور أولاً.");
    const r = await saveRule({
      id: initial?.id, pageId, postId: post.id, postUrl: post.permalink, postPreview: post.text, postImage: post.image, ...reply,
    });
    if (r.error) { setError(r.error); if (r.id) router.push(`/dashboard/rules/${r.id}`); return; }
    router.push(`/dashboard/rules/${r.id}?saved=1`);
    router.refresh();
  });

  const sample = (s: string) => s.replace(/\{name\}|\{الاسم\}/g, "سارة");
  const firstVariant = variants.find((v) => v.trim());

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {compose ? <>
          {compose.sections}
          {compose.replyAllowed && <section className={`card border-2 ${compose.replyOn ? "border-brand-500" : "border-dashed"}`}>
            <Toggle on={compose.replyOn} onChange={compose.setReplyOn} label={<><Icon name="zap" className="text-lg text-brand-600" /> رد تلقائي على تعليقات هذا المنشور</>} />
            <p className="faint mt-2 text-xs">يبدأ الرد من لحظة نشر المنشور، دون أن ترجع لإعداده.</p>
          </section>}
        </> : <Section n={1} title={isTikTok ? "اختر الحساب والفيديو" : "اختر الحساب والمنشور"}>
          {editing ? (
            <div className="flex items-center gap-2 text-sm font-bold"><PlatformIcon platform={platform} /> {initial!.pageName}</div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {pages.map((p) => (
                  <button key={p.id} type="button" onClick={() => setPageId(p.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium ${p.id === pageId ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
                    style={p.id === pageId ? undefined : { borderColor: "var(--border)" }}>
                    <PlatformIcon platform={p.platform} /> {p.name}
                  </button>
                ))}
              </div>
              <div className="mt-4 inline-flex rounded-xl p-1" style={{ background: "var(--surface-2)" }}>
                {(["list", "url"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMode(m)}
                    className={`rounded-lg px-4 py-1.5 text-sm font-medium ${mode === m ? "bg-[var(--surface)] shadow" : "muted"}`}>
                    {m === "list" ? (isTikTok ? "اختيار من الفيديوهات" : "اختيار من المنشورات") : "عن طريق الرابط"}
                  </button>
                ))}
              </div>
              {postsErr && <p className="mt-3 text-sm text-red-600">{postsErr}</p>}
              {mode === "url" ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input className="input" dir="ltr" placeholder={isTikTok ? "https://www.tiktok.com/@user/video/..." : "https://facebook.com/.../posts/..."} value={url} onChange={(e) => setUrl(e.target.value)} />
                  <button type="button" onClick={search} disabled={!url || searching} className="btn-primary shrink-0">{searching ? "جارٍ البحث…" : "بحث"}</button>
                </div>
              ) : (
                <>
                {!!posts?.length && <SearchBox value={find} onChange={setFind} placeholder={`ابحث في نص ${postWord}`} className="mt-3" />}
                <div className="mt-3 grid max-h-96 gap-2 overflow-y-auto sm:grid-cols-2">
                  {posts === null && !postsErr && <p className="muted text-sm">جارٍ تحميل المنشورات…</p>}
                  {posts?.length === 0 && <p className="muted text-sm">لا توجد منشورات.</p>}
                  {!!posts?.length && !shownPosts?.length && <p className="muted text-sm">لا نتائج في آخر المنشورات. جرّب «عن طريق الرابط».</p>}
                  {shownPosts?.map((p) => (
                    <button key={p.id} type="button" onClick={() => setPost(p)}
                      className={`flex gap-3 rounded-xl border p-2 text-start text-sm ${post?.id === p.id ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`}
                      style={post?.id === p.id ? undefined : { borderColor: "var(--border)" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image ? <img src={p.image} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" /> : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg text-2xl" style={{ background: "var(--surface-2)" }}><Icon name="post" /></span>}
                      <span className="line-clamp-3">{p.text || "(بدون نص)"}</span>
                    </button>
                  ))}
                </div>
                </>
              )}
            </>
          )}
          {post && (
            <div className="mt-4 rounded-xl border-2 border-dashed border-brand-300 p-3 text-sm dark:border-brand-700">
              <div className="mb-1 text-xs font-bold text-brand-600"><Icon name="check" /> {postWord} المختار</div>
              <div className="line-clamp-3">{post.text || "(بدون نص)"}</div>
              {post.permalink && <a href={post.permalink} target="_blank" rel="noreferrer" className="faint text-xs underline" dir="ltr">{post.permalink}</a>}
            </div>
          )}
          <div className="mt-4">
            <label className="label">اسم المنشور (يظهر لك فقط، اختياري)</label>
            <input className="input" placeholder="مثال: عرض الفساتين - رمضان" value={name} onChange={(e) => setName(e.target.value)} />
            <p className="faint mt-1 text-xs">يسهّل عليك إيجاد المنشور بالبحث في قائمة المنشورات.</p>
          </div>
        </Section>}

        {showReply && <>

        {ai && <section className={`card border-2 ${aiMode ? "border-brand-500" : "border-dashed"}`}>
          <Toggle on={aiMode} onChange={setAiMode} label={<><Icon name="bot" className="text-lg text-brand-600" /> الرد الذكي بالذكاء الاصطناعي</>} />
          <p className="faint mt-2 text-xs">
            {aiMode
              ? "سيقرأ الذكاء الاصطناعي كل تعليق ويكتب رداً خاصاً بسؤال الزبون من معلومات متجرك. الردود التي تكتبها بالأسفل تُستخدم كاحتياط إذا انتهى الرصيد أو حدث خطأ."
              : "بدل رد ثابت للجميع، يجيب على سؤال كل زبون (السعر، المقاس، التوصيل…) من معلومات متجرك."}{" "}
            <a href="/dashboard/ai" target="_blank" className="font-bold text-brand-600 hover:underline">إعداد معلومات المتجر</a>
          </p>
        </section>}

        <Section n={2 + n0} title={aiMode ? "الرد العلني الاحتياطي" : "الرد العلني على التعليق"}>
          <Toggle on={publicReply} onChange={setPublicReply} label="الرد على التعليق في المنشور" />
          {publicReply && (
            <div className="mt-4 space-y-2">
              <p className="faint text-xs">أضف أكثر من صيغة ليختار النظام إحداها عشوائياً (يبدو الرد طبيعياً ويقلل احتمال اعتباره سبام). استخدم <b>{"{name}"}</b> لاسم الزبون.</p>
              {variants.map((v, i) => (
                <div key={i} className="flex gap-2">
                  <div className="flex-1">
                    <textarea rows={2} className="input" placeholder="اكتب ردك على التعليق…" value={v} onChange={(e) => setVariants(variants.map((x, j) => (j === i ? e.target.value : x)))} />
                    {isTikTok && <div className={`text-xs ${[...v].length > maxLen ? "font-bold text-red-600" : "faint"}`}>{[...v].length}/{maxLen}</div>}
                  </div>
                  {variants.length > 1 && <button type="button" aria-label="حذف" onClick={() => setVariants(variants.filter((_, j) => j !== i))} className="btn-ghost px-3"><Icon name="x" /></button>}
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                {variants.length < 10 && <button type="button" onClick={() => setVariants([...variants, ""])} className="btn-ghost py-1.5 text-xs">+ صيغة أخرى</button>}
                {REPLY_TEMPLATES.filter((t) => !variants.includes(t)).slice(0, 3).map((t) => (
                  <button key={t} type="button" onClick={() => setVariants([...variants.filter((v) => v.trim()), t])} className="faint rounded-full border px-3 py-1 text-xs" style={{ borderColor: "var(--border)" }}>+ {sample(t).slice(0, 30)}…</button>
                ))}
              </div>
            </div>
          )}
        </Section>

        <Section n={3 + n0} title={aiMode ? "الرسالة الخاصة الاحتياطية" : "الرسالة الخاصة (تصل لبريد الرسائل)"}>
          {isTikTok ? (
            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              تيك توك لا يسمح حالياً للتطبيقات بإرسال رسالة خاصة لمن يعلّق في منطقتنا. <Icon name="tip" /> اكتب في الرد العلني ما يدفع الزبون للتواصل، مثل: «راسلنا على الخاص» أو «الرابط في البايو ».
            </div>
          ) : <>
          <Toggle on={privateReply} onChange={setPrivateReply} label={platform === "instagram" ? "إرسال رسالة في Direct" : "إرسال رسالة في ماسنجر"} />
          {privateReply && interactive && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setTplId("")} className={`chip ${!tplId ? "chip-on" : ""}`}><Icon name="chat" /> رسالة نصية</button>
              <button type="button" onClick={() => setTplId(templates[0]?.id ?? "new")} className={`chip ${tplId ? "chip-on" : ""}`}><Icon name="bag" /> رسالة تفاعلية (صور، منتجات، أزرار)</button>
            </div>
          )}
          {privateReply && tplId && (
            <div className="mt-3 space-y-2">
              {templates.length === 0 ? (
                <p className="text-sm">لا توجد رسائل تفاعلية بعد. <a href="/dashboard/messages/new" target="_blank" className="font-semibold text-brand-600 hover:underline">أنشئ واحدة</a> ثم ارجع هنا.</p>
              ) : <>
                <select className="input" value={tplId} onChange={(e) => setTplId(e.target.value)}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <p className="faint text-xs">يُرسل للزبون في الخاص مع الصور والأزرار. {aiMode && "مع الرد الذكي: يُرسل رد الذكاء الاصطناعي أولاً ومعه زر «عرض التفاصيل» يفتح هذه الرسالة."} <a href={`/dashboard/messages/${tplId}`} target="_blank" className="font-semibold text-brand-600 hover:underline">تعديلها</a></p>
              </>}
            </div>
          )}
          {privateReply && !tplId && (
            <div className="mt-4 space-y-2">
              <textarea rows={5} className="input" placeholder="اكتب الرسالة التي ستصل للزبون…" value={dm} onChange={(e) => setDm(e.target.value)} />
              <div className="faint flex justify-between text-xs"><span>يمكن استخدام {"{name}"}</span><span>{dm.length}/2000</span></div>
              <div className="flex flex-wrap gap-2">
                {DM_TEMPLATES.map((t) => (
                  <button key={t} type="button" onClick={() => setDm(t)} className="faint rounded-full border px-3 py-1 text-xs" style={{ borderColor: "var(--border)" }}>قالب: {t.slice(0, 25)}…</button>
                ))}
              </div>
              <p className="faint text-xs"><Icon name="info" /> يسمح فيسبوك برسالة خاصة واحدة فقط لكل تعليق، وخلال 7 أيام من التعليق.</p>
            </div>
          )}
          </>}
        </Section>

        <Section n={4 + n0} title="خيارات متقدمة">
          <div className="space-y-5">
            <div>
              <label className="label">الرد فقط إذا احتوى التعليق على (اختياري)</label>
              <input className="input" placeholder="مثال: السعر، بكم، تم، التفاصيل" value={keywords} onChange={(e) => setKeywords(e.target.value)} />
              <p className="faint mt-1 text-xs">افصل بفاصلة. اتركه فارغاً للرد على كل التعليقات. المطابقة لا تتأثر بالتشكيل أو الهمزات.</p>
            </div>
            <Toggle on={oncePerUser} onChange={setOncePerUser} label="الرد مرة واحدة فقط لكل شخص على هذا المنشور" />
            <div>
              <label className="label">تأخير الرد</label>
              <div className="flex flex-wrap gap-2">
                {DELAYS.map(([s, l]) => (
                  <button key={s} type="button" onClick={() => setDelay(s)}
                    className={`rounded-xl border px-3 py-1.5 text-sm font-medium ${delay === s ? "chip-on" : ""}`}
                    style={delay === s ? undefined : { borderColor: "var(--border)" }}>{l}</button>
                ))}
              </div>
            </div>
          </div>
        </Section>
        </>}
      </div>

      {/* المعاينة */}
      <div className="lg:sticky lg:top-6 lg:self-start">
        <div className="card">
          <div className="mb-4 font-bold"><Icon name="eye" /> معاينة {showReply && aiMode && <span className="text-xs text-brand-600">(الرد الاحتياطي — الرد الذكي يختلف حسب كل تعليق)</span>}</div>
          {compose?.preview}
          {showReply && <div className="space-y-3 text-sm">
            <div className="flex gap-2">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-300 dark:bg-slate-600"><Icon name="user" /></span>
              <div className="rounded-2xl px-3 py-2" style={{ background: "var(--surface-2)" }}><b>سارة أحمد</b><div>{keywords.split(/[,،]/)[0]?.trim() || "كم السعر؟"}</div></div>
            </div>
            {publicReply && firstVariant && (
              <div className="flex gap-2 ps-8">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand-600 text-xs text-white">ص</span>
                <div className="rounded-2xl px-3 py-2" style={{ background: "var(--surface-2)" }}><b>صفحتك</b><div className="whitespace-pre-wrap">{sample(firstVariant)}</div></div>
              </div>
            )}
            {!isTikTok && privateReply && tplId && (
              <div className="mt-4 border-t pt-4 text-center text-xs" style={{ borderColor: "var(--border)" }}><Icon name="mail" /> رسالة تفاعلية: «{templates.find((t) => t.id === tplId)?.name}»</div>
            )}
            {!isTikTok && privateReply && !tplId && dm.trim() && (
              <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                <div className="faint mb-2 text-xs"><Icon name="mail" /> في {platform === "instagram" ? "Direct" : "ماسنجر"}</div>
                <div className="me-6 whitespace-pre-wrap rounded-2xl rounded-tr-sm bg-brand-600 px-3 py-2 text-white">{sample(dm)}</div>
              </div>
            )}
          </div>}
          {error && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
          <button type="button" onClick={submit} disabled={pending || (compose ? !compose.ready : !post)} className="btn-primary mt-5 w-full py-3">
            {pending ? "جارٍ الحفظ…" : compose ? compose.submitLabel : editing ? "حفظ التعديلات" : <>تفعيل الرد التلقائي <Icon name="zap" /></>}
          </button>
        </div>
      </div>
    </div>
  );
}
