import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATING, rate, rid, disp, capped, sortKey, bandText, FUN_CAP, TOP_SIZE, tier, fadeOp, range, fmtRange, body, windCls, windText } from '../app/js/rating.js';

const w = (s, size = 1) => rate(s, size)?.word;

test('band boundaries 2.5 / 4 / 6 / 7.5 (lower edge belongs to the higher band)', () => {
  assert.equal(w(0), 'Skip'); assert.equal(w(2.49), 'Skip'); assert.equal(w(2.5), 'Weak');
  assert.equal(w(3.99), 'Weak'); assert.equal(w(4), 'Surfable'); assert.equal(w(5.99), 'Surfable');
  assert.equal(w(6), 'Fun'); assert.equal(w(7.49), 'Fun'); assert.equal(w(7.5), 'Firing'); assert.equal(w(10), 'Firing');
  assert.equal(rate(null), null); assert.equal(rid(null), 'n'); assert.equal(rid(5), 2);
});

test('Firing needs size factor >= 0.9, otherwise Fun', () => {
  assert.equal(w(8.2, TOP_SIZE), 'Firing'); assert.equal(w(8.2, 0.89), 'Fun'); assert.equal(rate(8.2).word, 'Fun');
  assert.equal(w(5, 0.1), 'Surfable', 'size only gates the top word');
});

test('cap: a demoted 7.5+ shows 7.4, everything else shows its own score', () => {
  assert.equal(disp(8.2, 0.5), FUN_CAP); assert.equal(disp(7.5, 0.5), FUN_CAP); assert.ok(capped(8.2, 0.5));
  assert.equal(disp(8.2, 1), 8.2); assert.equal(disp(7.4, 0.5), 7.4); assert.equal(disp(6.3, 0.2), 6.3);
  assert.ok(!capped(7.4, 0.5)); assert.equal(disp(null), null);
});

test('sort by displayed score: a capped 8.2 ranks below a real 7.9 Firing, no score last', () => {
  const rows = [{ s: 8.2, z: 0.5 }, { s: 7.9, z: 1 }, { s: null }, { s: 7.45, z: 1 }];
  rows.sort((a, b) => sortKey(b.s, b.z) - sortKey(a.s, a.z));
  assert.deepEqual(rows.map(r => r.s), [7.9, 7.45, 8.2, null]);
});

test('band text matches the cut-offs', () => {
  assert.deepEqual(RATING.map((_, i) => bandText(i)), ['< 2.5', '2.5-4', '4-6', '6-7.5', '≥ 7.5']);
});

test('horizon tiers, fade, ranges, body words, glassy', () => {
  assert.deepEqual([0, 2, 3, 9, 10, 15].map(tier), ['firm', 'firm', 'fade', 'fade', 'trend', 'trend']);
  assert.equal(fadeOp(0), 1); assert.ok(fadeOp(9) < fadeOp(3)); assert.equal(fadeOp(12), 0.55);
  assert.deepEqual(range(1), [0.8, 1.2]); assert.deepEqual(range(1, true), [0.6, 1.4]);
  assert.equal(fmtRange(1, true), '~0.6-1.4'); assert.equal(fmtRange(null), '-');
  assert.equal(body(1.0), 'chest'); assert.equal(body(3), 'double+');
  assert.equal(windCls(4, 'onshore'), 'glassy'); assert.equal(windCls(5, 'onshore'), 'onshore');
  assert.equal(windCls(4.3, 'onshore'), 'glassy', 'shown as 4 kn: glassy'); assert.equal(windText(6, 'onshore'), 'light onshore'); assert.equal(windText(9, 'onshore'), 'onshore'); assert.equal(windText(6, 'cross'), 'cross');
});
