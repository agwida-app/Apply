"use client";
import { useState } from "react";
import { normalizeLoose } from "@/lib/text";
import { SearchBox } from "./SearchBox";

/** شبكة بطاقات مع بحث فوري. المطابقة لا تتأثر بالهمزات والتشكيل، وكل كلمة تُبحث وحدها */
export function SearchGrid({ items, placeholder }: { items: { id: string; text: string; node: React.ReactNode }[]; placeholder: string }) {
  const [q, setQ] = useState("");
  const words = normalizeLoose(q).split(" ").filter(Boolean);
  const shown = items.filter((i) => { const t = normalizeLoose(i.text); return words.every((w) => t.includes(w)); });
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchBox value={q} onChange={setQ} placeholder={placeholder} className="w-full sm:max-w-md" />
        {q.trim() && <span className="muted text-sm" role="status">{shown.length} من {items.length}</span>}
      </div>
      {shown.length === 0 && <div className="card muted py-10 text-center text-sm">لا يوجد منشور يطابق «{q}».</div>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map((i) => <div key={i.id} className="grid min-w-0">{i.node}</div>)}</div>
    </>
  );
}
