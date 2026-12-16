const prefix = 'isaac-study-shell-';
const current = prefix + '1'; // The Pages workflow substitutes a hash of the published files.
const shell = ['./', './index.html', './app.js', './model.js', './style.css',
  './catalog.json', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(current).then(cache => cache.addAll(shell)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== current)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data === 'APPLY_UPDATE') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(current);
    if (event.request.mode === 'navigate') return (await cache.match('./index.html')) || fetch(event.request);
    if (url.pathname.endsWith('/catalog.json') && url.searchParams.has('refresh')) {
      return fetch(event.request);
    }
    return (await cache.match(event.request)) || fetch(event.request);
  })());
});
