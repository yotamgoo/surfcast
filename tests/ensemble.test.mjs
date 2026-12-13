import test from 'node:test';
import assert from 'node:assert/strict';
import { confidence, leadDecay, ENSEMBLE } from '../app/js/ensemble.js';

const mk = (marine, weather) => ({
  time: ['t'],
  marine: Object.fromEntries(marine.map(([h, t, d], k) => [`m${k}`, { swH: [h], swT: [t], swD: [d] }])),
  weather: Object.fromEntries(weather.map(([w, d], k) => [`w${k}`, { wind: [w], windD: [d] }])),
});

test('agreeing models -> high', () => {
  const r = confidence(mk([[1.5, 12, 220], [1.55, 12.5, 222]], [[8, 90], [9, 95], [8, 85]]), 0, 12);
  assert.equal(r.label, 'high');
  assert.ok(r.c > 0.85);
  assert.equal(r.n, 5);
  assert.match(r.why, /2 wave models/);
});

test('disagreeing models -> low', () => {
  const r = confidence(mk([[1.0, 8, 180], [2.2, 14, 250]], [[5, 0], [18, 180]]), 0, 12);
  assert.equal(r.label, 'low');
  assert.ok(r.c < 0.2);
  assert.ok(r.spreadH > 0.5 && r.spreadT === 6 && r.spreadDir === 70);
});

test('direction spread wraps across 0 deg', () => {
  const r = confidence(mk([[1.5, 12, 350], [1.5, 12, 10]], [[8, 350], [8, 10]]), 0, 0);
  assert.equal(r.spreadDir, 20);
  assert.equal(r.spreadWindDir, 20);
});

test('wind direction ignored below 5 kn', () => {
  const r = confidence(mk([[1.5, 12, 200], [1.5, 12, 200]], [[2, 0], [3, 180]]), 0, 0);
  assert.equal(r.spreadWindDir, null);
  assert.equal(r.label, 'high');
});

test('lead decay: 1 to 48 h, 0.6 at 168 h, linear between', () => {
  assert.equal(leadDecay(0), 1);
  assert.equal(leadDecay(48), 1);
  assert.ok(Math.abs(leadDecay(108) - 0.8) < 1e-9);
  assert.ok(Math.abs(leadDecay(168) - 0.6) < 1e-9);
  const e = mk([[1.5, 12, 220], [1.5, 12, 220]], [[8, 90], [8, 90]]);
  const near = confidence(e, 0, 24), far = confidence(e, 0, 168);
  assert.equal(near.c, 1);
  assert.ok(Math.abs(far.c - 0.6) < 1e-9);
  assert.equal(far.label, 'medium');
  assert.match(far.why, /day 8$/);
});

test('fewer than 2 models -> low with explanation', () => {
  const r = confidence(mk([[1.5, 12, 220]], [[8, 90]]), 0, 0);
  assert.equal(r.label, 'low');
  assert.equal(r.c, 0);
  assert.match(r.why, /fewer than 2 models/);
});

test('nulls (model ended early) drop that model for the hour', () => {
  const e = mk([[1.5, 12, 220], [1.5, 12, 220]], [[8, 90], [8, 90], [8, 90]]);
  e.weather.w2.wind[0] = null; e.weather.w2.windD[0] = null;
  assert.equal(confidence(e, 0, 0).n, 4);
  e.weather.w1.wind[0] = null;
  const r = confidence(e, 0, 0);
  assert.match(r.why, /only one wind model/);
  assert.equal(r.spreadWind, null);
});

test('ENSEMBLE lists models', () => {
  assert.ok(ENSEMBLE.marine.length >= 2 && ENSEMBLE.weather.length >= 2);
});
