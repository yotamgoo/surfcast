import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIDE_SHIFT_MIN, shiftSeries } from '../app/js/data.js';

test('shift constants are per region and small', () => {
  for (const r of ['Bali', 'Lombok']) assert.ok(TIDE_SHIFT_MIN[r] > 0 && TIDE_SHIFT_MIN[r] < 60, r);
});
test('zero shift returns series unchanged', () => {
  const v = [1, 2, 3];
  assert.deepEqual(shiftSeries(v, 0), v);
});
test('30 min shift delays a ramp by half an hour and nulls the first hour', () => {
  const out = shiftSeries([0, 2, 4, 6], 30);
  assert.equal(out[0], null);
  assert.deepEqual(out.slice(1), [1, 3, 5]);
});
test('shifted cosine tide matches the analytic curve delayed by the shift', () => {
  const f = t => Math.cos((t / 12) * 2 * Math.PI); // 12 h period, high at t=0
  const sea = Array.from({ length: 48 }, (_, i) => f(i));
  const out = shiftSeries(sea, 33);
  for (let i = 1; i < 47; i++) assert.ok(Math.abs(out[i] - f(i - 33 / 60)) < 0.04, `hour ${i}`);
});
