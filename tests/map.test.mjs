// The Map page's pure parts: grid indexing and scaling, sampling between frames, the tap readout, the view, pins, route, slider time, swell marks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { offset, expectedBytes, decodePlane, makeGrid, load, lerpDeg, bilDir } from '../app/js/map/grid.js';
import { windReadout, swellReadout, readoutText, compass } from '../app/js/map/readout.js';
import * as V from '../app/js/map/view.js';
import { pinsInBox, layoutPins, spotHref, inBox } from '../app/js/map/pins.js';
import { parseHash, activeTab, mapBoxKey } from '../app/js/route.js';
import { hourNow, isStale, staleText, fmtRun, fmtLocal, dayTicks, dayLabels, validMs, frac } from '../app/js/map/slider.js';
import { swellMarks, strokeOn, lumOf, contrast, blueAt, L_SWITCH, groundS, isGround } from '../app/js/map/swell.js';
import { decodeRings, onLand, coastPath, clipOf } from '../app/js/map/coast.js';
import { zoneOf, BOX_UI, FOCUS_DEG } from '../app/js/map/map.js';
import { HALO, STROKE } from '../app/js/map/particles.js';

const FX = new URL('./fixtures/map/', import.meta.url).pathname;
const meta = JSON.parse(readFileSync(FX + 'meta.json', 'utf8')), bytes = new Uint8Array(readFileSync(FX + 'tst.bin'));
const box = meta.boxes.tst, grid = makeGrid(meta, 'tst', bytes);
const C = meta.channels.length;

test('offset formula: ((f * C + c) * ny + j) * nx + i, and the file size', () => {
  assert.equal(offset(meta, 'tst', 0, 0, 0, 0), 0);
  assert.equal(offset(meta, 'tst', 1, 2, 1, 3), ((1 * C + 2) * 3 + 1) * 4 + 3);
  assert.equal(expectedBytes(meta, 'tst'), 3 * 6 * 3 * 4); assert.equal(bytes.length, 216);
  assert.throws(() => makeGrid(meta, 'tst', bytes.subarray(1)), /size/);
});
test('scaling: value = raw * k + o; int8 is signed; raw == miss is NaN', () => {
  const u1 = decodePlane(meta, 'tst', bytes, 1, 'u'), swh0 = decodePlane(meta, 'tst', bytes, 0, 'swh'), v0 = decodePlane(meta, 'tst', bytes, 0, 'v');
  assert.ok(Number.isNaN(u1[2 * 4 + 3]), 'int8 miss -128');
  const raw = ((1 * 13 + 0 * 7 + 0 * 3 + 1) % 100) - 50;   // frame 1, u, row 0, column 1 (the fixture's formula)
  assert.equal(u1[1], raw * .25);
  assert.ok(raw < 0 && u1[1] < 0, 'negative raw stays negative');
  assert.ok(Number.isNaN(swh0[0]), 'uint8 miss 255'); assert.ok(Math.abs(swh0[1 * 4 + 1] - 50 * .04) < 1e-6);
  assert.equal(v0[2 * 4 + 1], (((0 * 13 + 1 * 7 + 2 * 3 + 1) % 100) - 50) * .25);
  assert.ok(Math.abs(grid.frame(0).swd[1 * 4 + 1] - 30) < 1e-4, 'swd raw 20 * 1.5 = 30 degrees');
});
test('sampleAt: bilinear in space, linear between the two frames around t, swell direction the short way round', () => {
  const p = [10.75, 4.25];   // inside the 2 x 2 block of equal cells
  assert.ok(Math.abs(grid.sampleAt(0, ...p).swh - 2) < 1e-5);
  assert.ok(Math.abs(grid.sampleAt(3, ...p).swh - 4) < 1e-5);
  assert.ok(Math.abs(grid.sampleAt(1.5, ...p).swh - 3) < 1e-5, 'halfway between hours 0 and 3');
  assert.ok(Math.abs(grid.sampleAt(0.75, ...p).swh - 2.5) < 1e-5, 'a quarter of the way');
  const d = grid.sampleAt(1.5, ...p).swd; assert.ok(d < 1e-4 || d > 360 - 1e-4, '30 deg and 330 deg blend through north, not through south: ' + d);
  assert.equal(lerpDeg(350, 10, .5), 0);
  assert.deepEqual(grid.locate(-5), [0, 0, 0]); assert.deepEqual(grid.locate(99), [2, 2, 0]); assert.deepEqual(grid.locate(4.5), [1, 2, .5]);
  assert.ok(Number.isNaN(grid.sampleAt(0, 20, 4.25).swh), 'outside the box');
  const near = grid.sampleAt(0, 10.1, 4.9); assert.ok(near.swh > 0, 'one missing corner of four: the other three carry the value (coasts read, not "no swell")');
  const all = new Uint8Array(bytes); for (let c = 2; c <= 5; c++) for (let k = 0; k < 12; k++) all[((0 * 6 + c) * 3) * 4 + k] = 255;   // frame 0: no swell anywhere
  assert.ok(Number.isNaN(makeGrid(meta, 'tst', all).sampleAt(0, 10.75, 4.25).swh), 'NaN only when all four corners are missing');
  const dir = Float32Array.from({ length: 12 }, () => 0); dir[0] = 350; dir[1] = 10;
  assert.ok(bilDir(box, dir, 10.25, 5) < 1e-3 || bilDir(box, dir, 10.25, 5) > 359.999, 'a direction between 350 and 10 is north, not south');
  const a = grid.sampleAt(1.5, 10.6, 4.4).u, f0 = grid.sampleAt(0, 10.6, 4.4).u, f1 = grid.sampleAt(3, 10.6, 4.4).u;
  assert.ok(Math.abs(a - (f0 + f1) / 2) < 1e-5, 'every channel blends');
});
test('at(t): the blended planes agree with sampleAt at the nodes', () => {
  const fr = grid.at(1.5), k = 1 * 4 + 1;
  assert.ok(Math.abs(fr.swh[k] - 3) < 1e-5); assert.ok(Number.isNaN(fr.swh[0]));
  assert.equal(grid.at(3).u, grid.frame(1).u, 'on a frame hour the frame itself');
});
test('load(): meta.json then the box file through fetch; a wrong size or an unknown box is refused', async () => {
  const files = { 'data/map/meta.json': readFileSync(FX + 'meta.json'), 'data/map/tst.bin': readFileSync(FX + 'tst.bin') };
  const asked = [];
  const fetchFn = async u => (asked.push(u), u = u.split('?')[0], files[u] ? { ok: true, json: async () => JSON.parse(files[u]), arrayBuffer: async () => files[u].buffer.slice(files[u].byteOffset, files[u].byteOffset + files[u].length) } : { ok: false });
  const g = await load('tst', { fetchFn }); assert.equal(g.nx, 4); assert.equal(g.hours.length, 3);
  const run = JSON.parse(files['data/map/meta.json']).run;
  assert.equal(asked[1], 'data/map/tst.bin?run=' + encodeURIComponent(run), 'the box file is asked for with the run of its meta.json');
  await assert.rejects(load('nope', { fetchFn })); await assert.rejects(load('tst', { fetchFn: async u => (u.split('?')[0].endsWith('.bin') ? { ok: true, arrayBuffer: async () => new ArrayBuffer(10) } : fetchFn(u)) }));
  await assert.rejects(load('tst', { fetchFn: async () => ({ ok: false }) }));
});

test('tap readout: wind in kn and the side it blows FROM, swell height, period and the side it comes FROM (sampleAt at a point)', () => {
  const w = windReadout({ u: 0, v: -5 }); assert.equal(w.from, 0); assert.equal(w.text, '10 kn from N');   // 5 m/s = 9.7 kn, blowing south = from the north
  assert.equal(windReadout({ u: -5, v: 0 }).text, '10 kn from E');   // blowing west: from the east
  assert.equal(windReadout({ u: 3, v: 3 }).from, 225); assert.equal(compass(225), 'SW');
  assert.equal(windReadout({ u: NaN, v: 1 }), null);
  const s = grid.sampleAt(1.5, 10.75, 4.25), r = swellReadout(s);
  assert.ok(Math.abs(r.h - 3) < 1e-5); assert.ok(Math.abs(r.t - ((42 + 79) / 2) * .1) < 1e-4, 'period: the mean of four nodes, then of two frames: ' + r.t);
  assert.equal(r.text, 'Wind sea: 3.0 m, 6 s, from N', 'under 8 s the readout says it is local wind sea'); assert.equal(r.windSea, true);
  const g = swellReadout({ swh: 1.24, swp: 12.4, swd: 220 }); assert.equal(g.text, '1.2 m, 12 s, from SW'); assert.equal(g.windSea, false);
  assert.equal(swellReadout({ swh: 1, swp: 8, swd: 220 }).windSea, false, '8 s is ground swell');
  assert.equal(readoutText('swell', grid.sampleAt(0, 10, 5)), 'No swell', 'a sea point with no swell partition');
  assert.equal(readoutText('wind', grid.sampleAt(0, 10.75, 4.25)).split(' from ')[1].length > 0, true);
  const u = grid.sampleAt(0, 10.75, 4.25); assert.ok(Math.abs(windReadout(u).kn - Math.hypot(u.u, u.v) * 1.94384) < 1e-6);
});

test('view: projection round trip, the box covers the clear part, pan and zoom stay inside the box', () => {
  const b = { west: 110, north: -5, step: .25, nx: 49, ny: 41 }, v = V.makeView(b, 390, 844, { top: 70, bot: 200, lon: 116, lat: -9 });
  for (const [lon, lat] of [[116, -9], [111, -14], [121.5, -5.5]]) { const [x, y] = V.project(v, lon, lat), [lo, la] = V.unproject(v, x, y); assert.ok(Math.abs(lo - lon) < 1e-9 && Math.abs(la - lat) < 1e-9); }
  const sp = V.boxSpan(b), inside = vv => { const [a, c] = V.unproject(vv, 0, vv.top), [d, e] = V.unproject(vv, vv.W, vv.H - vv.bot); return a >= sp.lon0 - 1e-9 && d <= sp.lon1 + 1e-9 && c <= sp.lat1 + 1e-9 && e >= sp.lat0 - 1e-9; };
  assert.ok(inside(v));
  assert.ok(v.kx < 1 && Math.abs(v.kx - Math.cos(10 * Math.PI / 180)) < 1e-9, 'latitude correction at the box middle');
  let w = V.panBy(v, 5000, -5000); assert.ok(inside(w)); w = V.panBy(w, -9e4, 9e4); assert.ok(inside(w));
  const z = V.zoomAt(v, 3, 100, 300), [l0, a0] = V.unproject(v, 100, 300), [l1, a1] = V.unproject(z, 100, 300);
  assert.ok(Math.abs(l0 - l1) < 1e-9 && Math.abs(a0 - a1) < 1e-9, 'the point under the fingers stays put'); assert.ok(inside(z));
  assert.equal(V.zoomAt(v, .01, 0, 0).s, v.minS, 'no zoom out past the fit'); assert.ok(V.zoomAt(v, 1e3, 0, 0).s <= v.maxS + 1e-9);
  const r = V.resizeView(z, 360, 780, 70, 200); assert.ok(inside(r) && Math.abs(r.s / r.minS - z.s / z.minS) < 1e-6);
});

const L = [{ id: 'a', seed: true, name: 'Alpha', lat: 4.9, lon: 10.2 }, { id: 'b', name: 'Bravo', lat: 4.8, lon: 10.4 }, { id: 'c', name: 'Out', lat: 6, lon: 10.2 }, { id: 'd y', name: 'Delta', lat: 4.1, lon: 11.4 }, { id: 'e', name: 'West', lat: 4.5, lon: 9 }, { id: 'f', name: '', lat: 4.5, lon: 10.5 }];
test('pins: only the spots inside the box, built-in first, the app\'s own spot ids', () => {
  const ps = pinsInBox(L, box, r => r.id === 'd y');
  assert.deepEqual(ps.map(p => p.name), ['Alpha', 'Delta', 'Bravo']);   // seed, then rateable, then the rest; Out, West and the unnamed are not in the box / not spots
  assert.equal(ps[0].href, '#/spot/a'); assert.equal(ps[1].href, '#/spot/db-d%20y');
  assert.ok(inBox({ lat: 4, lon: 11.5 }, box) && !inBox({ lat: 3.9, lon: 11.5 }, box) && !inBox({ lat: 4, lon: 11.6 }, box));
  assert.deepEqual(pinsInBox(null, box), []);
  // with a home base: the spots the app can rate, nearest the base first, then the rest nearest first
  assert.deepEqual(pinsInBox(L, box, r => r.id === 'd y', { lat: 4.15, lon: 11.35 }).map(p => p.name), ['Delta', 'Alpha', 'Bravo']);
  assert.deepEqual(pinsInBox(L, box, r => r.id === 'd y', { lat: 4.9, lon: 10.2 }).map(p => p.name), ['Alpha', 'Delta', 'Bravo']);
});
test('pin layout: dots keep their distance, labels never cover a dot or each other, nothing leaves the clear area', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ id: 'p' + i, href: '#/spot/p' + i, name: 'Spot number ' + i, lat: 5 - (i % 10) * .04, lon: 10 + Math.floor(i / 10) * .06, rank: 0 }));
  const rect = { x0: 0, y0: 70, x1: 360, y1: 560 }, pl = layoutPins(many, (lon, lat) => [(lon - 10) * 600 + 20, (5 - lat) * 600 + 90], rect);
  assert.ok(pl.length > 3 && pl.length < many.length, 'some dots dropped where they crowd: ' + pl.length);
  for (const a of pl) for (const b of pl) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 30);
  const rects = pl.filter(q => q.label).map(q => ({ x: q.x + q.label.x, y: q.y + q.label.y, w: q.label.w, h: 22 }));
  assert.ok(rects.length > 0);
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  rects.forEach((a, i) => { rects.forEach((b, j) => { if (i !== j) assert.ok(!hit(a, b), 'labels overlap'); }); for (const q of pl) assert.ok(!hit(a, { x: q.x - 8, y: q.y - 8, w: 16, h: 16 }), 'label over a dot'); assert.ok(a.x >= 8 && a.x + a.w <= 352 && a.y >= 70 && a.y + 22 <= 560, 'label inside the clear area'); });
  for (const q of pl) assert.ok(q.x >= 12 && q.x <= 348 && q.y >= 82 && q.y <= 548);
});

test('route: #/map and its box and layer, the default box from the home base, the tab it keeps', () => {
  const r = parseHash('#/map?box=med&layer=swell'); assert.equal(r.name, 'map'); assert.equal(r.p.get('box'), 'med'); assert.equal(r.p.get('layer'), 'swell');
  assert.equal(parseHash('#/map').name, 'map'); assert.equal(parseHash('#/map/').name, 'map');
  assert.equal(mapBoxKey(r.p, false), 'med'); assert.equal(mapBoxKey(new URLSearchParams(''), true), 'med', 'an Israeli base opens med'); assert.equal(mapBoxKey(new URLSearchParams(''), false), 'indo');
  assert.equal(mapBoxKey(new URLSearchParams('box=zzz'), true), 'med', 'an unknown box falls back to the base default'); assert.equal(mapBoxKey(new URLSearchParams('box=med'), false, ['indo']), 'indo', 'a box the data lacks');
  assert.equal(activeTab(parseHash('#/map'), 'settings'), 'settings'); assert.equal(activeTab(parseHash('#/map')), null, 'a map opened by a direct link selects no tab');
  assert.equal(activeTab(parseHash('#/map'), null), null); assert.equal(activeTab(parseHash('#/spot/x'), null), null, 'a spot opened from that map: still none'); assert.equal(activeTab(parseHash('#/spot/x')), 'home');
  assert.equal(parseHash('#/settings').name, 'settings'); assert.equal(parseHash('#/spot/x').name, 'spot');
});

test('slider time: local time in the box zone, the run label, staleness over 36 h, day ticks from meta.hours', () => {
  const m = { run: '2026-12-16T06:00Z', hours: [0, 3, 6, 72, 240] };
  assert.equal(fmtRun(m.run), 'Run 16 Dec 06z');
  assert.equal(fmtLocal(validMs(m.run, 3), 'Asia/Makassar'), 'Wed 16 Dec, 17:00', '09:00Z is 17:00 WITA');
  assert.equal(fmtLocal(validMs(m.run, 3), 'Asia/Jerusalem'), 'Wed 16 Dec, 11:00', 'December: UTC+2');
  assert.equal(fmtLocal(validMs(m.run, 3), 8), 'Wed 16 Dec, 17:00');
  assert.equal(fmtLocal(Date.parse('2026-12-16T16:30Z'), 'Asia/Makassar'), 'Thu 17 Dec, 00:30', 'past local midnight');
  const t0 = Date.parse(m.run);
  assert.equal(isStale(m.run, t0 + 36 * 3600e3), false); assert.equal(isStale(m.run, t0 + 36 * 3600e3 + 1), true);
  assert.equal(staleText(m.run, t0 + 40 * 3600e3), 'Forecast is 40 h old'); assert.equal(staleText(m.run, t0 + 72 * 3600e3), 'Forecast is 3 days old');
  assert.equal(hourNow(m, t0 + 10 * 3600e3), 10); assert.equal(hourNow(m, t0 - 5e6), 0); assert.equal(hourNow(m, t0 + 900 * 3600e3), 240);
  const ticks = dayTicks({ run: m.run, hours: [0, 240] }, 'Asia/Makassar');
  assert.equal(ticks.length, 10); assert.equal(ticks[0].h, 10); assert.equal(ticks[0].label, 'Thu'); assert.equal(ticks[1].h - ticks[0].h, 24);
  assert.equal(frac({ hours: [0, 240] }, 120), .5);
  assert.deepEqual(zoneOf('indo', { west: 110, nx: 49, step: .25 }), { label: 'Indonesia', tz: 'Asia/Makassar', zone: 'WITA' });
  assert.equal(zoneOf('med', { west: 29, nx: 29, step: .25 }).zone, 'Israel time'); assert.equal(zoneOf('zz', { west: 100, nx: 9, step: 1, name: 'Zed' }).zone, 'UTC+7');
});

test('swell marks: never on a missing node, one per snapped grid cell; strokes switch from ink to white at the equal-contrast luminance', () => {
  const f0 = grid.at(0), fr = { ...f0, swp: f0.swp.map(t => t + 8) }, view = { s: 100 }, project = (lon, lat) => [(lon - 10) * 100, (5 - lat) * 100];   // the fixture's 4-8 s periods lifted to ground swell
  const marks = swellMarks(fr, box, view, project, { x0: -10, y0: -10, x1: 500, y1: 500 }, 40);
  assert.ok(marks.length > 0 && marks.length < 12, 'fewer than nodes (spacing)'); assert.ok(!marks.some(m => m.x === 0 && m.y === 0), 'node (0, 0) has no swell data');
  const all = swellMarks(fr, box, { s: 1000 }, (lon, lat) => [(lon - 10) * 1000, (5 - lat) * 1000], { x0: -1, y0: -1, x1: 1e5, y1: 1e5 }, 10);
  const dry = swellMarks(fr, box, { s: 1000 }, (lon, lat) => [(lon - 10) * 1000, (5 - lat) * 1000], { x0: -1, y0: -1, x1: 1e5, y1: 1e5 }, 10, [], (lo) => lo < 10.6);
  assert.ok(dry.length < all.length && dry.every(m => m.x >= 600), 'nodes on land (by the coastline) get no mark');
  assert.equal(all.length, 12 - 1 - fr.swh.filter(Number.isNaN).length + 1, 'every valid node, no missing ones');
  for (const m of all) assert.ok(m.len >= 10 && m.len <= 26);
  const raw = swellMarks(f0, box, { s: 1000 }, (lon, lat) => [(lon - 10) * 1000, (5 - lat) * 1000], { x0: -1, y0: -1, x1: 1e5, y1: 1e5 }, 10);
  assert.equal(raw.length, Array.from(f0.swp).filter((t, k) => Math.round(t) >= 8 && f0.swh[k] >= .1).length, 'wind sea (under 8 s) gets no mark');
  assert.equal(strokeOn(.9), 'ink'); assert.equal(strokeOn(.02), 'white');
  const lo = lumOf(blueAt(0)), hi = lumOf(blueAt(1)); assert.ok(lo > .8 && hi < .05, 'light to deep');
  assert.ok(Math.abs(contrast(L_SWITCH, lumOf([14, 23, 48])) - contrast(1, L_SWITCH)) < 1e-3, 'equal contrast at the switch');
});
test('wind strokes keep at least 4.5:1 against the halo they sit on, everywhere on the blue ramp; and 3:1 against the bare field at worst', () => {
  const mix = (a, b, al) => a.map((c, i) => c * (1 - al) + b[i] * al), ink = [14, 23, 48], wh = [255, 255, 255];
  let vsHalo = 99, vsField = 99;
  for (let i = 0; i <= 100; i++) {
    const bg = blueAt(i / 100), white = strokeOn(lumOf(bg)) === 'white', halo = white ? mix(bg, ink, HALO.onWhite) : mix(bg, wh, HALO.onInk), col = white ? mix(halo, wh, STROKE.white) : mix(halo, ink, STROKE.ink);
    vsHalo = Math.min(vsHalo, contrast(lumOf(col), lumOf(halo))); vsField = Math.min(vsField, contrast(lumOf(col), lumOf(bg)));
  }
  assert.ok(vsHalo >= 4.5, 'vs halo ' + vsHalo); assert.ok(vsField >= 3, 'vs field ' + vsField);
  console.log('stroke contrast: vs halo ' + vsHalo.toFixed(2) + ', vs bare field ' + vsField.toFixed(2));
});
test('coast rings decode from delta coding', () => {
  const [r] = decodeRings({ unit: .5, rings: [[10, 20, 2, 0, 0, 2, -2, -2]] });
  assert.deepEqual([...r], [5, 10, 6, 10, 6, 11, 5, 10]);
});
test('land is the coastline: point in polygon, holes count', () => {
  const sq = Float64Array.from([0, 0, 4, 0, 4, 4, 0, 4]), hole = Float64Array.from([1, 1, 3, 1, 3, 3, 1, 3]);
  assert.ok(onLand([sq], 2, 2) && !onLand([sq], 5, 2) && !onLand([sq, hole], 2, 2) && onLand([sq, hole], .5, .5));
});
test('service worker: map files are in the shell, the map data is not and has its own network-first rule', () => {
  const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8'), SHELL = eval(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1]);
  for (const f of ['js/map/map.js', 'js/map/grid.js', 'js/map/view.js', 'js/map/coast.js', 'js/map/swell.js', 'js/map/particles.js', 'js/map/slider.js', 'js/map/pins.js', 'js/map/readout.js', 'css/map.css']) assert.ok(SHELL.includes(f), f);
  assert.ok(!SHELL.some(f => f.startsWith('data/map')), 'data/map/* is not precached');
  assert.match(sw, /pathname\.includes\('\/data\/map\/'\)/); assert.match(sw, /const MAP = 'surfcast-map-v1'/); assert.match(sw, /k !== MAP/, 'a release keeps the stored map data');
  assert.match(sw, /fetch\(e\.request, \{ cache: 'no-cache' \}\)/);
});
test('the page stops itself: reduced motion and ?shot=1 have no particles, a hidden tab pauses them', () => {
  const p = readFileSync(new URL('../app/js/map/particles.js', import.meta.url), 'utf8');
  assert.match(p, /prefers-reduced-motion: reduce/); assert.match(p, /dataset\.shot/); assert.match(p, /visibilitychange/); assert.match(p, /FPS = 30/);
  const a = readFileSync(new URL('../app/js/app.js', import.meta.url), 'utf8'); assert.match(a, /cur\?\.unmount\?\.\(\)/);
});

test('ground swell period per box: indo 8 s, med 5 s (a 6-9 s Med swell stays swell); the readout and the marks follow the box', () => {
  assert.equal(groundS('indo'), 8); assert.equal(groundS('med'), 5); assert.equal(groundS('zzz'), 8, 'an unknown box: 8 s');
  assert.ok(isGround(1.2, 7, groundS('med')) && !isGround(1.2, 7, groundS('indo')) && !isGround(NaN, 12, 5));
  assert.equal(swellReadout({ swh: 1.2, swp: 7.4, swd: 295 }, groundS('med')).text, '1.2 m, 7 s, from WNW');
  assert.equal(swellReadout({ swh: 1.2, swp: 7.4, swd: 295 }, groundS('indo')).text, 'Wind sea: 1.2 m, 7 s, from WNW');
  assert.equal(readoutText('swell', { swh: 0.4, swp: 4.4, swd: 20 }, 5), 'Wind sea: 0.4 m, 4 s, from NNE');
  assert.equal(readoutText('swell', { swh: 0.4, swp: 4.6, swd: 20 }, 5), '0.4 m, 5 s, from NNE', 'shown as 5 s: swell under a 5 s caption');
  const f0 = grid.at(0), all = (g) => swellMarks(f0, box, { s: 1000 }, (lon, lat) => [(lon - 10) * 1000, (5 - lat) * 1000], { x0: -1, y0: -1, x1: 1e5, y1: 1e5 }, 10, [], null, g).length;
  assert.ok(all(5) > all(8), 'a lower box threshold keeps more marks');
});

test('opening view: about FOCUS_DEG wide on the home base, the base a third down in indo and two thirds across in med; a kept view comes back', () => {
  const ib = { west: 110, north: -5, step: .25, nx: 49, ny: 41 }, W = 390, H = 844, tb = { top: 70, bot: 300 };
  const base = { lon: 115.13, lat: -8.65 };   // Canggu
  const v = V.focusView(ib, W, H, { ...base, deg: FOCUS_DEG, ...BOX_UI.indo.focus, ...tb });
  const [x, y] = V.project(v, base.lon, base.lat), wide = W / (v.kx * v.s);
  assert.ok(Math.abs(wide - FOCUS_DEG) < .05, 'about 4 degrees wide: ' + wide);
  assert.ok(Math.abs(x - W / 2) < 1 && Math.abs(y - (tb.top + (H - tb.top - tb.bot) / 3)) < 1, 'the base a third down the clear part: ' + [x, y]);
  const mb = { west: 29, north: 37, step: .25, nx: 29, ny: 29 }, tlv = { lon: 34.77, lat: 32.08 };
  const m = V.focusView(mb, W, H, { ...tlv, deg: FOCUS_DEG, ...BOX_UI.med.focus, ...tb }), [mx] = V.project(m, tlv.lon, tlv.lat);
  assert.ok(mx > W * .55, 'med: the coast to the right, the sea to the west: ' + mx);
  const back = V.makeView(ib, W, H, { ...V.viewState(v), ...tb });
  assert.ok(Math.abs(back.s - v.s) < 1e-9 && Math.abs(back.lonC - v.lonC) < 1e-9 && Math.abs(back.latC - v.latC) < 1e-9, 'viewState rebuilds the same view');
  const whole = V.makeView(ib, W, H, tb); assert.ok(v.s > whole.s, 'zoomed in from the whole box');
});

test('coast line: the stretches where a ring was cut (along the clip rectangle) are not drawn, the real coast is', () => {
  const segs = [];
  globalThis.Path2D = class { moveTo(x, y) { this.a = [x, y]; } lineTo(x, y) { segs.push([...this.a, x, y]); } };
  // one land ring cut by the rectangle 10..12 x 4..6: its south and east sides lie on the cut, the diagonal is coast
  const rings = [[10, 4, 12, 4, 12, 6], [11, 5.5, 11.2, 5.5, 11.1, 5.6]];
  assert.deepEqual(clipOf(rings), { w: 10, e: 12, s: 4, n: 6 });
  coastPath(rings, (lon, lat) => [lon, lat]);
  assert.equal(segs.length, 4, 'the diagonal and the island three sides; not the two cut sides');
  assert.ok(!segs.some(([x0, y0, x1, y1]) => (y0 === 4 && y1 === 4) || (x0 === 12 && x1 === 12)));
  delete globalThis.Path2D;
});

test('slider: the opening day always has its name; names never collide', () => {
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const run of ['2026-12-16T00:00Z', '2026-12-16T06:00Z', '2026-12-16T12:00Z', '2026-12-16T18:00Z']) for (const [tz, off] of [['Asia/Makassar', 8], ['Asia/Jerusalem', 2]])
    for (const w of [316, 346, 386]) for (const hour of [0, 3, 7, 13, 24, 30, 240]) {
      const m = { run, hours: [0, 240] }, l = dayLabels(m, tz, w, hour), tag = `${run} ${tz} ${w} ${hour}`;
      const day = h => D[new Date(Date.parse(run) + (h + off) * 3600e3).getUTCDay()], x = h => 12 + h / 240 * (w - 24);
      l.forEach((d, k) => { assert.ok(d.x >= 13 && d.x <= w - 13, tag); if (k) assert.ok(d.x - l[k - 1].x >= 30, tag + ' collide'); });
      if (hour < 240) assert.ok(l.some(d => d.label === day(hour) && Math.abs(d.x - x(hour)) <= 30), tag + ' opening day named');
    }
  // the case the owner saw: Wed 16 Dec 19:00 in Israel on the 06z run
  assert.equal(dayLabels({ run: '2026-12-16T06:00Z', hours: [0, 240] }, 'Asia/Jerusalem', 346, 11)[0].label, 'Wed');
});
test('a joined line never wraps with a separator at a line start: each part keeps its own at its end', async () => {
  const { sepLine } = await import('../app/js/ui/kit.js');
  assert.equal(sepLine(['a', '', 'b']), '<span class="nw">a ·</span> <span class="nw">b</span>');
  assert.equal(sepLine(['a']), '<span class="nw">a</span>');
});
