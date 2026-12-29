// Lets the installed app open without a connection. The fridge and plans live in IndexedDB, not here.
const CACHE = "frigo-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(["./", "./manifest.webmanifest", "./icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Other apps share this address: only Frigo's own old caches go.
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("frigo-") && key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // The server and the shops' pictures are never kept here.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const page = request.mode === "navigate";
  // Network first: updates arrive at once, and without a connection the last version opens.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && (page || /\.(js|css|svg|png|woff2|webmanifest)$/.test(url.pathname))) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(page ? "./" : request, copy)));
        }
        return response;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match(page ? "./" : request)) || Response.error();
      })
  );
});
