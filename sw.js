const CACHE = 'comics-translator-v3';
const ASSETS = ['./', './index.html', './icon.svg', './manifest.webmanifest'];
const CDN_HOSTS = new Set([
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // كل أصل لوحده: فشل أصل غير أساسي لا يُفشل التثبيت كله
      .then(cache => Promise.all(ASSETS.map(a => cache.add(a).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  const sameOrigin = url.origin === self.location.origin;
  const isCdn = CDN_HOSTS.has(url.hostname);
  if (!sameOrigin && !isCdn) return;

  const cacheFirst = isCdn || /\/(icon\.svg|manifest\.webmanifest)$/.test(url.pathname);
  event.respondWith((async () => {
    if (cacheFirst) {
      const hit = await caches.match(event.request);
      if (hit) return hit;
    }
    try {
      const response = await fetch(event.request);
      // لا تخزّن ردود الخطأ؛ ردود CDN المعتمة (opaque) تُخزَّن لتعمل أوفلاين
      const cacheable = response.ok || response.type === 'opaque';
      const knownPath = !sameOrigin || ASSETS.some(a => new URL(a, self.location.origin + '/').pathname === url.pathname) || url.pathname.endsWith('/');
      if (cacheable && knownPath) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
      }
      return response;
    } catch (_) {
      const hit = await caches.match(event.request);
      if (hit) return hit;
      if (event.request.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      return new Response('غير متصل بالإنترنت', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
