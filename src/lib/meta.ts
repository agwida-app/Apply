/**
 * عميل Meta Graph API (فيسبوك + إنستغرام) مع وضع تجريبي.
 * التوكنات التي تبدأ بـ "demo:" لا تتصل بفيسبوك إطلاقاً.
 */
const GRAPH = () => `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || "v21.0"}`;

export class MetaError extends Error {
  constructor(message: string, public code?: number, public subcode?: number) {
    super(message);
  }
  /** التوكن منتهي أو تم سحب الصلاحية: يجب على العميل إعادة الربط */
  get isAuthError() {
    return this.code === 190 || this.code === 102 || this.code === 10 || this.code === 200;
  }
}

export const isDemoMode = () => process.env.DEMO_MODE === "true";
const isDemoToken = (t: string) => t.startsWith("demo:");

export async function graph<T>(path: string, token: string, init?: { method?: string; body?: Record<string, unknown>; query?: Record<string, string> }): Promise<T> {
  const url = new URL(GRAPH() + path);
  for (const [k, v] of Object.entries(init?.query ?? {})) url.searchParams.set(k, v);
  url.searchParams.set("access_token", token);
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) {
    const e = json.error ?? {};
    throw new MetaError(e.message ?? `Graph API ${res.status}`, e.code, e.error_subcode);
  }
  return json as T;
}

// ---------- OAuth ----------
export const OAUTH_SCOPES = [
  "public_profile", "email",
  "pages_show_list", "pages_read_engagement", "pages_read_user_content",
  "pages_manage_metadata", "pages_manage_engagement", "pages_messaging",
  "instagram_basic", "instagram_manage_comments", "instagram_manage_messages",
  "business_management",
];

/** يُطلبان من زر «منح إذن النشر» فقط: إضافتهما لتسجيل الدخول توقفه إن لم يكونا مفعّلين في تطبيق Meta */
export const PUBLISH_SCOPES = ["pages_manage_posts", "instagram_content_publish"];

export function oauthUrl(state: string, extra: string[] = []) {
  const u = new URL(`https://www.facebook.com/${process.env.META_GRAPH_VERSION || "v21.0"}/dialog/oauth`);
  u.searchParams.set("client_id", process.env.META_APP_ID!);
  u.searchParams.set("redirect_uri", `${process.env.APP_URL}/api/auth/facebook/callback`);
  u.searchParams.set("state", state);
  u.searchParams.set("scope", [...OAUTH_SCOPES, ...extra].join(","));
  if (extra.length) u.searchParams.set("auth_type", "rerequest"); // ليظهر الطلب حتى لو رفضه سابقاً
  return u.toString();
}

/** صلاحيات النشر التي لم يمنحها العميل بعد. null = تعذر الفحص */
export async function missingPublishScopes(userToken: string, platforms: string[]): Promise<string[] | null> {
  if (isDemoToken(userToken)) return [];
  try {
    const r = await graph<{ data: { permission: string; status: string }[] }>("/me/permissions", userToken);
    const need = [platforms.includes("facebook") && PUBLISH_SCOPES[0], platforms.includes("instagram") && PUBLISH_SCOPES[1]].filter(Boolean) as string[];
    return need.filter((s) => !r.data.some((p) => p.permission === s && p.status === "granted"));
  } catch { return null; }
}

export async function exchangeCode(code: string) {
  const short = await graph<{ access_token: string }>("/oauth/access_token", "", {
    query: {
      client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!,
      redirect_uri: `${process.env.APP_URL}/api/auth/facebook/callback`, code,
    },
  });
  // تحويل إلى توكن طويل الأمد (60 يوم) - وتوكنات الصفحات المستخرجة منه لا تنتهي
  const long = await graph<{ access_token: string }>("/oauth/access_token", "", {
    query: {
      grant_type: "fb_exchange_token", client_id: process.env.META_APP_ID!,
      client_secret: process.env.META_APP_SECRET!, fb_exchange_token: short.access_token,
    },
  });
  return long.access_token;
}

export async function getMe(userToken: string) {
  if (isDemoToken(userToken)) return { id: "demo-user", name: "عميل تجريبي", email: "demo@example.com", picture: null as string | null };
  const me = await graph<{ id: string; name: string; email?: string; picture?: { data: { url: string } } }>(
    "/me", userToken, { query: { fields: "id,name,email,picture.type(large)" } });
  return { id: me.id, name: me.name, email: me.email ?? null, picture: me.picture?.data.url ?? null };
}

export type ManagedAccount = {
  platform: "facebook" | "instagram";
  externalId: string;
  fbPageId: string;
  name: string;
  picture: string | null;
  accessToken: string;
};

/** كل الصفحات التي يديرها المستخدم + حسابات إنستغرام التجارية المرتبطة بها */
export async function getManagedAccounts(userToken: string): Promise<ManagedAccount[]> {
  if (isDemoToken(userToken)) return DEMO_ACCOUNTS;
  type P = { id: string; name: string; access_token: string; picture?: { data: { url: string } };
    instagram_business_account?: { id: string; username: string; profile_picture_url?: string } };
  const out: ManagedAccount[] = [];
  let next: string | null = "/me/accounts";
  let after: string | undefined;
  while (next) {
    const res: { data: P[]; paging?: { cursors?: { after?: string }; next?: string } } = await graph(next, userToken, {
      query: { fields: "id,name,access_token,picture,instagram_business_account{id,username,profile_picture_url}", limit: "100", ...(after ? { after } : {}) },
    });
    for (const p of res.data) {
      out.push({ platform: "facebook", externalId: p.id, fbPageId: p.id, name: p.name, picture: p.picture?.data.url ?? null, accessToken: p.access_token });
      const ig = p.instagram_business_account;
      if (ig) out.push({ platform: "instagram", externalId: ig.id, fbPageId: p.id, name: `@${ig.username}`, picture: ig.profile_picture_url ?? null, accessToken: p.access_token });
    }
    after = res.paging?.cursors?.after;
    next = res.paging?.next && after ? "/me/accounts" : null;
  }
  return out;
}

/** اشتراك الصفحة في Webhooks حتى تصلنا التعليقات */
export async function subscribePage(fbPageId: string, pageToken: string) {
  if (isDemoToken(pageToken)) return;
  await graph(`/${fbPageId}/subscribed_apps`, pageToken, { method: "POST", query: { subscribed_fields: "feed,messages,messaging_postbacks" } });
}

export async function unsubscribePage(fbPageId: string, pageToken: string) {
  if (isDemoToken(pageToken)) return;
  await graph(`/${fbPageId}/subscribed_apps`, pageToken, { method: "DELETE" }).catch(() => {});
}

// ---------- المنشورات ----------
export type Post = { id: string; text: string; image: string | null; permalink: string | null; createdAt: string };

export async function listPosts(acc: { platform: string; externalId: string; accessToken: string }, limit = 25): Promise<Post[]> {
  if (isDemoToken(acc.accessToken)) return DEMO_POSTS.map((p) => ({ ...p, id: `${acc.externalId}_${p.id}` }));
  if (acc.platform === "instagram") {
    const r = await graph<{ data: { id: string; caption?: string; media_url?: string; thumbnail_url?: string; permalink: string; timestamp: string }[] }>(
      `/${acc.externalId}/media`, acc.accessToken, { query: { fields: "id,caption,media_url,thumbnail_url,permalink,timestamp", limit: String(limit) } });
    return r.data.map((m) => ({ id: m.id, text: m.caption ?? "", image: m.thumbnail_url ?? m.media_url ?? null, permalink: m.permalink, createdAt: m.timestamp }));
  }
  const r = await graph<{ data: { id: string; message?: string; full_picture?: string; permalink_url?: string; created_time: string }[] }>(
    `/${acc.externalId}/posts`, acc.accessToken, { query: { fields: "id,message,full_picture,permalink_url,created_time", limit: String(limit) } });
  return r.data.map((p) => ({ id: p.id, text: p.message ?? "", image: p.full_picture ?? null, permalink: p.permalink_url ?? null, createdAt: p.created_time }));
}

const isFbHost = (h: string) => /^(?:[a-z0-9-]+\.)*(?:facebook\.com|fb\.watch|fb\.com)$/i.test(h);

/** روابط زر «مشاركة» (facebook.com/share/p/...) مختصرة ولا تحوي معرّف المنشور: نتتبع التحويل داخل نطاقات فيسبوك فقط */
export async function resolveFbShareUrl(raw: string): Promise<string> {
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { return raw; }
  if (!isFbHost(url.hostname) || !(/^\/share\//.test(url.pathname) || /fb\.watch$/i.test(url.hostname))) return raw;
  try {
    for (let i = 0; i < 5; i++) {
      url.protocol = "https:";
      const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6000), headers: { "User-Agent": "Mozilla/5.0" } });
      const loc = r.headers.get("location");
      if (r.status < 300 || r.status >= 400 || !loc) break;
      const next = new URL(loc, url);
      if (!isFbHost(next.hostname)) break;
      // صفحة الدخول تحمل الرابط الأصلي في next
      const after = /^\/login/.test(next.pathname) ? next.searchParams.get("next") : null;
      if (after) { const a = new URL(after, next); if (isFbHost(a.hostname)) url = a; break; }
      url = next;
    }
  } catch { /* نكمل بما وصلنا إليه */ }
  return url.toString();
}

/** إيجاد منشور من رابطه: نجرب استخراج المعرّف ثم نطابق مع آخر المنشورات */
export async function findPostByUrl(acc: { platform: string; externalId: string; accessToken: string }, rawUrl: string): Promise<Post | null> {
  const url = acc.platform === "facebook" && !isDemoToken(acc.accessToken) ? await resolveFbShareUrl(rawUrl.trim()) : rawUrl.trim();
  const posts = await listPosts(acc, 100);
  const norm = (s: string) => s.replace(/^https?:\/\/(www\.|m\.|web\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  const target = norm(url);
  const byLink = posts.find((p) => p.permalink && norm(p.permalink) === target);
  if (byLink) return byLink;

  if (acc.platform === "instagram") {
    const code = url.match(/instagram\.com\/(?:p|reel|tv)\/([^/?#]+)/)?.[1];
    return code ? posts.find((p) => p.permalink?.includes(`/${code}`)) ?? null : null;
  }
  const candidates = [
    url.match(/story_fbid=(\d+)/)?.[1], url.match(/fbid=(\d+)/)?.[1],
    url.match(/\/posts\/(?:[^/?#]+\/)?(\d+)/)?.[1], url.match(/\/videos\/(\d+)/)?.[1],
    url.match(/\/permalink\/(\d+)/)?.[1], url.match(/\/reel\/(\d+)/)?.[1],
    url.match(/pfbid[A-Za-z0-9]+/)?.[0],
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    const hit = posts.find((p) => p.id === c || p.id.endsWith(`_${c}`));
    if (hit) return hit;
  }
  if (candidates[0] && !isDemoToken(acc.accessToken)) {
    try {
      const p = await graph<{ id: string; message?: string; full_picture?: string; permalink_url?: string; created_time: string }>(
        `/${acc.externalId}_${candidates[0]}`, acc.accessToken, { query: { fields: "id,message,full_picture,permalink_url,created_time" } });
      return { id: p.id, text: p.message ?? "", image: p.full_picture ?? null, permalink: p.permalink_url ?? null, createdAt: p.created_time };
    } catch { /* المنشور ليس لهذه الصفحة */ }
  }
  return null;
}

// ---------- النشر ----------
/** فشل قبل خطوة النشر الأخيرة: لم يظهر شيء للناس، فإعادة المحاولة آمنة */
export class NotPublishedError extends Error {
  constructor(message: string, public retryable: boolean, public auth = false) { super(message); }
}
/** انقطع الاتصال أثناء خطوة النشر الأخيرة: قد يكون المنشور ظهر، فلا نعيد المحاولة تلقائياً */
export class UncertainPublishError extends Error {}

const TRANSIENT = [1, 2, 4, 17, 32, 613];
const RATE_LIMIT = [4, 17, 32, 613];
const before = async <T,>(fn: () => Promise<T>) => {
  try { return await fn(); } catch (e) {
    if (e instanceof MetaError) throw new NotPublishedError(e.message, e.code === undefined || TRANSIENT.includes(e.code), e.isAuthError);
    throw new NotPublishedError(e instanceof Error ? e.message : String(e), true);
  }
};
const commit = async <T,>(fn: () => Promise<T>) => {
  try { return await fn(); } catch (e) {
    if (e instanceof MetaError && e.code !== undefined && ![1, 2].includes(e.code)) throw new NotPublishedError(e.message, RATE_LIMIT.includes(e.code), e.isAuthError);
    throw new UncertainPublishError(e instanceof Error ? e.message : String(e));
  }
};

/** ينشر منشوراً ويعيد معرّفه بالشكل الذي تصل به تعليقاته في الـ Webhook */
export async function publishPost(acc: { platform: string; externalId: string; accessToken: string }, post: { text: string; images: string[] }, wait = 2000): Promise<{ id: string; permalink: string | null }> {
  const { accessToken: t, externalId: id } = acc;
  if (isDemoToken(t)) return { id: `${id}_pub${Date.now()}${Math.floor(Math.random() * 1000)}`, permalink: null };
  const permalink = (pid: string, field: string) => graph<Record<string, string>>(`/${pid}`, t, { query: { fields: field } }).then((r) => r[field] ?? null).catch(() => null);

  if (acc.platform === "instagram") {
    if (!post.images.length) throw new NotPublishedError("إنستغرام لا يقبل منشوراً بلا صورة", false);
    const container = (body: Record<string, unknown>) => before(() => graph<{ id: string }>(`/${id}/media`, t, { method: "POST", body })).then((r) => r.id);
    const ready = async (cid: string) => {
      for (let i = 0; i < 12; i++) {
        const s = await before(() => graph<{ status_code: string; status?: string }>(`/${cid}`, t, { query: { fields: "status_code,status" } }));
        if (s.status_code === "FINISHED") return;
        if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new NotPublishedError(`إنستغرام رفض الصورة: ${s.status ?? s.status_code}`, false);
        await new Promise((r) => setTimeout(r, wait));
      }
      throw new NotPublishedError("إنستغرام ما زال يجهّز الصورة", true);
    };
    let cid: string;
    if (post.images.length === 1) cid = await container({ image_url: post.images[0], caption: post.text });
    else {
      const children = await Promise.all(post.images.map((u) => container({ image_url: u, is_carousel_item: true })));
      for (const c of children) await ready(c);
      cid = await container({ media_type: "CAROUSEL", children: children.join(","), caption: post.text });
    }
    await ready(cid);
    const r = await commit(() => graph<{ id: string }>(`/${id}/media_publish`, t, { method: "POST", body: { creation_id: cid } }));
    return { id: r.id, permalink: await permalink(r.id, "permalink") };
  }

  // فيسبوك: نرفع الصور غير منشورة ثم ننشرها مع النص في خطوة واحدة
  const photos = await Promise.all(post.images.map((url) => before(() => graph<{ id: string }>(`/${id}/photos`, t, { method: "POST", body: { url, published: false } }))));
  const r = await commit(() => graph<{ id: string }>(`/${id}/feed`, t, {
    method: "POST", body: { ...(post.text ? { message: post.text } : {}), ...(photos.length ? { attached_media: photos.map((p) => ({ media_fbid: p.id })) } : {}) },
  }));
  return { id: r.id, permalink: await permalink(r.id, "permalink_url") };
}

// ---------- الردود ----------
export async function replyPublic(acc: { platform: string; accessToken: string }, commentId: string, message: string) {
  if (isDemoToken(acc.accessToken)) return;
  if (acc.platform === "instagram") await graph(`/${commentId}/replies`, acc.accessToken, { method: "POST", body: { message } });
  else await graph(`/${commentId}/comments`, acc.accessToken, { method: "POST", body: { message } });
}

/** رد خاص (Private Reply): رسالة واحدة فقط لكل تعليق، وخلال 7 أيام من التعليق */
export async function replyPrivate(acc: { fbPageId: string; accessToken: string }, commentId: string, text: string) {
  if (isDemoToken(acc.accessToken)) return;
  await graph(`/${acc.fbPageId}/messages`, acc.accessToken, {
    method: "POST", body: { recipient: { comment_id: commentId }, message: { text } },
  });
}

/** إرسال رسالة عبر Send API: لزبون (PSID/IGSID) أو كرد خاص على تعليق (comment_id) */
export async function sendMessage(acc: { fbPageId: string; accessToken: string }, recipient: { id: string } | { comment_id: string }, message: Record<string, unknown>) {
  if (isDemoToken(acc.accessToken)) return;
  await graph(`/${acc.fbPageId}/messages`, acc.accessToken, {
    method: "POST",
    body: { recipient, message, ...("id" in recipient ? { messaging_type: "RESPONSE" } : {}) },
  });
}

/** اسم الزبون الذي راسل الصفحة. يرجع null إن لم تسمح Meta بقراءته */
export async function contactName(acc: { platform: string; accessToken: string }, id: string): Promise<string | null> {
  if (isDemoToken(acc.accessToken)) return "سارة";
  const field = acc.platform === "instagram" ? "name" : "first_name";
  const r = await graph<{ name?: string; first_name?: string }>(`/${id}`, acc.accessToken, { query: { fields: field } }).catch(() => null);
  return r?.first_name ?? r?.name ?? null;
}

// ---------- بيانات تجريبية ----------
const DEMO_ACCOUNTS: ManagedAccount[] = [
  { platform: "facebook", externalId: "demo-page-1", fbPageId: "demo-page-1", name: "متجر الأناقة (تجريبي)", picture: null, accessToken: "demo:page1" },
  { platform: "instagram", externalId: "demo-ig-1", fbPageId: "demo-page-1", name: "@elegance.store (تجريبي)", picture: null, accessToken: "demo:page1" },
];
const DEMO_POSTS: Post[] = [
  { id: "1001", text: "🔥 تخفيضات نهاية الموسم! خصم 50% على كل الفساتين. علّق \"السعر\" ونرسلك التفاصيل على الخاص", image: null, permalink: "https://facebook.com/demo/posts/1001", createdAt: new Date().toISOString() },
  { id: "1002", text: "وصلت المجموعة الجديدة من الحقائب 👜 علّق بكلمة \"تم\" ليصلك الكتالوج", image: null, permalink: "https://facebook.com/demo/posts/1002", createdAt: new Date(Date.now() - 86400e3).toISOString() },
  { id: "1003", text: "مسابقة! علّق بلونك المفضل وادخل السحب على قسيمة شرائية 🎁", image: null, permalink: "https://facebook.com/demo/posts/1003", createdAt: new Date(Date.now() - 3 * 86400e3).toISOString() },
];

/** إخفاء تعليق (يبقى ظاهراً لكاتبه وأصدقائه فقط في فيسبوك، ومخفياً للجميع في إنستغرام) */
export async function hideComment(acc: { platform: string; accessToken: string }, commentId: string) {
  if (isDemoToken(acc.accessToken)) return;
  await graph(`/${commentId}`, acc.accessToken, { method: "POST", body: acc.platform === "instagram" ? { hide: true } : { is_hidden: true } });
}
