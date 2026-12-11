const CACHE = "pdffun-pro-__BUILD_HASH__";
const CORE = [
  "/", "/tools", "/hybrid.css", "/hybrid.js", "/v6.css", "/v6-ui.js",
  "/pdffun-styles.css", "/utilities.css", "/pdffun-engine.js", "/pdffun-extra.js", "/pdffun-advanced.js", "/pdffun-print.js", "/pdffun-workflows.js", "/pdffun-publishing.js", "/pdffun-app.js",
  "/locale.js", "/index-ui.js", "/studio.js", "/studio",
  "/pdf-renderer.js", "/vendor/pdfjs/pdf.min.mjs", "/vendor/pdfjs/pdf.worker.min.mjs",
  "/vendor/libraries.js", "/install-app.js", "/manifest.json", "/icon.svg",
  "/icon-192.png", "/icon-512.png", "/icon-maskable.png",
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    await (await caches.open(CACHE)).addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const outdated = (await caches.keys()).filter(key => key.startsWith("pdffun-pro-") && key !== CACHE);
    await Promise.all(outdated.map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      /^\/(auth|api|admin)(?:\/|$)/.test(url.pathname)) return;
  if (request.mode !== "navigate" && !CORE.includes(url.pathname) && !url.pathname.startsWith("/vendor/")) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (url.pathname.startsWith("/vendor/")) {
      const resource = await cache.match(request);
      if (resource) return resource;
    }
    try {
      const response = await fetch(request);
      if (response.ok && !/no-store/i.test(response.headers.get("Cache-Control") || "") &&
          response.url && new URL(response.url).origin === self.location.origin) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (request.mode === "navigate" && url.pathname === "/") {
        const home = await cache.match("/");
        if (home) return home;
      }
      return new Response("This resource is unavailable offline.", {
        status: 503,
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
      });
    }
  })());
});
