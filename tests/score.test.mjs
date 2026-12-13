import { test } from 'node:test';
import assert from 'node:assert/strict';
import { outsideWindow, exposure, periodFactor, sizeFactor, windRel, windFactor, tideFactor, angDist } from '../app/js/score.js';
import { SEED } from '../app/js/spots.js';

test('angDist wraps', () => { assert.equal(angDist(350, 10), 20); assert.equal(angDist(0, 180), 180); });
test('swell window across 0°', () => {
  assert.equal(outsideWindow(5, [340, 20]), 0);
  assert.equal(outsideWindow(30, [340, 20]), 10);
  assert.equal(outsideWindow(330, [340, 20]), 10);
  assert.equal(exposure(200, [190, 245]), 1);
  assert.ok(exposure(130, [190, 245]) < 0.01);
});
test('period factor anchors', () => { assert.equal(periodFactor(7), 0.6); assert.equal(periodFactor(11), 1); assert.equal(periodFactor(20), 1.25); });
test('size factor boundaries', () => {
  const s = { min: 1, ideal: [1.5, 3], max: 5 };
  assert.equal(sizeFactor(0.4, s), 0.05); assert.equal(sizeFactor(1, s), 0.4);
  assert.equal(sizeFactor(2, s), 1); assert.equal(sizeFactor(5, s), 0.6);
});
test('NW wind at every south-facing Lombok bay is offshore or cross, never onshore', () => {
  for (const s of SEED.filter(s => s.region === 'Lombok' && s.facing >= 170 && s.facing <= 210)) {
    assert.notEqual(windRel(s, 315).kind, 'onshore', s.id);
    assert.equal(windRel(s, s.facing).kind, 'onshore', s.id); // wind blowing straight in
  }
});
test('wind factor: glassy beats onshore', () => {
  const s = { facing: 180 };
  assert.equal(windFactor(s, 2, 180).f, 1);
  assert.ok(windFactor(s, 20, 180).f < 0.2);
  assert.equal(windFactor(s, 12, 0).kind, 'offshore');
});
test('tide factor', () => { assert.equal(tideFactor('all', 0.1), 1); assert.equal(tideFactor('low', 0.15), 1); assert.ok(tideFactor('low', 0.9) <= 0.41); });
