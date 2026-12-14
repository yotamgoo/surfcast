// App shell: cache-first, refreshed in the background. Forecast data lives in localStorage (see js/data.js),
// so the app opens offline with the last fetch.
const CACHE = 'surfcast-shell-v11';   // v11: V16 owner feedback (board tracks with numbers, ?tracks=1|2 trial; spot list collapsed to 5; hourly refresh; home base sheet); v10: V16 design (sea band, glass cards, tracks; new js/ui/draw.js); v9: native search clear hidden; v8: tightening (page margin, scroller fades, no em dashes); v7: label/band/strip fixes; v6: V10 redesign (new file set)
// Every file the app needs to open offline. data/spot-db.json is NOT listed: it is optional (absent on the public site);
// when present it is cached on first use by the fetch handler below.
const SHELL = ['./', 'index.html', 'css/tokens.css', 'css/app.css', 'js/app.js', 'js/data.js', 'js/score.js', 'js/spots.js', 'js/spotdb.js',
  'js/rating.js', 'js/store.js', 'js/ensemble.js', 'js/sessions.js', 'js/travel.js', 'js/log.js',
  'js/ui/kit.js', 'js/ui/draw.js', 'js/ui/board.js', 'js/ui/spot.js', 'js/ui/long.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // API calls go straight to network
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    // only page loads fall back to the app shell; a missing file (e.g. the optional spot database) must not come back as HTML
    return hit || (await net) || (e.request.mode === 'navigate' ? c.match('index.html') : Response.error());
  }));
});
