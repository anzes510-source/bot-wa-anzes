// Service worker minimal: semua permintaan langsung ke server (data game selalu baru).
self.addEventListener('install', (e) => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => { e.respondWith(fetch(e.request)) })
