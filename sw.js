/* Offline werking: eerst het netwerk (nieuwste versie), anders wat in het geheugen staat. */
var NAAM = 'inspectie-v5';
var BESTANDEN = ['./', 'index.html', 'logica.js', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(NAAM).then(function (c) { return c.addAll(BESTANDEN); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== NAAM; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request).then(function (r) {
    var kopie = r.clone();
    caches.open(NAAM).then(function (c) { c.put(e.request, kopie); });
    return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: true }).then(function (m) { return m || caches.match('index.html'); }); }));
});
// patch 204 toegepast (versie 204)
/* patch 209 toegepast (versie 209) */
/* patch 211 toegepast (versie 211) */
/* patch 213 toegepast (versie 213) */
