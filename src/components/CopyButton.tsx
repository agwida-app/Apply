"use client";
import { Icon } from "@/components/Icon";
import { useState } from "react";

export function CopyButton({ text, label = "نسخ" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn-ghost shrink-0" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); } catch {} }}>
      {done ? <><Icon name="check" /> تم النسخ</> : label}
    </button>
  );
}
