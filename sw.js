// Service Worker — «A la recerca del Tió»
// App shell: precàrrega. Teseles: les desades amb «Desar el mapa» (ICGC) i les ja vistes es serveixen des de la memòria cau.
const VERSION = 'tio-v1.1.1';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/game.js', 'js/geo.js', 'js/audio.js', 'js/art.js', 'js/store.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
const RUNTIME = 'tio-runtime-v1', OFFLINE_TILES = 'tio-tiles-offline', MAX_RUNTIME = 1500;

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('tio-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isTile = u => u.hostname === 'geoserveis.icgc.cat' || u.hostname === 'tile.openstreetmap.org';
const isFont = u => u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

async function trim(cache) { const keys = await cache.keys(); for (let i = 0; i < keys.length - MAX_RUNTIME; i++) await cache.delete(keys[i]); }

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (isTile(u)) {
    e.respondWith((async () => {
      const off = await (await caches.open(OFFLINE_TILES)).match(req.url); if (off) return off;
      const rt = await caches.open(RUNTIME), hit = await rt.match(req.url);
      try {
        const net = await fetch(req);
        if (net.ok) { rt.put(req.url, net.clone()).then(() => trim(rt)); }
        return net;
      } catch (err) { if (hit) return hit; throw err; }
    })());
    return;
  }
  if (isFont(u)) {
    e.respondWith(caches.open(RUNTIME).then(async c => (await c.match(req)) || fetch(req).then(r => { c.put(req, r.clone()); return r; })));
    return;
  }
  if (u.origin === location.origin) {
    // Xarxa primer per tenir sempre l'última versió; si no hi ha connexió, memòria cau.
    e.respondWith(fetch(req).then(r => { if (r.ok) caches.open(VERSION).then(c => c.put(req, r.clone())); return r; })
      .catch(async () => (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())));
  }
});
