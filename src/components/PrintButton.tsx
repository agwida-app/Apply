"use client";
import { Icon } from "@/components/Icon";
export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className="btn-primary"><Icon name="download" /> حفظ PDF / طباعة</button>;
}
