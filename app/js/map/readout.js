// The tap readout: what one point says, from grid.sampleAt(t, lon, lat). Pure; units follow Settings (units.js).
import * as U from '../units.js';
const KN = 1.94384;
export const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = deg => COMPASS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];
// wind: u east, v north (m/s); the wind comes FROM the opposite side
export function windReadout(s) {
  if (!s || !(s.u === s.u) || !(s.v === s.v)) return null;
  const kn = Math.hypot(s.u, s.v) * KN, from = (Math.atan2(-s.u, -s.v) * 180 / Math.PI + 360) % 360;
  return { kn, from, text: `${U.speedTxt(kn)} from ${compass(from)}` };
}
// swell: height (m), period (s), direction it comes FROM. A sea cell with no primary swell partition (wind sea only) reads "No swell".
export function swellReadout(s) {
  if (!s || !(s.swh === s.swh) || !(s.swp === s.swp) || !(s.swd === s.swd)) return null;
  return { h: s.swh, t: s.swp, from: s.swd, text: `${U.hu(s.swh)}, ${Math.round(s.swp)} s, from ${compass(s.swd)}` };
}
export const readoutText = (layer, s) => (layer === 'swell' ? swellReadout(s)?.text || 'No swell' : windReadout(s)?.text || null);
