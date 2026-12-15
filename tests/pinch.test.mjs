// Pinch (v54): the pure thresholds, and what the Home board draws in each zoom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pinchStep, PINCH_IN, PINCH_OUT } from '../app/js/ui/pinch.js';
import { boardRange, boardTracks, zoomOf } from '../app/js/ui/draw.js';

test('pinchStep: below 0.8 goes to Whole day, above 1.25 to Detail, edges included', () => {
  assert.equal(PINCH_IN, 0.8); assert.equal(PINCH_OUT, 1.25);
  assert.equal(pinchStep(100, 79, 'detail'), 'day');
  assert.equal(pinchStep(100, 80, 'detail'), 'day', 'exactly 0.8 counts');
  assert.equal(pinchStep(100, 81, 'detail'), null);
  assert.equal(pinchStep(100, 125, 'day'), 'detail', 'exactly 1.25 counts');
  assert.equal(pinchStep(100, 124, 'day'), null);
  assert.equal(pinchStep(100, 200, 'day'), 'detail');
  assert.equal(pinchStep(100, 100, 'detail'), null);
});
test('pinchStep: no change when already in that state; bad input is no change', () => {
  assert.equal(pinchStep(100, 50, 'day'), null);
  assert.equal(pinchStep(100, 300, 'detail'), null);
  assert.equal(pinchStep(0, 50, 'detail'), null);
  assert.equal(pinchStep(NaN, 50, 'detail'), null);
  assert.equal(pinchStep(100, undefined, 'detail'), null);
});
test('zoomOf: only "day" is Whole day', () => {
  assert.equal(zoomOf({ zoom: 'day' }), 'day'); assert.equal(zoomOf({}), 'detail'); assert.equal(zoomOf(null), 'detail');
});

const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 18, score: hr >= 6 && hr <= 18 ? 5 : null, hb: 1.2, swH: 1.2, swT: 10, wind: 8, windD: 90, sea: Math.sin(hr / 4) * 0.8 }));
const sun = { dawn: 5.6, dusk: 18.4 };
const draw = zoom => { const R = boardRange(zoom, sun, 12); return { R, T: boardTracks({ w: 340, hours, ...R, off: 90, win: { from: 8, to: 10 }, tide: { highs: [], lows: [] } }) }; };
test('Home hour range: first to last light in Detail, 0-24 in Whole day', () => {
  assert.deepEqual(boardRange('detail', sun, 12), { h0: 5, h1: 19 });
  assert.deepEqual(boardRange('detail', sun, 21), { h0: 5, h1: 21 }, 'the best window still fits');
  assert.deepEqual(boardRange('detail', null, 0), { h0: 6, h1: 18 });
  assert.deepEqual(boardRange('day', sun, 12), { h0: 0, h1: 24 });
  const d = draw('detail'), y = draw('day');
  assert.equal(d.T.h0, 5); assert.equal(d.T.h1, 19);
  assert.equal(y.T.h0, 0); assert.equal(y.T.h1, 24);
});
test('Home cards keep the same width in both zooms; the window and the hour marks line up', () => {
  for (const z of ['detail', 'day']) {
    const { T } = draw(z);
    assert.equal(T.w, 340);
    const x8 = T.X(8), x10 = T.X(10);
    assert.match(T.score, new RegExp(`<rect x="${x8}" y="0" width="${x10 - x8}"`), `${z}: the window column spans hours 8-10`);
    assert.ok(Math.abs((T.X(12) - T.X(6)) - 6 * T.st) < 1e-6, `${z}: hours are evenly spaced`);
  }
  assert.ok(draw('day').T.st < draw('detail').T.st, 'Whole day squeezes the hours');
});
test('Home score draws on daylight hours only in both zooms; the other charts get the night hours in Whole day', () => {
  for (const z of ['detail', 'day']) {
    const { T, R } = draw(z);
    const xs = [...T.score.matchAll(/class="se" cx="([\d.]+)"/g)].map(m => +m[1]);
    assert.equal(xs.length, 2, `${z}: one run, a dot at each end`);
    assert.ok(xs[0] >= T.X(6) - 0.06 && xs[1] <= T.X(19) + 0.06, `${z}: the score line stays inside 06-19`);
    assert.ok(R.h0 <= 6 && R.h1 >= 18);
  }
  const wind = z => (draw(z).T.wind.match(/<path d="M/g) || []).length;
  const night = z => { const T = draw(z).T; return T.wind.includes(`d="M${T.X(0).toFixed(1)},`) || /M[\d.]+,[\d.]+ C/.test(T.wind); };
  assert.ok(night('day'), 'Whole day draws the wind line from 00:00');
  assert.ok(wind('day') >= 1);
});
test('wiring: the pinch module is precached and both screens bind it', () => {
  const sw = readFileSync(new URL('../app/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /'js\/ui\/pinch\.js'/);
  for (const f of ['board', 'spot']) assert.match(readFileSync(new URL(`../app/js/ui/${f}.js`, import.meta.url), 'utf8'), /bindPinch\(/);
  assert.match(readFileSync(new URL('../app/css/app.css', import.meta.url), 'utf8'), /\.trkc \{[^}]*touch-action: pan-x pan-y/);
});
