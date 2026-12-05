// Aile uygulaması: çevrimdışı açılış + uygulama kapalıyken bildirim/titreşim
const C = "aile-v3";
const AYAR = "aile-ayar"; // uygulamanın sw'ye bıraktığı bilgiler (ad, adres, konu)

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png"])).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("aile-v") && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const cp = res.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match("index.html")))
  );
});

async function durdu(id) { return !!(await ayarOku("dur_" + id)); }
async function durdur(id) {
  if (!id) return;
  try { await (await caches.open(AYAR)).put("./__dur_" + id, new Response("1")); } catch {}
}
self.addEventListener("notificationclose", (event) => {
  const id = event.notification.data && event.notification.data.id;
  event.waitUntil(durdur(id));
});
self.addEventListener("message", (event) => {
  if (event.data && event.data.durdur) event.waitUntil(durdur(event.data.durdur));
});

async function ayarOku(k) {
  try { const r = await (await caches.open(AYAR)).match("./__" + k); return r ? await r.text() : ""; } catch { return ""; }
}

const ACIL_ONEK = "🚨 ACİL: ";

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch {}
    const url = (await ayarOku("url")) || self.registration.scope;

    if (data.event === "subscription_expiring") {
      return self.registration.showNotification("Aile", {
        body: "Bildirimlerin devam etmesi için uygulamayı bir kez aç.",
        icon: "icon-192.png", tag: "aile-yenile", data: { url }
      });
    }
    const m = data.message;
    if (!m) return self.registration.showNotification("Aile", { body: "Yeni mesaj", icon: "icon-192.png", data: { url } });

    const acil = (m.priority || 3) >= 5;
    const ad = await ayarOku("ad");
    const gonderen = (m.title || "").startsWith(ACIL_ONEK) ? m.title.slice(ACIL_ONEK.length) : (m.title || "Aile");

    // Kendi mesajında kendi telefonun titremesin (iPhone her bildirimde bir şey göstermek zorunda; sessizce göster)
    const kendim = ad && gonderen === ad;

    const baslik = acil ? "🚨 ACİL: " + gonderen : gonderen;
    const ops = {
      body: m.message || "",
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: m.id,
      renotify: !kendim,
      silent: kendim,
      requireInteraction: acil && !kendim,
      vibrate: kendim ? [] : acil ? [1000, 300, 1000, 300, 1000] : [300, 150, 300],
      data: { url, id: m.id }
    };
    if (!acil || kendim) return self.registration.showNotification(baslik, ops);

    // ACİL: "Gördüm" denene / bildirime dokunulana kadar ~30 sn boyunca tekrar tekrar titret
    for (let i = 0; i < 12; i++) {
      if (await durdu(m.id)) return;
      await self.registration.showNotification(baslik, ops);
      await new Promise((r) => setTimeout(r, 2500));
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const nid = event.notification.data && event.notification.data.id;
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil((async () => {
    await durdur(nid);
    const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of list) {
      if (c.url.startsWith(self.registration.scope) && "focus" in c) return c.focus();
    }
    return self.clients.openWindow(url);
  })());
});

// Abonelik değişirse (nadiren) yeniden kaydol
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    const konu = await ayarOku("konu");
    const key = await ayarOku("vapid");
    if (!konu || !key) return;
    const pad = "=".repeat((4 - (key.length % 4)) % 4);
    const raw = atob((key + pad).replace(/-/g, "+").replace(/_/g, "/"));
    const appKey = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appKey });
    const j = sub.toJSON();
    await fetch("https://ntfy.sh/v1/webpush", {
      method: "POST",
      body: JSON.stringify({ endpoint: j.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, topics: [konu] })
    });
  })());
});
