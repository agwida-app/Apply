"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { savePost } from "@/app/dashboard/publish-actions";
import { FB_TEXT_MAX, IG_CAPTION_MAX, igRatioOk, MAX_IMAGES, postProblem, type PostImage } from "@/lib/publish-rules";
import type { ReplyInput } from "@/lib/rule-input";
import { Icon } from "./Icon";
import { RuleEditor, Section } from "./RuleEditor";
import { PlatformIcon } from "./ui";

type PageOpt = { id: string; name: string; platform: string };
export type PostDraft = { id: string; name: string; text: string; images: PostImage[]; pageIds: string[]; when: string; reply: ReplyInput | null };

const LIBYA = 2 * 3600e3;
const libya = (ms: number) => new Date(ms + LIBYA).toISOString().slice(0, 16);
/** أقرب موعد قادم بهذه الساعة بعد days يوم */
const at = (days: number, h: number) => `${libya(Date.now() + days * 86400e3).slice(0, 10)}T${String(h).padStart(2, "0")}:00`;
const whenLabel = (w: string) => { const d = new Date(`${w}:00+02:00`); return isNaN(d.getTime()) ? "" : d.toLocaleString("ar-LY", { timeZone: "Africa/Tripoli", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }); };

/** يحوّل الصورة إلى JPEG بمقاس مناسب (إنستغرام لا يقبل غيره)، ومع pad يضيف حوافاً بيضاء لتناسب إنستغرام */
async function toJpeg(src: Blob, pad = false): Promise<{ blob: Blob; w: number; h: number }> {
  const bmp = await createImageBitmap(src);
  const k = Math.min(1, 1440 / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement("canvas");
  c.width = pad ? Math.max(w, Math.ceil(h * 0.8)) : w;
  c.height = pad ? Math.max(h, Math.ceil(w / 1.91)) : h;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, Math.round((c.width - w) / 2), Math.round((c.height - h) / 2), w, h);
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("canvas"))), "image/jpeg", 0.88));
  return { blob, w: c.width, h: c.height };
}
async function upload(src: Blob, pad = false): Promise<PostImage> {
  const { blob, w, h } = await toJpeg(src, pad).catch(() => { throw new Error("تعذر فتح الصورة. جرّب صورة JPG أو PNG."); });
  const fd = new FormData(); fd.append("file", new File([blob], "post.jpg", { type: "image/jpeg" }));
  const r = await fetch("/api/media", { method: "POST", body: fd }).then((x) => x.json()).catch(() => null);
  if (!r?.url) throw new Error(r?.error ?? "فشل رفع الصورة، حاول مرة أخرى.");
  return { url: r.url, w, h };
}

export function PublishEditor({ pages, initial, templates, suggest, blank, ai, interactive, replyAllowed }: {
  pages: PageOpt[]; initial?: PostDraft; templates: { id: string; name: string }[]; suggest?: { replies: string[]; dms: string[]; keywords: string[] };
  blank: boolean; ai: boolean; interactive: boolean; replyAllowed: boolean;
}) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>(initial?.pageIds ?? (pages[0] ? [pages[0].id] : []));
  const [text, setText] = useState(initial?.text ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [images, setImages] = useState<PostImage[]>(initial?.images ?? []);
  const [timed, setTimed] = useState(!!initial);
  const [when, setWhen] = useState(initial?.when ?? "");
  const [replyOn, setReplyOn] = useState(replyAllowed && (initial ? !!initial.reply : true));
  const [busy, setBusy] = useState(false);
  const [imgErr, setImgErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => { // نص قادم من «كاتب المنشورات»
    if (initial) return;
    const d = sessionStorage.getItem("draftPost");
    if (d) { setText(d); sessionStorage.removeItem("draftPost"); }
  }, [initial]);

  const chosen = pages.filter((p) => sel.includes(p.id));
  const platforms = [...new Set(chosen.map((p) => p.platform))];
  const ig = platforms.includes("instagram");
  const badRatio = ig && images.some((i) => !igRatioOk(i));
  const problem = postProblem({ text, images, platforms });
  const max = ig ? IG_CAPTION_MAX : FB_TEXT_MAX;

  const work = async (fn: () => Promise<void>) => { setBusy(true); setImgErr(null); try { await fn(); } catch (e) { setImgErr((e as Error).message); } setBusy(false); };
  const add = (files: FileList) => work(async () => {
    const list = [...files].slice(0, MAX_IMAGES - images.length);
    const out = await Promise.all(list.map((f) => upload(f)));
    setImages((x) => [...x, ...out].slice(0, MAX_IMAGES));
  });
  const fit = () => work(async () => {
    setImages(await Promise.all(images.map(async (i) => (igRatioOk(i) ? i : upload(await fetch(i.url).then((r) => r.blob()), true)))));
  });

  const quick: [string, string][] = ([["اليوم 8 مساءً", at(0, 20)], ["غداً 1 ظهراً", at(1, 13)], ["غداً 8 مساءً", at(1, 20)]] as [string, string][]).filter(([, v]) => v > libya(Date.now() + 5 * 60e3));

  const sections = <>
    <Section n={1} title="اكتب المنشور">
      <div className="label">أين تنشره؟</div>
      <div className="flex flex-wrap gap-2">
        {pages.map((p) => { const on = sel.includes(p.id); return (
          <button key={p.id} type="button" aria-pressed={on} onClick={() => setSel(on ? sel.filter((x) => x !== p.id) : [...sel, p.id])}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium ${on ? "border-brand-400 bg-brand-50/60 ring-4 ring-brand-100 dark:border-brand-500 dark:bg-brand-900/30 dark:ring-brand-900/40" : ""}`} style={on ? undefined : { borderColor: "var(--border)" }}>
            <PlatformIcon platform={p.platform} /> {p.name} {on && <Icon name="check" className="text-brand-600" />}
          </button>); })}
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="post-text">نص المنشور</label>
        <textarea id="post-text" rows={7} className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب ما تريد نشره…" />
        <div className="mt-1 flex justify-between text-xs"><a href="/dashboard/posts" className="font-bold text-brand-600 hover:underline"><Icon name="write" /> اكتبه لي</a><span className={text.length > max ? "font-bold text-red-600" : "faint"}>{text.length}/{max}</span></div>
      </div>
      <div className="mt-4">
        <div className="label">الصور {ig ? "(مطلوبة لإنستغرام)" : "(اختياري)"}</div>
        <div className="flex flex-wrap gap-2">
          {images.map((im, i) => (
            <div key={im.url} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.url} alt={`صورة ${i + 1}`} className={`h-24 w-24 rounded-xl object-cover ${ig && !igRatioOk(im) ? "ring-2 ring-amber-500" : ""}`} />
              <button type="button" aria-label={`حذف الصورة ${i + 1}`} onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-xs text-white"><Icon name="x" /></button>
              {i > 0 && <button type="button" aria-label={`اجعل الصورة ${i + 1} الأولى`} onClick={() => setImages([im, ...images.filter((_, j) => j !== i)])} className="absolute bottom-1 start-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] text-white">الأولى</button>}
            </div>
          ))}
          {images.length < MAX_IMAGES && <button type="button" onClick={() => file.current?.click()} disabled={busy} className="muted grid h-24 w-24 place-items-center rounded-xl border-2 border-dashed text-xs" style={{ borderColor: "var(--border)" }}><span className="text-center"><Icon name="upload" className="mx-auto mb-1 text-xl" />{busy ? "جارٍ الرفع…" : "أضف صورة"}</span></button>}
          <input ref={file} type="file" multiple accept="image/*" className="hidden" onChange={(e) => { if (e.target.files?.length) add(e.target.files); e.target.value = ""; }} />
        </div>
        {imgErr && <p className="mt-2 text-sm text-red-600">{imgErr}</p>}
        {badRatio && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">إحدى الصور أطول أو أعرض مما يقبله إنستغرام. <button type="button" onClick={fit} disabled={busy} className="font-bold underline">ضبط المقاس بحواف بيضاء</button></div>}
      </div>
      <div className="mt-4"><label className="label" htmlFor="post-name">اسم المنشور (يظهر لك فقط، اختياري)</label><input id="post-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: عرض الفساتين - رمضان" /></div>
    </Section>
    <Section n={2} title="متى يُنشر؟">
      <div className="inline-flex rounded-xl p-1" style={{ background: "var(--surface-2)" }}>
        {([[false, "الآن"], [true, "في موعد محدد"]] as const).map(([v, l]) => <button key={l} type="button" aria-pressed={timed === v} onClick={() => { setTimed(v); if (v && !when) setWhen(quick[0][1]); }} className={`rounded-lg px-4 py-1.5 text-sm font-medium ${timed === v ? "bg-[var(--surface)] shadow" : "muted"}`}>{l}</button>)}
      </div>
      {timed && <div className="mt-4 space-y-3">
        <div className="flex flex-wrap gap-2">{quick.map(([l, v]) => <button key={v} type="button" onClick={() => setWhen(v)} className={`chip ${when === v ? "chip-on" : ""}`}>{l}</button>)}</div>
        <input type="datetime-local" aria-label="موعد النشر" className="input sm:max-w-xs" dir="ltr" value={when} min={libya(Date.now())} onChange={(e) => setWhen(e.target.value)} />
        <p className="faint text-xs">{when && <b>{whenLabel(when)} · </b>}بتوقيت ليبيا. قد يتأخر النشر دقيقة أو دقيقتين.</p>
      </div>}
    </Section>
  </>;

  const preview = <div className="mb-4 overflow-hidden rounded-xl border text-sm" style={{ borderColor: "var(--border)" }}>
    <div className="flex items-center gap-2 p-3"><PlatformIcon platform={chosen[0]?.platform ?? "facebook"} /><div className="min-w-0"><b className="block truncate">{chosen[0]?.name ?? "صفحتك"}</b><span className="faint text-xs">{timed && when ? whenLabel(when) : "الآن"}</span></div></div>
    {text && <p className="line-clamp-6 whitespace-pre-wrap px-3 pb-3">{text}</p>}
    {images.length > 0 && <div className={`grid gap-0.5 ${images.length > 1 ? "grid-cols-2" : ""}`}>{images.slice(0, 4).map((im, i) => <div key={im.url} className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={im.url} alt="" className="aspect-square w-full object-cover" />{i === 3 && images.length > 4 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-xl font-bold text-white">+{images.length - 4}</span>}</div>)}</div>}
    {!text && !images.length && <p className="faint px-3 pb-3">اكتب النص ليظهر هنا</p>}
  </div>;

  const fill = { publicReply: true, replyVariants: [], privateReply: true, dmMessage: "", keywords: [], oncePerUser: true, delaySeconds: 0 };
  return <RuleEditor pages={[]} templates={templates} suggest={suggest} blank={blank} ai={ai} interactive={interactive}
    initial={initial?.reply ? { ...fill, ...initial.reply, id: "", pageId: "", postId: "", pageName: "", platform: "" } : undefined}
    compose={{
      sections, preview, replyOn, setReplyOn, replyAllowed, platform: platforms.length === 1 ? platforms[0] : "facebook",
      ready: !busy && !problem && (!timed || !!when),
      submitLabel: initial ? "حفظ التعديلات" : timed ? <><Icon name="calendar" /> جدولة المنشور</> : <><Icon name="send" /> نشر الآن</>,
      onSubmit: async (reply) => {
        const r = await savePost({ id: initial?.id, name, text, images, pageIds: sel, when: timed ? when : null, reply });
        if (!r.error) { router.push(`/dashboard/publish?${timed ? "scheduled" : "posted"}=1`); router.refresh(); }
        return r;
      },
    }} />;
}
