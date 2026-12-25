// عامل خدمة بسيط: يجعل التطبيق قابلاً للتثبيت، ويعرض صفحة بديلة عند انقطاع الإنترنت.
// لا نخزّن صفحات لوحة التحكم (بيانات خاصة ومتغيرة) — فقط الأيقونات والصفحة البديلة.
const CACHE = "oneclick-v2";
const OFFLINE = "/offline.html";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

// إشعارات الهاتف
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "One Click", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "One Click", {
    body: d.body || "", icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", dir: "rtl", lang: "ar",
    tag: d.tag, data: { url: d.url || "/dashboard" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/dashboard";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
