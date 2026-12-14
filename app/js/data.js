// Open-Meteo fetch for all spots, 16 days, in three requests, merged per spot per hour, cached in localStorage:
//   marine best-match (Meteo-France wave, about 10 days of values), marine NCEP GFS-Wave 0.25 (16 days; fills the hours the
//   best-match leaves empty, never the sea level), and the forecast API for wind (16 days). Days from the seam on are "trend"
//   (see rating.js tier()). ecmwf_wam025 returned nothing past day 10 when checked, so GFS-Wave is the long-range source.
import { rate, normaliseTide, WINDOWS } from './score.js';

const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const WEATHER = 'https://api.open-meteo.com/v1/forecast';
const MARINE_VARS = ['wave_height', 'swell_wave_height', 'swell_wave_period', 'swell_wave_direction',
  'secondary_swell_wave_height', 'secondary_swell_wave_period', 'secondary_swell_wave_direction',
  'wind_wave_height', 'sea_level_height_msl'];
const WEATHER_VARS = ['wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'weather_code', 'temperature_2m'];
const CACHE_KEY = 'surfcast.data.v2';   // v2: 16 days (v1 held 8; a v1 cache is ignored, not trusted as fresh)
export const DAYS = 16;
export const GFS = 'ncep_gfswave025';
export const MAX_AGE_MS = 60 * 60 * 1000;

// Open-Meteo sea_level_height_msl runs EARLY versus harmonic tide predictions (tide-forecast.com / surf-forecast.com,
// 14-18 Dec 2026, see docs/TIDE.md): Bali (Benoa vs Denpasar) -32.7 min, sd 2.5, n=19; Lombok (Gerupuk cell vs
// Aan station next to Kuta) -27.9 min, sd 3.6, n=19. The series is delayed by this many minutes in model().
export const TIDE_SHIFT_MIN = { Bali: 33, Lombok: 28 };

// Delay an hourly series by `min` minutes (linear interpolation between hours); the first hour(s) become null.
export function shiftSeries(vals, min) {
  if (!min) return vals;
  const k = min / 60;
  return vals.map((_, i) => {
    const x = i - k, a = Math.floor(x), f = x - a;
    const v0 = vals[a], v1 = vals[a + 1];
    if (v0 == null) return null;
    return f === 0 || v1 == null ? v0 : v0 + (v1 - v0) * f;
  });
}

const coords = spots => ({
  latitude: spots.map(s => s.lat.toFixed(4)).join(','),
  longitude: spots.map(s => s.lon.toFixed(4)).join(','),
});
const qs = o => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&').replace(/%2C/g, ',');

// One retry after 1.5 s on a network error (flaky mobile data; Open-Meteo answers its rate limit without CORS headers).
async function getJSON(url, tries = 2) {
  let r;
  try { r = await fetch(url); } catch (e) { if (tries > 1) { await new Promise(ok => setTimeout(ok, 1500)); return getJSON(url, tries - 1); } throw e; }
  if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => '')}`.slice(0, 200));
  return r.json();
}

export function readCache(key = CACHE_KEY) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

// opts.cacheKey: where to cache (default the main key; one searched DB spot uses its own key so it never evicts the board's data).
export async function fetchAll(spots, { cacheKey = CACHE_KEY } = {}) {
  const c = coords(spots);
  const [marine, gfs, weather] = await Promise.all([
    getJSON(`${MARINE}?${qs({ ...c, hourly: MARINE_VARS.join(','), forecast_days: DAYS, timezone: 'auto', cell_selection: 'sea' })}`),
    getJSON(`${MARINE}?${qs({ ...c, hourly: MARINE_VARS.filter(v => v !== 'sea_level_height_msl').join(','), forecast_days: DAYS, timezone: 'auto', cell_selection: 'sea', models: GFS })}`)
      .catch(() => null),                                     // no GFS: the app still works on the best-match days
    getJSON(`${WEATHER}?${qs({ ...c, hourly: WEATHER_VARS.join(','), daily: 'sunrise,sunset', forecast_days: DAYS, timezone: 'auto', wind_speed_unit: 'kn' })}`),
  ]);
  const arr = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
  const M = arr(marine), G = arr(gfs), W = arr(weather);
  const bySpot = {};
  spots.forEach((s, i) => { const { m, seam } = mergeMarine(M[i], G[i]); bySpot[s.id] = { ...pack(m, W[i]), seam }; });
  const data = { fetched: Date.now(), key: spotKey(spots), bySpot };
  try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* quota: run without cache */ }
  return data;
}

export const spotKey = spots => spots.map(s => `${s.id}@${s.lat.toFixed(3)},${s.lon.toFixed(3)}`).join('|');

// Best-match marine + GFS-Wave for one spot. Every marine variable except sea level takes the best-match value where it
// exists and the GFS value where it is null (GFS keys may come plain or suffixed with the model name). `seam` = the first
// hour after day 1 where best-match swell is missing (the start of GFS-only data), or null when there is no gap.
export function mergeMarine(best, gfs) {
  if (!best) return { m: best, seam: null };
  const t = best.hourly.time, gh = gfs?.hourly, gi = gh ? new Map(gh.time.map((x, i) => [x, i])) : null;
  const gv = (k, ti) => { if (!gh) return null; const j = gi.get(t[ti]); if (j == null) return null; const a = gh[k] ?? gh[`${k}_${GFS}`]; return a?.[j] ?? null; };
  const hourly = { time: t };
  for (const k of MARINE_VARS) {
    const b = best.hourly[k] || [];
    hourly[k] = t.map((_, i) => b[i] ?? (k === 'sea_level_height_msl' ? null : gv(k, i)));
  }
  const sw = best.hourly.swell_wave_height || [];
  const j = t.findIndex((_, i) => i > 24 && sw[i] == null && hourly.swell_wave_height[i] != null);
  return { m: { ...best, hourly }, seam: j > 0 ? t[j] : null };
}

// Keep only what the UI needs, as compact arrays.
export function pack(m, w) {
  const mh = m.hourly, wh = w.hourly;
  return {
    tz: w.timezone, utcOffset: w.utc_offset_seconds,
    marineCell: [m.latitude, m.longitude], weatherCell: [w.latitude, w.longitude],
    time: mh.time,
    waveH: mh.wave_height, swH: mh.swell_wave_height, swT: mh.swell_wave_period, swD: mh.swell_wave_direction,
    sw2H: mh.secondary_swell_wave_height, sw2T: mh.secondary_swell_wave_period, sw2D: mh.secondary_swell_wave_direction,
    wwH: mh.wind_wave_height, sea: mh.sea_level_height_msl,
    wind: alignTo(mh.time, wh.time, wh.wind_speed_10m), windD: alignTo(mh.time, wh.time, wh.wind_direction_10m),
    gust: alignTo(mh.time, wh.time, wh.wind_gusts_10m), wx: alignTo(mh.time, wh.time, wh.weather_code),
    temp: alignTo(mh.time, wh.time, wh.temperature_2m),
    sunrise: w.daily.sunrise, sunset: w.daily.sunset,
  };
}
function alignTo(target, src, vals) {
  const idx = new Map(src.map((t, i) => [t, i]));
  return target.map(t => (idx.has(t) ? vals[idx.get(t)] : null));
}

// Build the per-hour model for one spot: rows with score + breakdown, grouped by local day.
export function model(spot, d) {
  const sea = shiftSeries(d.sea, TIDE_SHIFT_MIN[spot.region] || 0);
  const tideN = normaliseTide(sea);
  const sun = {};
  d.sunrise.forEach((sr, i) => { sun[sr.slice(0, 10)] = { rise: hourOf(sr), set: hourOf(d.sunset[i]) }; });
  const hours = d.time.map((t, i) => {
    const h = {
      t, day: t.slice(0, 10), hr: +t.slice(11, 13),
      waveH: d.waveH[i], swH: d.swH[i], swT: d.swT[i], swD: d.swD[i],
      sw2H: d.sw2H[i], sw2T: d.sw2T[i], sw2D: d.sw2D[i], wwH: d.wwH[i], sea: sea[i],
      wind: d.wind[i], windD: d.windD[i], gust: d.gust[i], wx: d.wx[i], temp: d.temp[i],
    };
    const s = sun[h.day];
    h.light = s ? h.hr + 0.5 >= s.rise && h.hr + 0.5 <= s.set : h.hr >= 6 && h.hr <= 18;
    h.r = h.swH == null ? null : rate(spot, h, tideN[i]);
    h.rising = sea[i + 1] != null && sea[i] != null ? sea[i + 1] > sea[i] : null;
    return h;
  });
  const days = [];
  for (const h of hours) {
    let day = days[days.length - 1];
    if (!day || day.date !== h.day) days.push(day = { date: h.day, hours: [], sun: sun[h.day] });
    day.hours.push(h);
  }
  for (const day of days) {
    day.windows = WINDOWS.map(w => {
      const hs = day.hours.filter(h => h.hr >= w.from && h.hr < w.to && h.r && h.light);
      const best = hs.reduce((a, h) => (!a || h.r.score > a.r.score ? h : a), null);
      return { ...w, best, score: best ? best.r.score : null };
    });
  }
  return { hours, days };
}
const hourOf = iso => +iso.slice(11, 13) + +iso.slice(14, 16) / 60;
