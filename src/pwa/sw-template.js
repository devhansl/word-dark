/* Word Dark – Service Worker (wird beim Build aus dieser Vorlage erzeugt). */
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const CACHE = `word-dark-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  // Kein automatisches skipWaiting: Die App fragt, bevor sie die neue Version aktiviert.
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('word-dark-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // SuperDoc prüft Schriften per HEAD – offline aus dem Cache beantworten.
  if (req.method === 'HEAD') {
    event.respondWith((async () => {
      const cached = await caches.match(req.url, { ignoreSearch: true, ignoreVary: true });
      if (cached) return new Response(null, { status: 200, headers: cached.headers });
      return fetch(req);
    })());
    return;
  }
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    event.respondWith(caches.match('./', { ignoreSearch: true, ignoreVary: true }).then((r) => r || fetch(req)));
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true, ignoreVary: true });
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') (await caches.open(CACHE)).put(req, res.clone());
    return res;
  })());
});
