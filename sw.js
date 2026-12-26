// Keeps a copy of the app's own files so it can open without internet. Network first: a new version always wins.
// Never touches the database or version.json.
const CACHE = "tqc-shell-v1";
const CDN = /(^|\.)jsdelivr\.net$|^fonts\.(googleapis|gstatic)\.com$/;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url), own = url.origin === location.origin;
  if (req.method !== "GET" || !(own || CDN.test(url.hostname)) || url.pathname.endsWith("version.json")) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(req) || (own ? await cache.match(req, { ignoreSearch: true }) : undefined);
    const fresh = fetch(req).then(async res => {
      if (res.ok || res.type === "opaque") {
        const copy = res.clone();
        if (own) await cache.delete(req, { ignoreSearch: true });
        await cache.put(req, copy).catch(() => {});
      }
      return res;
    });
    if (!kept) return fresh;
    // A very weak signal should not leave the screen blank: after 6 seconds use the copy.
    return Promise.race([fresh.catch(() => kept), new Promise(done => setTimeout(() => done(kept), 6000))]);
  })());
});
