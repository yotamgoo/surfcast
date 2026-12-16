// N: the band follows the hour. White text must stay readable at every hour; the stops sit on the day's sun times.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyAt, timeline, STOPS, glassAlpha, cardAlpha } from '../app/js/sky.js';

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
  assert.equal(cardAlpha(STOPS.day.top), .76); assert.equal(cardAlpha(STOPS.night.top), .92);   // v58 card: 76% over the day band, 92% over the night band
});

// v38 (owner): the light look is the default for everyone; "Follow time of day" is an option. A minimal document records what
// the band, the glass and the theme colour behind Safari's bars are set to.
function fakeDoc() {
  const props = {}, meta = { content: '#1B5CD0', setAttribute(k, v) { this[k] = v; } };
  globalThis.document = { documentElement: { style: { setProperty: (k, v) => { props[k] = v; } }, dataset: {} }, querySelector: () => meta };
  return { props, meta, root: globalThis.document.documentElement };
}
test('appearance: only an explicit "Follow time of day" turns the time-of-day band on; existing installs stay light', async () => {
  const { lookOf } = await import('../app/js/sky.js');
  assert.equal(lookOf({}), 'light'); assert.equal(lookOf(null), 'light'); assert.equal(lookOf({ theme: 'auto' }), 'light', 'the old unused theme pref');
  assert.equal(lookOf({ look: 'light' }), 'light'); assert.equal(lookOf({ look: 'dark' }), 'light'); assert.equal(lookOf({ look: 'sky' }), 'sky');
});
test('appearance: Light shows the day band, glass and theme colour at night; switching applies at once, without a re-render', async () => {
  const { applySky, setLook, currentLook } = await import('../app/js/sky.js?look');
  const { props, meta, root } = fakeDoc(), sun = { dawn: 5.47, rise: 5.85, set: 18.48, dusk: 18.87 };
  assert.equal(currentLook(), 'light', 'the default');
  applySky(skyAt(2, sun));   // a spot screen at 02:00 asks for the night band
  assert.equal(props['--band-top'], STOPS.day.top); assert.equal(props['--band-mid'], STOPS.day.mid); assert.equal(props['--band-low'], STOPS.day.low);
  assert.equal(props['--glass-bg'], 'rgba(255, 255, 255, 0.44)'); assert.equal(meta.content, STOPS.day.top); assert.equal(root.dataset.sky, 'day');
  setLook('sky');   // the owner turns the option on: the same hour now shows night, as before v37
  assert.equal(props['--band-top'], STOPS.night.top); assert.equal(meta.content, STOPS.night.top); assert.equal(props['--glass-bg'], 'rgba(255, 255, 255, 0.7)');
  assert.equal(root.dataset.sky, 'night');
  applySky(skyAt(12, sun)); assert.equal(props['--band-top'], STOPS.day.top, 'with the option on, midday is the day band');
  applySky(skyAt(19, sun)); assert.notEqual(props['--band-top'], STOPS.day.top, 'and dusk follows the hour');
  setLook('light'); assert.equal(props['--band-top'], STOPS.day.top); assert.equal(meta.content, STOPS.day.top); assert.equal(props['--glass-bg'], 'rgba(255, 255, 255, 0.44)');
  delete globalThis.document;
});
