// The Home hero's choice (v59), pure and with an injectable clock so the tests can pin every state.
//   heroChoice({ nowIso, day, days, rank, bestFrom }) -> { mode, day, hour, spot, label, pill }
// nowIso     the base's local "now", 'YYYY-MM-DDTHH:MM' (store.localNowIso)
// day        the day picked in the strip (0 = today)
// days       [{ date, sun }] for day 0 and 1 (sun: { dawn, rise, set, dusk } in local hours, or null)
// rank(d, hr)      the top spot among those in reach at that hour of day d, ranked as the board ranks (displayed score), or null when
//                  no spot has a daylight score then: { spotId, name }
// bestFrom(d, hr)  the best window among the spots in reach on day d from hour hr on: { spotId, name, from, to, score, num, peakHr } or null
// mode  'now'        today, daylight at the base: the top spot at the current hour
//       'firstLight' night at the base: the first daylight hour ahead (label "Tomorrow 05:48" / "05:48", note "first light")
//       'best'       a future day: that day's best time, no pill (the v58 hero)
//       'none'       nothing to show (the caller falls back to the v58 logic)
// pill  { kind: 'now'|'left'|'today'|'tomorrow', day, window, text } or null (rule: the best time as an answer, not a button)
//       'left' (v63): now lies inside the best window still to come today, but the day's best has passed; no score in the text (the
//       hero shows this hour's score, the sheet the window's)
const pad = n => String(n).padStart(2, '0');
export const hhmm = h => { let H = Math.floor(h), m = Math.round((h - H) * 60); if (m === 60) { H++; m = 0; } return `${pad(H % 24)}:${pad(m)}`; };
export const nowHrOf = nowIso => +nowIso.slice(11, 13) + +nowIso.slice(14, 16) / 60;

// text: the full sentence (the button's aria-label); short: the two lines the hero shows beside the score (v66, same meaning)
export function pillOf(kind, day, w) {
  const text = kind === 'now' ? `Best is now, until ${pad(w.to)}` : kind === 'left' ? `Best left today: now, until ${pad(w.to)}`
    : `Best ${kind} ${pad(w.from)}-${pad(w.to)} · ${w.num}`;
  const short = kind === 'now' ? ['Best is now', `until ${pad(w.to)}`] : kind === 'left' ? ['Best left today', `now, until ${pad(w.to)}`]
    : [`Best ${kind}`, `${pad(w.from)}-${pad(w.to)} · ${w.num}`];
  return { kind, day, window: w, text, short };
}

export function heroChoice({ nowIso, day = 0, days = [], rank, bestFrom }) {
  if (day > 0) {   // a picked future day has no "now": its best time, as v58 did
    const w = bestFrom(day, 0);
    return { mode: w ? 'best' : 'none', day, hour: w ? w.peakHr : null, spot: w ? { spotId: w.spotId, name: w.name } : null, label: null, pill: null };
  }
  const nowHr = nowHrOf(nowIso), cur = Math.floor(nowHr);
  const tomorrow = () => { const w = bestFrom(1, 0); return w ? pillOf('tomorrow', 1, w) : null; };
  const hit = rank(0, cur);
  if (hit) {
    // "Best is now" = the current hour lies inside today's best window (the whole day's, as the board defines it); otherwise the
    // best window still to come today, and when none is left, tomorrow's
    const full = bestFrom(0, 0), w = bestFrom(0, cur);
    const inside = x => x && x.from <= cur && cur < x.to;
    const pill = inside(full) ? pillOf('now', 0, full) : inside(w) ? pillOf('left', 0, w) : w ? pillOf('today', 0, w) : tomorrow();
    return { mode: 'now', day: 0, hour: cur, spot: hit, label: 'Now', pill };
  }
  // night: before the first daylight hour of today (after midnight) or after the last one (before midnight)
  let d = null, hr = null, spot = null;
  if (nowHr < 12) for (let h = cur + 1; h < 24 && !spot; h++) if ((spot = rank(0, h))) { d = 0; hr = h; }
  if (!spot) for (let h = 0; h < 24 && !spot; h++) if ((spot = rank(1, h))) { d = 1; hr = h; }
  if (!spot) return { mode: 'none', day: 0, hour: null, spot: null, label: null, pill: null };
  const dawn = days[d]?.sun?.dawn;
  const ahead = dawn != null && (d === 1 || dawn > nowHr);   // first light itself still to come: its time; else the first hour that scores
  // v66: the label names the hour ("Tomorrow 05:48", "05:48"); that it is first light is the quiet note beside it
  const label = ahead ? `${d === 1 ? 'Tomorrow ' : ''}${hhmm(dawn)}` : `From ${pad(hr)}:00`, note = ahead ? 'first light' : null;
  const w = bestFrom(d, d === 0 ? cur : 0);   // before midnight the next day's best is "tomorrow", after midnight it is "today"
  const pill = w ? pillOf(d === 0 ? 'today' : 'tomorrow', d, w) : d === 0 ? tomorrow() : null;
  return { mode: 'firstLight', day: d, hour: hr, spot, label, note, pill };
}
