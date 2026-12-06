// Service worker anti-cache-basi: selalu bersihkan cache lama dan ambil aset terbaru dari server lokal.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys().catch(() => [])
    await Promise.all(keys.map((k) => caches.delete(k)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method === 'GET' && url.origin === self.location.origin && /\.(html|js|css|png)$|^\/$/.test(url.pathname)) {
    e.respondWith(fetch(e.request, { cache: 'no-store' }))
    return
  }
  e.respondWith(fetch(e.request))
})
