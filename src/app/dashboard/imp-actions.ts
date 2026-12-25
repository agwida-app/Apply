"use server";
import { redirect } from "next/navigation";
import { getSession, setSession } from "@/lib/session";

export async function stopImpersonation() {
  const s = await getSession();
  if (!s || s.role !== "client" || !s.imp) redirect("/dashboard");
  await setSession({ role: "admin" });
  redirect(`/admin/clients/${s.userId}`);
}
