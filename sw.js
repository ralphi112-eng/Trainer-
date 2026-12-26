'use strict';
// Legt die App auf dem Gerät ab, damit sie ohne Internet startet.
// Bei jeder Auslieferung FASSUNG erhöhen, sonst bleibt die alte App auf dem iPhone.
const FASSUNG = 'trainer-1';
const DATEIEN = ['./', 'index.html', 'app.css', 'logik.js', 'speicher.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(FASSUNG)
    .then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((alle) => Promise.all(alle.filter((k) => k.startsWith('trainer-') && k !== FASSUNG).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(FASSUNG).then((c) => c.match(e.request, { ignoreSearch: true })).then((da) => da || fetch(e.request)));
});
