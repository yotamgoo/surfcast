// App shell: cache-first, refreshed in the background. Forecast data lives in localStorage (see js/data.js),
// so the app opens offline with the last fetch.
const CACHE = 'surfcast-shell-v17';   // v17: worldwide spot database (564), per-spot time zone, far spots; v16: glass variants (?glass=1|2), status-bar glass on the board; v15: tracks as four cards only, also on the spot graph; v14: 16 days as plain day lists (spot card, long range); v13: refresh gap counts every attempt; v12: spot database published and precached (Gate B); v11: V16 owner feedback (board tracks with numbers, ?tracks=1|2 trial; spot list collapsed to 5; hourly refresh; home base sheet); v10: V16 design (sea band, glass cards, tracks; new js/ui/draw.js); v9: native search clear hidden; v8: tightening (page margin, scroller fades, no em dashes); v7: label/band/strip fixes; v6: V10 redesign (new file set)
// Every file the app needs to open offline, the spot database (data/spot-db.json, about 55 kB) included so search works offline
// from the first visit.
const SHELL = ['./', 'index.html', 'css/tokens.css', 'css/app.css', 'js/app.js', 'js/data.js', 'js/score.js', 'js/spots.js', 'js/spotdb.js',
  'js/rating.js', 'js/store.js', 'js/ensemble.js', 'js/sessions.js', 'js/travel.js', 'js/log.js',
  'js/ui/kit.js', 'js/ui/draw.js', 'js/ui/board.js', 'js/ui/spot.js', 'js/ui/long.js',
  'data/spot-db.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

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
