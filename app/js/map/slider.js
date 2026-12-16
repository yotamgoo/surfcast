// Forecast time: pure helpers over meta.hours / meta.run, and the slider control. Times are shown in the box's local zone.
const pad = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const runMs = run => Date.parse(run);
export const validMs = (run, h) => runMs(run) + h * 3600e3;
// local calendar fields of an instant in an IANA zone (or a fixed offset in hours when tz is a number)
export function localParts(ms, tz) {
  if (typeof tz === 'number') { const d = new Date(ms + tz * 3600e3); return { y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
  const p = {}; for (const x of new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' }).formatToParts(new Date(ms))) p[x.type] = x.value;
  return { y: +p.year, mo: +p.month - 1, d: +p.day, dow: DOW.indexOf(p.weekday), h: +p.hour % 24, mi: +p.minute };
}
export const fmtLocal = (ms, tz) => { const p = localParts(ms, tz); return `${DOW[p.dow]} ${p.d} ${MON[p.mo]}, ${pad(p.h)}:${pad(p.mi)}`; };
export const fmtDay = (ms, tz) => { const p = localParts(ms, tz); return `${p.d} ${MON[p.mo]}`; };
// "Run 16 Dec 06z" (the cycle is UTC)
export const fmtRun = run => { const d = new Date(runMs(run)); return `Run ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${pad(d.getUTCHours())}z`; };
export const STALE_H = 36;
export const ageHours = (run, now) => (now - runMs(run)) / 3600e3;
export const isStale = (run, now) => ageHours(run, now) > STALE_H;
export const staleText = (run, now) => { const h = Math.round(ageHours(run, now)); return h >= 48 ? `Forecast is ${Math.round(h / 24)} days old` : `Forecast is ${h} h old`; };
// the forecast hour nearest now, whole hours, clamped to the data
export const hourNow = (meta, now) => Math.min(meta.hours[meta.hours.length - 1], Math.max(meta.hours[0], Math.round((now - runMs(meta.run)) / 3600e3)));
// local midnights inside the data: [{ h (forecast hour), label (weekday) }]
export function dayTicks(meta, tz) {
  const h0 = meta.hours[0], h1 = meta.hours[meta.hours.length - 1], out = [];
  for (let h = Math.ceil(h0); h <= h1; h++) { const p = localParts(validMs(meta.run, h), tz); if (p.h === 0 && p.mi === 0) out.push({ h, label: DOW[p.dow] }); }
  return out;
}
export const frac = (meta, h) => (h - meta.hours[0]) / (meta.hours[meta.hours.length - 1] - meta.hours[0]);

// The control. mount(el, meta, tz, { hour, onInput(hour) }) -> { set(hour), destroy() }
export function mountSlider(el, meta, tz, { hour, onInput }) {
  const h0 = meta.hours[0], h1 = meta.hours[meta.hours.length - 1], W = () => el.clientWidth || 1;
  const ticks = dayTicks(meta, tz), labelW = 26, w0 = W();
  let last = -1e9, labels = '';
  for (const t of ticks) { const x = 12 + frac(meta, t.h) * (w0 - 24); if (x - last >= labelW + 4 && x + labelW / 2 < w0 + 2 && x - labelW / 2 > -2) { labels += `<span class="lbl" style="--f:${frac(meta, t.h).toFixed(4)}">${t.label}</span>`; last = x; } }
  el.innerHTML = `<div class="track"></div>${ticks.map(t => `<i class="tick" style="--f:${frac(meta, t.h).toFixed(4)}"></i>`).join('')}<div class="fillbar"></div><div class="thumb"></div>${labels}`;
  el.setAttribute('role', 'slider'); el.setAttribute('tabindex', '0'); el.setAttribute('aria-label', 'Forecast time'); el.setAttribute('aria-valuemin', h0); el.setAttribute('aria-valuemax', h1);
  const thumb = el.querySelector('.thumb'), fill = el.querySelector('.fillbar'); let cur = hour;
  const show = h => { cur = h; const f = frac(meta, h); thumb.style.setProperty('--f', f); fill.style.setProperty('--f', f); el.setAttribute('aria-valuenow', h); el.setAttribute('aria-valuetext', fmtLocal(validMs(meta.run, h), tz)); };
  const fromX = x => { const r = el.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - r.left - 12) / (r.width - 24))); return Math.round(h0 + f * (h1 - h0)); };   // 12 px inset: the thumb never leaves the track
  const move = h => { if (h !== cur) { show(h); onInput(h); } };
  let drag = false;
  el.onpointerdown = e => { drag = true; el.setPointerCapture(e.pointerId); move(fromX(e.clientX)); e.preventDefault(); e.stopPropagation(); };
  el.onpointermove = e => { if (drag) move(fromX(e.clientX)); };
  el.onpointerup = el.onpointercancel = () => { drag = false; };
  el.onkeydown = e => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -24, PageUp: 24 }[e.key];
    if (step) { e.preventDefault(); move(Math.min(h1, Math.max(h0, cur + step))); } else if (e.key === 'Home') move(h0); else if (e.key === 'End') move(h1);
  };
  show(hour);
  return { set: show, destroy() { el.onpointerdown = el.onpointermove = el.onpointerup = el.onpointercancel = el.onkeydown = null; el.innerHTML = ''; } };
}
