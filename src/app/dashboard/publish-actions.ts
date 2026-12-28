"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { featureOn } from "@/lib/feature-gate";
import { FEATURE_OFF_MSG } from "@/lib/features";
import { missingPublishScopes } from "@/lib/meta";
import { hasActiveSubscription, limitsFor } from "@/lib/plans";
import { runPost } from "@/lib/publish";
import { postProblem, type PostImage } from "@/lib/publish-rules";
import { buildRuleData, type ReplyInput } from "@/lib/rule-input";
import { requireUser } from "@/lib/session";
import { syncSettings } from "@/lib/settings";

export type PostInput = { id?: string; name: string; text: string; images: PostImage[]; pageIds: string[]; when: string | null; reply: ReplyInput | null };
const done = () => revalidatePath("/dashboard", "layout");

export async function savePost(input: PostInput): Promise<{ error?: string; id?: string }> {
  const user = await requireUser();
  if (!(await featureOn("publish"))) return { error: FEATURE_OFF_MSG };
  await syncSettings();
  if (!hasActiveSubscription(user)) return { error: "اشتراكك غير نشط. جدّد الاشتراك لتتمكن من النشر." };

  const pages = await db.page.findMany({ where: { id: { in: input.pageIds.slice(0, 50) }, userId: user.id, active: true, platform: { in: ["facebook", "instagram"] } } });
  const text = input.text.trim();
  const images = input.images.map((i) => ({ url: String(i.url), w: Number(i.w) || 1, h: Number(i.h) || 1 }));
  const platforms = [...new Set(pages.map((p) => p.platform))];
  const problem = postProblem({ text, images, platforms });
  if (problem) return { error: problem };
  // الصور من رفع العميل نفسه فقط
  const prefix = `${process.env.APP_URL}/api/media/`;
  const ids = images.map((i) => (i.url.startsWith(prefix) ? i.url.slice(prefix.length) : ""));
  if (ids.includes("") || (await db.media.count({ where: { id: { in: ids }, userId: user.id } })) !== new Set(ids).size) return { error: "تعذر قراءة إحدى الصور، ارفعها من جديد." };

  const now = Date.now();
  let at = new Date(now);
  if (input.when) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(input.when)) return { error: "اختر يوم وساعة النشر." };
    at = new Date(`${input.when}:00+02:00`); // توقيت ليبيا
    if (isNaN(at.getTime()) || at.getTime() < now + 60_000) return { error: "موعد النشر مضى. اختر وقتاً قادماً." };
    if (at.getTime() > now + 180 * 86400e3) return { error: "أبعد موعد للجدولة هو 6 أشهر." };
  }

  if (input.reply) {
    if (!(await featureOn("comments"))) input.reply = null;
    else {
      const built = await buildRuleData(user.id, "facebook", input.reply);
      if ("error" in built) return { error: built.error };
      // نحسب الردود النشطة والمنشورات المجدولة التي ستنشئ ردوداً
      const [active, waiting] = await Promise.all([
        db.rule.count({ where: { userId: user.id, enabled: true } }),
        db.postTarget.count({ where: { status: "pending", post: { userId: user.id, reply: { not: null }, status: "scheduled", ...(input.id ? { id: { not: input.id } } : {}) } } }),
      ]);
      const max = limitsFor(user).rules;
      if (active + waiting + pages.length > max) return { error: `الرد التلقائي على هذا المنشور يتجاوز حد باقتك (${max} منشور نشط، منها ${waiting} مجدول). أوقف رداً آخر، أو أوقف خيار الرد التلقائي هنا، أو رقِّ باقتك.` };
    }
  }

  if (user.fbUserToken) {
    const missing = await missingPublishScopes(decrypt(user.fbUserToken), platforms);
    if (missing?.length) return { error: "يلزم إذن النشر من فيسبوك أولاً. اضغط «منح إذن النشر» أعلى صفحة «النشر والجدولة»." };
  }

  const data = { name: input.name.trim().slice(0, 100) || null, text, images: JSON.stringify(images), reply: input.reply ? JSON.stringify(input.reply) : null, scheduledAt: at };
  const targets = { create: pages.map((p) => ({ pageId: p.id })) };
  let id = input.id;
  if (id) {
    // التعديل مسموح ما دام لم يُنشر في أي حساب
    const ok = await db.$transaction(async (tx) => {
      const hit = await tx.scheduledPost.updateMany({ where: { id, userId: user.id, status: "scheduled", targets: { every: { status: "pending", attempts: 0 } } }, data });
      if (!hit.count) return false;
      await tx.postTarget.deleteMany({ where: { postId: id } });
      await tx.scheduledPost.update({ where: { id }, data: { targets } });
      return true;
    });
    if (!ok) return { error: "بدأ نشر هذا المنشور، فلا يمكن تعديله." };
  } else id = (await db.scheduledPost.create({ data: { ...data, userId: user.id, targets } })).id;

  if (!input.when) await runPost(id!);
  done();
  return { id };
}

const own = async (f: FormData) => { const user = await requireUser(); return { userId: user.id, id: String(f.get("id")) }; };

export async function publishNow(f: FormData) {
  const w = await own(f);
  if (!(await featureOn("publish"))) return;
  const hit = await db.scheduledPost.updateMany({ where: { ...w, status: "scheduled" }, data: { scheduledAt: new Date() } });
  if (hit.count) await runPost(w.id);
  done();
}

/** يعيد نشر الحسابات التي فشلت فقط */
export async function retryPost(f: FormData) {
  const w = await own(f);
  if (!(await featureOn("publish"))) return;
  const hit = await db.scheduledPost.updateMany({ where: { ...w, status: { in: ["failed", "partial"] } }, data: { status: "scheduled", scheduledAt: new Date() } });
  if (hit.count) {
    await db.postTarget.updateMany({ where: { postId: w.id, status: "failed" }, data: { status: "pending", attempts: 0, error: null } });
    await runPost(w.id);
  }
  done();
}

/** يلغي المجدول أو يزيل المنشور من القائمة. لا يحذفه من فيسبوك أو إنستغرام */
export async function deletePost(f: FormData) {
  const w = await own(f);
  await db.scheduledPost.deleteMany({ where: { ...w, status: { not: "publishing" } } });
  done();
}
