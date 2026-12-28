/** فحص حالة المزايا في الخادم */
import { redirect } from "next/navigation";
import type { FeatureId } from "./features";
import { getSettings } from "./settings";

export const featureFlags = async () => (await getSettings()).features;
export const featureOn = async (id: FeatureId) => (await featureFlags())[id];

/** للصفحات ونماذج العميل: يعيده للرئيسية إن كانت الميزة متوقفة */
export async function requireFeature(id: FeatureId) {
  if (!(await featureOn(id))) redirect(`/dashboard?off=${id}`);
}
