/* ミントのバグカセット service worker
   Standing rule: NETWORK-FIRST for navigation with ~3s timeout, cache fallback.
   Never pure cache-first. Bump CACHE_NAME on every content push. */
const CACHE_NAME = 'mint-cassette-v14';
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './ogp.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // fonts etc: network only

  if (req.mode === 'navigate') {
    // Network-first with 3s timeout, fallback to cache.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const network = fetch(req);
        const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 3000));
        const res = await Promise.race([network, timeout]);
        if (res && res.ok) cache.put('./index.html', res.clone());
        return res;
      } catch (e) {
        const cached = await cache.match('./index.html') || await cache.match('./');
        if (cached) return cached;
        throw e;
      }
    })());
    return;
  }

  // Static assets: stale-while-revalidate.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    const network = fetch(req).then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => cached);
    return cached || network;
  })());
});
