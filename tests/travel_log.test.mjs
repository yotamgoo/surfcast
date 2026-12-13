import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASES, driveMin, reachable } from '../app/js/travel.js';
import { calibration, MIN_LOGS } from '../app/js/log.js';
import { rate } from '../app/js/score.js';
import { SEED } from '../app/js/spots.js';
const kuta = BASES[0], by = id => SEED.find(s => s.id === id);

test('drive times from Kuta Lombok are in the right ballpark', () => {
  const g = driveMin(kuta, by('gerupuk-inside')), d = driveMin(kuta, by('desert-point'));
  assert.ok(g >= 15 && g <= 40, `gerupuk ${g}`);
  assert.ok(d >= 120 && d <= 200, `desert ${d}`);
  assert.equal(driveMin(kuta, by('uluwatu')), null);       // other island
  assert.ok(reachable(kuta, by('mawi')) && !reachable(kuta, by('desert-point')));
});
test('calibration needs MIN_LOGS and is clamped', () => {
  const logs = Array.from({ length: MIN_LOGS - 1 }, () => ({ spotId: 'x', size: 1, good: true }));
  assert.equal(calibration(logs, 'x').factor, 1);
  logs.push({ spotId: 'x', size: 1, good: false });
  assert.equal(calibration(logs, 'x').factor, 1.2);
  assert.equal(calibration(logs, 'x').good, 0.75);
  assert.equal(calibration([], 'y').active, false);
});
test('calibration scales the break height in the score', () => {
  const s = by('uluwatu'), h = { swH: 1.5, swT: 12, swD: 215, wind: 3, windD: 70 };
  const a = rate(s, h, 0.5), b = rate({ ...s, calib: 1.2 }, h, 0.5);
  assert.ok(Math.abs(b.hb / a.hb - 1.2) < 1e-9);
});
