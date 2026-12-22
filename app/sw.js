// App shell: NETWORK-FIRST with a short timeout, the cache as the offline fallback (owner: a cache-first shell kept an old
// version on screen for hours). Every shell request revalidates past the browser's HTTP cache; offline, or when the network
// takes longer than NET_MS, the cached copy answers. Forecast data lives in localStorage (see js/data.js), so the app opens
// offline with the last fetch. js/update.js keeps this file fresh (updateViaCache 'none', update() on open and on return).
const CACHE = 'surfcast-shell-v66';   // v66: Home hierarchy (Now and the score lead, the best time as a two line pill beside the score, tide state in the facts; quieter chart words and list), a map row after the list, the map slider's day names under their own day;   // v65: map fixes (opens about 4 deg wide on the home base and keeps the view left; ground swell per box, indo 8 s, med 5 s, wind sea said so; pins nearest the base first and labelled; a spot from a pin goes back to the map; the map keeps the tab it came from; no seam where the data ends); map-prep takes the newest cycle AWS has complete;   // v64: a swell and wind map (#/map, Indonesia and East Med; GFS-Wave pre-processed into data/map/, refreshed twice a day by .github/workflows/map-data.yml; data/map/* network first in its own cache, never in the shell);   // v63: the best pill says "Best left today: now, until 14" when now lies inside the best window still to come and the day's best has passed;   // v62: Israel facing from the general coastline (one robust line fit for all 46 rows, 40 rated);   // v61: motion on the glass look for everyone (js/ui/life.js): the swell line along the hero band follows the hero hour, a sheen on scroll, the tab lens stretches, controls squash on press, Home's hero counts up once, a pinch cross-fades the charts; all off under reduced motion and ?shot=1.  // v60: spot screen compaction (the band's time in Home's style, 36 px with small raised minutes and no colon, also on Home's future-day hero; 8 px gaps between the cards; a compact now card with 50 px dials, a shorter satellite picture, tighter day rows and chart lanes; 44 px hit areas on the title bar buttons; no label under 12.5 px);   // v59: Home leads with the conditions right now (the top spot at this hour in reach: score, height, period, wind, water, rain; at night the first light ahead; a picked future day keeps its best time), the best time is a glass pill under it that opens a sheet, a hairline at the current hour on the chart cards, the sky follows the hour shown (js/ui/hero.js);   // v58: one look, glass A made the default and compacted (hairline-stroke see-through cards with a light blur, clearer glass on the chrome, compact plots; the ?look= trial is gone);   // v57: one rating system for every spot (the Israel-only variant is gone; Israeli facing checked against the OSM coast normal; the Israeli board has its own cache keys and the confidence label);   // v56: Israel rating (med profile: wind-swell period curve, chop, no tide, class from the research; spots next to a harbour rated with the swell window marked an assumption) and four Israeli home bases;   // v55: Israel spots along the whole coast (34 more, 46 in all, unrated; Hebrew names are searchable, the search keeps Hebrew letters);   // v54: pinch on a chart card (js/ui/pinch.js): in = Whole day, out = Detail, on the spot screen and on Home (the board's cards draw 00-24 in Whole day);   // v53: board hero time without the colon (hours 48 px, small raised minutes), a 24 px minimal wind dial there, no white stroke on the score chart's numbers;   // v52: README only (near-base rule, satellite credit wording);   // v51: units setting (Settings > Units: height m/ft, wind kn/km/h/mph, temperature C/F; js/units.js); v50: hour ranges read as clock time, "Best time <day>" over the hero's time, no drive time or boat shown;   // v49: line icons (js/ui/icons.js) on the now card facts, the chart titles and the light line; micro-animations (js/ui/motion.js); v48: the Waves and Swell charts are one smooth wave profile (high curve, stronger fill to the low, a dot on the marker hour), the waves scale counts daylight only; v47: no repeated titles (Settings, 16 days), no Board pill, Cancel only with the keyboard; v46: the satellite card's disc is a smoked-glass HUD (ring markers at the source bearing, figures in the middle), no compass letters; v45: the tab bar is clear glass with a sliding lens; v44: bottom tab bar (Home, Search, 16 days, Settings) and a Settings screen (js/route.js, js/ui/tabs.js, js/ui/settings.js), Appearance moved there; v43: the satellite card is the picture alone, one round glass compass for swell and wind, N/E/S/W marks on the frame, the Copernicus credit in the sheet and the footer; v42: tide direction (rising or falling) enters the spot score; v41: zoom for the spot track cards (Detail scrolls, Whole day fits the 24 hours and the marker moves on tap or drag), kept in prefs; v40: the spot track cards draw the whole day (00-24, running on into the neighbouring days), no grey night, hairlines at first and last light, the score in daylight only, "night" for "dark"; the board's day cards draw first to last light; v39: the board's track cards are no longer links; the hero gets a chevron and an "Open <spot>" button sits under the tracks; v38: the light look is the default at every hour; the time-of-day band is an option (Appearance: Light / Follow time of day, in the footer); v36: bigger arrows on the picture, the satellite card's text in two lines (the hour, then the credit), the now card's wind column names its subject; v35: the blocked swell arrow on the picture in a darker grey (3:1 at least); v34: wind and swell drawn on the satellite picture (true bearing, the way they travel); the now card drops its dials once they are placed; v33: satellite snapshot 3 (99 pictures: moved pins reframed, three cloud skips filled); v32: spot database snapshot 2 (565 records); the Ketewel picture drops out (its pin left the frame); v31: satellite snapshot 2 (92 pictures), the address carries a hash of each file; v30: the satellite card keeps the card gap and is smaller (picture about 150 px at 390); v29: satellite pictures addressed by scene date, the snapshot follows the producer's rejections; v28: satellite card (js/sat.js, data/sat.json; pictures in their own cache); v27: point labels hide under the marker, the cards draw the night past both ends; v26: chart labels hide in the scrolling cards' edge fades; v25: spot track cards scroll sideways on their own under a fixed marker, glass pills, bigger tracks, tight scales; v24: bigger dials (now card 62 px, band 36, rows 28); v23: the band follows the time of day (js/sky.js); v22: swell dial, now card facts in two columns; v21: water, air, rain, UV, first and last light; v20: cursor value pills and vertical scales on the tracks; v19: glass 2 is the only look, Safari edges match the page; v18: network-first shell, sw update checks, build stamp; v17: worldwide spot database (564), per-spot time zone, far spots; v16: glass variants (?glass=1|2), status-bar glass on the board; v15: tracks as four cards only, also on the spot graph; v14: 16 days as plain day lists (spot card, long range); v13: refresh gap counts every attempt; v12: spot database published and precached (Gate B); v11: V16 owner feedback (board tracks with numbers, ?tracks=1|2 trial; spot list collapsed to 5; hourly refresh; home base sheet); v10: V16 design (sea band, glass cards, tracks; new js/ui/draw.js); v9: native search clear hidden; v8: tightening (page margin, scroller fades, no em dashes); v7: label/band/strip fixes; v6: V10 redesign (new file set)
// Every file the app needs to open offline, the spot database (data/spot-db.json, about 55 kB) included so search works offline
// from the first visit.
const SHELL = ['./', 'index.html', 'css/tokens.css', 'css/app.css', 'css/map.css', 'js/app.js', 'js/data.js', 'js/score.js', 'js/units.js', 'js/spots.js', 'js/spotdb.js',
  'js/rating.js', 'js/store.js', 'js/update.js', 'js/sky.js', 'js/sat.js', 'js/ensemble.js', 'js/sessions.js', 'js/travel.js', 'js/log.js',
  'js/route.js', 'js/map/map.js', 'js/map/grid.js', 'js/map/view.js', 'js/map/coast.js', 'js/map/swell.js', 'js/map/particles.js', 'js/map/slider.js', 'js/map/pins.js', 'js/map/readout.js', 'js/ui/tabs.js', 'js/ui/icons.js', 'js/ui/motion.js', 'js/ui/life.js', 'js/ui/settings.js', 'js/ui/kit.js', 'js/ui/draw.js', 'js/ui/pinch.js', 'js/ui/hero.js', 'js/ui/board.js', 'js/ui/spot.js', 'js/ui/long.js',
  'data/spot-db.json', 'data/sat.json', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

const NET_MS = 3500;
// S: the satellite pictures (img/sat/, 35-65 kB each) are not in the shell. Each is kept after its first view in its own cache,
// which survives releases (activate keeps it) and holds at most SAT_MAX pictures (the oldest go first).
const SAT = 'surfcast-sat-v1', SAT_MAX = 150;
// M: the map data (data/map/*, a few hundred kB per box, rewritten every forecast run) is not in the shell. Network first with the browser's
// HTTP cache bypassed, so a fresh deploy is read at once; each good answer is stored under its own URL in a cache that releases keep, and
// when the network fails (or takes longer than MAP_NET_MS while a stored copy exists) the last good copy answers. Never an index.html stand-in.
const MAP = 'surfcast-map-v1', MAP_NET_MS = 6000;

self.addEventListener('install', e => {
  // cache: 'reload' so a new release never precaches a copy the HTTP cache still holds from the previous one
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== SAT && k !== MAP).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// the page asks which release this worker serves (js/update.js reloads a page that is behind)
self.addEventListener('message', e => { if (e.data === 'version' && e.source) e.source.postMessage({ version: CACHE }); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // API calls go straight to network
  if (url.pathname.includes('/img/sat/')) {   // cache-first: a picture never changes under its name
    e.respondWith(caches.open(SAT).then(async c => {
      const hit = await c.match(e.request); if (hit) return hit;   // exact: the address carries the scene date (?d=)
      const r = await fetch(e.request).catch(() => null);
      if (r && r.ok) {
        await c.put(e.request, r.clone());
        let ks = await c.keys();
        for (const k of ks) if (k.url !== e.request.url && new URL(k.url).pathname === url.pathname) await c.delete(k);   // an older scene of this spot
        ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - SAT_MAX))) await c.delete(k);
      }
      return r || Response.error();
    }));
    return;
  }
  if (url.pathname.includes('/data/map/')) {
    e.respondWith(caches.open(MAP).then(async c => {
      const hit = await c.match(e.request);   // exact URL
      // a good answer is kept; copies of the same file for other runs (?run=) are dropped, so the cache holds one run per file
      const keep = r => { c.put(e.request, r.clone()); if (url.search) c.keys().then(ks => ks.forEach(k => { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k); })); };
      const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) keep(r); return r; }).catch(() => null);
      const first = await (hit ? Promise.race([net, new Promise(res => setTimeout(res, MAP_NET_MS, null))]) : net);
      return (first && first.ok && first) || hit || first || Response.error();
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async c => {
    const cached = () => c.match(e.request, { ignoreSearch: true }).then(hit => hit || (e.request.mode === 'navigate' ? c.match('index.html') : null));
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    const timeout = new Promise(res => setTimeout(res, NET_MS, null));
    // the network when it answers in time; else the cache (the late network answer still refreshes the cache)
    const first = await Promise.race([net, timeout]);
    if (first && first.ok) return first;
    // a missing file (e.g. a 404) must not come back as the app shell; only page loads fall back to index.html
    return (await cached()) || first || (await net) || Response.error();
  }));
});
