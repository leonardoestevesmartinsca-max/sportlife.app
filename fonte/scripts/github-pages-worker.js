const scope = self.registration.scope
const prefix = 'sportlife-pages:' + scope + ':'
const cacheName = prefix + '__RELEASE__'
const shellFiles = /* FILES */ []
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
