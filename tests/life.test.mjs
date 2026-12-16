// Life (js/ui/life.js): the pure mappings from forecast numbers to motion, at their edges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { waveRhythm, wavePath, WAVE, swellInputs, countable, countAt, countText, COUNT_MS, lensStretch, sheenShift } from '../app/js/ui/life.js';

test('waveRhythm: a flat sea is a ripple, a big sea is capped, in between it grows', () => {
  assert.equal(waveRhythm(0, 8).amp, WAVE.ampMin);
  assert.ok(waveRhythm(0.6, 8).amp > waveRhythm(0.2, 8).amp);
  assert.ok(waveRhythm(1.5, 8).amp > waveRhythm(0.6, 8).amp);
  assert.ok(waveRhythm(3, 8).amp <= WAVE.ampMax && waveRhythm(30, 8).amp === waveRhythm(60, 8).amp - 0 || waveRhythm(30, 8).amp <= WAVE.ampMax);
  assert.ok(waveRhythm(60, 8).amp <= WAVE.ampMax);
});
test('waveRhythm: a longer period is a longer and a slower wave, a short chop is short and busy, both clamped', () => {
  const chop = waveRhythm(1, 4), mid = waveRhythm(1, 8), long = waveRhythm(1, 14);
  assert.ok(chop.wavelength < mid.wavelength && mid.wavelength < long.wavelength);
  assert.ok(chop.seconds < mid.seconds && mid.seconds < long.seconds);
  assert.equal(waveRhythm(1, 1).wavelength, WAVE.wlMin); assert.equal(waveRhythm(1, 1).seconds, WAVE.secMin);
  assert.equal(waveRhythm(1, 90).wavelength, WAVE.wlMax); assert.equal(waveRhythm(1, 90).seconds, WAVE.secMax);
});
test('waveRhythm: missing or broken numbers give the calm default, never NaN', () => {
  for (const [h, T] of [[null, 8], [1, null], [undefined, undefined], [NaN, 8], [1, 0], [-1, 8], [1, -3], ['x', 8], [Infinity, 8]]) assert.deepEqual(waveRhythm(h, T), WAVE.calm, `${h},${T}`);
});
test('wavePath: n whole wavelengths, starts and ends on the rest line, closed to the bottom', () => {
  const d = wavePath(100, 5, 3, 25, 36);
  assert.match(d, /^M0,25 /); assert.ok(d.endsWith('L300.0,36 L0,36Z'));
  assert.equal((d.match(/Q/g) || []).length, 6);
  assert.ok(d.includes('Q25.0,15.00 50.0,25'), 'first crest: control 2 amp above the line');
  assert.ok(d.includes('Q75.0,35.00 100.0,25'), 'then a trough');
});
test('the swell inputs come from the hero-hour object (height and period), nothing else', () => {
  const hh = { mode: 'now', spotId: 'x', day: 0, hr: 9, hb: 1.4, height: [1.2, 1.6], periodS: 12, windKn: 5, windD: 200, score: 6.1, num: '6.1', word: 'Good' };
  assert.deepEqual(swellInputs(hh), { hb: 1.4, periodS: 12 });
  assert.deepEqual(waveRhythm(...Object.values(swellInputs(hh))), waveRhythm(1.4, 12));
  assert.notDeepEqual(waveRhythm(...Object.values(swellInputs({ ...hh, hb: 0.3, periodS: 6 }))), waveRhythm(...Object.values(swellInputs(hh))), 'another hour, another wave');
  for (const bad of [null, undefined, {}, { hb: 'x', periodS: NaN }]) assert.deepEqual(swellInputs(bad), { hb: null, periodS: null });
  assert.deepEqual(waveRhythm(...Object.values(swellInputs(null))), WAVE.calm);
  assert.equal(countable(hh), true); assert.equal(countable(null), false); assert.equal(countable({ score: null }), false);
});
test('life.js listens to the hero-hour event board.js and spot.js send, and counts once per page load', () => {
  const life = readFileSync(new URL('../app/js/ui/life.js', import.meta.url), 'utf8'), board = readFileSync(new URL('../app/js/ui/board.js', import.meta.url), 'utf8'), spot = readFileSync(new URL('../app/js/ui/spot.js', import.meta.url), 'utf8');
  assert.match(life, /addEventListener\('surfcast:herohour'/); assert.match(board, /new CustomEvent\('surfcast:herohour'/); assert.match(spot, /new CustomEvent\('surfcast:herohour'/);
  assert.ok(!/glassOn|body\.glass|\.glass\b/.test(life), 'no variant gate');
  assert.ok(!/swT/.test(life), 'the wave reads periodS of the hero-hour object');
  assert.match(life, /if \(counted \|\| still\(\)/); assert.ok((life.match(/counted = true/g) || []).length === 1);
});
test('count-up: starts near the value, ends on it, text keeps its decimals and its dash', () => {
  assert.ok(COUNT_MS <= 400);
  assert.equal(countAt(5, 1), 5); assert.ok(countAt(5, 0) >= 5 * 0.6 && countAt(5, 0) < 5); assert.equal(countAt(5, 2), 5);
  assert.ok(countAt(5, 0.5) > countAt(5, 0.2));
  assert.equal(countText('5.0', 1), '5.0'); assert.equal(countText('5.0', 0.5).split('.')[1].length, 1);
  assert.match(countText('0.6-0.9', 0.3), /^\d\.\d-\d\.\d$/); assert.equal(countText('8', 0.1).includes('.'), false);
  assert.equal(countText('no number', 0.2), 'no number'); assert.equal(countText('0.6-0.9', 3), '0.6-0.9');
});
test('lensStretch: grows with the tabs crossed, at most three, none for none', () => {
  assert.deepEqual(lensStretch(0), { sx: 1, sy: 1 });
  assert.ok(lensStretch(1).sx > 1 && lensStretch(1).sy < 1); assert.ok(lensStretch(2).sx > lensStretch(1).sx);
  assert.deepEqual(lensStretch(-3), lensStretch(3)); assert.deepEqual(lensStretch(9), lensStretch(3));
});
test('sheenShift: monotone and bounded for any scroll position', () => {
  assert.ok(sheenShift(0) < sheenShift(0.5) && sheenShift(0.5) < sheenShift(1)); assert.equal(sheenShift(-4), sheenShift(0)); assert.equal(sheenShift(7), sheenShift(1));
});
test('the loops are off for reduced motion and ?shot=1, and nothing decorative takes a tap', () => {
  const css = readFileSync(new URL('../app/css/app.css', import.meta.url), 'utf8').split('LIFE (v61')[1];
  assert.match(css, /prefers-reduced-motion: reduce\) \{[^}]*\.swell \.sw[^}]*animation: none/s);
  assert.match(css, /html\[data-shot\] \.swell \.sw/);
  assert.match(css, /\.swell, \.gl-sheen \{ pointer-events: none/);
  assert.ok(!/(?:filter|width|height|top|left|margin)\s*:[^;]*;?\s*\}\s*\n?\s*@keyframes/.test(css));
  const kf = [...css.matchAll(/@keyframes lf-[\w-]+ \{([^@]*?\})\s*\}/g)].map(m => m[1]).join(' ');
  assert.ok(kf && !/filter|width|height|margin|top:|left:/.test(kf), 'keyframes animate transform and opacity only');
  assert.ok(!/[–—]/.test(readFileSync(new URL('../app/js/ui/life.js', import.meta.url), 'utf8')), 'no en or em dashes');
});
