// V16 drawing kit: the wind dial and track arrows are drawn against the coast (down = offshore). A 180° flip would be silent,
// so the rotation is checked against score.js's own wind kind for every seed spot and every wind direction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relOf, dial, mono, kindOf, innerW, pageX, boardTracks, trackScale, AXW } from '../app/js/ui/draw.js';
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

test('board tracks: four svgs on one width and X, a vertical scale on each, score values at the ticks', () => {
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 17, score: hr >= 6 && hr <= 17 ? 3 + hr / 4 : null, hb: 1.2,
    wind: 4 + (hr % 5), windD: 180, windKind: 'offshore', sea: Math.sin(hr / 2) }));
  const tide = { highs: [{ hr: 9.4, sea: 1 }], lows: [{ hr: 12.6, sea: -1 }] };
  for (const w of [288, 318, 358]) {
    const T = boardTracks({ w, hours, h0: 6, h1: 18, off: 0, win: { from: 16, to: 18 }, tide });
    for (const k of ['score', 'waves', 'wind', 'tide', 'axis']) { assert.match(T[k], new RegExp(`width="${w}"`), `${k} ${w}`); assert.ok(!/NaN|undefined/.test(T[k]), k); }
    const vals = k => [...T[k].matchAll(/class="tv">([^<]+)</g)].map(m => m[1]), yl = k => [...T[k].matchAll(/class="yl">([^<]+)</g)].map(m => m[1]);
    assert.ok(vals('score').length >= 3 && vals('score').every(v => /^\d+\.\d$/.test(v)), 'score to one decimal');
    assert.deepEqual(yl('score'), ['0', '5', '10']);
    assert.deepEqual(yl('waves'), ['0', '1', '2'], 'waves 1.2-1.5 m: a 2 m scale');
    assert.deepEqual(yl('wind'), ['0', '5', '10'], 'wind up to 8 kn: a 10 kn scale');
    assert.deepEqual(yl('tide'), ['+1', '0', '-1'], 'tide around the mean');
    assert.equal(vals('waves').length + vals('wind').length, 0, 'waves and wind read off the scale');
    assert.ok(vals('tide').every(v => / m$/.test(v)), 'tide extremes in m');
    assert.equal(T.X(16), boardTracks({ w, hours, h0: 6, h1: 18, win: { from: 16, to: 18 } }).X(16), 'same X for every track');
    assert.ok(T.X(6) > AXW, 'the plot starts right of the scale');
  }
  assert.match(boardTracks({ w: 318, hours: hours.map(h => ({ ...h, sea: null })), h0: 6, h1: 18 }).tide, /Not forecast/);
});

test('track scales: one per spot over all its days, on round values', () => {
  const day = (hb, wind, sea) => ({ hours: [{ hr: 9, light: true, hb, wind, sea }] });
  assert.deepEqual(trackScale([day(.8, 6, .4), day(2.6, 14, -1.2)]), { wmax: 4, kmax: 20, tamp: 1.5 });
  assert.deepEqual(trackScale([{ rated: false, hours: [{ hr: 9, light: true, swH: 1.7, wind: 3, sea: .2 }] }]), { wmax: 2, kmax: 10, tamp: .5 });
  // the scale is passed in: the same marks for two days with different maxima
  const hours = Array.from({ length: 13 }, (_, i) => ({ hr: 6 + i, light: true, score: 5, hb: 1, wind: 5, windD: 0, sea: 0 }));
  const sc = { wmax: 4, kmax: 20, tamp: 1 };
  assert.deepEqual([...boardTracks({ w: 318, hours, h0: 6, h1: 18, scale: sc }).waves.matchAll(/class="yl">([^<]+)</g)].map(m => m[1]), ['0', '2', '4']);
});

test('value pills: beside the cursor, flipped left at the right edge, clear of the mark, labels step aside', () => {
  const hours = Array.from({ length: 17 }, (_, i) => ({ hr: 4 + i, light: i >= 2 && i <= 14, score: 6, hb: 1.2, wind: 8, windD: 0, windKind: 'offshore', sea: Math.sin(i / 2) }));
  const pills = { score: '6.0 Fun', waves: '1.0-1.3 m', wind: '8 kn offshore', tide: 'mid +0.5 m ↑' };
  const box = (svg) => { const m = svg.match(/<g class="vp"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="18"/); return m && { x: +m[1], y: +m[2], w: +m[3] }; };
  for (const hr of [12, 20]) {
    const T = boardTracks({ w: 318, hours, h0: 4, h1: 20, cursor: { hr, label: `${hr}:00`, pills }, scale: { wmax: 2, kmax: 10, tamp: 1 } });
    const xc = T.X(hr);
    for (const k of ['score', 'waves', 'wind', 'tide']) {
      const b = box(T[k]); assert.ok(b, k);
      assert.ok(b.x >= 0 && b.x + b.w <= 318 + .5, `${k} inside the card at ${hr}`);
      assert.ok(hr === 20 ? b.x + b.w <= xc - 5 : b.x >= xc + 5, `${k} ${hr === 20 ? 'left' : 'right'} of the cursor`);
      assert.ok(T[k].includes(`>${pills[k].replace('↑', '↑')}<`), `${k} text`);
    }
    // score 6.0: the point sits at y = 20 + .4 * 54; the pill is wholly above it
    if (hr === 12) { const sb = box(T.score); assert.ok(sb.y + 18 <= 20 + .4 * 54 - 6, 'score pill above its point'); }   // 20:00 is dark: no point
  }
  // a dash means no value: no pill
  assert.equal(box(boardTracks({ w: 318, hours, h0: 4, h1: 20, cursor: { hr: 12, label: '12:00', pills: { ...pills, waves: '-' } } }).waves), null);
});

test('swell dial (M): from its direction against the coast, window arc, blue inside and grey outside, compass when unrated', async () => {
  const { swellDial } = await import('../app/js/ui/draw.js');
  const rated = swellDial(180, 30, { win: [190 - 180, 235 - 180].map(x => x + 180), in: true, rel2: 150, in2: false });
  assert.match(rated, /rotate\(180\.0\)/, 'a swell straight from the sea: tail at the bottom, head up into the land');
  assert.match(rated, /<pattern/, 'coast hatched');
  assert.match(rated, /A[\d.]+,[\d.]+ 0 0 1 /, 'the window as a short clockwise arc');
  assert.ok(rated.includes('var(--c-deep)') && rated.includes('var(--ink4)'), 'primary inside (deep), secondary outside (grey)');
  assert.equal((rated.match(/stroke-width="1.3"/g) || []).length, 1, 'the secondary arrow is the thin one');
  const open = swellDial(213, 30, { compass: true });
  assert.ok(!/<pattern|A[\d.]+,/.test(open), 'facing unknown: no coast, no window');
  assert.match(open, /rotate\(213\.0\)/);
  assert.ok(!/NaN|undefined/.test(rated + open));
  assert.equal((swellDial(null, 30, { compass: true }).match(/<line/g) || []).length, 0, 'no swell: no arrow');
});

test('big dials scale their strokes, hatch, arrow and window arc with size (owner: "enlarge the dials")', async () => {
  const { dial, swellDial } = await import('../app/js/ui/draw.js');
  const w = (svg, re) => +(svg.match(re) || [])[1];
  const small = swellDial(10, 30, { win: [0, 40], in: true }), big = swellDial(10, 62, { win: [0, 40], in: true });
  assert.ok(w(big, /stroke-opacity="\.75" stroke-width="([\d.]+)"/) > w(small, /stroke-opacity="\.75" stroke-width="([\d.]+)"/) * 1.5, 'window arc thicker');
  assert.ok(w(big, /stroke="var\(--c-deep\)" stroke-width="([\d.]+)"/) >= 3.5, 'arrow stroke scaled');
  assert.match(dial(0, 62), /width="62"/); assert.match(dial(0, 62), /patternUnits="userSpaceOnUse"/);
  assert.match(dial(0, 26), /stroke-width="1.70"/, 'small dials keep their weights');
  assert.ok(!/NaN/.test(big + dial(null, 62, { compass: true }) + dial(30, 36, { band: true })));
});
