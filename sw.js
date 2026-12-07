// GLIIM Service Worker: app/web siempre intenta traer lo nuevo.
// Cache API queda solo como respaldo offline; no sirve versiones viejas con internet.
const CACHE = "gliim-v7";

self.addEventListener("install", (e) => {
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
  if (e.data && e.data.type === "CLEAR_CACHE") {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
  }
});

function networkNoStore(req) {
  return fetch(req, { cache: "no-store" });
}

function cacheCopy(req, res) {
  try {
    if (!res || !res.ok || (res.type && res.type !== "basic")) return;
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  } catch (e) {}
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase, fuentes, etc. van directo a la red

  if (req.mode === "navigate") {
    // Siempre red primero con no-store; cached solo si no hay internet.
    e.respondWith(
      networkNoStore(req)
        .then((res) => { cacheCopy(req, res); return res; })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  // Otros archivos propios también red primero; offline usa la copia.
  e.respondWith(
    networkNoStore(req)
      .then((res) => { cacheCopy(req, res); return res; })
      .catch(() => caches.match(req))
  );
});
