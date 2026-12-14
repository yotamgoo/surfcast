// V16 drawing kit: the wind dial and track arrows are drawn against the coast (down = offshore). A 180° flip would be silent,
// so the rotation is checked against score.js's own wind kind for every seed spot and every wind direction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relOf, dial, mono, kindOf, innerW, pageX, boardTracks } from '../app/js/ui/draw.js';
import { windRel, offshoreDir } from '../app/js/score.js';
import { allSpots } from '../app/js/spots.js';

test('arrow points down (rel 0) when the wind blows straight offshore, and |rel| <= 60 exactly when score.js says offshore', () => {
  for (const s of allSpots()) {
    assert.equal(relOf(offshoreDir(s), offshoreDir(s)), 0, s.id);
    for (let d = 0; d < 360; d += 5) {
      const rel = relOf(d, offshoreDir(s));
      assert.ok(rel >= -180 && rel < 180);
      assert.equal(Math.abs(rel) <= 60, windRel(s, d).kind === 'offshore', `${s.id} wind from ${d}`);
      assert.equal(Math.abs(rel) > 115, windRel(s, d).kind === 'onshore', `${s.id} wind from ${d}`);
    }
  }
});
test('the dial arrow head sits below the centre at rel 0 (SVG y grows downward), land is the upper half', () => {
  const svg = dial(0, 30);
  assert.match(svg, /rotate\(0\.0\)/);
  const tip = +svg.match(/<path d="M0,([\d.]+) l/)[1];
  assert.ok(tip > 0, 'arrow head below centre = pointing down = offshore');
  assert.match(svg, /<rect x="-30" y="-30" width="60" height="30" fill="var\(--c-land\)"\/>/, 'land rect covers the upper half');
  assert.equal(kindOf(3, 'onshore'), 'off', 'glassy (<= 4 kn) draws as the calm, deep arrow');
  assert.equal(kindOf(12, 'onshore'), 'on');
});
test('mono() survives 0 and 1 points; widths follow the page-margin rule', () => {
  assert.equal(mono([]), ''); assert.match(mono([[1, 2]]), /^M1\.0,2\.0$/);
  assert.equal(pageX(360), 16); assert.equal(pageX(390), 20);
  assert.equal(innerW(390), 390 - 40 - 32); assert.equal(innerW(360), 360 - 32 - 32); assert.equal(innerW(1000), 480 - 40 - 32);
});
test('charts draw without NaN on nulls (dark hours, no tide, no wind)', () => {
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 18, score: hr >= 6 && hr <= 18 ? 5 : null, hb: hr % 5 ? 1 : null,
    swH: 1, wind: hr % 7 ? 8 : null, windD: 90, windKind: 'cross', sea: null, factors: { size: 1 } }));
  for (const rated of [true, false]) {
    const t = boardTracks({ w: 318, hours, h0: 4, h1: 20, rated, off: rated ? 0 : null, win: { from: 9, to: 11 }, tide: null, sun: { rise: 6.2, set: 18.4 }, cursor: { hr: 10, label: 'Now' } });
    const all = t.score + t.waves + t.wind + t.tide + t.axis;
    assert.ok(!/NaN|undefined/.test(all)); assert.match(t.tide, /Not forecast/);
    assert.equal(t.score === '', !rated, 'no score track for an unrated spot');
    assert.equal((all.match(/class="cur"/g) || []).length, rated ? 3 : 2, 'the cursor line runs through every drawn track (tide not forecast here)');
    assert.match(t.axis, />Now</); assert.equal(t.hrAt(t.X(13)), 13);
  }
});

test('board tracks: four svgs on one width and X, every tick value carries its unit, narrow cards keep fewer wave ticks', () => {
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 17, score: hr >= 6 && hr <= 17 ? 3 + hr / 4 : null, hb: 1.2,
    wind: 4 + (hr % 5), windD: 180, windKind: 'offshore', sea: Math.sin(hr / 2) }));
  const tide = { highs: [{ hr: 9.4, sea: 1 }], lows: [{ hr: 12.6, sea: -1 }] };
  for (const w of [288, 318, 358]) {
    const T = boardTracks({ w, hours, h0: 6, h1: 18, off: 0, win: { from: 16, to: 18 }, tide });
    for (const k of ['score', 'waves', 'wind', 'tide', 'axis']) { assert.match(T[k], new RegExp(`width="${w}"`), `${k} ${w}`); assert.ok(!/NaN|undefined/.test(T[k]), k); }
    const vals = k => [...T[k].matchAll(/class="tv">([^<]+)</g)].map(m => m[1]);
    assert.ok(vals('score').length >= 3 && vals('score').every(v => /^\d+\.\d$/.test(v)), 'score to one decimal');
    assert.ok(vals('waves').length === 1 && /^\d\.\d-\d\.\d m$/.test(vals('waves')[0]), 'one height all day: one wave range label, with m');
    const T2 = boardTracks({ w, hours: hours.map(h => ({ ...h, hb: .6 + h.hr / 20 })), h0: 6, h1: 18, off: 0, win: { from: 16, to: 18 }, tide });
    const v2 = [...T2.waves.matchAll(/class="tv">([^<]+)</g)].map(m => m[1]);
    assert.ok(v2.length >= 2 && v2.every(v => /^\d\.\d-\d\.\d m$/.test(v)), 'changing height: a wave range at the ticks');
    assert.ok(vals('wind').length >= 3 && vals('wind').every(v => / kn$/.test(v)), 'wind in kn');
    assert.ok(vals('tide').every(v => / m$/.test(v)), 'tide in m');
    assert.equal(T.X(16), boardTracks({ w, hours, h0: 6, h1: 18, win: { from: 16, to: 18 } }).X(16), 'same X for every track');
  }
  assert.match(boardTracks({ w: 318, hours: hours.map(h => ({ ...h, sea: null })), h0: 6, h1: 18 }).tide, /Not forecast/);
});
