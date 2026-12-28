"use client";
import { Icon } from "@/components/Icon";
import { useState, useTransition } from "react";
import Link from "next/link";
import { generatePosts } from "@/app/dashboard/post-actions";

type P = { id: string; name: string; price: number; oldPrice: number | null; description: string | null; options: string | null };
const STYLES = [["libyan", "ليبي عامي"], ["fusha", "فصحى"], ["offer", "عرض وتخفيض"]] as const;

export function PostWriter({ products, canPublish }: { products: P[]; canPublish: boolean }) {
  const [f, setF] = useState({ product: "", price: "", oldPrice: "", options: "", details: "" });
  const [style, setStyle] = useState<"libyan" | "fusha" | "offer">("libyan");
  const [posts, setPosts] = useState<string[]>([]);
  const [i, setI] = useState(0);
  const [ai, setAi] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const fromProduct = (id: string) => {
    const p = products.find((x) => x.id === id);
    if (p) setF({ product: p.name, price: String(p.price), oldPrice: p.oldPrice ? String(p.oldPrice) : "", options: p.options ?? "", details: p.description ?? "" });
  };
  const run = () => start(async () => {
    setErr(null);
    const r = await generatePosts({ ...f, style });
    if ("error" in r && r.error) return setErr(r.error);
    if ("posts" in r) { setPosts(r.posts); setI(0); setAi(r.ai); }
  });
  const copy = async () => { await navigator.clipboard.writeText(posts[i]); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card min-w-0 space-y-3">
        {products.length > 0 && (
          <div><label className="label">من منتجاتك</label>
            <select className="input" defaultValue="" onChange={(e) => fromProduct(e.target.value)}><option value="">— اختر منتجاً أو اكتب يدوياً —</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.price} د.ل</option>)}</select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2"><label className="label">المنتج</label><input className="input" value={f.product} onChange={set("product")} placeholder="حذاء رياضي" /></div>
          <div><label className="label">السعر (د.ل)</label><input className="input" dir="ltr" inputMode="decimal" value={f.price} onChange={set("price")} placeholder="145" /></div>
          <div><label className="label">قبل الخصم (اختياري)</label><input className="input" dir="ltr" inputMode="decimal" value={f.oldPrice} onChange={set("oldPrice")} /></div>
          <div className="col-span-2"><label className="label">المقاسات / الألوان (اختياري)</label><input className="input" value={f.options} onChange={set("options")} placeholder="39 إلى 45، أسود وأبيض" /></div>
          <div className="col-span-2"><label className="label">مميزات (اختياري)</label><textarea className="input h-20" value={f.details} onChange={set("details")} placeholder="خفيف ومريح، يصلح للمشي والجيم" /></div>
        </div>
        <div><div className="label">الأسلوب</div><div className="flex flex-wrap gap-2">{STYLES.map(([k, l]) => <button key={k} type="button" onClick={() => setStyle(k)} className={`chip ${style === k ? "chip-on" : ""}`}>{l}</button>)}</div></div>
        <button type="button" className="btn-primary w-full" disabled={pending} onClick={run}>{pending ? "جارٍ الكتابة…" : <><Icon name="sparkles" /> اكتب لي المنشور</>}</button>
        {err && <p className="text-sm text-red-600">{err}</p>}
      </div>
      <div className="card min-w-0">
        {posts.length === 0 ? (
          <div className="muted grid h-full min-h-48 place-items-center text-center text-sm">اكتب بيانات المنتج واضغط «اكتب لي المنشور»<br />ستحصل على 3 نسخ مختلفة تختار منها</div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between"><b>النسخة {i + 1} من {posts.length}</b>
              <div className="flex gap-1"><button className="chip px-2" aria-label="السابقة" onClick={() => setI((i + posts.length - 1) % posts.length)}><Icon name="right" /></button><button className="chip px-2" aria-label="التالية" onClick={() => setI((i + 1) % posts.length)}><Icon name="left" /></button></div></div>
            <p className="whitespace-pre-line rounded-xl p-3 text-sm leading-7" style={{ background: "var(--surface-2)" }}>{posts[i]}</p>
            <div className="grid grid-cols-3 gap-2">
              <button className="chip" onClick={copy}>{copied ? <><Icon name="check" /> نُسخ</> : <><Icon name="copy" /> نسخ</>}</button>
              <button className="chip" onClick={run} disabled={pending}><Icon name="refresh" /> أخرى</button>
              {canPublish ? <Link href="/dashboard/publish/new" onClick={() => sessionStorage.setItem("draftPost", posts[i])} className="chip chip-on text-center"><Icon name="calendar" /> نشر أو جدولة</Link>
              : <Link href="/dashboard/rules/new" className="chip chip-on text-center"><Icon name="zap" /> رد تلقائي</Link>}
            </div>
            <p className="faint text-xs">{ai ? "كُتب بالذكاء الاصطناعي. راجع النص قبل النشر." : "كُتب من قوالب جاهزة. فعّل الرد الذكي لنسخ أكثر تنوعاً."}</p>
          </div>
        )}
      </div>
    </div>
  );
}
