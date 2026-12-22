// v59: the Home hero's choice is a pure function with an injectable clock (js/ui/hero.js). Seven states: daylight now, night before
// and after midnight, a future day, best is now, best already passed (the best remaining window), no window left today (tomorrow's).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heroChoice, pillOf, hhmm } from '../app/js/ui/hero.js';

const SUN = { dawn: 5.8, rise: 6.1, set: 17.9, dusk: 18.2 };
const days = [{ date: '2026-12-16', sun: SUN }, { date: '2026-12-17', sun: { ...SUN, dawn: 5.8 } }];
const win = (spotId, from, to, score, peakHr) => ({ spotId, name: spotId.toUpperCase(), from, to, score, num: score.toFixed(1), peakHr: peakHr ?? from });
// daylight hours are 6-17 on both days; the top spot at an hour is 'a' before noon and 'b' after
const rank = (d, hr) => (hr >= 6 && hr <= 17 ? { spotId: hr < 12 ? 'a' : 'b', name: hr < 12 ? 'A' : 'B' } : null);
const mk = (best, extra = {}) => ({ days, rank, bestFrom: (d, hr) => (best[d] || []).filter(w => w.to > hr).sort((x, y) => y.score - x.score)[0] || null, ...extra });
const BEST = { 0: [win('a', 7, 9, 5.1), win('b', 15, 17, 6.2)], 1: [win('a', 7, 9, 5.4)] };

test('daylight now: "Now", the top spot of the ranking at the current hour, no clock range', () => {
  const c = heroChoice({ nowIso: '2026-12-16T10:40', day: 0, ...mk(BEST) });
  assert.equal(c.mode, 'now'); assert.equal(c.day, 0); assert.equal(c.hour, 10); assert.equal(c.label, 'Now'); assert.equal(c.spot.spotId, 'a');
  assert.equal(heroChoice({ nowIso: '2026-12-16T13:05', day: 0, ...mk(BEST) }).spot.spotId, 'b', 'the ranking is evaluated at the current hour');
});
test('night before midnight: first light tomorrow, tomorrow\'s best in the pill', () => {
  const c = heroChoice({ nowIso: '2026-12-16T21:30', day: 0, ...mk(BEST) });
  assert.equal(c.mode, 'firstLight'); assert.equal(c.day, 1); assert.equal(c.hour, 6); assert.equal(c.label, 'Tomorrow 05:48'); assert.equal(c.note, 'first light');
  assert.equal(c.spot.spotId, 'a'); assert.equal(c.pill.kind, 'tomorrow'); assert.equal(c.pill.text, 'Best tomorrow 07-09 · 5.4');
});
test('night after midnight: first light today (no "tomorrow"), today\'s best in the pill', () => {
  const c = heroChoice({ nowIso: '2026-12-16T02:10', day: 0, ...mk(BEST) });
  assert.equal(c.mode, 'firstLight'); assert.equal(c.day, 0); assert.equal(c.hour, 6); assert.equal(c.label, '05:48'); assert.equal(c.note, 'first light');
  assert.equal(c.pill.kind, 'today'); assert.equal(c.pill.text, 'Best today 15-17 · 6.2');
});
test('a future day picked: its best time as before, no "now", no pill', () => {
  const c = heroChoice({ nowIso: '2026-12-16T10:40', day: 1, ...mk(BEST) });
  assert.equal(c.mode, 'best'); assert.equal(c.day, 1); assert.equal(c.pill, null); assert.equal(c.label, null); assert.equal(c.hour, 7); assert.equal(c.spot.spotId, 'a');
});
test('best is now: "Best is now, until 17"', () => {
  const c = heroChoice({ nowIso: '2026-12-16T15:20', day: 0, ...mk(BEST) });
  assert.equal(c.mode, 'now'); assert.equal(c.pill.kind, 'now'); assert.equal(c.pill.text, 'Best is now, until 17');
});
test('best already passed: the best window remaining today', () => {
  const c = heroChoice({ nowIso: '2026-12-16T10:00', day: 0, ...mk({ 0: [win('a', 7, 9, 5.1), win('b', 14, 16, 4.2)], 1: BEST[1] }) });
  assert.equal(c.pill.kind, 'today'); assert.equal(c.pill.text, 'Best today 14-16 · 4.2');
  const later = heroChoice({ nowIso: '2026-12-16T12:00', day: 0, ...mk({ 0: [win('a', 7, 9, 7.9), win('b', 14, 16, 4.2)], 1: BEST[1] }) });
  assert.equal(later.pill.text, 'Best today 14-16 · 4.2', 'the 7.9 window is over');
});
test('"best is now" means now lies inside the whole day\'s best window, not that the best remaining window starts now', () => {
  const b = { 0: [win('a', 7, 9, 7.9), win('b', 15, 17, 4.2)], 1: BEST[1] };
  const c = heroChoice({ nowIso: '2026-12-16T15:20', day: 0, ...mk(b) });
  assert.equal(c.pill.kind, 'left'); assert.equal(c.pill.text, 'Best left today: now, until 17', 'v63: inside the best window left, the day\'s best passed');
  assert.equal(heroChoice({ nowIso: '2026-12-16T08:30', day: 0, ...mk(b) }).pill.text, 'Best is now, until 09');
  assert.equal(heroChoice({ nowIso: '2026-12-16T09:00', day: 0, ...mk(b) }).pill.kind, 'today', 'the window ends at 09: not now at 09:00');
});
test('v63: now inside the best window left today after the day\'s best has passed: "Best left today: now, until 14", no score', () => {
  const b = { 0: [win('a', 6, 8, 6.1), win('b', 12, 14, 5.0)], 1: BEST[1] };
  const c = heroChoice({ nowIso: '2026-12-16T12:50', day: 0, ...mk(b) });
  assert.equal(c.mode, 'now'); assert.equal(c.pill.kind, 'left'); assert.equal(c.pill.text, 'Best left today: now, until 14');
  assert.deepEqual([c.pill.window.from, c.pill.window.to, c.pill.day], [12, 14, 0], 'the sheet still gets the window and its score');
  assert.ok(!/\d\.\d/.test(c.pill.text), 'no score in the pill');
  assert.equal(heroChoice({ nowIso: '2026-12-16T11:30', day: 0, ...mk(b) }).pill.text, 'Best today 12-14 · 5.0', 'before the window: unchanged');
  assert.equal(heroChoice({ nowIso: '2026-12-16T07:10', day: 0, ...mk(b) }).pill.text, 'Best is now, until 08', 'inside the day\'s best: unchanged');
});
test('no window left today: tomorrow\'s best', () => {
  const c = heroChoice({ nowIso: '2026-12-16T16:40', day: 0, ...mk({ 0: [win('a', 7, 9, 5.1)], 1: BEST[1] }) });
  assert.equal(c.mode, 'now'); assert.equal(c.pill.kind, 'tomorrow'); assert.equal(c.pill.text, 'Best tomorrow 07-09 · 5.4');
});
test('nothing ranked anywhere: mode none; pill text has no dashes but the plain hyphen', () => {
  assert.equal(heroChoice({ nowIso: '2026-12-16T10:00', day: 0, days, rank: () => null, bestFrom: () => null }).mode, 'none');
  for (const k of ['now', 'left', 'today', 'tomorrow']) assert.ok(!/[–—]/.test(pillOf(k, 0, win('a', 7, 9, 5.1)).text));
  assert.equal(hhmm(5.8), '05:48'); assert.equal(hhmm(5.999), '06:00');
});

test('v66: the compact pill, two short lines per state (the full sentence stays in text)', () => {
  const w = win('b', 15, 17, 6.2);
  assert.deepEqual(pillOf('today', 0, w).short, ['Best today', '15-17 · 6.2']);
  assert.deepEqual(pillOf('tomorrow', 1, w).short, ['Best tomorrow', '15-17 · 6.2']);
  assert.deepEqual(pillOf('now', 0, w).short, ['Best is now', 'until 17']);
  assert.deepEqual(pillOf('left', 0, w).short, ['Best left today', 'now, until 17']);
  for (const k of ['now', 'left', 'today', 'tomorrow']) { const sh = pillOf(k, 0, w).short; assert.equal(sh.length, 2); assert.ok(!/[–—]/.test(sh.join(' '))); }
  assert.ok(!/\d\.\d/.test(pillOf('left', 0, w).short.join(' ')), 'left: no score');
  assert.equal(heroChoice({ nowIso: '2026-12-16T15:20', day: 0, ...mk(BEST) }).pill.short[1], 'until 17');
});
test('v66: first light is a quiet note, the label names the hour; after dawn "From 06:00" has no note', () => {
  assert.equal(heroChoice({ nowIso: '2026-12-16T21:30', day: 0, ...mk(BEST) }).note, 'first light');
  assert.equal(heroChoice({ nowIso: '2026-12-16T10:40', day: 0, ...mk(BEST) }).note, undefined);
  const late = heroChoice({ nowIso: '2026-12-16T05:55', day: 0, days: [{ date: 'x', sun: { ...SUN, dawn: 5.5 } }, days[1]], rank, bestFrom: mk(BEST).bestFrom });
  assert.equal(late.label, 'From 06:00'); assert.equal(late.note, null);
});
