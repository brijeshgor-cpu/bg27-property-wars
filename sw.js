// Offline support: keep a copy of the game so it opens without a connection.
// Pages and scripts: network first (so updates arrive), the cached copy when offline.
// Images and fonts: cached copy first.
const CACHE = "bg27-v1";
const CORE = ["/", "/index.html", "/css/style.css", "/js/cards.js", "/js/engine.js", "/js/ai.js", "/js/ui.js", "/manifest.webmanifest",
  "/img/icon/icon-180.png", "/img/icon/icon-192.png", "/img/icon/icon-512.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return;
  const put = (res) => { if (res && (res.ok || res.type === "opaque")) { const cp = res.clone(); caches.open(CACHE).then((c) => c.put(req, cp)); } return res; };
  const asset = font || /\.(png|webp|svg)$/.test(url.pathname);
  if (asset) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then(put)));
  } else {
    e.respondWith(fetch(req).then(put).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match("/index.html"))));
  }
});
