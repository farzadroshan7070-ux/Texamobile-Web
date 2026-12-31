// Service worker for TexaMobile web test app: precache the shell and data, offline-first.
const VERSION = 'texamobile-web-v13';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/app.js',
  './assets/styles.css',
  './data/rows-1404.abnieh.json',
  './data/rows-1404.mechanic.json',
  './data/rows-1404.barghi.json',
  './data/1404.abnieh.json',
  './data/1404.mechanic.json',
  './data/1404.barghi.json',
  './data/catalog.json',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) =>
        Promise.all(
          PRECACHE.map(async (p) => {
            const url = new URL(p, self.registration.scope).toString();
            const res = await fetch(url, { cache: 'reload' });
            if (res && res.ok) await cache.put(url, res);
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first so new releases arrive; fall back to the cache when offline.
function networkFirst(request, cacheKey) {
  return fetch(request, { cache: 'no-cache' })
    .then((response) => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(VERSION).then((cache) => cache.put(cacheKey || request, copy));
      }
      return response;
    })
    .catch(() =>
      caches.match(cacheKey || request).then((cached) => cached || caches.match(request))
    );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    const indexUrl = new URL('./index.html', self.registration.scope).toString();
    event.respondWith(networkFirst(request, indexUrl).then((r) => r || caches.match(request)));
    return;
  }

  event.respondWith(
    networkFirst(request).then((response) => {
      if (response) return response;
      return new Response('', { status: 504, statusText: 'Offline' });
    })
  );
});
