const scope = self.registration.scope
const prefix = 'sportlife-pages:' + scope + ':'
const cacheName = prefix + '6222af557f983c07'
const shellFiles = ["index.html","manifest.webmanifest","assets/app-icon-180.png","assets/app-icon-192.png","assets/app-icon-512.png","assets/app-icon-maskable-512.png","assets/body-map.webp","assets/esm-hWmGSeWf.js","assets/favicon-128.png","assets/favicon-16.png","assets/favicon-256.png","assets/favicon-32.png","assets/favicon-48.png","assets/favicon-512.png","assets/favicon-64.png","assets/firebase-premium-DUtNYi6_.js","assets/firebase-session-DraK0wGn.js","assets/index-CW6QPYNY.js","assets/index-syGkHVTk.css","assets/inter.woff2","assets/logo.svg","assets/maplibre-gl-worker-BZdkatZW.mjs","assets/route.webp","assets/runner.webp","assets/satellite-map-BKNF3OdI.js","assets/satellite-map-qvkd0SPb.css","assets/testing-catalog-BMkHXGLZ.js"]
const assets = new Set(shellFiles.map(file => new URL(file, scope).href))
self.addEventListener('install', event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll([...assets]))
))
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () =>
      (await (await caches.open(cacheName)).match(new URL('index.html', scope))) || Response.error()
    ))
  } else if (assets.has(request.url)) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request)) || fetch(request)))
  }
})
