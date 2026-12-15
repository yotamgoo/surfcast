// Sessions: turn per-hour scores into "go here, then" answers. Pure functions, no DOM, rules only.
// Input everywhere: entries = [{ spot, m }] with m = model(spot, data) from data.js. Tested in tests/sessions.test.mjs.

import { RANGE_SEP } from './rating.js';
import * as U from './units.js';
const pad = n => String(n).padStart(2, '0');
const HH = n => pad(n);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const isoDay = iso => iso.slice(0, 10);

// Tide level 0..1 -> word (same 5 buckets the spots use for their preference).
export const tideWord = n => (n == null ? 'unknown' : n < 0.2 ? 'low' : n < 0.4 ? 'low-mid' : n < 0.6 ? 'mid' : n < 0.8 ? 'mid-high' : 'high');

// An hour counts only if it has a score and is in daylight.
const usable = h => h.r && h.light;

// Factors of one hour (the "why" of a session).
function whyOf(spot, h) {
  const r = h.r;
  const top = [...r.parts].sort((a, b) => b.hb - a.hb)[0];            // swell train that dominates at the break
  return {
    size: r.size, wind: r.wind.f, tide: r.tide, chop: r.chop ?? null, hb: r.hb,
    swT: top ? top.T : h.swT, swD: top ? top.D : h.swD,
    windKn: h.wind, windKind: r.wind.kind, tideWord: tideWord(r.tideN),
    // extras explain() needs, so it can run from the session alone:
    gust: h.gust, rising: h.rising, glassy: r.wind.glassy,
    tidePref: spot.tide, tideDir: spot.tideDir ?? null, tideState: r.tideState ?? null, tideLevel: r.tideLevel ?? r.tide, ideal: spot.size.ideal, max: spot.size.max, min: spot.size.min,
  };
}

// Best 2-3 h window of contiguous usable hours in one day (highest mean; ties: longer, then earlier).
export function bestWindow(hours) {
  let best = null;
  for (let i = 0; i < hours.length; i++) {
    for (const len of [2, 3]) {
      const w = hours.slice(i, i + len);
      if (w.length < len || w.some((h, k) => k && h.hr !== w[k - 1].hr + 1)) continue;
      const score = mean(w.map(h => h.r.score));
      if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) <= 1e-9 && len > best.hours.length)) best = { score, hours: w };
    }
  }
  return best;
}

// opts: { days: 7, startIso: skip hours before this local time, minScore: 0 }
export function findSessions(entries, opts = {}) {
  const { days = 7, startIso = null, minScore = 0 } = opts;
  const out = [];
  for (const { spot, m } of entries) {
    for (const day of m.days.slice(0, days)) {
      const hours = day.hours.filter(h => usable(h) && (!startIso || h.t >= startIso.slice(0, 16)));
      const b = bestWindow(hours);                       // one window per spot per day, so sessions can never overlap
      if (!b || b.score < minScore) continue;
      const first = b.hours[0], last = b.hours[b.hours.length - 1];
      const bestHour = b.hours.reduce((a, h) => (h.r.score > a.r.score ? h : a));
      out.push({
        spotId: spot.id, name: spot.name, region: spot.region, day: day.date,
        from: first.hr, to: last.hr + 1, score: Math.round(b.score * 10) / 10,
        hours: b.hours, why: whyOf(spot, bestHour),
        after: day.hours.filter(h => h.hr >= last.hr + 1),   // rest of that day, for explain()'s look-ahead
      });
    }
  }
  return out.sort((a, c) => c.score - a.score || a.day.localeCompare(c.day) || a.from - c.from);
}

// ---------- explain: rules only ----------
const WEAK = 0.6, OKAY = 0.85;   // factor below WEAK is always the headline risk; below OKAY if nothing else warns
// "mid, rising: suits this spot" / "mid, falling: this spot prefers rising": the level word, then the direction.
const tideDirText = w => {
  if (!w.tideDir || !w.tideState) return null;
  return w.tideState === w.tideDir ? `${w.tideWord}, ${w.tideState}: suits this spot` : `${w.tideWord}, ${w.tideState}: this spot prefers ${w.tideDir}`;
};
const km = U.speedTxt;   // wind in the chosen unit
const m1 = U.hu;         // height in the chosen unit

export function explain(s) {
  const w = s.why, hs = s.hours;
  const levelMatters = w.tidePref && w.tidePref !== 'all';
  const tideMatters = levelMatters || !!w.tideDir;
  const f = [['wind', w.wind], ['size', w.size]];
  if (tideMatters) f.push(['tide', w.tide]);
  if (w.chop != null) f.push(['chop', w.chop]);   // med profile only (Israel): short-period wind waves; tide is not a factor there

  // win = strongest factor (ties go to the order wind > size > tide)
  const win = f.reduce((a, b) => (b[1] > a[1] + 0.05 ? b : a));
  const allOff = hs.every(h => h.r.wind.kind === 'offshore');
  const winText = {
    wind: () => w.glassy ? `glassy, ${km(w.windKn)} wind` :
      w.windKind === 'offshore' ? `offshore ${km(w.windKn)}${allOff ? ' all session' : ''}` : `light ${w.windKind} ${km(w.windKn)}`,
    size: () => `${m1(w.hb)} at ${Math.round(w.swT)} s${w.size >= 0.95 ? ", the spot's sweet spot" : ''}`,
    tide: () => tideDirText(w) ? `tide ${tideDirText(w)}` : `tide ${w.tideWord} as it likes`,
    chop: () => 'clean, little wind chop',
  }[win[0]]();

  // risk: weakest factor if clearly weak, else a warning, else weakest if mediocre, else nothing
  const weakest = f.reduce((a, b) => (b[1] < a[1] ? b : a));
  const weakText = () => ({
    wind: () => w.windKind === 'onshore' ? `onshore ${km(w.windKn)}` : w.windKind === 'cross' ? `cross-shore ${km(w.windKn)}` : `offshore ${km(w.windKn)} is strong`,
    size: () => w.hb < w.ideal[0] ? `small, ${m1(w.hb)} is under its ${m1(w.ideal[0])} sweet spot` : `big, ${m1(w.hb)} is over its ${m1(w.ideal[1])} sweet spot`,
    chop: () => 'choppy, short wind waves on the swell',
    tide: () => {
      const lvlOff = levelMatters && w.tideLevel < OKAY, dir = tideDirText(w);
      if (lvlOff && dir && w.tideState !== w.tideDir) return `tide ${w.tideWord}, it wants ${w.tidePref}, ${w.tideState}: prefers ${w.tideDir}`;
      if (lvlOff || !dir) return `tide ${w.tideWord}, it wants ${w.tidePref}`;
      return `tide ${dir}`;
    },
  }[weakest[0]]());
  if (weakest[1] < WEAK) return { win: winText, risk: weakText() };

  const warn = warnings(s);
  if (warn) return { win: winText, risk: warn };
  return { win: winText, risk: weakest[1] <= OKAY ? weakText() : 'nothing obvious' };
}

function warnings(s) {
  const w = s.why, hs = s.hours;
  if (w.hb > w.max) return `${m1(w.hb)} is above its ${m1(w.max)} limit`;
  // gusts: only counts when they are real (>= 12 kn) and > 1.6x the mean wind
  const g = hs.find(h => h.gust >= 12 && h.wind != null && h.gust > 1.6 * h.wind);
  if (g) return `gusts to ${km(g.gust)} over ${km(g.wind)} wind`;
  // wind turning onshore later the same day (>= 8 kn) while the session itself is not onshore
  const on = s.after.find(h => h.light && h.r && h.r.wind.kind === 'onshore' && h.wind >= 8);
  if (on && w.windKind !== 'onshore') return `onshore ${km(on.wind)} from ${HH(on.hr)}:00`;
  // tide leaving the spot's range within 1 h after the session (hours `to` and `to`+1)
  if (w.tidePref && w.tidePref !== 'all') {
    const lv = h => h.r.tideLevel ?? h.r.tide;        // level factor only: the direction factor moves every hour
    const tf = lv(hs[hs.length - 1]);
    const out = s.after.slice(0, 2).find(h => h.r && lv(h) < 0.7 && lv(h) < tf - 0.1);
    if (out) return `tide ${out.rising ? 'rises above' : 'drops below'} its range by ${HH(out.hr)}:00`;
  }
  return null;
}

// ---------- day sentence ----------
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const dayLabel = (i, iso) => i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${WD[new Date(iso + 'T00:00:00Z').getUTCDay()]} ${+iso.slice(8)}`;
const when = s => `${HH(s.from)}${RANGE_SEP}${HH(s.to)}`;
export const POOR = 4;

// dayIndex 0 = today (the day of opts.startIso, else the first day in the data), 1 = tomorrow, ...
export function daySentence(entries, dayIndex = 0, opts = {}) {
  const dates = [...new Set(entries.flatMap(e => e.m.days.map(d => d.date)))].sort()
    .filter(d => !opts.startIso || d >= isoDay(opts.startIso));
  const date = dates[dayIndex];
  const label = dayLabel(dayIndex, date || '1970-01-01');
  const best = date && findSessions(entries, { ...opts, days: 99, minScore: 0 }).find(s => s.day === date);
  if (!best) return { text: `${label}: no usable daylight forecast.`, session: null, win: '', risk: '' };
  const { win, risk } = explain(best);
  const text = best.score < POOR
    ? `${label} is a poor day. Least bad: ${best.name}, ${when(best)}, ${best.score.toFixed(1)}; risk: ${risk}.`
    : `${label}: ${best.name}, ${when(best)}, ${best.score.toFixed(1)}. Wins on ${win}; risk: ${risk}.`;
  return { text, session: best, win, risk };
}

// ---------- swell pulses ----------
// Energy of the open-ocean primary swell: E = H^2 * T. Smoothed over 3 h. A pulse = local max >= 20% above the
// preceding minimum; arrival/fade = first crossing of the halfway level (min + peak) / 2 on the way up / down.
// opts: { startIso, days, minPeakH: 0.5 (ignore ripples smaller than this), rise: 1.2 }
export function swellPulses(entries, opts = {}) {
  const { startIso = null, days = 7, minPeakH = 0.5, rise = 1.2 } = opts;
  const regions = [...new Set(entries.map(e => e.spot.region))];
  return regions.map(region => {
    const ref = entries.find(e => e.spot.region === region);
    const inRegion = entries.filter(e => e.spot.region === region);
    const dates = ref.m.days.slice(0, days).map(d => d.date);
    const hrs = ref.m.hours.filter(h => dates.includes(h.day) && h.swH != null && h.swT != null && (!startIso || h.t >= startIso.slice(0, 16)));
    if (hrs.length < 3) return { region, ref: ref.spot.id, trend: null, pulses: [] };
    const raw = hrs.map(h => h.swH * h.swH * h.swT);
    const s = raw.map((_, i) => mean(raw.slice(Math.max(0, i - 1), i + 2)));
    const n = s.length;

    // local maxima, plateaus count once (at their middle)
    const cand = [];
    for (let i = 0; i < n; i++) {
      if (i > 0 && s[i] <= s[i - 1]) continue;
      let j = i; while (j + 1 < n && s[j + 1] === s[i]) j++;
      if (j + 1 < n && s[j + 1] > s[i]) continue;
      if (j === n - 1 && i === 0) continue;              // flat everywhere
      cand.push(Math.floor((i + j) / 2));
      i = j;
    }

    const pulses = [];
    let prevPeak = -1;
    for (const p of cand) {
      const lo = prevPeak < 0 ? 0 : prevPeak;
      let mi = lo; for (let i = lo; i <= p; i++) if (s[i] < s[mi]) mi = i;
      const ongoing = p === 0 || mi === 0 && p <= 1;
      if (!ongoing && s[p] < rise * s[mi]) continue;
      if (ongoing && Math.min(...s.slice(p)) * rise > s[p]) continue;   // already at its peak and not really fading
      if (hrs[p].swH < minPeakH) continue;
      pulses.push({ p, mi, ongoing });
      prevPeak = p;
    }

    const out = pulses.map((u, k) => {
      const next = pulses[k + 1];
      // an ongoing pulse (already at its peak at hour 0) has no preceding minimum: use its following minimum for the level
      let base = s[u.mi];
      if (u.ongoing) { const end = next ? next.mi : n - 1; base = Math.min(...s.slice(u.p, end + 1)); }
      const level = (base + s[u.p]) / 2;
      let a = u.p; if (u.ongoing) a = 0; else { a = u.mi; while (a < u.p && s[a] < level) a++; }
      let f = u.p + 1, stop = next ? next.mi : n - 1;
      while (f < stop && s[f] >= level) f++;
      f = Math.min(f, n - 1);
      const pk = hrs[u.p];
      const [arrival, peak, fade] = [hrs[a].t, pk.t, hrs[f].t];
      const lights = inRegion.map(({ spot, m }) => {
        const best = m.hours.filter(h => usable(h) && h.t >= arrival && h.t <= fade)
          .reduce((x, h) => (!x || h.r.score > x.r.score ? h : x), null);
        return best ? { spotId: spot.id, name: spot.name, score: best.r.score, at: best.t } : null;
      }).filter(Boolean).sort((x, y) => y.score - x.score);
      return { region, arrival, peak, fade, peakH: pk.swH, peakT: pk.swT, peakDir: pk.swD, ongoing: u.ongoing, lights };
    });

    // trend at the first hour: energy 6 h later vs now (+-10% = flat -> 'peaking')
    const ahead = s[Math.min(6, n - 1)];
    const trend = ahead > s[0] * 1.1 ? 'building' : ahead < s[0] * 0.9 ? 'fading' : 'peaking';
    return { region, ref: ref.spot.id, trend, pulses: out };
  });
}

// ---------- crowd hint (a GUESS from weekday/time of day, not data) ----------
export function crowdHint(dayIso, hr) {
  const wd = new Date(dayIso + 'T00:00:00Z').getUTCDay();
  const weekend = wd === 0 || wd === 6;
  if (weekend && hr >= 7 && hr <= 10) return 'likely busier';
  if (!weekend && (hr < 7 || hr >= 15)) return 'quieter';
  return 'normal';
}
