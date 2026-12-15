// Board spot set follows the home base: Israeli base = ratable Israeli spots (one batch, own cache key, Israeli clock), Indonesian
// base = the built-in spots. Same harness as store.test.mjs (fixed clock, mocked fetch serving tests/fixtures).
import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => void mem.set(k, String(v)), removeItem: k => void mem.delete(k), clear: () => mem.clear() };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
const fx = f => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url)));
const MARINE = fx('marine'), WEATHER = fx('weather');
const calls = [];
globalThis.fetch = async url => {
  const u = new URL(url), n = u.searchParams.get('latitude').split(',').length, marine = u.pathname.includes('marine');
  calls.push({ marine, n, vars: u.searchParams.get('hourly'), models: u.searchParams.get('models') });
  const il = +u.searchParams.get('latitude').split(',')[0] > 0;
  const out = Array.from({ length: n }, (_, i) => {
    const e = structuredClone((marine ? MARINE : WEATHER)[i % 5]);
    if (il) e.utc_offset_seconds = 7200, e.timezone = 'Asia/Jerusalem';
    if (u.searchParams.get('models')) { const h = { time: e.hourly.time }; for (const [k, v] of Object.entries(e.hourly)) if (k !== 'time') h[`${k}_ncep_gfswave025`] = v; e.hourly = h; }
    return e;
  });
  return { ok: true, status: 200, json: async () => out };
};
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-14T02:00:00Z') });
const S = await import('../app/js/store.js');
const { setDb } = await import('../app/js/spotdb.js');
const { SEED } = await import('../app/js/spots.js');
after(() => mock.timers.reset());
const RECS = JSON.parse(readFileSync(new URL('../app/data/spot-db.json', import.meta.url))).spots;
before(() => { setDb(RECS); });

test('Indonesian base: the 17 built-in spots, no Israeli request', async () => {
  S.prefs.base = 'kuta-lombok'; await S.load(true);
  assert.equal(S.state.entries.length, SEED.length);
  assert.ok(S.state.entries.every(e => !e.spot.profile));
  assert.ok(calls.every(c => !/wind_wave_period/.test(c.vars || '')), 'Indonesian requests do not ask for wind_wave_period');
  assert.ok(mem.has('surfcast.data.v2') && !mem.has(S.IL_KEY));
});

test('switching to an Israeli base loads the ratable Israeli spots as one batch under their own key, and back', async () => {
  const nIl = RECS.filter(r => r.id.startsWith('il_') && !(r.sheltered?.length)).length;
  assert.equal(nIl, 46);
  const before = calls.length;
  await S.setBase('il-telaviv');
  assert.equal(S.state.entries.length, nIl);
  assert.ok(S.state.entries.every(e => e.spot.profile === 'med' && e.spot.ratable && e.spot.id.startsWith('db-il_')));
  assert.ok(!S.state.entries.some(e => SEED.some(s => s.id === e.spot.id)), 'no Indonesian spot under an Israeli base');
  const marine = calls.slice(before).filter(c => c.marine);
  assert.ok(marine.length >= 1 && marine.every(c => c.n === nIl && /wind_wave_period/.test(c.vars)), 'one batch, wind_wave_period asked');
  assert.ok(mem.has(S.IL_KEY));
  assert.equal(JSON.parse(mem.get(S.IL_KEY)).key.split('|').length, nIl);
  assert.equal(S.state.ens, null);
  // every entry has hours with a med breakdown: chop present, tide 1; the Israeli clock
  const e = S.state.entries[0], h = e.m.hours.find(x => x.r);
  assert.ok(h && 'chop' in h.r && h.r.tide === 1);
  assert.equal(S.state.data.bySpot[e.spot.id].utcOffset, 7200);
  assert.equal(S.localNowIso(), '2026-12-14T04:00');
  // the board ranks by drive time from Tel Aviv: only Israeli spots, all in reach or not
  const rows = S.boardView({ dayIndex: 0, windowId: 'morning' });
  assert.equal(rows.length, nIl); assert.ok(rows.every(r => r.region.startsWith('Israel')));
  assert.ok(S.reachableEntries().every(x => x.spot.region.startsWith('Israel')));
  // between two Israeli bases nothing is refetched
  const c1 = calls.length; await S.setBase('il-haifa'); assert.equal(calls.length, c1); assert.equal(S.state.entries.length, nIl);
  // back to Indonesia: the built-in spots again, from the first cache, no Israeli spot
  await S.setBase('kuta-lombok');
  assert.equal(S.state.entries.length, SEED.length); assert.ok(S.state.entries.every(e => !e.spot.profile));
  assert.equal(S.localNowIso(), '2026-12-14T10:00');
});

test('an old cache without wind_wave_period (wwT) still reads and rates', () => {
  const d = JSON.parse(mem.get(S.IL_KEY)); for (const s of Object.values(d.bySpot)) delete s.wwT;
  mem.set(S.IL_KEY, JSON.stringify(d));
  S.prefs.base = 'il-telaviv'; S.state.data = null;
  S.state.data = JSON.parse(mem.get(S.IL_KEY)); S.rebuild();
  const h = S.state.entries[0].m.hours.find(x => x.r);
  assert.ok(h && h.wwT === null && Number.isFinite(h.r.score));
  S.prefs.base = 'kuta-lombok';
});
