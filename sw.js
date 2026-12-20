/* Service worker – Allons voir si la rose… – réseau d'abord, cache si hors-ligne.
   À CHAQUE MISE EN LIGNE : changer CACHE (et version dans config.js), sinon les appareils gardent l'ancienne version.
   Les fonds de carte déjà vus sont gardés en cache (carte utilisable sans réseau dans les quartiers déjà affichés). */
const CACHE = 'fleuriste-rennes-k7p2-v1.6.0';
const TILES = 'fleuriste-tuiles';
const ASSETS = ['./', './index.html', './config.js', './styles.css', './fleuriste.css', './manifest.webmanifest',
  './fl-socle.js', './fl-donnees.js', './fl-clients.js', './fl-factures.js', './fl-sync.js', './lib/pdf-lib.min.js', './fl-routes.js', './fl-commandes.js', './fl-tournees.js', './fl-livreur.js', './fl-params.js', './fl-app.js',
  './lib/qrcode.js', './lib/jsQR.js', './lib/zxing-reader.js', './lib/zxing_reader.wasm', './lib/leaflet/leaflet.js', './lib/leaflet/leaflet.css',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(u, r)).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.hostname === 'tile.openstreetmap.org') {          // tuiles : cache d'abord (limité à 600 tuiles)
    e.respondWith(caches.open(TILES).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok) { c.put(e.request, r.clone()); c.keys().then(ks => { if (ks.length > 600) ks.slice(0, ks.length - 600).forEach(k => c.delete(k)); }); }
      return r; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(resp => {
    if (resp.ok) { const cl = resp.clone(); caches.open(CACHE).then(c => c.put(e.request, cl)); }
    return resp;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
