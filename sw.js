// GLIIM Service Worker: app/web siempre trae lo nuevo.
// Cache solo como respaldo offline; la navegacion evita el CDN viejo con una URL unica.
const CACHE = "gliim-v8";
const OFFLINE_URL = self.registration.scope;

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

function cachePut(key, res) {
  try {
    if (!res || !res.ok || (res.type && res.type !== "basic")) return;
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(key, copy)).catch(() => {});
  } catch (e) {}
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Firebase, fuentes, etc. van directo a la red

  if (req.mode === "navigate") {
    // URL unica en cada navegacion: evita la cache del CDN y del navegador.
    const fresh = new URL(req.url);
    fresh.searchParams.set("_sw", Date.now().toString());
    e.respondWith(
      fetch(fresh.toString(), { cache: "no-store", credentials: "same-origin" })
        .then((res) => { cachePut(OFFLINE_URL, res); return res; })
        .catch(() => caches.match(OFFLINE_URL, { ignoreSearch: true })
          .then((hit) => hit || caches.match(req, { ignoreSearch: true })))
    );
    return;
  }

  // Otros archivos propios: red primero; offline usa la copia.
  e.respondWith(
    fetch(req, { cache: "no-store" })
      .then((res) => { cachePut(req, res); return res; })
      .catch(() => caches.match(req))
  );
});
