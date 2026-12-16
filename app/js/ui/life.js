// Life: quiet continuous motion that means something, plus livelier responses (v61; the glass look is the look, so it is on for
// everyone). transform and opacity only (the count-up writes text, once, in under 400 ms). Ambient loops are slow, low contrast,
// off under prefers-reduced-motion and ?shot=1, and paused while the tab is hidden or the thing is off screen.
//   swell  the hero band's water: a slow wave along its bottom edge; height of the wave = the hero hour's height, length and pace = its period
//   sheen  a specular highlight on the tab bar and the cards glides with scroll position
//   lens   the tab bar's lens stretches a little while it travels
//   count  Home's hero score and height count up once per page load
//   xfade  a pinch between Detail and Whole day cross-fades the chart instead of cutting
// The hero hour: the swell and the count-up read the one object board.js keeps (heroHour(), also sent on document as the
// 'surfcast:herohour' event: { mode, spotId, day, hr, hb, height, periodS, windKn, windD, score, num, word }); the spot screen sends
// the same object for the hour its own hero shows. This file listens, it never imports board.js (the pure helpers stay testable).
// The pure helpers (waveRhythm, wavePath, swellInputs, countAt, countText, lensStretch, sheenShift) are exported for tests.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const html = typeof document !== 'undefined' ? document.documentElement : null;

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const still = () => reduced() || !!html?.dataset.shot;   // no loops, no entry motion: screenshots and reduced motion

// ---------- 1. the swell: data -> wave ----------
// Height h (m) -> amplitude in px: a soft curve, 0.1 m is a ripple (1 px), 1 m reads clearly (2 px), 3 m and up levels off at 5 px:
// the crest stays a few px below the band's last line of content and the band never fills with water. Period T (s) -> wavelength in px: 14 px per second (4 s chop = 56 px, 8 s = 112,
// 14 s = 196, capped 260), and one wavelength takes 1.25 T to pass: a longer swell is longer AND slower, a wind-chop hour short
// and busy. Anything unknown is a calm, slow default (the water must not claim data it has not got).
export const WAVE = { ampMin: 1, ampMax: 5, ampK: 1.8, pxPerS: 14, wlMin: 48, wlMax: 260, paceK: 1.25, secMin: 4, secMax: 26, calm: { amp: 1, wavelength: 120, seconds: 14 } };
export function waveRhythm(heightM, periodS) {
  const h = heightM == null || heightM === '' ? NaN : Number(heightM), T = periodS == null || periodS === '' ? NaN : Number(periodS);
  if (!(h >= 0) || !(T > 0) || !Number.isFinite(h) || !Number.isFinite(T)) return { ...WAVE.calm };
  const amp = clamp(WAVE.ampMax * (1 - Math.exp(-h / WAVE.ampK)), WAVE.ampMin, WAVE.ampMax);
  const wavelength = clamp(T * WAVE.pxPerS, WAVE.wlMin, WAVE.wlMax);
  const seconds = clamp(T * WAVE.paceK, WAVE.secMin, WAVE.secMax);
  return { amp: +amp.toFixed(2), wavelength: Math.round(wavelength), seconds: +seconds.toFixed(2) };
}
// One filled water line, n whole wavelengths wide, resting on y = mid with crests mid - amp: quadratic halves joined with matching
// slopes (a smooth sine look), closed down to y = bottom. The svg is translated by exactly one wavelength per loop, so it is seamless.
export function wavePath(wavelength, amp, n, mid, bottom) {
  const wl = wavelength, hw = wl / 2;
  let d = `M0,${mid}`;
  for (let i = 0; i < n * 2; i++) d += ` Q${(i * hw + hw / 2).toFixed(1)},${(mid + (i % 2 ? 2 : -2) * amp).toFixed(2)} ${((i + 1) * hw).toFixed(1)},${mid}`;
  return `${d} L${(n * wl).toFixed(1)},${bottom} L0,${bottom}Z`;
}

// ---------- 5. numbers count up ----------
export const COUNT_MS = 380, COUNT_FROM = 0.65;   // from 65 % of the value: close enough to read at once
export const countAt = (to, p, from = to * COUNT_FROM) => from + (to - from) * (1 - Math.pow(1 - clamp(p, 0, 1), 3));
// every number in a text ("5.0", "0.6-0.9") at progress p, each keeping its own decimals; p >= 1 gives the text back unchanged
export function countText(text, p) {
  if (p >= 1) return text;
  return text.replace(/\d+(?:\.\d+)?/g, m => { const dec = (m.split('.')[1] || '').length; return countAt(parseFloat(m), p).toFixed(dec); });
}

// ---------- 4. glass that reacts ----------
// the lens stretches along its travel: 7 % wider and 4.5 % lower per tab crossed (at most 3), then settles back
export function lensStretch(tabsCrossed) { const d = clamp(Math.abs(tabsCrossed), 0, 3); return { sx: +(1 + 0.07 * d).toFixed(3), sy: +(1 - 0.045 * d).toFixed(3) }; }
// where the highlight sits (in widths of its own, 0 = resting at the left) for a scroll or screen position p in 0..1
export const sheenShift = p => +(0.1 + 1.4 * clamp(p, 0, 1)).toFixed(3);

// ---------- the hero hour: the one object the swell and the count-up read ----------
// What the wave takes from it: the hour's height (m) and period (s), nothing else. Anything that is not a number stays null and
// waveRhythm turns that into the calm default.
export const swellInputs = hh => ({ hb: hh && Number.isFinite(+hh.hb) && hh.hb != null ? +hh.hb : null, periodS: hh && Number.isFinite(+hh.periodS) && hh.periodS != null ? +hh.periodS : null });
// Does the hero carry a score the count-up can start from? (a "-" or a missing score counts nothing)
export const countable = hh => !!hh && hh.score != null && Number.isFinite(+hh.score);
let HOUR = null;
const onHour = e => { HOUR = e.detail && typeof e.detail === 'object' ? e.detail : null; };

// ---------- the DOM side ----------
let app = null, started = Date.now(), counted = false, hidden = false;
const SWELL_ID = 'lf-swell';

function swell() {
  const band = app.querySelector('.band');
  if (!band || !band.querySelector('.hero:not(.none)') || !HOUR) { band?.querySelector('.swell')?.remove(); return; }
  const si = swellInputs(HOUR), { amp, wavelength, seconds } = waveRhythm(si.hb, si.periodS);
  const key = `${amp}|${wavelength}|${seconds}`, cur = band.querySelector('.swell');
  if (cur && cur.dataset.k === key) return;
  cur?.remove();
  const bw = band.clientWidth || 390, H = 36;
  const layer = (cls, wl, a, mid, sec, delay) => {
    const n = Math.ceil(bw / wl) + 1;
    return `<svg class="${cls}" width="${(n * wl).toFixed(0)}" height="${H}" viewBox="0 0 ${(n * wl).toFixed(0)} ${H}" aria-hidden="true" style="--wl:${wl}px;--ws:${sec}s;--wd:${delay}s"><path d="${wavePath(wl, a, n, mid, H)}"/></svg>`;
  };
  const el = document.createElement('div');
  el.className = 'swell'; el.id = SWELL_ID; el.dataset.k = key; el.setAttribute('aria-hidden', 'true');
  // the back line is longer, lower and slower; both keep their phase across a re-render (the start time is kept outside the DOM)
  const t = (Date.now() - started) / 1000;
  el.innerHTML = layer('sw b', Math.round(wavelength * 1.45), amp * 0.7, 24, +(seconds * 1.4).toFixed(2), -(t % (seconds * 1.4)).toFixed(2))
    + layer('sw f', wavelength, amp, 25, seconds, -(t % seconds).toFixed(2));
  band.prepend(el);
  if (!still()) watch(el);
}

// pause what is off screen: a class per watched thing, set by one observer
let io = null;
function watch(el) {
  if (!('IntersectionObserver' in window)) return;
  io ||= new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('lf-off', !e.isIntersecting)), { threshold: 0 });
  io.observe(el);
}

// the numbers: once, on the first board render of the visit; the hero score and the height range
function counts() {
  if (counted || still() || html.dataset.route !== 'board') return;
  const b = app.querySelector('.band .nowsc > b, .band .score > b'), n = app.querySelector('.band .ess .num');
  if (!b) return; counted = true;
  if (!countable(HOUR)) { counted = false; return; }
  const items = [b.firstChild, n?.firstChild].filter(x => x && x.nodeType === 3 && /\d/.test(x.data)).map(x => [x, x.data]);
  if (!items.length) return;
  b.classList.add('cnt'); n?.classList.add('cnt');
  const t0 = performance.now(), step = t => { const p = (t - t0) / COUNT_MS; for (const [node, txt] of items) node.data = countText(txt, p); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

// specular highlight layers, moved by transform from the scroll position (written directly, no inherited variables)
const sheens = new Set(), seen = new Set();
let sio = null, sraf = 0;
function sheen() {
  if (still()) return;
  const bar = document.querySelector('.tabbar');
  const hosts = [...(bar ? [bar] : []), ...app.querySelectorAll('.card')];
  sio ||= new IntersectionObserver(es => es.forEach(e => { const h = e.target; if (e.isIntersecting) seen.add(h); else seen.delete(h); }), { threshold: 0 });
  for (const h of hosts) {
    if (h._sh) continue;
    const s = document.createElement('i'); s.className = 'gl-sheen'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = '<b></b>';
    h.append(s); h._sh = s.firstChild; sheens.add(h); if (h !== bar) sio.observe(h); else seen.add(h);
  }
  tickSheen();
}
function tickSheen() {
  if (sraf) return; sraf = requestAnimationFrame(() => {
    sraf = 0; if (hidden) return;
    const vh = innerHeight, max = Math.max(1, document.documentElement.scrollHeight - vh), reads = [];
    for (const h of seen) {
      if (!h.isConnected) { seen.delete(h); sheens.delete(h); continue; }
      const p = h.classList.contains('tabbar') ? scrollY / max : (() => { const r = h.getBoundingClientRect(); return (vh - r.top) / (vh + r.height); })();
      reads.push([h._sh, sheenShift(p)]);
    }
    for (const [b, t] of reads) b.style.transform = `translate3d(${(t * 100).toFixed(1)}%,0,0)`;
  });
}

// the lens: watch the bar's --i, stretch it for the trip
let lastI = 0;
function lens() {
  const bar = document.querySelector('.tabbar'); if (!bar || bar._lf) return; bar._lf = 1;
  lastI = parseInt(bar.style.getPropertyValue('--i')) || 0;
  new MutationObserver(() => {
    const i = parseInt(bar.style.getPropertyValue('--i')) || 0, d = i - lastI; lastI = i;
    const l = bar.querySelector('.lens'); if (!d || !l || still() || !l.animate || !bar.classList.contains('go')) return;
    const { sx, sy } = lensStretch(d);
    l.animate([{ scale: '1 1' }, { scale: `${sx} ${sy}`, offset: 0.4 }, { scale: '1 1' }], { duration: 380, easing: 'cubic-bezier(.23, 1, .32, 1)' });   // the individual `scale` property composes with the CSS translate
  }).observe(bar, { attributes: true, attributeFilter: ['style'] });
}

// ---------- 5b. pinch: old and new cross-fade ----------
// Call after the new element has replaced the old one: the old one (detached, still intact) is laid over the new at the same
// place and fades out while the new fades in with a hint of scale. The old one never takes a tap.
export function crossfade(oldEl, newEl, scrolls = []) {
  if (still() || !oldEl || !newEl?.isConnected || !newEl.animate) return;
  const host = newEl.offsetParent || newEl.parentElement; if (!host) return;
  const hr = host.getBoundingClientRect(), nr = newEl.getBoundingClientRect();
  oldEl.style.cssText += `;position:absolute;left:${(nr.left - hr.left).toFixed(1)}px;top:${(nr.top - hr.top).toFixed(1)}px;width:${nr.width.toFixed(1)}px;margin:0;pointer-events:none;z-index:3`;
  oldEl.setAttribute('aria-hidden', 'true'); oldEl.removeAttribute('id'); oldEl.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  host.append(oldEl);
  oldEl.querySelectorAll('.scr').forEach((e, i) => { if (scrolls[i] != null) e.scrollLeft = scrolls[i]; });   // a clone starts at 0: the old cards keep the hours they showed
  const out = oldEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'ease-out', fill: 'forwards' });
  out.onfinish = out.oncancel = () => oldEl.remove();
  setTimeout(() => oldEl.remove(), 600);
  newEl.animate([{ opacity: 0, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.23, 1, .32, 1)' });
}

function flush() { swell(); counts(); sheen(); lens(); }
export function initLife(el) {
  app = el; started = Date.now();
  document.addEventListener('surfcast:herohour', onHour);
  let q = 0; const later = () => { if (!q) q = requestAnimationFrame(() => { q = 0; flush(); }); };
  new MutationObserver(later).observe(app, { childList: true, subtree: true });
  document.addEventListener('visibilitychange', () => { hidden = document.visibilityState === 'hidden'; html.classList.toggle('lf-hidden', hidden); if (!hidden) tickSheen(); });
  addEventListener('scroll', tickSheen, { passive: true });
  later();
}
