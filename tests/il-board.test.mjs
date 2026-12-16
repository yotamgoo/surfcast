// The board follows the home base: an Israeli base ranks the ratable Israeli database spots (one batch, own cache keys, Israeli clock),
// an Indonesian base the built-in spots. Same harness as store.test.mjs (fixed clock, mocked fetch serving tests/fixtures).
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
    const m = u.searchParams.get('models');
    if (m) { const h = { time: e.hourly.time }; for (const [k, v] of Object.entries(e.hourly)) if (k !== 'time') for (const x of m.split(',')) h[`${k}_${x}`] = v; e.hourly = h; }
    return e;
  });
  return { ok: true, status: 200, json: async () => out };
};
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-14T02:00:00Z') });
const S = await import('../app/js/store.js');
const { setDb, ratable } = await import('../app/js/spotdb.js');
const { SEED } = await import('../app/js/spots.js');
const { BASES } = await import('../app/js/travel.js');
after(() => mock.timers.reset());
const RECS = JSON.parse(readFileSync(new URL('../app/data/spot-db.json', import.meta.url))).spots;
before(() => { setDb(RECS); });

test('the four Israeli bases exist, island Israel; the Indonesian ones are unchanged', () => {
  assert.deepEqual(BASES.filter(b => b.island === 'Israel').map(b => b.id), ['il-haifa', 'il-sharon', 'il-telaviv', 'il-south']);
  assert.ok(BASES.some(b => b.id === 'kuta-lombok'));
});

test('the Israeli batch has its own cache key, v2: a stored v1 (Israel-only variant) result is never reused', async () => {
  assert.equal(S.IL_KEY, 'surfcast.data.il.v2');
  const nIl = RECS.filter(r => r.id.startsWith('il_') && ratable(r)).length;
  assert.ok(nIl > 0 && nIl <= 46);
  const spots = S.israelSpots();
  assert.equal(spots.length, nIl);
  // plant a fresh, key-matching v1 entry: it must not stand in for the batch
  const { spotKey } = await import('../app/js/data.js');
  mem.set('surfcast.data.il.v1', JSON.stringify({ fetched: Date.now(), key: spotKey(spots), bySpot: {} }));
  S.prefs.base = 'il-telaviv'; S.state.data = null;
  const before = calls.length;
  await S.load(true);
  assert.ok(calls.length > before, 'fetched, not read from v1');
  assert.ok(mem.has('surfcast.data.il.v2'));
  assert.equal(S.state.entries.length, nIl);
  assert.ok(S.state.entries.every(e => e.spot.ratable && e.spot.id.startsWith('db-il_') && !('profile' in e.spot)));
  assert.ok(calls.slice(before).filter(c => c.marine && !c.models).every(c => c.n === nIl && !/wind_wave_period/.test(c.vars)), 'one batch, the usual ten variables');
  // same fetches as the Indonesian board: the ensemble too, under its own key
  assert.ok(calls.slice(before).some(c => c.models && /meteofrance/.test(c.models)), 'ensemble fetched');
  assert.ok(mem.has('surfcast.ensemble.il.v1'));
  assert.equal(S.localNowIso(), '2026-12-14T04:00');
  assert.ok(S.reachableEntries().every(x => x.spot.region.startsWith('Israel')));
});

test('between two Israeli bases nothing is refetched; back to Indonesia the built-in spots return', async () => {
  const c1 = calls.length; await S.setBase('il-haifa'); assert.equal(calls.length, c1);
  await S.setBase('kuta-lombok');
  assert.equal(S.state.entries.length, SEED.length);
  assert.ok(mem.has('surfcast.data.v2') && mem.has('surfcast.ensemble.v1'));
  assert.equal(S.localNowIso(), '2026-12-14T10:00');
});
