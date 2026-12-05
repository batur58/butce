// Aile uygulaması: çevrimdışı açılış ve "ana ekrana yükle" için
const C = "aile-v1";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png"])).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("aile-") && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return; // ntfy.sh isteklerine dokunma
  e.respondWith(
    fetch(e.request)
      .then((res) => { const cp = res.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});
