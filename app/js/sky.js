// N: the sea band follows the time of day at the spot (owner: Apple Weather is "alive"; he rejected saturated screens twice,
// so it stays quiet). One blue family: night navy, dawn and dusk deeper with a hint of pale warm light low in the band, day as
// V16. Stops sit on the day's own sun times (first light, sunrise, sunset, last light), blended linearly in RGB between them.
// White text is at least 4.5:1 on every top and mid colour (tests/sky.test.mjs measures each stop).
// skyAt(hr, sun) is pure; applySky sets the band's custom properties (registered in tokens.css, so they transition) and
// the meta theme-color; null restores the day band (long range, no data, and always with the light look).

// [top, mid, low] per stop; glow: the warm-pale light low in the band, as an alpha on --glow-rgb
export const STOPS = {
  night:   { top: '#0E2150', mid: '#122A62', low: '#1D4F8C', glow: 0 },
  dawn:    { top: '#15357E', mid: '#1A4495', low: '#5B8FCF', glow: .22 },
  rise:    { top: '#1A4FB4', mid: '#1D5AC2', low: '#78B6E6', glow: .28 },
  day:     { top: '#1B5CD0', mid: '#1E64D4', low: '#3CB2EA', glow: 0 },
  set:     { top: '#1949AA', mid: '#1C53B8', low: '#73ACE0', glow: .26 },
  dusk:    { top: '#14307A', mid: '#183D8E', low: '#5383C4', glow: .2 },
};
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const toHex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

// the day's timeline: [hour, stop] pairs, from the sun times (defaults for a day without them: tropical 06/18)
export function timeline(sun) {
  const rise = sun?.rise ?? 6, set = sun?.set ?? 18, dawn = sun?.dawn ?? rise - .4, dusk = sun?.dusk ?? set + .4;
  return [[dawn - .75, 'night'], [dawn, 'dawn'], [rise, 'rise'], [rise + 1.25, 'day'], [set - 1.25, 'day'], [set, 'set'], [dusk, 'dusk'], [dusk + .75, 'night']];
}
export function skyAt(hr, sun) {
  const tl = timeline(sun);
  if (hr == null) return { ...STOPS.day, key: 'day' };
  if (hr <= tl[0][0] || hr >= tl[tl.length - 1][0]) return { ...STOPS.night, key: 'night' };
  for (let i = 0; i < tl.length - 1; i++) {
    const [h0, k0] = tl[i], [h1, k1] = tl[i + 1];
    if (hr >= h0 && hr <= h1) {
      const t = h1 > h0 ? (hr - h0) / (h1 - h0) : 0, a = STOPS[k0], b = STOPS[k1];
      return { top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), low: mix(a.low, b.low, t), glow: +(a.glow + (b.glow - a.glow) * t).toFixed(3), key: t < .5 ? k0 : k1 };
    }
  }
  return { ...STOPS.day, key: 'day' };
}

const lum = c => hex(c).map(v => v / 255).map(v => (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
// .44 (the V16 glass) on the day band, up to .70 on the night band, in proportion to how much darker the band's top is
export const glassAlpha = top => { const d = Math.max(0, Math.min(1, (lum(STOPS.day.top) - lum(top)) / (lum(STOPS.day.top) - lum(STOPS.night.top)))); return +(.44 + .26 * d).toFixed(3); };
// the v58 card's fill: .76 over the day band, up to .92 over the night band (same darkness measure), so small text on the first card keeps 4.5:1
export const cardAlpha = top => { const d = Math.max(0, Math.min(1, (lum(STOPS.day.top) - lum(top)) / (lum(STOPS.day.top) - lum(STOPS.night.top)))); return +(.76 + .16 * d).toFixed(3); };
// The owner's choice (v38): the light (day) look is the default for everyone, whatever the hour; the time-of-day band is an
// option ("Appearance: Follow time of day", prefs.look = 'sky'). Only an explicit 'sky' turns it on, so existing installs
// (no look stored, or the old unused theme: 'auto') stay light. Screens still say which sky they would show (applySky);
// the gate decides whether it is shown, and setLook repaints at once with the last one asked for.
export const lookOf = prefs => (prefs && prefs.look === 'sky' ? 'sky' : 'light');
export const shown = (sky, look) => (look === 'sky' ? sky : null);
let look = 'light', want = null;
export const currentLook = () => look;
export function setLook(l) { look = l === 'sky' ? 'sky' : 'light'; paint(shown(want, look)); }
export function applySky(sky) { want = sky || null; paint(shown(want, look)); }
let last = '';
function paint(sky) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement, s = sky || STOPS.day, k = `${s.top}${s.mid}${s.low}${s.glow}`;
  if (k === last) return; last = k;
  root.style.setProperty('--band-top', s.top); root.style.setProperty('--band-mid', s.mid); root.style.setProperty('--band-low', s.low);
  root.style.setProperty('--band-glow', `rgba(255, 238, 220, ${s.glow})`);
  root.dataset.sky = sky ? sky.key : 'day';
  // glass over a darker band lets more of it through: make the card glass more opaque as the band darkens, so grey text on
  // the first card keeps 4.5:1 (measured: 4.1:1 at night with the day glass, 4.6:1 or more with this)
  root.style.setProperty('--glass-bg', `rgba(255, 255, 255, ${glassAlpha(s.top)})`);
  root.style.setProperty('--card-bg', `rgba(255, 255, 255, ${cardAlpha(s.top)})`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', s.top);
}
