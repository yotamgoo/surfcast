// N: the band follows the hour. White text must stay readable at every hour; the stops sit on the day's sun times.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyAt, timeline, STOPS, glassAlpha } from '../app/js/sky.js';

const lum = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
// --on-band2 is white at .92 alpha: composite it over the band colour
const over = (bg, a = .92) => '#' + [1, 3, 5].map(i => Math.round(255 * a + parseInt(bg.slice(i, i + 2), 16) * (1 - a)).toString(16).padStart(2, '0')).join('');

test('white and the band\'s secondary white read at 4.5:1 or more on the band at every quarter hour', () => {
  const sun = { dawn: 5.47, rise: 5.85, set: 18.48, dusk: 18.87 };
  for (let hr = 0; hr <= 24; hr += .25) {
    const s = skyAt(hr, sun);
    for (const c of [s.top, s.mid]) {
      assert.ok(ratio('#FFFFFF', c) >= 4.5, `white on ${c} at ${hr}: ${ratio('#FFFFFF', c).toFixed(2)}`);
      assert.ok(ratio(over(c), c) >= 4.5, `on-band2 on ${c} at ${hr}: ${ratio(over(c), c).toFixed(2)}`);
    }
  }
});

test('stops follow the day\'s sun: night navy, warm hint only at dawn and dusk, the V16 band by day', () => {
  const sun = { dawn: 5.47, rise: 5.85, set: 18.48, dusk: 18.87 };
  assert.equal(skyAt(2, sun).key, 'night'); assert.equal(skyAt(23, sun).top, STOPS.night.top);
  assert.equal(skyAt(12, sun).top, '#1B5CD0', 'midday: the band as before');
  assert.equal(skyAt(5.85, sun).key, 'rise'); assert.ok(skyAt(5.85, sun).glow > 0);
  assert.equal(skyAt(12, sun).glow, 0); assert.equal(skyAt(2, sun).glow, 0);
  // continuous: no jump between neighbouring minutes (the stops blend; the CSS transition smooths the hour steps)
  const d = (a, b) => Math.max(...[1, 3, 5].map(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));
  for (let hr = 0; hr < 24; hr += 1 / 60) assert.ok(d(skyAt(hr, sun).top, skyAt(hr + 1 / 60, sun).top) <= 3, `jump at ${hr}`);
  // another hemisphere and season: the stops move with the sun times
  const lisbon = { dawn: 7.33, rise: 7.82, set: 17.27, dusk: 17.75 };
  assert.equal(skyAt(7, lisbon).key === 'night' || skyAt(7, lisbon).key === 'dawn', true);
  assert.equal(skyAt(12, lisbon).key, 'day');
  assert.deepEqual(timeline(null).map(x => x[1]), ['night', 'dawn', 'rise', 'day', 'day', 'set', 'dusk', 'night'], 'no sun times: a tropical day');
});

test('no colour outside the blue family: every stop is bluer than it is red or green', () => {
  for (const s of Object.values(STOPS)) for (const c of [s.top, s.mid, s.low]) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    assert.ok(b > r && b > g, `${c} is blue`);
  }
});

test('the card glass thickens as the band darkens (keeps grey text on the first card at 4.5:1)', () => {
  assert.equal(glassAlpha(STOPS.day.top), .44); assert.equal(glassAlpha(STOPS.night.top), .7);
  assert.ok(glassAlpha(STOPS.dusk.top) > .55 && glassAlpha(STOPS.dusk.top) < .7);
  assert.ok(glassAlpha(STOPS.rise.top) >= .44 && glassAlpha(STOPS.rise.top) < .55);
});
