// Keeps every file of the app so it works with no signal. Its caches are named wpv2-…,
// and only those are ever cleared: V1's offline cache is never touched.
importScripts('sw-files.js');
const CACHE = `wpv2-${self.VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(self.FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wpv2-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    // The page itself: the network when it answers within 3 seconds (for updates), else the kept copy,
    // so weak gym signal never holds the app up.
    const kept = () => caches.match('./', { ignoreSearch: true });
    e.respondWith(
      new Promise((resolve) => {
        let done = false;
        const finish = (res) => {
          if (!done && res) {
            done = true;
            resolve(res);
          }
        };
        const timer = setTimeout(() => kept().then(finish), 3000);
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put('./', copy));
            }
            clearTimeout(timer);
            finish(res);
          })
          .catch(() => {
            clearTimeout(timer);
            kept().then((r) => finish(r || Response.error()));
          });
      }),
    );
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req)));
});
