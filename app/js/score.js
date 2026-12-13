// Transparent spot rating. score = 10 × class × size × wind × tide. Every factor is returned with its inputs
// so the UI can show *why*. Pure functions, no DOM: tested in tests/score.test.mjs (node --test tests/).

export const angDist = (a, b) => {
  const d = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return d;
};
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;

// Degrees outside the spot's swell window [from, to] (clockwise). 0 = inside.
export function outsideWindow(dir, [from, to]) {
  const span = ((to - from) + 360) % 360;
  const off = ((dir - from) + 360) % 360;
  if (off <= span) return 0;
  return Math.min(angDist(dir, from), angDist(dir, to));
}

// How much of one swell train reaches the break: 1 inside the window, cosine falloff to 0 at 60° outside.
export function exposure(dir, window) {
  const d = outsideWindow(dir, window);
  return d >= 60 ? 0 : Math.cos((d / 60) * (Math.PI / 2));
}

// Longer period = more energy and bigger faces at a reef. Simple, stated rule: 0.6 at ≤7 s, 1.0 at 11 s, 1.25 at ≥15 s.
export function periodFactor(T) {
  if (!T) return 0.6;
  if (T <= 7) return 0.6;
  if (T <= 11) return lerp(0.6, 1.0, (T - 7) / 4);
  return Math.min(1.25, lerp(1.0, 1.25, (T - 11) / 4));
}

// Estimated wave height at the break (m) from the swell trains. An estimate, not a calibrated spot forecast.
export function breakHeight(spot, h) {
  const trains = [
    { H: h.swH, T: h.swT, D: h.swD, name: 'primary' },
    { H: h.sw2H, T: h.sw2T, D: h.sw2D, name: 'secondary' },
  ].filter(t => t.H > 0.05 && t.D != null);
  let e = 0;
  const parts = trains.map(t => {
    const ex = exposure(t.D, spot.swell), pf = periodFactor(t.T);
    const hb = t.H * ex * pf;
    e += hb * hb;
    return { ...t, ex, pf, hb };
  });
  return { hb: Math.sqrt(e), parts };
}

// Size factor against the spot's working range {min, ideal:[lo,hi], max} (metres at the break).
export function sizeFactor(hb, size) {
  const { min, ideal: [lo, hi], max } = size;
  if (hb < min * 0.5) return 0.05;
  if (hb < min) return lerp(0.05, 0.4, (hb - min * 0.5) / (min * 0.5));
  if (hb < lo) return lerp(0.4, 1, (hb - min) / (lo - min));
  if (hb <= hi) return 1;
  if (hb <= max) return lerp(1, 0.6, (hb - hi) / (max - hi));
  return Math.max(0.25, lerp(0.6, 0.25, (hb - max) / (max * 0.5)));
}

// Wind relative to the spot, from geometry only: straight offshore = facing + 180 (wind blowing out to sea).
// The guides' "best wind" (spot.offshore) is shown as a fact but not used here, so label, arrow and score agree.
export const offshoreDir = spot => (spot.facing + 180) % 360;
export function windRel(spot, dirFrom) {
  const rel = angDist(dirFrom, offshoreDir(spot));
  const kind = rel <= 60 ? 'offshore' : rel <= 115 ? 'cross' : 'onshore';
  return { rel, kind };
}

export function windFactor(spot, speed, dirFrom) {
  const { rel, kind } = windRel(spot, dirFrom);
  const onshoreness = clamp((rel - 30) / 120, 0, 1);        // 0 at ≤30° from offshore, 1 at ≥150°
  const strength = clamp((speed - 4) / 16, 0, 1);            // 0 at ≤4 kn (glassy), 1 at ≥20 kn
  let f = 1 - 0.85 * onshoreness * strength;
  if (kind === 'offshore' && speed > 20) f -= Math.min(0.3, (speed - 20) * 0.02); // too strong to paddle into
  return { f: clamp(f, 0.1, 1), rel, kind, glassy: speed <= 4 };
}

const TIDE_TARGET = { low: 0.15, 'low-mid': 0.33, mid: 0.5, 'mid-high': 0.67, high: 0.85 };
// n = tide level normalised 0..1 within the local daily range.
export function tideFactor(pref, n) {
  if (pref === 'all' || n == null || TIDE_TARGET[pref] == null) return 1;
  const d = Math.abs(n - TIDE_TARGET[pref]);
  return 1 - 0.6 * clamp(d / 0.6, 0, 1);
}

// h: one hour of merged data. tideN: normalised tide. Returns score + full breakdown.
export function rate(spot, h, tideN) {
  const b = breakHeight(spot, h);
  const calib = spot.calib || 1;            // owner's own correction from the session log (log.js); 1 = none
  b.hb *= calib;
  const size = sizeFactor(b.hb, spot.size);
  const wind = windFactor(spot, h.wind ?? 0, h.windD ?? 0);
  const tide = tideFactor(spot.tide, tideN);
  const quality = spot.quality ?? 1;          // spot class (spots.js): caps a perfect day at this spot
  const score = Math.round(100 * quality * size * wind.f * tide) / 10;
  return { score, hb: b.hb, parts: b.parts, size, wind, tide, tideN, calib, quality };
}

// Normalise sea level per hour against the min/max of a ±12 h neighbourhood (one tidal day).
export function normaliseTide(levels) {
  return levels.map((v, i) => {
    if (v == null) return null;
    const win = levels.slice(Math.max(0, i - 12), i + 13).filter(x => x != null);
    const lo = Math.min(...win), hi = Math.max(...win);
    return hi - lo < 0.05 ? 0.5 : (v - lo) / (hi - lo);
  });
}

export const WINDOWS = [
  { id: 'dawn', label: 'Dawn', from: 6, to: 9 },
  { id: 'morning', label: 'Morning', from: 9, to: 12 },
  { id: 'midday', label: 'Midday', from: 12, to: 15 },
  { id: 'late', label: 'Late', from: 15, to: 18 },
];
