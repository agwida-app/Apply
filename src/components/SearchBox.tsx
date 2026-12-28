"use client";
import { Icon } from "./Icon";

export function SearchBox({ value, onChange, placeholder, className = "" }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <span className="faint pointer-events-none absolute inset-y-0 start-3.5 grid place-items-center"><Icon name="search" /></span>
      <input type="text" role="searchbox" aria-label={placeholder} className="input !px-10" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" aria-label="مسح البحث" onClick={() => onChange("")} className="faint absolute inset-y-0 end-3 grid place-items-center hover:text-rose-600"><Icon name="x" /></button>}
    </div>
  );
}
