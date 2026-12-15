// Display units. Pure, no DOM, no store import: the model, the score and every stored number stay metric (metres, knots, Celsius);
// this module only turns them into what the screen shows. Preferences: height m | ft, wind kn | km/h | mph, temperature C | F
// (store.js keeps them in prefs.height / prefs.wind / prefs.temp and applies them here). Rain stays in mm.
// Default units (m, kn, C) produce exactly the strings the app showed before this module existed.
export const HEIGHTS = ['m', 'ft'], WINDS = ['kn', 'km/h', 'mph'], TEMPS = ['C', 'F'];
export const DEFAULTS = { height: 'm', wind: 'kn', temp: 'C' };
export const FT = 3.28084, KMH = 1.852, MPH = 1.15078;

let cur = { ...DEFAULTS };
const pick = (list, v, d) => (list.includes(v) ? v : d);
// a prefs object (possibly old, partial or hand-edited) -> a complete valid { height, wind, temp }
export const fromPrefs = p => ({ height: pick(HEIGHTS, p?.height, DEFAULTS.height), wind: pick(WINDS, p?.wind, DEFAULTS.wind), temp: pick(TEMPS, p?.temp, DEFAULTS.temp) });
export const setUnits = p => { cur = fromPrefs({ ...cur, ...p }); return { ...cur }; };
export const getUnits = () => ({ ...cur });
export const signature = () => `${cur.height}|${cur.wind}|${cur.temp}`;   // changes when any unit does: memoised scales key on it

export const hUnit = () => cur.height;
export const wUnit = () => cur.wind;

// ---------- height (input: metres) ----------
// feet: 0.5 ft steps below 10 ft, whole feet from 10 ft; "3" not "3.0"
const ftNum = f => { const a = Math.abs(f), r = a < 10 ? Math.round(a * 2) / 2 : Math.round(a); return (f < 0 && r ? -r : r); };
// one value without its unit: "1.4" in metres, "4.5" in feet
export const hv = m => (m == null ? '-' : cur.height === 'ft' ? String(ftNum(m * FT)) : (+m).toFixed(1));
export const hu = m => (m == null ? '-' : `${hv(m)} ${cur.height}`);
// a signed tide offset: "+0.3" / "-0.3" / "0.0" in metres, "+1" / "-1.5" / "0" in feet
export const hSigned = m => {
  if (m == null) return '-';
  const r = cur.height === 'ft' ? ftNum(m * FT) : Math.round(m * 10) / 10 || 0;
  return `${r > 0 ? '+' : ''}${cur.height === 'ft' ? String(r) : r.toFixed(1)}`;
};
// "1.0-1.4" (m) or "3-5" (ft; a pair that rounds to one value shows it once); trend days get "~". lo, hi in metres.
export const hRange = (lo, hi, trend = false, sep = '-') => {
  const t = trend ? '~' : '';
  if (cur.height !== 'ft') return `${t}${lo.toFixed(1)}${sep}${hi.toFixed(1)}`;
  const a = ftNum(lo * FT), b = ftNum(hi * FT);
  return `${t}${a === b ? a : `${a}${sep}${b}`}`;
};

// a spot's working size as stored (plain numbers in metres): "0.8-2.5" in metres, "3-8" in feet
export const sizeRange = (lo, hi) => (cur.height === 'ft' ? hRange(lo, hi) : `${lo}-${hi}`);

// ---------- wind (input: knots), temperature (input: Celsius) ----------
export const speed = kn => (kn == null ? '-' : Math.round(kn * (cur.wind === 'km/h' ? KMH : cur.wind === 'mph' ? MPH : 1)));
export const speedTxt = kn => (kn == null ? '-' : `${speed(kn)} ${cur.wind}`);
export const temp = c => (c == null ? null : Math.round(cur.temp === 'F' ? c * 9 / 5 + 32 : c));

// ---------- chart scales ----------
// Axes are drawn in base units (metres, knots, metres of tide) but their stops are round numbers of the DISPLAYED unit:
// niceMax() picks the tightest round maximum in the shown unit and returns it as a base value; ticks() returns the base positions
// of the round tick values; tickValue() turns a base position back into the number to print.
const K = { h: () => (cur.height === 'ft' ? FT : 1), w: () => (cur.wind === 'km/h' ? KMH : cur.wind === 'mph' ? MPH : 1), t: () => (cur.height === 'ft' ? FT : 1) };
const STEPS = {
  h: { m: [.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 15, 20], ft: [2, 4, 6, 8, 10, 15, 20, 30, 40, 60] },
  w: { kn: [5, 10, 15, 20, 30, 40, 50, 60, 80], 'km/h': [10, 20, 30, 40, 60, 80, 100, 120, 150], mph: [5, 10, 15, 20, 30, 40, 50, 60, 80, 100] },
  t: { m: [.5, 1, 1.5, 2, 3, 4], ft: [1, 2, 3, 4, 6, 8, 10, 12] },
};
const key = kind => (kind === 'w' ? cur.wind : cur.height);
export const factor = kind => K[kind]();
export const niceMax = (kind, base) => { const s = STEPS[kind][key(kind)], k = K[kind](), d = s.find(x => x >= base * k - 1e-9) ?? s[s.length - 1]; return d / k; };
const TICK_STEPS = [.25, .5, 1, 2, 2.5, 5, 10, 20, 25, 40, 50], TICK_STEPS_X = [1, 2, 4, 5, 10, 20, 25, 40, 50];
export function ticks(kind, base) {
  const k = K[kind](), max = +(base * k).toFixed(6);
  const list = k === 1 ? TICK_STEPS : TICK_STEPS_X;
  const st = list.find(x => max / x <= 3 + 1e-9 && Math.abs(max / x - Math.round(max / x)) < 1e-9) ?? max;
  const out = []; for (let v = 0; v <= max + 1e-9; v += st) out.push(+(v / k).toFixed(12)); return out;
}
export const tickValue = (kind, base) => +(base * K[kind]()).toFixed(6);
