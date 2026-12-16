// One place that turns raw fetches into everything a screen needs. UI-agnostic: any visual direction reads `state`.
import { allSpots } from './spots.js';
import { fetchAll, readCache, model, spotKey, MAX_AGE_MS } from './data.js';
import { dbRecord, dbSpot, dbList, ratable } from './spotdb.js';
import { fetchEnsemble, readEnsemble, confidence, ENS_KEY } from './ensemble.js';
import { findSessions, daySentence, swellPulses, explain, tideWord, bestWindow } from './sessions.js';
import { readLogs, calibration } from './log.js';
import { BASES, driveMin, areaOf } from './travel.js';
import { WINDOWS, offshoreDir } from './score.js';
import { rate, disp, sortKey, tier } from './rating.js';
import { setUnits, fromPrefs } from './units.js';

const PREF_KEY = 'surfcast.prefs';
// look (Appearance) is read by sky.js lookOf: absent means Light
export const prefs = Object.assign({ units: 'm', base: 'kuta-lombok', maxDrive: 75 },
  (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })());
// display units (height, wind, temperature): an install from before has none stored and gets the defaults
Object.assign(prefs, fromPrefs(prefs)); setUnits(prefs);
export const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} };

export const state = { data: null, ens: null, entries: [], sessions: [], pulses: [], days: [], loading: false, error: null, extra: {} };
const listeners = new Set();
export const subscribe = fn => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach(fn => fn(state));

export const base = () => BASES.find(b => b.id === prefs.base) || BASES[0];

// The board's spot set follows the home base (v56): an Israeli base ranks the ratable Israeli database spots (rated like any other
// database spot, fetched as one batch under its own cache keys); any other base ranks the built-in spots. Never both at once.
// v2 (v57): the one rating system; a v1 batch held the retired Israel-only variant and is never read.
export const IL_KEY = 'surfcast.data.il.v2';
export const IL_ENS_KEY = 'surfcast.ensemble.il.v1';
export const isIsraelBase = b => (b || base()).island === 'Israel';
export const israelSpots = () => dbList().filter(r => String(r.id || '').startsWith('il_') && ratable(r)).map(dbSpot);
export const spotsFor = b => (isIsraelBase(b) ? israelSpots() : allSpots());
export const boardSpots = () => spotsFor(base());
const dataKey = () => (isIsraelBase() ? IL_KEY : undefined);   // undefined: fetchAll / readCache use their default key
const ensKey = () => (isIsraelBase() ? IL_ENS_KEY : ENS_KEY);
// Israel's UTC offset now (2 h, 3 h in summer time), for the clock before any Israeli forecast has arrived.
export function israelOffset(at = Date.now()) {
  try {
    const m = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jerusalem', timeZoneName: 'longOffset' }).formatToParts(at).find(p => p.type === 'timeZoneName')?.value.match(/GMT([+-])(\d\d):(\d\d)/);
    if (m) return (m[1] === '-' ? -1 : 1) * (+m[2] * 3600 + +m[3] * 60);
  } catch { /* no Intl time zone data: the winter offset */ }
  return 2 * 3600;
}

// Local "now" at the spots. The built-in spots share WITA (UTC+8); a searched database spot can be anywhere, so its screen
// passes its own offset (from its forecast, timezone=auto): spotNowIso(id).
export function localNowIso(off) {
  if (off == null) { const d = state.data && Object.values(state.data.bySpot)[0]; off = d ? d.utcOffset : isIsraelBase() ? israelOffset() : 8 * 3600; }
  return new Date(Date.now() + off * 1000).toISOString().slice(0, 16);
}

function build() {
  if (!state.data) return;
  const logs = readLogs();
  state.entries = boardSpots().filter(s => state.data.bySpot[s.id]).map(s => {
    const cal = calibration(logs, s.id);
    const spot = { ...s, calib: cal.factor, area: areaOf(s) };
    const m = model(spot, state.data.bySpot[s.id]);
    // per-hour confidence from model agreement, when the ensemble for this spot is present
    const e = state.ens?.bySpot?.[s.id];
    if (e) {
      const idx = new Map(e.time.map((t, i) => [t, i]));
      const nowMs = Date.parse(localNowIso() + ':00Z');
      for (const h of m.hours) {
        const i = idx.get(h.t);
        if (i != null) h.conf = confidence(e, i, Math.max(0, (Date.parse(h.t + ':00Z') - nowMs) / 3.6e6));
      }
    }
    return { spot, m, cal, drive: driveMin(base(), spot), off: state.data.bySpot[s.id].utcOffset };
  });
  const startIso = localNowIso();
  state.sessions = findSessions(state.entries, { startIso }).map(s => ({ ...s, ...explain(s), drive: state.entries.find(e => e.spot.id === s.spotId).drive }));
  state.pulses = swellPulses(state.entries, { startIso });
  state.days = [0, 1].map(i => daySentence(reachableEntries(), i, { startIso }));
}
export const reachableEntries = () => state.entries.filter(e => e.drive != null && e.drive <= prefs.maxDrive);
export const sessionsReachable = () => state.sessions.filter(s => s.drive != null && s.drive <= prefs.maxDrive);

// ---------- hourly refresh: no backend, so the app refetches itself when it is used ----------
// Data older than REFRESH_MS is refetched quietly when the app opens, comes back to the foreground, or (while open) on a timer.
// The stale / old banners stay for when that refetch fails or the phone is offline.
export const REFRESH_MS = MAX_AGE_MS;   // 60 min
export const isDue = (fetched, now = Date.now(), maxAge = REFRESH_MS) => fetched == null || !(now - fetched < maxAge);
// After any attempt, the next automatic one waits RETRY_MS, so a failing Open-Meteo (or a phone that says online
// with no connection) is not asked every minute. Retry and the browser's online event call load() directly and are not held.
export const RETRY_MS = 15 * 60 * 1000;
let inflight = null; const dbBusy = new Set(), tried = new Map();
export function load(force = false) { return inflight || (inflight = loadNow(force).finally(() => { inflight = null; })); }
const mayTry = (k, now) => !(now - (tried.get(k) ?? -Infinity) < RETRY_MS);
// seed spots (one batched set of requests) and any database spot opened this visit; never the database in bulk
export function refreshIfDue(now = Date.now()) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (isDue(state.data?.fetched, now) && !inflight && mayTry('seed', now)) load();
  for (const x of Object.values(state.extra)) if (x && isDue(x.fetched, now) && !dbBusy.has(x.rid) && mayTry(x.rid, now)) { dbBusy.add(x.rid); loadDbSpot(x.rid).finally(() => dbBusy.delete(x.rid)); }
}
// minutes since the forecast a screen shows was fetched (a database spot has its own), or null
export function minutesOf(spotId) {
  const x = spotId ? state.extra[spotId] : null, f = x ? x.fetched : state.data?.fetched;
  return f == null ? null : Math.max(0, Math.round((Date.now() - f) / 60000));
}

async function loadNow(force = false) {
  const spots = boardSpots(), ck = dataKey(), ek = ensKey();
  if (!state.data) { state.data = readCache(ck); state.ens = readEnsemble(ek); build(); emit(); }
  if (!spots.length) { state.loading = false; return; }   // Israeli base before the spot database has loaded: nothing to fetch yet
  const fresh = state.data && state.data.key === spotKey(spots) && Date.now() - state.data.fetched < MAX_AGE_MS;
  // a fresh forecast cache without the ensemble (first run after an ensemble failure) still refetches, or confidence never appears
  if ((fresh && state.ens && !force) || (!navigator.onLine && state.data)) return;
  state.loading = true; emit(); tried.set('seed', Date.now());   // any real attempt (startup, Retry, online) starts the gap
  try {
    const [d, e] = await Promise.all([fetchAll(spots, { cacheKey: ck }), fetchEnsemble(spots, { cacheKey: ek }).catch(() => null)]);
    if (spotKey(boardSpots()) !== spotKey(spots)) { state.loading = false; return; }   // the base changed to the other side meanwhile: drop this
    state.data = d; if (e) state.ens = e;
    state.error = null;
  } catch (err) {
    state.error = navigator.onLine ? 'fetch-failed' : 'offline'; state.errorDetail = String(err?.message || err);
  }
  state.loading = false; build(); emit();
}
// Choose the home base. Moving between the Israeli and the Indonesian board drops the other side's data and loads its own
// (from its cache when fresh); between two bases of the same side nothing is refetched.
export function setBase(id) {
  const was = isIsraelBase();
  prefs.base = id; savePrefs();
  if (isIsraelBase() === was) { rebuild(); return Promise.resolve(); }
  state.data = null; state.ens = null; state.entries = []; state.sessions = []; state.pulses = []; state.days = []; state.error = null;
  emit();
  return (inflight ? inflight.catch(() => {}) : Promise.resolve()).then(() => load());
}
export const rebuild = () => { build(); emit(); };
// 'fresh' | 'stale' (> 3 h) | 'old' (> 24 h) | 'none'
export function dataAge() {
  if (!state.data) return { kind: 'none', min: null };
  const min = Math.round((Date.now() - state.data.fetched) / 60000);
  return { kind: min > 1440 ? 'old' : min > 180 ? 'stale' : 'fresh', min };
}

// ======================================================================================================
// Selectors: plain data for any UI (no DOM, no HTML). Documented in docs/DATA_API.md. All of them read `state`
// (call load() first) and use the same local "now" as localNowIso(). Drive time is computed from the CURRENT
// base, so changing prefs.base / prefs.maxDrive needs no rebuild.
// ======================================================================================================
const r1 = n => (n == null ? null : Math.round(n * 10) / 10);
const fresh = e => driveMin(base(), e.spot);

// Forecast dates from today (spot-local) on; dayIndex 0 = today. If all data is older than today, all dates are used.
function dates(own) {   // own: one searched spot's entry (its own days and time zone)
  const all = [...new Set((own ? [own] : state.entries).flatMap(e => e.m.days.map(d => d.date)))].sort();
  const today = localNowIso(own?.off).slice(0, 10);
  const from = all.filter(d => d >= today);
  return from.length ? from : all;
}
// Dominant swell train at the break (what the UI should call "the swell").
const topPart = h => (h.r?.parts || []).reduce((a, p) => (!a || p.hb > a.hb ? p : a), null);
const confOf = h => (h.conf ? { label: h.conf.label, c: h.conf.c, why: h.conf.why } : null);
const winScore = (day, wi) => day?.windows[wi]?.score ?? null;

// One hour as plain data. Factors multiply: score ~= 10 x quality x size x wind x tide (rounded to 0.1);
// `calib` is already inside hb (and so inside size); it is shown, not multiplied again.
function hourView(h) {
  const r = h.r, top = r && topPart(h);
  return {
    t: h.t, hr: h.hr, light: h.light, score: r ? r.score : null, hb: r ? r1(r.hb) : null,
    swH: h.swH, swT: h.swT, swD: h.swD, sw2H: h.sw2H, sw2T: h.sw2T, sw2D: h.sw2D,
    wind: h.wind, gust: h.gust, windD: h.windD, windKind: r ? r.wind.kind : null, windRel: r ? r.wind.rel : null,
    sea: h.sea, tideN: r ? r.tideN : null, tideWord: r ? tideWord(r.tideN) : null, rising: h.rising,
    sst: h.sst ?? null, temp: h.temp ?? null, rain: h.rain ?? null, rainP: h.rainP ?? null, uv: h.uv ?? null,
    conf: confOf(h),
    factors: r ? { quality: r.quality, size: r.size, wind: r.wind.f, tide: r.tide, calib: r.calib } : null,
    dominantSwT: top ? top.T : h.swT, dominantSwD: top ? top.D : h.swD,
  };
}
// One score per stretch of hours, the same rule as a session: the best 2-3 contiguous daylight hours by mean (one usable hour
// alone: that hour). hr / size / hb come from the best hour inside it, so the cursor and the rating word match the session's.
function meanOf(hours) {
  const hs = hours.filter(h => h.light && h.r), b = bestWindow(hs) || (hs.length ? { score: Math.max(...hs.map(h => h.r.score)), hours: [hs.reduce((a, h) => (h.r.score > a.r.score ? h : a))] } : null);
  if (!b) return { score: null, hr: null, size: null, hb: null, from: null, to: null };
  const top = b.hours.reduce((a, h) => (h.r.score > a.r.score ? h : a));
  return { score: Math.round(b.score * 10) / 10, hr: top.hr, size: top.r.size, hb: r1(top.r.hb), from: b.hours[0].hr, to: b.hours[b.hours.length - 1].hr + 1 };
}
const bestOf = hs => hs.filter(h => h.light && h.r).reduce((a, h) => (!a || h.r.score > a.r.score ? h : a), null);

// Ranked rows for one slot. dayIndex: 0 = today. windowId: 'dawn' | 'morning' | 'midday' | 'late' (default 'dawn').
// area: an area name (see AREA in travel.js) or 'All'/undefined. Rows with no score sort last.
export function boardView({ dayIndex = 0, windowId = 'dawn', area } = {}) {
  const ds = dates(), date = ds[dayIndex];
  const wi = Math.max(0, WINDOWS.findIndex(w => w.id === windowId));
  const rows = state.entries
    .filter(e => !area || area === 'All' || e.spot.area === area)
    .map(e => {
      const day = e.m.days.find(d => d.date === date);
      const w = day?.windows[wi], h = w?.best || null, top = h && topPart(h);
      const ribbon = Array.from({ length: 7 }, (_, i) => {
        const dd = e.m.days.find(d => d.date === ds[i]);
        return WINDOWS.map((_, k) => ({ score: winScore(dd, k) }));
      });
      return {
        spotId: e.spot.id, name: e.spot.name, area: e.spot.area, region: e.spot.region, drive: fresh(e),
        score: h ? h.r.score : null, size: h ? h.r.size : null, hr: h ? h.hr : null, hb: h ? r1(h.r.hb) : null,
        display: h ? disp(h.r.score, h.r.size) : null, word: h ? rate(h.r.score, h.r.size).word : null,
        swT: h ? (top ? top.T : h.swT) : null, swD: h ? (top ? top.D : h.swD) : null,
        windKn: h ? h.wind : null, windKind: h ? h.r.wind.kind : null,
        tideWord: h ? tideWord(h.r.tideN) : null, rising: h ? h.rising : null,
        conf: h ? confOf(h) : null, ribbon,
      };
    });
  return rows.sort((a, b) => sortKey(b.score, b.size) - sortKey(a.score, a.size));   // by the displayed (capped) score
}

// Local extrema of the hourly sea level inside one day; fractional hour from a parabola through 3 points.
function tideExtrema(all, dayHours) {
  const highs = [], lows = [];
  for (const h of dayHours) {
    const i = all.indexOf(h), a = all[i - 1]?.sea, b = h.sea, c = all[i + 1]?.sea;
    if (a == null || b == null || c == null) continue;
    const hi = b > a && b >= c, lo = b < a && b <= c;
    if (!hi && !lo) continue;
    const den = a - 2 * b + c, off = den ? 0.5 * (a - c) / den : 0;          // vertex offset in hours, |off| <= 0.5
    const item = { hr: Math.round((h.hr + off) * 100) / 100, sea: Math.round((b - 0.25 * (a - c) * off) * 1000) / 1000 };
    (hi ? highs : lows).push(item);
  }
  return { highs, lows };
}

// Everything for one spot screen. dayIndex defaults to the day of the `next` window.
// opts.span: how many forecast days `days` covers (default 7; the V10 UI asks for 16).
export function spotView(spotId, dayIndex, { span = 7 } = {}) {
  const e = entryOf(spotId);
  if (!e) return null;
  const { spot, m, cal } = e, own = state.extra[spotId] === e ? e : null, ds = dates(own), now = localNowIso(e.off);
  const nowHour = now.slice(0, 13) + ':00', nowIso = now.slice(0, 16);
  const future = m.hours.filter(h => h.light && h.r && h.t >= nowHour);
  const pick = future.find(h => h.r.score >= 6) || bestOf(future);
  const next = pick && { day: pick.day, t: pick.t, hr: pick.hr, score: pick.r.score, good: pick.r.score >= 6, hb: r1(pick.r.hb),
    swT: topPart(pick)?.T ?? pick.swT, swD: topPart(pick)?.D ?? pick.swD, windKn: pick.wind, windKind: pick.r.wind.kind,
    tideWord: tideWord(pick.r.tideN), rising: pick.rising, conf: confOf(pick) };
  let date = dayIndex == null ? (pick ? pick.day : ds[0]) : ds[dayIndex];
  const day = m.days.find(d => d.date === date);
  const facts = {
    id: spot.id, name: spot.name, area: spot.area, region: spot.region, type: spot.type, dir: spot.dir, level: spot.level,
    lat: spot.lat, lon: spot.lon, facing: spot.facing, offshore: offshoreDir(spot), guideWind: spot.offshore,
    swell: spot.swell, tide: spot.tide, tideNote: spot.tideNote ?? null, quality: spot.quality ?? 1, size: spot.size,
    conf: spot.conf || {}, sources: spot.sources || [], notes: spot.notes || '', user: !!spot.user, drive: fresh(e),
    db: !!spot.db, approx: !!spot.approx, sheltered: !!spot.sheltered, harbour: !!spot.harbour, ratable: spot.ratable !== false, facingConf: spot.facingConf || null, pin: spot.pin || 'exact',
  };
  return {
    spot: facts, cal, next,
    days: ds.slice(0, span).map(dt => {
      const d = m.days.find(x => x.date === dt);
      const ws = d ? d.windows.map(w => { const b = meanOf(d.hours.filter(h => h.hr >= w.from && h.hr < w.to)); return { id: w.id, label: w.label, from: w.from, to: w.to, score: b.score, hr: b.hr, size: b.size, hb: b.hb }; }) : [];
      // the day's headline: its best 2-3 h session (today: from now on), the number the board hero, strip and spot hero show
      const b = d ? meanOf(d.hours.filter(h => h.t >= nowIso)) : {};
      return { date: dt, best: b.score ?? null, bestSize: b.size ?? null, bestHr: b.hr ?? null, bestHb: b.hb ?? null, bestFrom: b.from ?? null, bestTo: b.to ?? null, windows: ws };
    }),
    date: day ? day.date : null,
    hours: day ? day.hours.map(hourView) : [],
    sun: day?.sun || null,
    tide: day ? (() => {
      const seas = day.hours.map(h => h.sea).filter(v => v != null);
      return { min: seas.length ? Math.min(...seas) : null, max: seas.length ? Math.max(...seas) : null, ...tideExtrema(m.hours, day.hours) };
    })() : null,
  };
}

// A session as plain data (the raw one carries its hour objects).
function plainSession(s, drive, e) {
  const w = s.why, best = s.hours.reduce((a, h) => (h.r.score > a.r.score ? h : a));
  return {
    spotId: s.spotId, name: s.name, region: s.region, area: e ? e.spot.area : s.region, day: s.day, from: s.from, to: s.to, score: s.score,
    hb: r1(w.hb), swT: w.swT, swD: w.swD, windKn: w.windKn, windKind: w.windKind, tideWord: w.tideWord,
    win: s.win, risk: s.risk, drive, conf: confOf(best), peakHr: best.hr,   // peakHr: the spot screen opens on the best hour of the session
  };
}
const sessionsFresh = (days = 7) => {
  const startIso = localNowIso();
  return findSessions(state.entries, { startIso, days }).map(s => {
    const e = state.entries.find(x => x.spot.id === s.spotId);
    return plainSession({ ...s, ...explain(s) }, fresh(e), e);
  });
};
// days: how many forecast days to search (default 7; the V16 board and spot screen ask for 16 to show any selected day's best)
export function bestSessions({ reachableOnly = true, limit = 10, days = 7 } = {}) {
  const all = sessionsFresh(days);
  return (reachableOnly ? all.filter(s => s.drive != null && s.drive <= prefs.maxDrive) : all).slice(0, limit);
}
// Day lists (V16 H): one row per forecast day, read left to right, the same headline as everywhere else.
// spotDays: a spot's day (best 2-3 h mean; today from now on) with its window, height and the wind at its peak hour. An unrated
// spot (facing unknown) gets the day's top open-ocean swell and the wind then, no score, no break height.
export function spotDays(spotId) {
  const v0 = spotView(spotId, 0, { span: 16 }); if (!v0) return [];
  const rated = !!v0.spot.ratable, nowIso = spotNowIso(spotId);
  return v0.days.filter(d => d.windows.length).map((d, i) => {
    const hours = (i ? spotView(spotId, i, { span: 16 })?.hours : v0.hours) || [];
    const base = { i, date: d.date, trend: tier(i) === 'trend', rated };
    if (!rated) {
      const sw = hours.filter(h => h.light && h.swH != null && (i || h.t >= nowIso)).reduce((a, h) => (!a || h.swH > a.swH ? h : a), null);
      return { ...base, score: null, swH: sw ? sw.swH : null, wind: sw ? sw.wind : null, windD: sw ? sw.windD : null };
    }
    const ph = d.best == null ? null : hours.find(h => h.hr === d.bestHr);
    return { ...base, score: d.best, size: d.bestSize, from: d.bestFrom, to: d.bestTo, hb: d.bestHb, hr: d.bestHr,
      wind: ph ? ph.wind : null, windD: ph ? ph.windD : null, off: v0.spot.offshore };
  });
}
// reachDays: per day, the best session within prefs.maxDrive of the home base: the board hero's pick for that day (the
// long-range list and the board strip use the same one). s = null when nothing in reach has a daylight window.
export function reachDays(n = 16) {
  const all = bestSessions({ limit: 100000, days: 16 });
  return dayDates().slice(0, n).map((date, i) => {
    const s = all.find(x => x.day === date) || null;
    const ph = s ? spotView(s.spotId, i, { span: 16 })?.hours.find(x => x.hr === s.peakHr) : null;
    return { i, date, trend: tier(i) === 'trend', s, size: ph?.factors?.size, ph };
  });
}
export function todayTomorrow() {
  const reach = state.entries.filter(e => { const d = fresh(e); return d != null && d <= prefs.maxDrive; });
  const startIso = localNowIso();
  const [today, tomorrow] = [0, 1].map(i => {
    const r = daySentence(reach, i, { startIso });
    const e = r.session && state.entries.find(x => x.spot.id === r.session.spotId);
    return { text: r.text, win: r.win, risk: r.risk, session: r.session ? plainSession({ ...r.session, ...explain(r.session) }, fresh(e), e) : null };
  });
  return { today, tomorrow };
}
export const pulsesView = () => swellPulses(state.entries, { startIso: localNowIso() });
// Forecast dates from today on (0 = today), up to 16.
export const dayDates = () => dates().slice(0, 16);
// First hour of GFS-only marine data (earliest over spots), or null.
export const seamIso = () => Object.values(state.data?.bySpot || {}).map(d => d.seam).filter(Boolean).sort()[0] || null;
// 16-day swell pulses for the long-range screen. Over 16 days the 7-day defaults (rise 1.2x, peak >= 0.5 m) find a "pulse"
// in almost any flat series, so: rise >= 1.5x, peak >= 0.9 m, and no pulse counted within 12 h of the model seam, where the
// period definition jumps (best-match -> GFS-Wave) and fakes an energy rise.
export function longPulses() {
  const seam = seamIso(), sm = seam && Date.parse(seam + ':00Z');
  return swellPulses(state.entries, { startIso: localNowIso(), days: 16, rise: 1.5, minPeakH: 0.9 }).map(r => ({
    ...r, pulses: r.pulses.filter(p => !sm || Math.abs(Date.parse(p.arrival + ':00Z') - sm) > 12 * 3600e3),
  }));
}

// 'fresh' (<= 3 h) | 'stale' (> 3 h) | 'old' (> 24 h) | 'none'. error: 'offline' when the browser says so, else the last fetch error.
export function dataStatus() {
  const a = dataAge();
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return { kind: a.kind, minutes: a.min, loading: state.loading, error: offline ? 'offline' : state.error };
}

// ---------- searched database spots (not one of the built-in spots): one spot, fetched on demand, cached on its own ----------
const entryOf = id => state.entries.find(x => x.spot.id === id) || state.extra[id] || null;
// "now" at one spot, in its own time zone (a searched spot may be anywhere in the world)
export const spotNowIso = id => localNowIso(entryOf(id)?.off);
export const hasEntry = id => !!entryOf(id);
const dbKey = id => `surfcast.dbspot.v1.${id}`;
function makeExtra(spot, data, rid) {
  const s = { ...spot, area: spot.region, calib: 1 };
  return { spot: s, m: model(s, data.bySpot[spot.id]), cal: { factor: 1, n: 0 }, drive: driveMin(base(), s), fetched: data.fetched, rid,
    off: data.bySpot[spot.id].utcOffset };
}
// rid = the DB record id. -> the entry, or null (unknown id / no data and offline). Emits when done.
export async function loadDbSpot(rid, { force = false } = {}) {
  const rec = dbRecord(rid);
  if (!rec || rec.seed) return null;
  const spot = dbSpot(rec), key = dbKey(spot.id);
  let data = readCache(key);
  const fresh = data && data.bySpot?.[spot.id] && Date.now() - data.fetched < MAX_AGE_MS;
  if (data?.bySpot?.[spot.id]) { state.extra[spot.id] = makeExtra(spot, data, rid); emit(); }
  if ((fresh && !force) || (typeof navigator !== 'undefined' && !navigator.onLine && data)) return state.extra[spot.id] || null;
  tried.set(rid, Date.now());
  try { data = await fetchAll([spot], { cacheKey: key }); state.extra[spot.id] = makeExtra(spot, data, rid); }
  catch { if (!state.extra[spot.id]) state.extra[spot.id] = null; }
  emit();
  return state.extra[spot.id] || null;
}
