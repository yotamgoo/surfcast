// App shell: cache-first, refreshed in the background. Forecast data lives in localStorage (see js/data.js),
// so the app opens offline with the last fetch.
const CACHE = 'surfcast-shell-v5';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/data.js', 'js/score.js', 'js/spots.js',
  'js/store.js', 'js/ensemble.js', 'js/sessions.js', 'js/travel.js', 'js/log.js',
  'js/ui/dom.js', 'js/ui/plate.js', 'js/ui/sheet.js', 'js/ui/board.js', 'js/ui/spot.js', 'js/ui/pulses.js', 'js/ui/forms.js',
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
    return hit || (await net) || c.match('index.html');
  }));
});
