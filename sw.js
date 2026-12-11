const CACHE_NAME = 'pdffun-pro-v6-0-hybrid-02';
const ASSETS = ['/', '/organize-pdf', '/convert-pdf', '/compress-ocr', '/ai-pdf-tools', '/generator-tools', '/legal', '/pdffun-styles.css', '/pdffun-engine.js', '/pdffun-app.js', '/manifest.json', '/icon.svg', '/icon-192.png', '/icon-512.png', '/icon-maskable.png', '/install-app.js', '/tools', '/v6.css', '/v6-ui.js', '/utilities.css', '/hybrid.css', '/hybrid.js'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(ASSETS.map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(key => key.startsWith('pdffun-pro-') && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode !== 'navigate' && !ASSETS.includes(new URL(request.url).pathname)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && !response.redirected) {
        try { await (await caches.open(CACHE_NAME)).put(request, response.clone()); } catch (_) {}
      }
      return response;
    } catch (_) {
      const cached = await (await caches.open(CACHE_NAME)).match(request);
      if (cached) return cached;
      return new Response('Offline: please reconnect and reload.', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
    }
  })());
});
