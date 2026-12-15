import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rate, tideStates, dirFactor, tideFactor, normaliseTide } from '../app/js/score.js';
import { model } from '../app/js/data.js';
import { explain } from '../app/js/sessions.js';
import { SEED } from '../app/js/spots.js';

// semidiurnal sine, period 12 h, amplitude 1 m; high at hour 0, 12; low at 6
const P = 12, sine = n => Array.from({ length: n }, (_, i) => Math.cos(2 * Math.PI * i / P));

test('tide state on a sine tide: rising, falling, slack at the turns', () => {
  const lv = sine(60), st = tideStates(lv);
  // between high (0) and low (6.2): falling; between low and high (12.4): rising
  assert.equal(st[3], 'falling'); assert.equal(st[9], 'rising'); assert.equal(st[15], 'falling');
  // at the turns (slope ~0)
  assert.equal(st[6], 'slack'); assert.equal(st[12], 'slack'); assert.equal(st[18], 'slack');
  // mid-tide hours move the fastest
  assert.equal(st[2], 'falling'); assert.equal(st[8], 'rising');
});

test('tide state: ends use one neighbour, null level gives null, flat tide is slack', () => {
  const st = tideStates([0, 0.5, 1, 0.5, 0, null, 0.5, 1]);
  assert.equal(st[0], 'rising'); assert.equal(st[2], 'slack'); assert.equal(st[4], 'falling');
  assert.equal(st[5], null);
  assert.equal(tideStates([1, 0.2])[0], 'falling');
  assert.deepEqual(tideStates([0.3, 0.3, 0.3]), ['slack', 'slack', 'slack']);
});

test('direction factor: 1.00 match, 0.93 slack, 0.85 opposite, 1.00 without tideDir or state', () => {
  assert.equal(dirFactor('rising', 'rising'), 1);
  assert.equal(dirFactor('rising', 'slack'), 0.93);
  assert.equal(dirFactor('rising', 'falling'), 0.85);
  assert.equal(dirFactor('falling', 'rising'), 0.85);
  for (const s of ['rising', 'falling', 'slack', null]) { assert.equal(dirFactor(null, s), 1); assert.equal(dirFactor(undefined, s), 1); }
  assert.equal(dirFactor('rising', null), 1);
});

const H = { swH: 1.5, swT: 12, swD: 200, sw2H: 0, wind: 4, windD: 0 };
const spot = { facing: 180, swell: [150, 250], size: { min: 0.3, ideal: [1, 2], max: 3 }, quality: 1, tide: 'mid' };

test('tide = level factor x direction factor, also for level "all"', () => {
  const s = { ...spot, tideDir: 'rising' };
  const r = rate(s, H, 0.7, 'falling');
  assert.equal(r.tideLevel, tideFactor('mid', 0.7));
  assert.equal(r.tideDirF, 0.85);
  assert.equal(r.tide, tideFactor('mid', 0.7) * 0.85);
  const a = rate({ ...spot, tide: 'all', tideDir: 'falling' }, H, 0.1, 'slack');
  assert.equal(a.tideLevel, 1); assert.equal(a.tide, 0.93);
});

test('null tideDir scores identically to the old rule, to the last digit', () => {
  for (const state of ['rising', 'falling', 'slack', null]) for (const n of [0, 0.3, 0.5, 0.9, null]) {
    const old = Math.round(100 * 1 * rate({ ...spot }, H, n).size * rate({ ...spot }, H, n).wind.f * tideFactor('mid', n)) / 10;
    const a = rate({ ...spot, tideDir: null }, H, n, state), b = rate({ ...spot }, H, n);   // field absent
    assert.equal(a.score, old); assert.equal(b.score, old); assert.equal(a.tide, tideFactor('mid', n));
  }
});

// a model run from a synthetic day: Bali spot with a sine sea level, 3 days
function synth(sea, region = 'Lombok') {
  const n = sea.length, time = Array.from({ length: n }, (_, i) => `2026-12-${String(20 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00`);
  const c = v => Array(n).fill(v);
  return { time, swH: c(1.5), swT: c(12), swD: c(200), sw2H: c(0), sw2T: c(0), sw2D: c(null), waveH: c(1.5), wwH: c(0), sea,
    wind: c(4), windD: c(0), gust: c(6), wx: c(0), temp: c(28), utcOffset: 28800,
    sunrise: ['2026-12-20T06:00', '2026-12-21T06:00', '2026-12-22T06:00'], sunset: ['2026-12-20T18:00', '2026-12-21T18:00', '2026-12-22T18:00'] };
}
test('model: tideDir changes only the direction factor; trend days (no sea level) are unchanged', () => {
  const sea = sine(72).map(x => x * 1.2);
  const base = { id: 'x', region: 'Lombok', lat: -8.9, lon: 116.4, ...spot, tide: 'all' };
  const m0 = model({ ...base, tideDir: null }, synth(sea)), m1 = model({ ...base, tideDir: 'rising' }, synth(sea));
  let diff = 0;
  m0.hours.forEach((h, i) => { const q = m1.hours[i]; if (h.r.score !== q.r.score) diff++; assert.ok(q.r.score <= h.r.score + 1e-9); assert.equal(q.r.tideLevel, h.r.tideLevel); });
  assert.ok(diff > 10);
  const none = synth(Array(72).fill(null));
  const t0 = model({ ...base, tideDir: null }, none), t1 = model({ ...base, tideDir: 'rising' }, none);
  t0.hours.forEach((h, i) => { assert.equal(t1.hours[i].r.score, h.r.score); assert.equal(h.r.tide, 1); assert.equal(t1.hours[i].r.tideState, null); });
});

test('tideDir table: only the notes that name a direction', () => {
  const dir = Object.fromEntries(SEED.map(s => [s.id, s.tideDir]));
  const want = { 'gerupuk-inside': 'rising', 'gerupuk-outside-right': 'rising', 'ekas-outside': 'rising', 'selong-belanak': 'rising', 'padang-padang': 'rising', 'canggu-echo': 'rising', keramas: 'rising',
    'don-don': 'falling', 'ekas-inside': 'falling', bingin: 'falling' };
  for (const s of SEED) assert.equal(s.tideDir, want[s.id] ?? null, s.id);
  assert.equal(SEED.length, 17); assert.equal(dir['desert-point'], null);
});

test('explain: says level and direction', () => {
  const hr = (state, tideF) => ({ r: { wind: { kind: 'offshore' } }, hr: 8 });
  const mk = (state, dirF, size = 1, wind = 1) => ({ why: { size, wind, tide: dirF, tideLevel: 1, hb: 1.5, swT: 12, swD: 200, windKn: 4, windKind: 'offshore', tideWord: 'mid', tidePref: 'mid', tideDir: 'rising', tideState: state, ideal: [1, 2], max: 3, min: 0.5, glassy: false },
    hours: [hr()], after: [] });
  assert.equal(explain(mk('rising', 1, 0.5, 0.5)).win, 'tide mid, rising: suits this spot');
  assert.equal(explain(mk('falling', 0.85, 1, 1)).risk, 'tide mid, falling: this spot prefers rising');
});
