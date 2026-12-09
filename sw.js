// Caches the MediaPipe runtime and models after the first visit, so SignCoach
// starts fast and keeps working on flaky (or school) Wi-Fi. Only the pinned,
// never-changing third-party files are cached — SignCoach's own files always
// come fresh from the server.
const CACHE = "signcoach-assets-v1";
const CACHEABLE = [
  /^https:\/\/cdn\.jsdelivr\.net\/npm\/@mediapipe\/tasks-vision@1\.0\.1\//,
  /^https:\/\/storage\.googleapis\.com\/mediapipe-models\//,
];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const {request} = e;
  if (request.method !== "GET" || !CACHEABLE.some(r => r.test(request.url))) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok || res.type === "opaque") cache.put(request, res.clone());
    return res;
  })());
});
