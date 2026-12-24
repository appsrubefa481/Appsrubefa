/*
 * Service worker RUBEFA (Tahap 30a).
 * SENGAJA minimal: hanya menyimpan halaman "Tidak ada internet".
 * Data siswa, keuangan, dan semua panggilan /api TIDAK PERNAH disimpan di perangkat,
 * dan versi aplikasi selalu diambil dari server sehingga pembaruan langsung terlihat.
 */
const CACHE = 'rubefa-offline-v1';
const OFFLINE = '/offline.html';
const IKON = '/icons/icon-192.png';
const ISI = [OFFLINE, IKON];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ISI)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((k) => Promise.all(k.filter((n) => n.startsWith('rubefa-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  // Ikon halaman offline: dari jaringan dulu, simpanan hanya saat internet putus.
  if (new URL(e.request.url).pathname === IKON) {
    e.respondWith(fetch(e.request).catch(async () => (await caches.match(IKON)) || Response.error()));
    return;
  }
  // Hanya pembukaan halaman; permintaan lain (termasuk /api/rpc) dibiarkan berjalan normal.
  if (e.request.mode !== 'navigate' || new URL(e.request.url).pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).catch(async () => (await caches.match(OFFLINE)) || Response.error()));
});
