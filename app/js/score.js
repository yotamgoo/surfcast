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

// Direction factor: 1 when the hour's state matches the spot's tideDir, 0.93 at slack, 0.85 when opposite;
// 1 for spots without a tideDir and for hours with no tide state (null level).
export const TIDE_SLOPE = 0.04;     // of the day's range per hour
export const DIR_SLACK = 0.93, DIR_OPPOSITE = 0.85;
export function dirFactor(tideDir, state) {
  if (!tideDir || !state) return 1;
  return state === 'slack' ? DIR_SLACK : state === tideDir ? 1 : DIR_OPPOSITE;
}


// ======================================================================================================
// "med" profile (Israel, spot.profile === 'med'): a wind-swell coast with almost no tide and short periods, so the same
// formula runs with other curves. score = 10 x class x size x wind x chop (tide = 1). Every factor is a pure function so it can
// be tested at its edges (tests/med.test.mjs). Numbers marked [N] are the ones a hindcast was allowed to adjust once; all of them
// are assumptions, labelled as such in the UI like the other database spots.
// ======================================================================================================
export const MED = {
  PF_LO_T: 3.5, PF_LO: 0.45, PF_HI_T: 8,           // period factor: 0.45 at <= 3.5 s [N, hindcast round: was 0.3], linear to 1.0 at >= 8 s [N]
  GUST_K: 0.8,                                      // wind speed used = max(wind, 0.8 x gust) [N]
  WIND_FROM: 4, WIND_SPAN: 12, WIND_PEN: 1.0,       // strength 0 at <= 4 kn, 1 at 16 kn [N]; onshore penalty up to 1.0 [N]
  CHOP_T: 4, CHOP_K: 0.5, CHOP_MIN: 0.5,            // chop below 4 s wind-wave period [N]: 1 - 0.5 x (wind-wave share) [N], at least 0.5
  CLASS_DEFAULT: 0.75, WINDOW_HALF: 60,             // class with no quality; swell window = facing +/- 60 degrees
  IDEAL: [0.3, 0.7],                                // ideal range = min + 0.3 x (max - min) .. min + 0.7 x (max - min)
  TYPE_SIZE: { beach: { min: 0.4, ideal: [0.7, 1.5], max: 2.5 }, reef: { min: 0.6, ideal: [1.0, 2.0], max: 3.0 } },
};

// 1. Period factor for a short-period wind-swell coast. Missing period: the lowest value.
export function medPeriodFactor(T) {
  if (T == null || !(T > 0) || T <= MED.PF_LO_T) return MED.PF_LO;
  if (T >= MED.PF_HI_T) return 1;
  return lerp(MED.PF_LO, 1, (T - MED.PF_LO_T) / (MED.PF_HI_T - MED.PF_LO_T));
}

// The dominant wave component of one hour: swell when its height is at least the wind-wave height, else the wind sea.
// The marine API gives no wind-wave direction, so a wind-sea hour uses the wind direction (waves run with the wind): assumption.
export function medDominant(h) {
  const sw = h.swH ?? 0, ww = h.wwH ?? 0;
  return sw >= ww ? { kind: 'swell', H: sw, T: h.swT, D: h.swD } : { kind: 'wind sea', H: ww, T: h.wwT, D: h.windD };
}

// 2. Height at the break: total sea height x exposure of the dominant component x its period factor.
export function medBreakHeight(spot, h) {
  const d = medDominant(h), total = h.waveH ?? Math.hypot(h.swH ?? 0, h.wwH ?? 0);
  const ex = d.D == null ? 0 : exposure(d.D, spot.swell), pf = medPeriodFactor(d.T), hb = total * ex * pf;
  return { hb, parts: [{ H: total, T: d.T ?? h.swT, D: d.D, name: d.kind, ex, pf, hb }] };
}

// 4. Wind: speed = max(wind, 0.8 x gust). Under 4 kn or offshore (within 60 degrees of straight offshore): full marks (over 20 kn
// offshore is still too strong to paddle). Otherwise onshoreness x strength, strength full at 16 kn.
export function medWindFactor(spot, wind, gust, dirFrom) {
  const speed = Math.max(wind ?? 0, MED.GUST_K * (gust ?? 0));
  const { rel, kind } = windRel(spot, dirFrom ?? 0);
  const glassy = speed <= MED.WIND_FROM;
  let f = 1;
  if (!glassy && kind !== 'offshore') {
    const onshoreness = clamp((rel - 30) / 120, 0, 1), strength = clamp((speed - MED.WIND_FROM) / MED.WIND_SPAN, 0, 1);
    f = 1 - MED.WIND_PEN * onshoreness * strength;
  }
  if (kind === 'offshore' && speed > 20) f -= Math.min(0.3, (speed - 20) * 0.02);
  return { f: clamp(f, 0.1, 1), rel, kind, glassy, speed };
}

// 5. Chop: short-period wind waves (< 4 s) spoil the face in proportion to their share of the sea; 1 otherwise or when unknown.
export function chopFactor(wwT, wwH, waveH) {
  if (wwT == null || !(wwT < MED.CHOP_T)) return 1;
  const share = waveH > 0 ? (wwH ?? 0) / waveH : 0;
  return clamp(1 - MED.CHOP_K * share, MED.CHOP_MIN, 1);
}

// 3. Working size {min, ideal:[lo,hi], max}: from the research row's swell_min_m / swell_max_m where present (the other one from the
// type default), else the type default (reef/point vs everything else).
export function medSize(med, type) {
  const T = MED.TYPE_SIZE, def = type === 'reef' || type === 'point' ? T.reef : T.beach;
  const min = med?.min ?? def.min;
  let max = med?.max ?? def.max;
  if (!(max > min)) max = min + 0.5;                 // a research row whose max is not above the type's default min: keep the range usable
  const [a, b] = MED.IDEAL;
  return med?.min == null && med?.max == null ? { min: def.min, ideal: [...def.ideal], max: def.max }
    : { min, ideal: [+(min + a * (max - min)).toFixed(3), +(min + b * (max - min)).toFixed(3)], max };
}

// 7. Class cap from the research quality 1-5: 4+ 0.9, 3 0.8, 2 0.7, 1 0.6; none or invalid: 0.75.
export function medClass(q) {
  if (q == null || !(q >= 1)) return MED.CLASS_DEFAULT;
  return q >= 4 ? 0.9 : q >= 3 ? 0.8 : q >= 2 ? 0.7 : 0.6;
}

function medRate(spot, h, tideN) {
  const b = medBreakHeight(spot, h);
  const calib = spot.calib || 1;
  b.hb *= calib;
  const size = sizeFactor(b.hb, spot.size);
  const wind = medWindFactor(spot, h.wind, h.gust, h.windD);
  const chop = chopFactor(h.wwT, h.wwH, h.waveH ?? h.swH);
  const quality = spot.quality ?? MED.CLASS_DEFAULT;
  const score = Math.round(100 * quality * size * wind.f * chop) / 10;
  return { score, hb: b.hb, parts: b.parts, size, wind, chop, tide: 1, tideLevel: 1, tideDirF: 1, tideState: null, tideN, calib, quality };
}

// h: one hour of merged data. tideN: normalised tide. tideState: 'rising' | 'falling' | 'slack' | null (tideStates()).
// Returns score + full breakdown. r.tide = level factor x direction factor.
export function rate(spot, h, tideN, tideState = null) {
  if (spot.profile === 'med') return medRate(spot, h, tideN);
  const b = breakHeight(spot, h);
  const calib = spot.calib || 1;            // owner's own correction from the session log (log.js); 1 = none
  b.hb *= calib;
  const size = sizeFactor(b.hb, spot.size);
  const wind = windFactor(spot, h.wind ?? 0, h.windD ?? 0);
  const tideLevel = tideFactor(spot.tide, tideN);
  const tideDirF = dirFactor(spot.tideDir, tideState);
  const tide = tideLevel * tideDirF;
  const quality = spot.quality ?? 1;          // spot class (spots.js): caps a perfect day at this spot
  const score = Math.round(100 * quality * size * wind.f * tide) / 10;
  return { score, hb: b.hb, parts: b.parts, size, wind, tide, tideLevel, tideDirF, tideState, tideN, calib, quality };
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

// Tide state per hour from the same (shifted) sea-level series: slope = (level an hour later - level an hour earlier) / 2,
// over the day's range (the same +-12 h window as normaliseTide). Ends of the series use the one neighbour available.
export function tideStates(levels) {
  return levels.map((v, i) => {
    if (v == null) return null;
    const a = levels[i - 1] ?? null, b = levels[i + 1] ?? null;
    let slope;
    if (a != null && b != null) slope = (b - a) / 2;
    else if (b != null) slope = b - v;
    else if (a != null) slope = v - a;
    else return null;
    const win = levels.slice(Math.max(0, i - 12), i + 13).filter(x => x != null);
    const range = Math.max(...win) - Math.min(...win);
    if (range < 0.05) return 'slack';
    const k = slope / range;
    return k > TIDE_SLOPE ? 'rising' : k < -TIDE_SLOPE ? 'falling' : 'slack';
  });
}

export const WINDOWS = [
  { id: 'dawn', label: 'Dawn', from: 6, to: 9 },
  { id: 'morning', label: 'Morning', from: 9, to: 12 },
  { id: 'midday', label: 'Midday', from: 12, to: 15 },
  { id: 'late', label: 'Late', from: 15, to: 18 },
];
