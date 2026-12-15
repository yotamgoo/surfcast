// Display units (units.js): conversion and rounding rules, ranges, chart tick sets, old prefs, and the default units rendering
// exactly what the app showed before the module existed (tests/fixtures/units-default.json, made from the code at 13899ba).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as U from '../app/js/units.js';
import { sample } from './fixtures/units-sample.mjs';

afterEach(() => U.setUnits(U.DEFAULTS));

test('defaults: m, kn, C; old, partial or broken prefs get them', () => {
  assert.deepEqual(U.DEFAULTS, { height: 'm', wind: 'kn', temp: 'C' });
  assert.deepEqual(U.fromPrefs({ units: 'm', base: 'canggu', maxDrive: 75 }), U.DEFAULTS);
  assert.deepEqual(U.fromPrefs(null), U.DEFAULTS);
  assert.deepEqual(U.fromPrefs({ height: 'furlongs', wind: 7, temp: 'K' }), U.DEFAULTS);
  assert.deepEqual(U.fromPrefs({ height: 'ft', wind: 'mph', temp: 'F' }), { height: 'ft', wind: 'mph', temp: 'F' });
  assert.equal(U.signature(), 'm|kn|C');
});
test('the store applies the defaults to an install from before, and keeps a stored choice', async () => {
  const S = await import('../app/js/store.js');
  assert.equal(S.prefs.height, 'm'); assert.equal(S.prefs.wind, 'kn'); assert.equal(S.prefs.temp, 'C');
  assert.equal(S.prefs.maxDrive, 75);
});
test('height in feet: 0.5 ft below 10 ft, whole feet from 10 ft', () => {
  U.setUnits({ height: 'ft' });
  const ft = m => U.hv(m / U.FT);   // m given as feet / FT, so the cases read in feet
  assert.equal(ft(0), '0'); assert.equal(ft(3), '3'); assert.equal(ft(3.2), '3'); assert.equal(ft(3.3), '3.5'); assert.equal(ft(3.7), '3.5'); assert.equal(ft(3.8), '4');
  assert.equal(ft(9.7), '9.5'); assert.equal(ft(9.8), '10'); assert.equal(ft(10.4), '10'); assert.equal(ft(10.6), '11'); assert.equal(ft(14.5), '15');
  assert.equal(U.hu(1), '3.5 ft'); assert.equal(U.hu(2), '6.5 ft'); assert.equal(U.hu(null), '-'); assert.equal(U.hUnit(), 'ft');
});
test('height in metres stays one decimal', () => { assert.equal(U.hv(1.44), '1.4'); assert.equal(U.hu(2), '2.0 m'); assert.equal(U.hUnit(), 'm'); });
test('ranges: "1.0-1.4" in metres, "3-5" in feet, a pair that rounds together shows once, trend gets ~', () => {
  assert.equal(U.hRange(1, 1.4), '1.0-1.4'); assert.equal(U.hRange(1, 1.4, true), '~1.0-1.4');
  U.setUnits({ height: 'ft' });
  assert.equal(U.hRange(1, 1.5), '3.5-5'); assert.equal(U.hRange(0.9, 1.4), '3-4.5'); assert.equal(U.hRange(2.5, 3.4), '8-11');
  assert.equal(U.hRange(1.0, 1.04), '3.5'); assert.equal(U.hRange(1, 1.5, true), '~3.5-5'); assert.equal(U.hRange(1, 1.5, false, '-'), '3.5-5');
  assert.equal(U.sizeRange(0.8, 2.5), '2.5-8'); U.setUnits({ height: 'm' }); assert.equal(U.sizeRange(0.8, 2.5), '0.8-2.5');
});
test('signed tide heights', () => {
  assert.equal(U.hSigned(0.35), '+0.4'); assert.equal(U.hSigned(-0.04), '0.0'); assert.equal(U.hSigned(-1.26), '-1.3');
  U.setUnits({ height: 'ft' });
  assert.equal(U.hSigned(0.3), '+1'); assert.equal(U.hSigned(-0.5), '-1.5'); assert.equal(U.hSigned(0.01), '0'); assert.equal(U.hSigned(2), '+6.5');
});
test('wind: whole numbers in every unit; km/h and mph from knots', () => {
  assert.equal(U.speed(10), 10); assert.equal(U.speedTxt(10), '10 kn'); assert.equal(U.speed(null), '-');
  U.setUnits({ wind: 'km/h' }); assert.equal(U.speed(10), 19); assert.equal(U.speedTxt(10), '19 km/h'); assert.equal(U.speed(4.4), 8); assert.equal(U.wUnit(), 'km/h');
  U.setUnits({ wind: 'mph' }); assert.equal(U.speed(10), 12); assert.equal(U.speedTxt(25), '29 mph'); assert.equal(Number.isInteger(U.speed(7.7)), true);
});
test('temperature: Celsius or Fahrenheit, whole numbers', () => {
  assert.equal(U.temp(28.4), 28); assert.equal(U.temp(null), null);
  U.setUnits({ temp: 'F' }); assert.equal(U.temp(28.4), 83); assert.equal(U.temp(0), 32); assert.equal(U.temp(-1.2), 30);
});
test('chart ticks: round numbers of the shown unit, as base positions', () => {
  const shown = (kind, base) => U.ticks(kind, base).map(v => U.tickValue(kind, v));
  assert.deepEqual(shown('h', 1.5), [0, .5, 1, 1.5]); assert.deepEqual(shown('w', 20), [0, 10, 20]);
  U.setUnits({ height: 'ft', wind: 'km/h' });
  for (const [d, want] of [[2, [0, 1, 2]], [4, [0, 2, 4]], [6, [0, 2, 4, 6]], [8, [0, 4, 8]], [10, [0, 5, 10]], [15, [0, 5, 10, 15]], [20, [0, 10, 20]], [40, [0, 20, 40]]])
    assert.deepEqual(shown('h', U.niceMax('h', d / U.FT)), want, `ft ${d}`);
  for (const [d, want] of [[10, [0, 5, 10]], [20, [0, 10, 20]], [30, [0, 10, 20, 30]], [40, [0, 20, 40]], [60, [0, 20, 40, 60]], [100, [0, 50, 100]]])
    assert.deepEqual(shown('w', U.niceMax('w', d / U.KMH)), want, `km/h ${d}`);
  // the tightest round maximum: 1.2 m is 3.9 ft, so the axis tops out at 4 ft; 12 kn is 22 km/h, so 30
  assert.equal(Math.round(U.tickValue('h', U.niceMax('h', 1.2))), 4); assert.equal(Math.round(U.tickValue('w', U.niceMax('w', 12))), 30);
  U.setUnits({ wind: 'mph' }); assert.equal(Math.round(U.tickValue('w', U.niceMax('w', 12))), 15);   // 13.8 mph
  U.setUnits({ height: 'ft' }); assert.equal(Math.round(U.tickValue('t', U.niceMax('t', 1.2))), 4);   // tide +-3.9 ft
});
test('the track scale follows the unit and stays in base units', async () => {
  const { trackScale } = await import('../app/js/ui/draw.js');
  const views = [{ hours: [{ hr: 9, light: true, hb: 1.2, wind: 12, sea: 1.0 }], rated: true }];
  const m = trackScale(views); U.setUnits({ height: 'ft', wind: 'km/h' }); const f = trackScale(views);
  assert.ok(f.wmax >= m.wmax * 0.5 && Math.abs(f.wmax * U.FT - 6) < 1e-6 || Math.abs(f.wmax * U.FT - 4) < 1e-6, 'a round number of feet');
  assert.ok(Math.abs(f.kmax * U.KMH - 30) < 1e-6, 'a round number of km/h');
});
test('default units render exactly what the app rendered before units.js', async () => {
  const want = JSON.parse(readFileSync(new URL('./fixtures/units-default.json', import.meta.url), 'utf8'));
  const got = JSON.parse(JSON.stringify(await sample(new URL('../app/', import.meta.url))));
  for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], k);
  assert.deepEqual(Object.keys(got), Object.keys(want));
});
test('feet, km/h and F show up in the rendered strings, and no metric label is left beside them', async () => {
  const K = await import('../app/js/ui/kit.js'), { sgn1 } = await import('../app/js/ui/draw.js'), { fmtRange } = await import('../app/js/rating.js');
  globalThis.document ??= { documentElement: { clientWidth: 390 } };
  U.setUnits({ height: 'ft', wind: 'km/h', temp: 'F' });
  assert.equal(K.kn(10), 19); assert.equal(K.degC(28.4), '83°'); assert.equal(sgn1(0.3), '+1');
  assert.match(fmtRange(1.2), /^\d+(\.5)?-\d+(\.5)?$/);
  const est = K.estimateHtml(1.2); assert.match(est, /Body scale, ft/); assert.match(est, / ft, /); assert.ok(!/ m, /.test(est));
});
test('units.js is precached and imports nothing', () => {
  assert.ok(readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8').includes("'js/units.js'"));
  assert.ok(!/^import /m.test(readFileSync(new URL('../app/js/units.js', import.meta.url), 'utf8')));
});
test('Settings: three rows, applied at once, written to prefs', async () => {
  const S = await import('../app/js/store.js'), { chooseUnit, unitsSection, UNIT_ROWS } = await import('../app/js/ui/settings.js');
  assert.deepEqual(UNIT_ROWS.map(r => r.label), ['Height', 'Wind', 'Temperature']);
  chooseUnit('height', 'ft'); chooseUnit('wind', 'mph'); chooseUnit('temp', 'F');
  assert.deepEqual([S.prefs.height, S.prefs.wind, S.prefs.temp], ['ft', 'mph', 'F']); assert.equal(U.hUnit(), 'ft'); assert.equal(U.wUnit(), 'mph');
  const html = unitsSection(U.getUnits());
  assert.match(html, /<h2>Units<\/h2>/); assert.match(html, /data-unit="wind" data-val="mph"/); assert.equal((html.match(/aria-pressed="true"/g) || []).length, 3);
  assert.ok(!/[–—]/.test(html));
  chooseUnit('height', 'bogus'); assert.equal(S.prefs.height, 'm');
  chooseUnit('wind', 'kn'); chooseUnit('temp', 'C');
});
test('call sites: the now card and the satellite disc read the same hour in km/h and mph, wind and gust both converted once', async () => {
  globalThis.document ??= { documentElement: { clientWidth: 390 } };
  globalThis.addEventListener ??= () => {};   // spot.js listens for scroll when it loads
  const { nowCard, _ui, discFigures } = await import('../app/js/ui/spot.js');
  // Gerupuk Outside Left, Tue 16 Dec 10:00 from a cached forecast: wind 1.2 kn, gust 9.5 kn (the board's 11:00 peak hour was 4.7 kn, 9 km/h); 5 kn must read 9 km/h and 6 mph, a 9.5 kn gust 18 km/h and 11 mph
  const hour = (wind, gust) => ({ hr: 10, light: true, hb: 1.2, swH: 1.36, swT: 12, swD: 210, windD: 90, windKind: 'offshore', gust, wind, sea: null, score: 5, factors: { size: 1 }, dominantSwD: 210 });
  const view = h => ({ date: '2026-12-16', hours: [h], spot: { id: 'x', ratable: false, name: 'X' }, days: [], sun: null });
  const card = (h, hh = hour(h[0], h[1])) => { Object.assign(_ui, { id: 'x', day: 1, nowHr: 10, view: 'graph' }); return nowCard(view(hh), false, null); };
  const gustOf = html => html.match(/gust (\d+)<\/span>/)[1], windOf = html => html.match(/<b>(\d+)<u>(kn|km\/h|mph)<\/u><\/b><span data-windw/);
  for (const [unit, w, g] of [['kn', 5, 10], ['km/h', 9, 18], ['mph', 6, 11]]) {
    U.setUnits({ wind: unit });
    const html = card([5, 9.5]), m = windOf(html);
    assert.equal(m[1], String(w), `${unit} wind`); assert.equal(m[2], unit); assert.equal(gustOf(html), String(g), `${unit} gust`);
    assert.equal(discFigures(hour(5, 9.5)).wind, `${w} ${unit}`, `${unit} disc`);
  }
  U.setUnits({ wind: 'km/h' });
  assert.equal(windOf(card([1.2, 9.5]))[1], '2'); assert.equal(gustOf(card([1.2, 9.5])), '18'); assert.equal(discFigures(hour(1.2, 9.5)).wind, '2 km/h');
  U.setUnits({ height: 'ft' }); assert.equal(discFigures(hour(1.2, 9.5)).swell, '4.5 ft');
});
