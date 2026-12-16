// Model agreement as confidence. Fetches 2 wave models + 3 weather models from Open-Meteo (free, no key) for all
// spots in two requests, and turns their disagreement into a per-hour confidence 0..1. Pure functions + one fetch.
// Tested in tests/ensemble.test.mjs (node --test tests/ensemble.test.mjs).
import { angDist } from './score.js';
import * as U from './units.js';

const MARINE = 'https://marine-api.open-meteo.com/v1/marine';
const WEATHER = 'https://api.open-meteo.com/v1/forecast';
const CACHE_KEY = 'surfcast.ensemble.v1';
export const ENS_KEY = CACHE_KEY;   // the Israeli board keeps its own (store.js IL_ENS_KEY): the cache is keyed by spot id

// Verified 2026-12-13 at Bali (-8.815, 115.0865) and Lombok (-8.9153, 116.3655).
export const ENSEMBLE = {
  marine: [
    'meteofrance_wave', // Meteo-France MFWAM, ~0.08 deg (also what marine best_match returns here); 8 days, swell partition present
    'ncep_gfswave025',  // NOAA GFS-Wave, 0.25 deg; 8 days, swell partition present
    // ecmwf_wam025 answers but has NO swell_* partition (only total wave_height/period), so it can't be compared.
  ],
  weather: [
    'ecmwf_ifs025',     // ECMWF IFS, 0.25 deg; 8 days
    'gfs_seamless',     // NOAA GFS (+HRRR/blend), ~0.25 deg; 8 days
    'icon_seamless',    // DWD ICON global/EU blend; only ~6.4 days here, nulls after (handled as missing)
  ],
};

const MARINE_VARS = ['swell_wave_height', 'swell_wave_period', 'swell_wave_direction'];
const WEATHER_VARS = ['wind_speed_10m', 'wind_direction_10m'];

const coords = spots => ({
  latitude: spots.map(s => s.lat.toFixed(4)).join(','),
  longitude: spots.map(s => s.lon.toFixed(4)).join(','),
});
const qs = o => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&').replace(/%2C/g, ',');

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => '')}`.slice(0, 200));
  return r.json();
}

// With several models Open-Meteo suffixes every variable (swell_wave_height_<model>); with one model it does not.
const pick = (h, v, m, models) => h[`${v}_${m}`] ?? (models.length === 1 ? h[v] : undefined);
const alignTo = (target, src, vals) => {
  if (!vals) return target.map(() => null);
  const idx = new Map(src.map((t, i) => [t, i]));
  return target.map(t => (idx.has(t) ? vals[idx.get(t)] ?? null : null));
};

export async function fetchEnsemble(spots, { cacheKey = CACHE_KEY } = {}) {
  const c = coords(spots);
  const [marine, weather] = await Promise.all([
    getJSON(`${MARINE}?${qs({ ...c, hourly: MARINE_VARS.join(','), models: ENSEMBLE.marine.join(','), forecast_days: 8, timezone: 'auto', cell_selection: 'sea' })}`),
    getJSON(`${WEATHER}?${qs({ ...c, hourly: WEATHER_VARS.join(','), models: ENSEMBLE.weather.join(','), forecast_days: 8, timezone: 'auto', wind_speed_unit: 'kn' })}`),
  ]);
  const M = Array.isArray(marine) ? marine : [marine];
  const W = Array.isArray(weather) ? weather : [weather];
  const bySpot = {};
  spots.forEach((s, i) => {
    const mh = M[i].hourly, wh = W[i].hourly, time = mh.time;
    const out = { time, marine: {}, weather: {} };
    for (const m of ENSEMBLE.marine) {
      out.marine[m] = {
        swH: pick(mh, 'swell_wave_height', m, ENSEMBLE.marine) ?? time.map(() => null),
        swT: pick(mh, 'swell_wave_period', m, ENSEMBLE.marine) ?? time.map(() => null),
        swD: pick(mh, 'swell_wave_direction', m, ENSEMBLE.marine) ?? time.map(() => null),
      };
    }
    for (const m of ENSEMBLE.weather) {
      out.weather[m] = {
        wind: alignTo(time, wh.time, pick(wh, 'wind_speed_10m', m, ENSEMBLE.weather)),
        windD: alignTo(time, wh.time, pick(wh, 'wind_direction_10m', m, ENSEMBLE.weather)),
      };
    }
    bySpot[s.id] = out;
  });
  const data = { fetched: Date.now(), bySpot };
  cacheEnsemble(data, cacheKey);
  return data;
}

export function cacheEnsemble(data, key = CACHE_KEY) {
  try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* quota or no storage: run without cache */ }
}
export function readEnsemble(key = CACHE_KEY) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

const clamp01 = x => Math.max(0, Math.min(1, x));
const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const vals = (models, key, i) => Object.values(models).map(m => num(m[key]?.[i])).filter(x => x !== null);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const range = a => Math.max(...a) - Math.min(...a);
// Circular spread: the largest angle between any two models (handles 350 vs 10 = 20, not 340).
function dirSpread(a) {
  let m = 0;
  for (let x = 0; x < a.length; x++) for (let y = x + 1; y < a.length; y++) m = Math.max(m, angDist(a[x], a[y]));
  return m;
}

// Lead-time decay: 1.0 up to 48 h, linear down to 0.6 at 168 h, then flat 0.6.
export const leadDecay = h => (h <= 48 ? 1 : h >= 168 ? 0.6 : 1 - 0.4 * (h - 48) / 120);

// Rule (one sentence): confidence = lead-time decay x (0.6 x wave agreement + 0.4 x wind agreement), where each
// agreement is 1 minus the model spread over a tolerance (swell height 50% of mean, period 4 s, direction 45 deg,
// wind speed 10 kn, wind direction 60 deg), the parts averaged, and a group needs >= 2 models with data (else it is left out;
// if neither group has 2 models the hour is 'low').
export function confidence(ens, i, leadHours) {
  const lead = Math.max(0, leadHours ?? 0);
  const decay = leadDecay(lead);
  const day = Math.floor(lead / 24) + 1;
  const H = vals(ens.marine, 'swH', i), T = vals(ens.marine, 'swT', i), D = vals(ens.marine, 'swD', i);
  const S = vals(ens.weather, 'wind', i), SD = vals(ens.weather, 'windD', i);
  const nWave = Math.min(H.length, T.length, D.length), nWind = Math.min(S.length, SD.length);
  const out = { c: 0, label: 'low', why: '', spreadH: null, spreadT: null, spreadDir: null, spreadWind: null, spreadWindDir: null, n: nWave + nWind };

  let wave = null, wind = null;
  const bits = [];
  if (nWave >= 2) {
    const mh = mean(H);
    out.spreadH = mh > 0.05 ? range(H) / mh : 0;       // relative
    out.spreadT = range(T);
    out.spreadDir = dirSpread(D);
    wave = mean([1 - clamp01(out.spreadH / 0.5), 1 - clamp01(out.spreadT / 4), 1 - clamp01(out.spreadDir / 45)]);
    bits.push(`${nWave} wave models within ${U.hu(range(H))}`);
    if (out.spreadDir >= 20) bits.push(`swell direction differs ${Math.round(out.spreadDir)}°`);
  }
  if (nWind >= 2) {
    out.spreadWind = range(S);
    const parts = [1 - clamp01(out.spreadWind / 10)];
    if (mean(S) >= 5) { out.spreadWindDir = dirSpread(SD); parts.push(1 - clamp01(out.spreadWindDir / 60)); }
    wind = mean(parts);
    bits.push(`wind models differ ${U.speedTxt(out.spreadWind)}`);
  }
  if (wave === null && wind === null) {
    out.why = `fewer than 2 models have data for this hour; day ${day}`;
    return out;
  }
  const agree = wave !== null && wind !== null ? 0.6 * wave + 0.4 * wind : (wave ?? wind);
  out.c = clamp01(agree * decay);
  out.label = out.c >= 0.7 ? 'high' : out.c >= 0.45 ? 'medium' : 'low';
  if (wave === null) bits.unshift('only one wave model');
  if (wind === null) bits.push('only one wind model');
  out.why = `${bits.join(', ')}; day ${day}`;
  return out;
}
