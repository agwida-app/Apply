"use client";
import { useEffect, useState } from "react";

export function Countdown({ until }: { until: string }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => { const t = () => setLeft(new Date(until).getTime() - Date.now()); t(); const i = setInterval(t, 1000); return () => clearInterval(i); }, [until]);
  if (left == null || left <= 0) return null;
  const h = Math.floor(left / 3600e3), m = Math.floor((left % 3600e3) / 60e3), s = Math.floor((left % 60e3) / 1000);
  const p = (x: number) => String(x).padStart(2, "0");
  return <span dir="ltr" className="tabular-nums">{h > 47 ? `${Math.floor(h / 24)}d ` : ""}{p(h > 47 ? h % 24 : h)}:{p(m)}:{p(s)}</span>;
}
