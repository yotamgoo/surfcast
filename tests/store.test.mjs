// store.js selectors, offline: localStorage/navigator shims + mocked fetch that serves tests/fixtures/*.json.
// Fixed clock: 2026-12-14 10:00 local (WITA, UTC+8) = 02:00Z, inside the fixture's 8 days (2026-12-14 .. 12-21).
import { test, before, beforeEach, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => void mem.set(k, String(v)),
  removeItem: k => void mem.delete(k), clear: () => mem.clear(),
};
let online = true;
Object.defineProperty(globalThis, 'navigator', { value: { get onLine() { return online; } }, configurable: true });

const fx = f => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url)));
const MARINE = fx('marine'), WEATHER = fx('weather');
let fetchCalls = 0, failFetch = false;
// Serve one fixture entry per requested coordinate (cycled), with model-suffixed variables when `models=` is asked.
globalThis.fetch = async url => {
  fetchCalls++;
  if (failFetch) return { ok: false, status: 500, text: async () => 'boom', json: async () => ({}) };
  const u = new URL(url), n = u.searchParams.get('latitude').split(',').length;
  const src = u.pathname.includes('marine') ? MARINE : WEATHER;
  const models = (u.searchParams.get('models') || '').split(',').filter(Boolean);
  const out = Array.from({ length: n }, (_, i) => {
    const e = structuredClone(src[i % src.length]);
    if (models.length) {
      const h = {}, f = i % 2 ? 1.15 : 0.9;                         // models disagree a little, differently per model
      for (const [mi, m] of models.entries()) for (const [k, v] of Object.entries(e.hourly)) {
        h[k === 'time' ? k : `${k}_${m}`] = k === 'time' ? v : v.map(x => (typeof x === 'number' && (k.includes('height') || k.includes('speed')) ? x * (mi ? f : 1) : x));
      }
      e.hourly = h;
    }
    return e;
  });
  return { ok: true, status: 200, json: async () => out };
};

mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-14T02:00:00Z') });
const store = await import('../app/js/store.js');
const { SEED } = await import('../app/js/spots.js');
const { BASES, driveMin } = await import('../app/js/travel.js');
const { addLog } = await import('../app/js/log.js');
const { WINDOWS } = await import('../app/js/score.js');
const { state, load, prefs, boardView, spotView, bestSessions, todayTomorrow, pulsesView, dataStatus, rebuild } = store;
after(() => mock.timers.reset());

before(async () => { await load(true); });

test('load builds an entry for every seed spot', () => {
  assert.equal(state.entries.length, SEED.length);
  assert.equal(store.localNowIso(), '2026-12-14T10:00');
});

test('boardView: ranked rows, 7 x 4 ribbon, fields', () => {
  const rows = boardView({ dayIndex: 0, windowId: 'morning' });
  assert.equal(rows.length, SEED.length);
  // V10: sorted by the DISPLAYED score (a 7.5+ without ideal size shows 7.4 Fun), so number, word and order agree
  for (let i = 1; i < rows.length; i++) assert.ok((rows[i - 1].display ?? -1) >= (rows[i].display ?? -1), 'sorted by displayed score desc');
  for (const r of rows) if (r.score != null) assert.ok(r.display <= r.score && typeof r.word === 'string');
  for (const r of rows) {
    assert.equal(r.ribbon.length, 7);
    for (const d of r.ribbon) { assert.equal(d.length, WINDOWS.length); for (const c of d) assert.ok('score' in c); }
    assert.ok(['offshore', 'cross', 'onshore', null].includes(r.windKind));
    if (r.score != null) {
      assert.ok(r.hr >= 9 && r.hr < 12, 'best hour lies in the window');
      assert.equal(r.ribbon[0][1].score, r.score, 'ribbon cell for the slot equals the row score');
      assert.ok(r.conf && ['low', 'medium', 'high'].includes(r.conf.label) && r.conf.c >= 0 && r.conf.c <= 1);
      for (const k of ['hb', 'swT', 'swD', 'windKn', 'tideWord']) assert.notEqual(r[k], null, k);
    }
  }
  const dp = rows.find(r => r.spotId === 'desert-point');
  assert.equal(dp.drive, driveMin(BASES.find(b => b.id === prefs.base), SEED.find(s => s.id === 'desert-point')));
});

test('boardView: area filter, other windows, day out of range', () => {
  const kuta = boardView({ area: 'Kuta Lombok' });
  assert.ok(kuta.length > 0 && kuta.every(r => r.area === 'Kuta Lombok'));
  const dawn = boardView({ windowId: 'dawn' }), late = boardView({ windowId: 'late', dayIndex: 3 });
  assert.notDeepEqual(dawn.map(r => r.score), late.map(r => r.score));
  assert.ok(boardView({ dayIndex: 40 }).every(r => r.score === null && r.ribbon.length === 7));
});

test('spotView: shape, hours cover the day, factors multiply to the score', () => {
  const v = spotView('uluwatu', 1);
  assert.ok(v && v.spot.id === 'uluwatu');
  for (const k of ['facing', 'offshore', 'guideWind', 'swell', 'tide', 'quality', 'conf', 'sources', 'notes', 'size']) assert.ok(k in v.spot, k);
  assert.equal(v.spot.offshore, (v.spot.facing + 180) % 360);
  assert.equal(v.days.length, 7);
  assert.equal(v.days[0].windows.length, 4);
  assert.equal(v.date, '2026-12-15');
  assert.equal(v.hours.length, 24);
  assert.ok(v.sun.rise > 4 && v.sun.set > 15);
  let checked = 0;
  for (const h of v.hours) {
    if (h.score == null) continue;
    const f = h.factors, p = 10 * f.quality * f.size * f.wind * f.tide;
    assert.ok(Math.abs(p - h.score) <= 0.051, `${h.t}: ${p} vs ${h.score}`);
    checked++;
  }
  assert.ok(checked >= 20);
  assert.ok(v.tide.max > v.tide.min && v.tide.highs.length >= 1 && v.tide.lows.length >= 1);
  for (const x of [...v.tide.highs, ...v.tide.lows]) assert.ok(x.hr >= 0 && x.hr < 24 && typeof x.sea === 'number');
  assert.ok(v.tide.highs.every(x => x.sea > v.tide.min) && v.tide.lows.every(x => x.sea < v.tide.max));
  assert.equal(spotView('nope', 0), null);
});

test('spotView: next = first hour >= 6 from now (current hour included), else best of the week', () => {
  const v = spotView('desert-point');
  const all = state.entries.find(e => e.spot.id === 'desert-point').m.hours.filter(h => h.light && h.r && h.t >= '2026-12-14T10:00');
  const good = all.find(h => h.r.score >= 6);
  const pick = good || all.reduce((a, h) => (h.r.score > a.r.score ? h : a));
  assert.equal(v.next.t, pick.t); assert.equal(v.next.good, !!good);
  assert.equal(v.date, pick.day, 'default day = day of the next window');
});

test('bestSessions: reachability against the base and the limit', () => {
  prefs.base = 'kuta-lombok'; prefs.maxDrive = 75; rebuild();
  const reach = bestSessions({ limit: 200 });
  assert.ok(reach.length > 0);
  const lombok = new Set(SEED.filter(s => s.region === 'Lombok').map(s => s.id));
  for (const s of reach) { assert.ok(s.drive != null && s.drive <= 75); assert.ok(lombok.has(s.spotId), 'no Bali spot from a Lombok base'); }
  for (let i = 1; i < reach.length; i++) assert.ok(reach[i - 1].score >= reach[i].score);
  const everything = bestSessions({ reachableOnly: false, limit: 500 });
  assert.ok(everything.length > reach.length);
  assert.ok(everything.some(s => s.drive == null), 'Bali spots have no drive from Lombok');
  assert.equal(bestSessions({ limit: 3 }).length, 3);
  assert.ok(!('hours' in reach[0]) && !('after' in reach[0]), 'plain data, no hour objects');
  // raising the limit pulls Desert Point (far) in; changing base needs no rebuild
  const far = driveMin(BASES[0], SEED.find(s => s.id === 'desert-point'));
  prefs.maxDrive = far - 1;
  assert.ok(!bestSessions({ limit: 500 }).some(s => s.spotId === 'desert-point'));
  prefs.maxDrive = far + 1;
  assert.ok(bestSessions({ limit: 500 }).some(s => s.spotId === 'desert-point'));
  prefs.base = 'uluwatu'; prefs.maxDrive = 75;
  assert.ok(bestSessions({ limit: 500 }).every(s => SEED.find(x => x.id === s.spotId).region === 'Bali'));
  prefs.base = 'kuta-lombok';
});

test('todayTomorrow and pulsesView', () => {
  const t = todayTomorrow();
  assert.match(t.today.text, /^Today/); assert.match(t.tomorrow.text, /^Tomorrow/);
  assert.equal(t.today.session.day, '2026-12-14'); assert.equal(t.tomorrow.session.day, '2026-12-15');
  assert.ok(t.today.session.drive <= prefs.maxDrive);
  const p = pulsesView();
  assert.deepEqual(p.map(x => x.region).sort(), ['Bali', 'Lombok']);
  assert.ok(p.every(x => Array.isArray(x.pulses)));
});

test('dataStatus kinds', async () => {
  const d0 = state.data.fetched;
  const set = ago => { state.data.fetched = Date.now() - ago * 60000; };
  set(10); assert.deepEqual(dataStatus(), { kind: 'fresh', minutes: 10, loading: false, error: null });
  set(181); assert.equal(dataStatus().kind, 'stale');
  set(1441); assert.equal(dataStatus().kind, 'old');
  online = false; assert.equal(dataStatus().error, 'offline'); online = true;
  state.error = 'fetch-failed'; assert.equal(dataStatus().error, 'fetch-failed'); state.error = null;
  state.loading = true; assert.equal(dataStatus().loading, true); state.loading = false;
  const keep = state.data; state.data = null;
  assert.deepEqual(dataStatus(), { kind: 'none', minutes: null, loading: false, error: null });
  state.data = keep; state.data.fetched = d0;
});

test('load: fetch failure keeps cached data and reports the error', async () => {
  failFetch = true; await load(true); failFetch = false;
  assert.equal(dataStatus().error, 'fetch-failed');
  assert.ok(boardView().length > 0, 'old data still served');
  await load(true);
  assert.equal(dataStatus().error, null);
});

test('calibration applies after 4 logs, not before', () => {
  const size = id => spotView(id, 1).hours.map(h => h.hb);
  const base = size('uluwatu');
  const log = size => addLog({ spotId: 'uluwatu', t: '2026-12-10T08', size, good: true, fc: 1 });
  for (let i = 0; i < 3; i++) log(1);
  rebuild();
  assert.deepEqual(size('uluwatu'), base, '3 logs: no correction');
  assert.equal(spotView('uluwatu', 1).cal.active, false);
  log(1); rebuild();                                   // 4 logs, all "bigger": factor 1.2
  const v = spotView('uluwatu', 1);
  assert.equal(v.cal.active, true); assert.ok(Math.abs(v.cal.factor - 1.2) < 1e-9);
  const hs = v.hours.filter(h => h.hb > 0.3);
  assert.ok(hs.length > 0);
  hs.forEach(h => assert.equal(h.factors.calib, 1.2));
  const after4 = size('uluwatu');
  base.forEach((b, i) => { if (b > 0) assert.ok(Math.abs(after4[i] - 1.2 * b) <= 0.11, `hb x1.2 at ${i}: ${b} -> ${after4[i]}`); });
  assert.deepEqual(size('desert-point'), spotView('desert-point', 1).hours.map(h => h.hb));
  assert.ok(spotView('desert-point', 1).hours.every(h => !h.factors || h.factors.calib === 1), 'other spots untouched');
});

test('spotView span: 16 asked, capped by the data (fixture has 8 days)', () => {
  const v = spotView(SEED[0].id, 0, { span: 16 });
  assert.equal(v.days.length, store.dayDates().length);
  assert.ok(v.days.length >= 7 && v.days.length <= 16);
});

test('longPulses: regions with pulses arrays', () => {
  const p = store.longPulses();
  assert.ok(Array.isArray(p) && p.every(r => Array.isArray(r.pulses)));
});

test('one headline score per spot and day: spotView day best = that spot-day session; windows use the same 2-3 h mean rule', () => {
  const sess = bestSessions({ reachableOnly: false, limit: 1e6, days: 16 });
  let n = 0;
  for (const s of SEED) {
    const v = spotView(s.id, 0, { span: 16 });
    v.days.forEach((d, i) => {
      const se = sess.find(x => x.spotId === s.id && x.day === d.date);
      if (!se) return;
      assert.equal(d.best, se.score, `${s.id} ${d.date}: day best = session score`);
      assert.deepEqual([d.bestFrom, d.bestTo, d.bestHr], [se.from, se.to, se.peakHr], `${s.id} ${d.date}: same hours`);
      for (const w of d.windows) if (w.score != null) {
        assert.ok(w.hr >= w.from && w.hr < w.to, 'window hour inside the window');
        assert.ok([6, 9, 12, 15].includes(w.from) && w.to === w.from + 3, 'windows keep their fixed hours');
        if (i > 0) assert.ok(w.score <= d.best + 1e-9, `${s.id} ${d.date} ${w.id}: a window never beats the day's best stretch`);
      }
      n++;
    });
  }
  assert.ok(n > 50, `checked ${n} spot-days`);
});

test('hourly refresh: due at 60 min (not before), never twice at once, and not while offline', async () => {
  const { isDue, refreshIfDue, minutesOf, REFRESH_MS } = store;
  assert.equal(REFRESH_MS, 60 * 60 * 1000);
  const t0 = Date.parse('2026-12-14T02:00:00Z');
  assert.equal(isDue(null, t0), true, 'no data: due');
  assert.equal(isDue(t0, t0 + 59 * 60e3), false, '59 min: not yet');
  assert.equal(isDue(t0, t0 + 60 * 60e3), true, '60 min: due');
  assert.equal(isDue(t0 - 5 * 3600e3, t0), true, '5 h: due');
  await load(true);
  const f = state.data.fetched;
  assert.equal(minutesOf(), 0);
  let n = fetchCalls; refreshIfDue(f + 30 * 60e3); assert.equal(fetchCalls, n, 'fresh data: no request');
  online = false; n = fetchCalls; refreshIfDue(f + 2 * 3600e3); assert.equal(fetchCalls, n, 'offline: no request'); online = true;
  mock.timers.setTime(f + 61 * 60e3);
  assert.equal(minutesOf(), 61, 'footer age counts from the fetch');
  n = fetchCalls; refreshIfDue(); const a = load(), b = load(); assert.equal(a, b, 'one refetch at a time'); await a;
  assert.equal(fetchCalls - n, 5, 'one refresh = 5 requests (3 forecast + 2 ensemble), all seed spots batched');
  assert.equal(minutesOf(), 0, 'age resets after the refetch');
  mock.timers.setTime(Date.parse('2026-12-14T02:00:00Z'));
  await load(true);
});

test('banners keep their wording: stale says the age with Refresh, offline and failed say so; never "undefined"', async () => {
  const { statusBanner } = await import('../app/js/ui/kit.js');
  assert.match(statusBanner('stale'), /<b>Data 3 h old<\/b>.*Refresh/);
  assert.match(statusBanner('offline'), /<b>Offline<\/b> · forecast 3 h old/);
  assert.match(statusBanner('failed'), /<b>Couldn't refresh<\/b> · data 3 h old.*Retry/);
  assert.equal(typeof statusBanner(), 'string');
});

test('a failed automatic refresh is not retried every minute: next automatic try after 15 min; Retry is not held', async () => {
  const { refreshIfDue, RETRY_MS } = store;
  const settle = () => new Promise(r => setTimeout(r, 30));   // real timer: Date alone is mocked
  assert.equal(RETRY_MS, 15 * 60 * 1000);
  await load(true);
  const f = state.data.fetched;
  failFetch = true;
  mock.timers.setTime(f + 3 * 3600e3);                        // well past due; earlier tests may have tried at other times
  let n = fetchCalls; await load(); assert.ok(fetchCalls > n, 'startup load tries and fails');
  mock.timers.setTime(f + 3 * 3600e3 + 30e3); n = fetchCalls; refreshIfDue(); await settle(); assert.equal(fetchCalls, n, 'foreground 30 s after a failed startup: held');
  mock.timers.setTime(f + 3 * 3600e3 + 60e3);  n = fetchCalls; refreshIfDue(); await settle(); assert.equal(fetchCalls, n, '1 min later: held');
  mock.timers.setTime(f + 3 * 3600e3 + 14 * 60e3); n = fetchCalls; refreshIfDue(); await settle(); assert.equal(fetchCalls, n, '14 min later: held');
  mock.timers.setTime(f + 3 * 3600e3 + 16 * 60e3); n = fetchCalls; refreshIfDue(); await settle(); assert.ok(fetchCalls > n, '16 min later: tried again');
  assert.equal(state.error, 'fetch-failed', 'the failure is shown (Couldn\'t refresh banner)');
  n = fetchCalls; await load(true); assert.ok(fetchCalls > n, 'Retry goes straight through');
  failFetch = false; await load(true); assert.equal(state.error, null);
  mock.timers.setTime(Date.parse('2026-12-14T02:00:00Z')); await load(true);
});

test('day lists: a spot row per day carries the day headline; the reach list is the board hero pick and follows the base', async () => {
  const { spotDays, reachDays, dayDates } = store;
  await load(true);
  const id = 'gerupuk-inside', v0 = spotView(id, 0, { span: 16 }), rows = spotDays(id);
  assert.equal(rows.length, v0.days.filter(d => d.windows.length).length);
  rows.forEach((r, i) => {
    assert.equal(r.score, v0.days[i].best, `day ${i}: row score = day headline`);
    assert.equal(r.trend, i >= 10);
    if (r.score != null) { assert.ok(r.from < r.to && r.to - r.from <= 3); assert.equal(typeof r.wind, 'number'); assert.equal(r.hr, v0.days[i].bestHr); }
  });
  const check = () => {
    const all = bestSessions({ limit: 100000, days: 16 }), rd = reachDays();
    assert.equal(rd.length, dayDates().length);
    rd.forEach((d, i) => { const want = all.find(x => x.day === dayDates()[i]) || null; assert.equal(d.s?.spotId ?? null, want?.spotId ?? null); if (d.s) assert.ok(d.s.drive <= prefs.maxDrive); });
    return rd;
  };
  const lombok = check(); assert.ok(lombok.some(d => d.s));
  lombok.filter(d => d.s).forEach(d => assert.equal(state.entries.find(e => e.spot.id === d.s.spotId).spot.region, 'Lombok'));
  prefs.base = 'canggu'; rebuild();
  try { check().filter(d => d.s).forEach(d => assert.equal(state.entries.find(e => e.spot.id === d.s.spotId).spot.region, 'Bali')); }
  finally { prefs.base = 'kuta-lombok'; rebuild(); }
});

test('a searched spot in another time zone keeps its own clock (now, today) while the board keeps WITA', async () => {
  const { setDb } = await import('../app/js/spotdb.js');
  setDb([{ id: 'pt_test', name: 'Test Ericeira Reef', island: 'Portugal, Ericeira', lat: 38.96, lon: -9.42, type: 'reef', dir: 'right',
    facing: 290, facing_confidence: 'medium', pin_precision: 'approx', sources: ['https://example.org'] }]);
  const f = globalThis.fetch;   // the fixture series read as Lisbon local time (UTC+0)
  globalThis.fetch = async url => { const r = await f(url); const j = await r.json(); return { ...r, json: async () => j.map(e => ({ ...e, utc_offset_seconds: 0, timezone: 'Europe/Lisbon' })) }; };
  try { await store.loadDbSpot('pt_test', { force: true }); } finally { globalThis.fetch = f; }
  assert.equal(store.spotNowIso('db-pt_test'), '2026-12-14T02:00', 'Lisbon at 02:00Z');
  assert.equal(store.localNowIso(), '2026-12-14T10:00', 'the board still runs on WITA');
  const v = spotView('db-pt_test', 0, { span: 16 });
  assert.equal(v.days[0].date, '2026-12-14');
  assert.equal(driveMin(store.base(), v.spot), null, 'Portugal from Kuta: no drive time');
  assert.equal(v.spot.drive, null);
  const rows = store.spotDays('db-pt_test');
  assert.ok(rows.length && rows[0].date === '2026-12-14');
  // with its own clock, 06:00-09:00 today are still ahead (WITA would say 10:00 and drop them)
  assert.ok(!v.next || v.next.t >= '2026-12-14T02:00');
  setDb(null);
});
