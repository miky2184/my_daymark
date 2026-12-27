/* My Daymark service worker. Hand-written, no build step (see ARCHITECTURE.md §5).
 *
 *  - /_next/static, /_next/image, /brand: cache-first (hashed names / stable brand images).
 *  - App pages (navigations): network-first; the last good copy is served offline.
 *    Pages never seen online fall back to /offline.
 *  - /api/*, RSC/prefetch requests, Server Actions, non-GET: never touched here.
 *    Next.js (experimental.useOffline) retries those itself when the network returns.
 *  - Cached pages contain the signed-in user's data: they are deleted on sign-out
 *    (message CLEAR_USER_DATA) and never shared across origins.
 *  - Web Push: shows reminders; a tap opens (or focuses) the page they point to.
 */
const VERSION = "v5";
const STATIC_CACHE = `daymark-static-${VERSION}`;
const PAGE_CACHE = `daymark-pages-${VERSION}`;
const PRECACHE = ["/offline", "/brand/v2/icon-192.png", "/brand/v2/mark.png"];
const APP_PAGES = /^\/(today|dashboard|habits(\/[^/]+(\/edit)?)?|goals(\/[^/]+(\/edit)?)?|analytics|summary|quick|library|settings)$/;
const STATIC_MAX = 300;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)));
  // The first install takes over at once; updates wait until the user reloads (see pwa-provider).
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, PAGE_CACHE]);
      for (const key of await caches.keys()) if (key.startsWith("daymark-") && !keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.origin && event.origin !== self.location.origin) return;
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type === "CLEAR_USER_DATA") event.waitUntil(caches.delete(PAGE_CACHE));
  // Warm the offline copies of the main pages right after install / sign-in.
  if (event.data?.type === "WARM" && Array.isArray(event.data.urls)) event.waitUntil(warm(event.data.urls));
});

async function warm(urls) {
  const cache = await caches.open(PAGE_CACHE);
  for (const u of urls.slice(0, 10)) {
    const url = new URL(u, self.location.origin);
    if (url.origin !== self.location.origin || !APP_PAGES.test(url.pathname)) continue;
    try {
      const res = await fetch(url.pathname, { credentials: "same-origin", redirect: "follow" });
      if (res.ok && !res.redirected) await cache.put(url.pathname, res);
    } catch {
      /* offline: nothing to warm */
    }
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (req.headers.get("RSC") || req.headers.get("Next-Router-Prefetch") || url.searchParams.has("_rsc")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/_next/image") || url.pathname.startsWith("/brand/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (req.mode === "navigate") event.respondWith(networkFirstPage(req, url));
});

async function cacheFirst(req) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    trim(cache);
  }
  return res;
}

async function networkFirstPage(req, url) {
  const key = url.pathname === "/" ? "/today" : url.pathname;
  const cacheable = APP_PAGES.test(key);
  try {
    const res = await fetch(req);
    // Only real pages: not redirects to /login, not errors.
    if (cacheable && res.ok && !res.redirected && res.type === "basic") {
      const cache = await caches.open(PAGE_CACHE);
      await cache.put(key, res.clone());
    }
    return res;
  } catch {
    const cache = await caches.open(PAGE_CACHE);
    const hit = cacheable ? await cache.match(key) : undefined;
    return hit ?? (await caches.match("/offline")) ?? Response.error();
  }
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - STATIC_MAX; i++) await cache.delete(keys[i]);
}

/* ------------------------------------------------------------------ push */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/today";
  event.waitUntil(
    self.registration.showNotification(data.title || "My Daymark", {
      body: data.body || "",
      tag: data.tag || undefined,
      icon: "/brand/v2/icon-192.png",
      badge: "/brand/v2/badge-96.png",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/today", self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        return open.navigate(target.href);
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});
