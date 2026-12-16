// V16 drawing kit: the wind dial and track arrows are drawn against the coast (down = offshore). A 180° flip would be silent,
// so the rotation is checked against score.js's own wind kind for every seed spot and every wind direction.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { relOf, dial, mono, kindOf, innerW, pageX, boardTracks, trackScale, AXW, ticksTo, C } from '../app/js/ui/draw.js';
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
test('charts draw without NaN on nulls (dark hours, no tide, no wind), fitted and scrolling', () => {
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 18, score: hr >= 6 && hr <= 18 ? 5 : null, hb: hr % 5 ? 1 : null,
    swH: 1, wind: hr % 7 ? 8 : null, windD: 90, windKind: 'cross', sea: null, factors: { size: 1 } }));
  for (const rated of [true, false]) for (const scroll of [null, { pxh: 40, padL: 100, padR: 150 }]) {
    const t = boardTracks({ w: 318, hours, h0: 4, h1: 20, rated, off: rated ? 0 : null, win: { from: 9, to: 11 }, tide: null, sun: { rise: 6.2, set: 18.4 }, scroll });
    const all = t.score + t.waves + t.wind + t.tide + t.axis + Object.values(t.gutters).join('');
    assert.ok(!/NaN|undefined/.test(all)); assert.match(t.tide, /Not forecast/);
    assert.equal(t.score === '', !rated, 'no score track for an unrated spot');
    assert.ok(!/class="cur"|class="vp"/.test(all), 'no cursor drawn in the svg any more (P: the marker and pills are the card\'s)');
  }
});

test('board tracks (fitted): four svgs on one width and X, a vertical scale on each, score values at the ticks', () => {
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 17, score: hr >= 6 && hr <= 17 ? 3 + hr / 4 : null, hb: 1.2,
    wind: 4 + (hr % 5), windD: 180, windKind: 'offshore', sea: Math.sin(hr / 2) }));
  const tide = { highs: [{ hr: 9.4, sea: 1 }], lows: [{ hr: 12.6, sea: -1 }] };
  for (const w of [288, 318, 358]) {
    const T = boardTracks({ w, hours, h0: 6, h1: 18, off: 0, win: { from: 16, to: 18 }, tide });
    for (const k of ['score', 'waves', 'wind', 'tide', 'axis']) { assert.match(T[k], new RegExp(`width="${w}"`), `${k} ${w}`); assert.ok(!/NaN|undefined/.test(T[k]), k); }
    const vals = k => [...T[k].matchAll(/class="tv(?: halo)?">([^<]+)</g)].map(m => m[1]), yl = k => [...T[k].matchAll(/class="yl">([^<]+)</g)].map(m => m[1]);
    assert.ok(vals('score').length >= 3 && vals('score').every(v => /^\d+\.\d$/.test(v)), 'score to one decimal');
    assert.deepEqual(yl('score'), ['0', '5', '10']);
    assert.deepEqual(yl('waves'), ['0', '1.5'], 'waves 1.2-1.5 m: the tightest round scale, 1.5 m; the compact plot (v58) labels 0 and the top only, the middle ticks keep their grid lines');
    assert.deepEqual(yl('wind'), ['0', '5', '10'], 'wind up to 8 kn: a 10 kn scale');
    assert.deepEqual(yl('tide'), ['+1', '0', '-1'], 'tide around the mean');
    assert.equal(vals('waves').length + vals('wind').length, 0, 'waves and wind read off the scale');
    assert.ok(vals('tide').every(v => / m$/.test(v)), 'tide extremes in m');
    // owner: no white stroke on the score's numbers; the tide labels keep theirs
    assert.ok(!/tv halo/.test(T.score) && /class="tv">/.test(T.score), 'score values without the halo class');
    assert.ok(/class="tv halo">/.test(T.tide), 'tide labels keep the halo');
    assert.equal(T.X(16), boardTracks({ w, hours, h0: 6, h1: 18, win: { from: 16, to: 18 } }).X(16), 'same X for every track');
    assert.ok(T.X(6) > AXW, 'the plot starts right of the scale');
  }
  assert.match(boardTracks({ w: 318, hours: hours.map(h => ({ ...h, sea: null })), h0: 6, h1: 18 }).tide, /Not forecast/);
});

test('track scales: the tightest round maximum covering the spot\'s days (manager review: no squashed data)', () => {
  const day = (hb, wind, sea) => ({ hours: [{ hr: 9, light: true, hb, wind, sea }] });
  assert.deepEqual(trackScale([day(.8, 6, .4), day(2.6, 14, -1.2)]), { wmax: 3, kmax: 15, tamp: 1.5 });
  assert.deepEqual(trackScale([{ rated: false, hours: [{ hr: 9, light: true, swH: 1.7, wind: 3, sea: .2 }] }]), { wmax: 2, kmax: 5, tamp: .5 });
  assert.deepEqual(trackScale([day(.6, 4, 1.1)]), { wmax: 1, kmax: 5, tamp: 1.5 }, 'the review case: 0.6-0.8 m, 3-6 kn, +-1.1 m');
  assert.equal(trackScale([{ hours: [{ hr: 23, light: true, hb: 3, wind: 40, sea: 3 }, { hr: 9, light: true, hb: .6, wind: 4, sea: .4 }] }], 99, { h0: 3, h1: 21 }).kmax, 5, 'hours outside the drawn range do not count');
  assert.equal(trackScale([{ hours: [{ hr: 23, light: false, sea: 1.7 }, { hr: 9, light: true, hb: .6, wind: 4, sea: .4 }] }], 99, { h0: 3, h1: 21 }).tamp, 2, 'the tide counts every hour: the scrolling cards draw some night');
  assert.deepEqual(ticksTo(1.5), [0, .5, 1, 1.5]); assert.deepEqual(ticksTo(10), [0, 5, 10]); assert.deepEqual(ticksTo(20), [0, 10, 20]); assert.deepEqual(ticksTo(15), [0, 5, 10, 15]);
  // the scale is passed in: the same marks for two days with different maxima
  const hours = Array.from({ length: 13 }, (_, i) => ({ hr: 6 + i, light: true, score: 5, hb: 1, wind: 5, windD: 0, sea: 0 }));
  assert.deepEqual([...boardTracks({ w: 318, hours, h0: 6, h1: 18, scale: { wmax: 4, kmax: 20, tamp: 1 } }).waves.matchAll(/class="yl">([^<]+)</g)].map(m => m[1]), ['0', '2', '4']);
});

test('scrolling tracks (P): a wide chart padded so every hour reaches the marker, its own hour axis, the scale in a separate gutter', () => {
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 18, score: 6, hb: 1, wind: 8, windD: 0, windKind: 'offshore', sea: Math.sin(hr / 2) }));
  const T = boardTracks({ hours, h0: 5, h1: 20, off: 0, scroll: { pxh: 40, padL: 110, padR: 165 }, scale: { wmax: 1.5, kmax: 10, tamp: 1 } });
  assert.equal(T.w, 110 + 165 + 15 * 40); assert.equal(T.X(5), 110); assert.equal(T.X(20), T.w - 165);
  for (const k of ['score', 'waves', 'wind', 'tide']) {
    assert.match(T[k], new RegExp(`width="${T.w}"`)); assert.ok(!/class="yl"/.test(T[k]), `${k}: the scale is not in the scrolling chart`);
    assert.match(T.gutters[k], new RegExp(`width="${AXW}"`)); assert.match(T.gutters[k], /class="yl"/);
    assert.equal((T[k].match(/class="ax hx"/g) || []).length, 16, `${k}: its own axis, every hour at 40 px an hour`);
  }
  assert.equal(T.axis, '', 'no shared axis when scrolling');
  assert.ok(T.st >= 36);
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

// v40 (owner: "why after eight does it become dark and the graph ends?"): the spot cards draw the whole day and run on into the
// neighbouring days; no grey night, no faded night arrows; first and last light are hairlines; the score is daylight only.
const dayHours = (from, to) => { const out = []; for (let hr = from; hr <= to; hr++) { const l = ((hr % 24) + 24) % 24; out.push({ hr, light: l >= 6 && l <= 18, score: 5 + (l % 3), hb: 1, wind: 8, windD: 90, windKind: 'cross', sea: Math.sin(hr / 2) }); } return out; };
test('full day: no night fill or fade, hairlines at first and last light, waves and wind at every hour, hour labels run on', () => {
  const hours = dayHours(-3, 29), sc = trackScale([{ hours, rated: true }]);
  const t = boardTracks({ hours, h0: -3, h1: 29, rated: true, off: 0, scale: sc, marks: [-5.1, 5.5, 18.9, 30.5], scroll: { pxh: 36, padL: 20, padR: 20 } });
  const all = t.score + t.waves + t.wind + t.tide;
  assert.ok(!all.includes(C.shade), 'no night shading');
  assert.equal((t.wind.match(/class="lt"/g) || []).length, 2, 'the two marks inside the drawn range: 05:30 and 18:54');
  assert.ok(!/opacity="0?\.45"/.test(t.wind), 'no faded night arrows');
  assert.equal((t.wind.match(/<g transform/g) || []).length, hours.length, 'an arrow at every hour, night included');
  assert.equal((t.waves.match(/stroke-width="2.4"/g) || []).length, 2, 'the waves are one profile (one high curve; the second 2.4 stroke is the marker dot), not a bar per hour');
  assert.equal((t.waves.match(/<rect /g) || []).length, 1, 'only the best-window clip rect, no bar per hour');
  const labs = [...t.wind.matchAll(/data-h="(-?\d+)">(\d+)</g)].map(m => [+m[1], +m[2]]);
  assert.deepEqual(labs.find(([h]) => h === -2), [-2, 22]); assert.deepEqual(labs.find(([h]) => h === 24), [24, 24]); assert.deepEqual(labs.find(([h]) => h === 26), [26, 2]);
});
test('full day: the score line starts at first light and stops at last light, one line per day with a dot at both ends', () => {
  const hours = dayHours(-3, 29), t = boardTracks({ hours, h0: -3, h1: 29, rated: true, off: 0, marks: [], scroll: { pxh: 36, padL: 20, padR: 20 } });
  assert.equal((t.score.match(/stroke-width="2.8"/g) || []).length, 1, 'one line: today 06-18 (no daylight in the run-on hours)');
  assert.equal((t.score.match(/class="se"/g) || []).length, 2, 'its two end dots');
  const two = dayHours(-14, 29), t2 = boardTracks({ hours: two, h0: -14, h1: 29, rated: true, off: 0, marks: [], scroll: { pxh: 36, padL: 20, padR: 20 } });
  assert.equal((t2.score.match(/stroke-width="2.8"/g) || []).length, 2, 'yesterday evening and today: two separate lines, never joined across the night');
  const ends = [...t.score.matchAll(/class="se" cx="([\d.]+)"/g)].map(m => +m[1]);
  assert.ok(Math.abs(ends[0] - t.X(6)) < .2 && Math.abs(ends[1] - t.X(19)) < .2, 'the dots: the first daylight hour and the end of the last (18:00-19:00)');
});
test('full day: the spot scale counts night hours; the board scale (daylight only) does not', () => {
  const hours = [{ hr: 2, light: false, hb: 2.4, wind: 30, sea: 1 }, { hr: 10, light: true, hb: .6, wind: 6, sea: .5 }];
  assert.equal(trackScale([{ hours, rated: true }]).kmax, 30); assert.equal(trackScale([{ hours, rated: true }], 99, { light: true }).kmax, 10);
});

// v41 (owner: "an option to zoom out so the whole day is seen"): Detail scrolls (the default), Whole day fits 24 h and moves the marker.
import { zoomOf, dayZoom, hourAtX, timePillX, valuePillX } from '../app/js/ui/draw.js';
test('zoom: Detail is the default and only an explicit "day" turns Whole day on', () => {
  assert.equal(zoomOf({}), 'detail'); assert.equal(zoomOf(null), 'detail'); assert.equal(zoomOf({ zoom: 'detail' }), 'detail'); assert.equal(zoomOf({ zoom: 'x' }), 'detail');
  assert.equal(zoomOf({ zoom: 'day' }), 'day');
});
test('zoom: Whole day fits 00:00-24:00 in the plot, no sideways scroll; a tap or drag maps to the nearest hour, clamped', () => {
  for (const vw of [262, 284, 324]) {   // the plot at 360, 390, 430
    const g = dayZoom(vw), t = boardTracks({ hours: dayHours(0, 24), h0: 0, h1: 24, rated: true, off: 0, marks: [], scroll: { pxh: g.pxh, padL: g.pad, padR: g.pad } });
    assert.ok(Math.abs(t.w - vw) < .5, `the chart is the plot's width at ${vw}`);
    for (let h = 0; h <= 24; h++) assert.equal(hourAtX(t.X(h), g), h);
    assert.equal(hourAtX(t.X(13) + g.pxh * .4, g), 13); assert.equal(hourAtX(t.X(13) + g.pxh * .6, g), 14);
    assert.equal(hourAtX(-40, g), 0); assert.equal(hourAtX(vw + 40, g), 24);
    const labs = [...t.wind.matchAll(/class="ax hx" data-h="(\d+)"/g)].map(m => +m[1]);
    assert.deepEqual(labs, [0, 3, 6, 9, 12, 15, 18, 21, 24], 'hour labels every 3 h');
  }
});
test('zoom: the pills beside a moving marker stay inside the card', () => {
  const W = 318;
  for (let m = 34; m <= W; m += 3) for (const w of [44, 86, 132]) {
    const tc = timePillX(m, 52, W); assert.ok(tc - 26 >= 0 && tc + 26 <= W);
    const vx = valuePillX(m, w, W); assert.ok(vx >= 0 && vx + w <= W, `value pill at ${m}`);
    assert.ok(vx + w <= m - 8 + 1e-9 || vx >= m + 8 - 1e-9, 'it never covers the marker');
  }
});

// the wave profile (owner: "the waves graph should be in the shape of a wave")
import { waveShape } from '../app/js/ui/draw.js';
const ptsOf = d => [...d.matchAll(/(?:[MLC]|\s)(-?[\d.]+),(-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
test('waveShape: monotone outlines that never leave the data, nothing under the baseline, closed down to the baseline', () => {
  const base = 76, pts = [[0, 40, 50], [10, 20, 30], [20, 20, 30], [30, 60, 70], [40, 76, 76], [50, 30, 45], [60, 10, 20]];
  const sh = waveShape(pts, base), ys = pts.map(p => p[1]);
  assert.ok(sh && !/NaN/.test(sh.hi + sh.lo + sh.areaHi + sh.areaLo));
  // every control point of every segment stays between its two end values (Fritsch-Carlson), so no overshoot and no dip below the baseline
  const segs = sh.hi.split('C').slice(1).map(c => c.trim().split(/[ ,]/).map(Number));
  segs.forEach((c, i) => { const lo = Math.min(ys[i], ys[i + 1]) - .05, hi = Math.max(ys[i], ys[i + 1]) + .05; for (const y of [c[1], c[3], c[5]]) assert.ok(y >= lo && y <= hi, `segment ${i}: ${y} in ${lo}-${hi}`); });
  assert.ok(ptsOf(sh.areaHi).every(([, y]) => y <= base + 1e-9) && ptsOf(sh.areaLo).every(([, y]) => y <= base + 1e-9), 'nothing below the baseline');
  assert.match(sh.areaHi, new RegExp(`L60.0,${base}.0 L0.0,${base}.0Z$`), 'closes straight down to the baseline at the first and last hour');
  // the low outline is clamped under the high one, and a value below the baseline is pulled up to it
  const odd = waveShape([[0, 30, 20], [10, 90, 95], [20, 30, 40]], base);
  assert.ok(ptsOf(odd.hi).every(([, y]) => y <= base) && ptsOf(odd.lo).every(([, y]) => y <= base) && ptsOf(odd.lo)[0][1] >= 30, 'low never above high at a node, nothing under the baseline');
  assert.equal(waveShape([[0, 10, 20]], base), null, 'one hour is not a shape');
});
test('waves track: a gap in the forecast is a gap, never a line to zero; a lone hour is a stub', () => {
  const hours = Array.from({ length: 13 }, (_, i) => ({ hr: 6 + i, light: true, hb: i === 5 || i === 6 ? null : i === 9 ? 1 : 1 + i / 20, wind: 5, windD: 0, sea: 0, score: 5 }));
  const t = boardTracks({ w: 318, hours, h0: 6, h1: 18, off: 0, win: null, scale: { wmax: 2, kmax: 10, tamp: 1 } });
  assert.equal((t.waves.match(/stroke="var\(--c-deep\)" stroke-width="2.4"/g) || []).length, 3, 'the high curves of the 6-10 and 13-18 runs, plus the marker dot');
  const gx = [t.X(11), t.X(12)];
  for (const m of t.waves.matchAll(/<path d="(M[^"]+)" fill="none" stroke="var\(--c-deep\)"/g)) for (const [x] of ptsOf(m[1])) assert.ok(x < gx[0] - .5 || x > gx[1] + .5, 'no curve inside the gap');
  assert.equal(t.wavePt(11), null); assert.ok(t.wavePt(9));
});
test('waves scale: daylight hours only (a night hour that is high is drawn clipped); wind and tide scales unchanged', () => {
  const hours = [{ hr: 2, light: false, hb: 2.4, wind: 30, sea: 1 }, { hr: 10, light: true, hb: .6, wind: 6, sea: .5 }];
  assert.equal(trackScale([{ hours, rated: true }]).wmax, 1, 'the 2.4 m night hour does not set the scale (0.6 m -> 0.7 m high estimate -> 1 m)');
  assert.equal(trackScale([{ hours, rated: true }]).kmax, 30, 'wind still counts every hour on the spot screen');
  assert.equal(trackScale([{ rated: false, hours: [{ hr: 2, light: false, swH: 3 }, { hr: 9, light: true, swH: 1.2 }] }]).wmax, 1.5);
  const t = boardTracks({ w: 318, hours: [{ hr: 2, light: false, hb: 2.4, wind: 3, sea: 0 }, { hr: 3, light: false, hb: 2.4, wind: 3, sea: 0 }, { hr: 10, light: true, hb: .6, wind: 3, sea: 0 }], h0: 2, h1: 10, scale: trackScale([{ hours, rated: true }]) });
  assert.ok(ptsOf(t.waves.match(/<path d="(M[^"]+)" fill="none" stroke="var\(--c-deep\)"/)[1]).every(([, y]) => y >= 10 - 1e-9), 'night values clipped to the top of the scale');
});

test('the minimal dial (board hero): hairline ring, heavier land arc, the arrow; no disc, no hatching; other dials unchanged', () => {
  const m = dial(40, 24, { band: true, min: true });
  assert.ok(!/<pattern|hatch|clipPath|<defs/.test(m), 'no hatch pattern'); assert.ok(!/<rect/.test(m) && !/<circle[^>]*fill="(?!none)/.test(m), 'no filled disc');
  assert.match(m, /width="24" height="24"/); assert.match(m, /stroke-opacity="\.55" stroke-width="1\.25"/); assert.match(m, /stroke-width="2" stroke-linecap="butt"/);
  assert.match(m, /rotate\(40\.0\)/); assert.ok(/<path d="M0,[\d.]+ l/.test(m), 'arrow head'); assert.ok(!/NaN|undefined/.test(m));
  assert.ok(!/rotate/.test(dial(null, 24, { band: true, min: true })), 'no arrow without a bearing');
  const plain = dial(40, 36, { band: true }); assert.match(plain, /<pattern/); assert.match(plain, /<rect/);
});
