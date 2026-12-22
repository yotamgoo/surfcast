// V16 drawing kit: pure functions, data and widths in, SVG strings out (no DOM except an optional canvas for text widths).
// Every chart is drawn at the real width of its card, so text never scales. Colours are the --c-* / --r* tokens of tokens.css.
// Wind is drawn against the coast: on a dial the hatched half is land, the plain half sea, and an arrow pointing DOWN blows
// from the land out to sea (offshore). rel = wind-from bearing minus the spot's offshore bearing (facing + 180).
import { rid, range as hRange, windCls } from '../rating.js';
import * as U from '../units.js';

export const C = {
  deep: 'var(--c-deep)', mid: 'var(--c-mid)', aqua: 'var(--c-aqua)', cross: 'var(--c-cross)', on: 'var(--c-on)', bar: 'var(--c-bar)',
  ink: 'var(--ink)', ink2: 'var(--ink2)', ink3: 'var(--ink3)', ink4: 'var(--ink4)', grid: 'var(--c-grid)', grid2: 'var(--c-grid2)',
  shade: 'var(--c-shade)', land: 'var(--c-land)', sea: 'var(--c-sea)', white: 'var(--white)',
};
export const tone = r => (r === 'n' || r == null ? C.bar : `var(--r${r})`);
export const FONT = 'ui-rounded, "SF Pro Rounded", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';
// Page margin and card padding, the same rule as tokens.css (--page-x is 16 px below 375 px wide, else 20; card padding 16).
export const pageX = vw => (vw < 375 ? 16 : 20);
export const CARD_PAD = 16;
export const innerW = (vw, pad = CARD_PAD) => Math.round(Math.min(480, vw) - 2 * pageX(Math.min(480, vw)) - 2 * pad);

let uid = 0;
const id = p => `${p}${++uid}`;
const f1 = v => (v == null ? '-' : v.toFixed(1));
const n1 = v => (+v).toFixed(1);
export const norm = d => ((((d % 360) + 540) % 360) - 180);
export const hhmm = h => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const hh = h => String(h).padStart(2, '0');
// signed tide height in the chosen unit (metres to one decimal, never "-0.0"); see units.js
export const sgn1 = U.hSigned;
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// text width in px, measured in the DOM with the charts' own font and tabular figures (an estimate without a DOM);
// used to keep labels inside their charts and apart
let meas = null; const wCache = new Map();
export function textW(t, size = 11, weight = 650) {
  t = String(t);
  if (typeof document === 'undefined' || !document.body) return t.length * size * 0.6;
  const k = `${weight}|${size}|${t}`;
  if (wCache.has(k)) return wCache.get(k);
  if (!meas) {
    meas = document.createElement('span');
    meas.setAttribute('aria-hidden', 'true');
    meas.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font-family:${FONT};font-variant-numeric:tabular-nums`;
    document.body.appendChild(meas);
  }
  meas.style.fontSize = size + 'px'; meas.style.fontWeight = weight; meas.textContent = t;
  const w = meas.getBoundingClientRect().width + 1;
  wCache.set(k, w);
  return w;
}
const clampX = (x, half, lo, hi) => Math.max(lo + half, Math.min(hi - half, x));

// monotone cubic (Fritsch-Carlson): the curve never overshoots the data. Fewer than 2 points: a dot or nothing.
export function mono(pts) {
  const n = pts.length;
  if (!n) return '';
  if (n === 1) return `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  const dx = [], m = [], t = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3;
    d += ` C${(x0 + h).toFixed(1)},${(y0 + t[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - t[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}
// consecutive runs of points with a value (a null breaks the line)
const runs = (xs, f) => { const out = []; let cur = []; for (const x of xs) { const v = f(x); if (v == null) { if (cur.length) out.push(cur); cur = []; } else cur.push(v); } if (cur.length) out.push(cur); return out; };

// The wave profile of one run of hours: pts [[x, yHigh, yLow], ...] (screen y, baseline below them), two or more points. Both
// outlines are monotone cubics (mono: they never leave the values they pass through, so nothing dips under the baseline once the
// ys are clamped to it) and each area closes straight down to the baseline at the run's first and last hour, so a gap draws nothing.
// One point: null (the caller draws a stub).
export function waveShape(pts, base) {
  if (pts.length < 2) return null;
  const hi = pts.map(p => [p[0], Math.min(p[1], base)]), lo = pts.map(p => [p[0], Math.min(Math.max(p[2], p[1]), base)]);
  const close = line => `${line} L${hi[hi.length - 1][0].toFixed(1)},${base.toFixed(1)} L${hi[0][0].toFixed(1)},${base.toFixed(1)}Z`;
  const h = mono(hi), l = mono(lo);
  return { hi: h, lo: l, areaHi: close(h), areaLo: close(l) };
}

// ---------- wind ----------
// 'off' (offshore and glassy: deep, solid), 'cross' (clear blue, solid), 'on' (grey, open head)
export const kindOf = (kn, kind) => { const c = windCls(kn, kind); return c === 'offshore' || c === 'glassy' ? 'off' : c === 'cross' ? 'cross' : 'on'; };
// arrow rotation for a spot: 0 = straight down = straight offshore
export const relOf = (windFrom, offshore) => (windFrom == null || offshore == null ? null : norm(windFrom - offshore));
// The wind dial. rel: as relOf, or null (no arrow). o.compass: no coast known, so north is up and there is no land half
// (rel is then the wind-from bearing itself). o.band: white version for the sea band.
// shared by both dials: everything scales with the size k = s/30 above 30 px (strokes, hatch pitch, arrow head, north tick), so a
// 62 px dial is as crisp as a 30 px one; below 30 px the small-dial weights stay as they were
const dk = s => Math.max(1, s / 30);
function coast(s, r, d, ink, land, sea, hatchOp) {
  const k = dk(s), pitch = (3 * Math.min(k, 1.6)).toFixed(2);
  return `<defs><clipPath id="${d}c"><circle r="${r}"/></clipPath>
      <pattern id="${d}h" width="${pitch}" height="${pitch}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${pitch}" stroke="${ink}" stroke-opacity="${hatchOp}" stroke-width="${(1 * Math.min(k, 1.5)).toFixed(2)}"/></pattern></defs>
      <g clip-path="url(#${d}c)"><rect x="${-s}" y="${-s}" width="${2 * s}" height="${s}" fill="${land}"/><rect x="${-s}" y="${-s}" width="${2 * s}" height="${s}" fill="url(#${d}h)"/>
        <rect x="${-s}" y="0" width="${2 * s}" height="${s}" fill="${sea}"/></g>
      <line x1="${-r}" x2="${r}" y1="0" y2="0" stroke="${ink}" stroke-opacity=".55" stroke-width="${(1.1 * Math.min(k, 1.6)).toFixed(2)}"/>`;
}
const north = (r, k, fill, op) => `<path d="M0,${(-r + 1.5 * k).toFixed(2)} l${(-2.2 * k).toFixed(2)},${(3.4 * k).toFixed(2)} h${(4.4 * k).toFixed(2)}Z" fill="${fill}" fill-opacity="${op}"/>`;
// o.min (the board hero's dial, owner: "even smaller and more minimalist"): no disc, no hatching; a hairline ring, the land side
// (the top half, where coast() hatches) a heavier arc of the same ring, and the same arrow
function minDial(rel, s) {
  const r = s / 2 - 1.6, L = r - 2.6, head = 3.4, a = (r - .6).toFixed(2);
  const arr = rel == null ? '' : `<g transform="rotate(${rel.toFixed(1)})"><line x1="0" y1="${(-L).toFixed(2)}" x2="0" y2="${(L - head).toFixed(2)}" stroke="${C.white}" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M0,${(L + .4).toFixed(2)} l${(-head * .8).toFixed(2)},${(-head * 1.3).toFixed(2)} l${(head * 1.6).toFixed(2)},0Z" fill="${C.white}"/></g>`;
  return `<svg class="dial mdial" width="${s}" height="${s}" viewBox="${-s / 2} ${-s / 2} ${s} ${s}" aria-hidden="true"><circle r="${a}" fill="none" stroke="${C.white}" stroke-opacity=".55" stroke-width="1.25"/>
    <path d="M${-a},0 A${a},${a} 0 0 1 ${a},0" fill="none" stroke="${C.white}" stroke-width="2" stroke-linecap="butt"/>${arr}</svg>`;
}
export function dial(rel, s, o = {}) {
  if (o.min) return minDial(rel, s);
  const k = dk(s), r = s / 2 - 1, d = id('d'), big = s >= 30, L = r - (big ? 4 * k : 3), head = big ? 5 * k : 3.6;
  const ink = o.band ? C.white : C.ink, arrow = o.band ? C.white : C.ink;
  const land = o.band ? 'rgba(255,255,255,.14)' : C.land, sea = o.band ? 'rgba(170,236,255,.5)' : C.sea;
  const body = o.compass
    ? `<circle r="${r}" fill="${o.band ? 'rgba(255,255,255,.14)' : 'var(--fill)'}"/>${north(r, k, ink, o.band ? .8 : .7)}`
    : coast(s, r, d, ink, land, sea, o.band ? .55 : .38);
  const arr = rel == null ? '' : `<g transform="rotate(${rel.toFixed(1)})"><line x1="0" y1="${(-L).toFixed(2)}" x2="0" y2="${(L - head).toFixed(2)}" stroke="${arrow}" stroke-width="${(big ? 2.2 * Math.min(k, 1.7) : 1.7).toFixed(2)}" stroke-linecap="round"/>
        <path d="M0,${(L + .5).toFixed(2)} l${(-head * .8).toFixed(2)},${(-head * 1.3).toFixed(2)} l${(head * 1.6).toFixed(2)},0Z" fill="${arrow}"/></g>`;
  return `<svg class="dial" width="${s}" height="${s}" viewBox="${-s / 2} ${-s / 2} ${s} ${s}" aria-hidden="true">${body}
    <circle r="${r - .5}" fill="none" stroke="${ink}" stroke-opacity="${o.band ? .5 : .22}" stroke-width="${Math.min(k, 1.4).toFixed(2)}"/>${arr}</svg>`;
}
// The swell dial (M), the wind dial's language: land hatched at the top, so a swell coming straight in points UP. rel / rel2:
// the primary / secondary swell's from-bearing minus the spot's offshore bearing (relOf), or the bearing itself with o.compass
// (facing unknown: north up, no coast, no window). o.win [relA, relB]: the spot's swell window as a pale arc on the rim, drawn
// clockwise from relA to relB. o.in / o.in2: inside the window (deep blue) or not (grey). The secondary arrow is thinner.
export function swellDial(rel, s, o = {}) {
  const k = dk(s), r = s / 2 - 1, d = id('w'), L = r - 4 * k, head = 4.6 * k, aw = 3.6 * Math.min(k, 1.7), ar = r - aw / 2 - .6;
  const rim = a => [ar * Math.sin(a * Math.PI / 180), -ar * Math.cos(a * Math.PI / 180)];
  const body = o.compass ? `<circle r="${r}" fill="var(--fill)"/>${north(r, k, C.ink, .7)}` : coast(s, r, d, C.ink, C.land, C.sea, .38);
  let arc = '';
  if (!o.compass && o.win) {
    const [a0, a1] = o.win, span = ((a1 - a0) % 360 + 360) % 360, [x0, y0] = rim(a0), [x1, y1] = rim(a0 + span);
    arc = `<path d="M${x0.toFixed(2)},${y0.toFixed(2)} A${ar.toFixed(2)},${ar.toFixed(2)} 0 ${span > 180 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}" fill="none" stroke="${C.mid}" stroke-opacity=".75" stroke-width="${aw.toFixed(2)}" stroke-linecap="butt"/>`;
  }
  // an arrow FROM the bearing: rotate(rel) puts the tail on the rim at the from-side (as on the wind dial), the head across
  const sw = thin => +((thin ? 1.3 : 2.2) * Math.min(k, 1.7)).toFixed(2);
  const one = (a, inside, thin) => (a == null ? '' : `<g transform="rotate(${a.toFixed(1)})" opacity="${thin ? .8 : 1}"><line x1="0" y1="${(-L).toFixed(2)}" x2="0" y2="${(L - head).toFixed(2)}" stroke="${inside ? C.deep : C.ink4}" stroke-width="${sw(thin)}" stroke-linecap="round"/>
        <path d="M0,${(L + .5).toFixed(2)} l${(-head * (thin ? .6 : .8)).toFixed(2)},${(-head * (thin ? 1.05 : 1.3)).toFixed(2)} l${(head * (thin ? 1.2 : 1.6)).toFixed(2)},0Z" fill="${inside ? C.deep : C.ink4}"/></g>`);
  return `<svg class="dial sdial" width="${s}" height="${s}" viewBox="${-s / 2} ${-s / 2} ${s} ${s}" aria-hidden="true">${body}${arc}
    <circle r="${r - .5}" fill="none" stroke="${C.ink}" stroke-opacity=".22" stroke-width="${Math.min(k, 1.4).toFixed(2)}"/>${one(o.rel2, o.in2 ?? o.compass, true)}${one(rel, o.in ?? o.compass, false)}</svg>`;
}
// one small arrow in a track (down = offshore); onshore gets an open head so the three kinds differ in shape too
export function arrow(x, y, rel, k, op = 1, sc = 1) {
  const col = k === 'off' ? C.deep : k === 'cross' ? C.cross : C.on;
  const head = k === 'on' ? `<path d="M0,8 l-3.4,-5.4 h6.8Z" fill="${C.white}" stroke="${col}" stroke-width="1.4" stroke-linejoin="round"/>`
    : `<path d="M0,8.4 l-3.7,-5.7 h7.4Z" fill="${col}"/>`;
  return `<g transform="translate(${x.toFixed(1)},${y}) rotate(${(rel ?? 0).toFixed(1)}) scale(${sc.toFixed(2)})" opacity="${op}"><line x1="0" y1="-7" x2="0" y2="${k === 'on' ? 2.4 : 3}" stroke="${col}" stroke-width="1.8" stroke-linecap="round"/>${head}</g>`;
}
// a standalone arrow (legends): an svg of its own
export const arrowSvg = (rel, k) => `<svg width="20" height="20" viewBox="-10 -10 20 20" aria-hidden="true">${arrow(0, -1, rel, k)}</svg>`;


// ---------- small marks ----------
// row mini curve: the day's score 06-18 with the row's window shaded
export function mini(hours, win, w = 52, h = 20) {
  const day = hours.filter(x => x.light && x.score != null && x.hr >= 6 && x.hr <= 18);
  const x = hr => 1 + (hr - 6) / 12 * (w - 2), y = s => 2 + (1 - s / 10) * (h - 2);
  const pts = day.map(d => [x(d.hr), y(d.score)]);
  if (pts.length < 2) return `<svg class="mini" width="${w}" height="${h}" aria-hidden="true"></svg>`;
  const line = mono(pts), area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h} L${pts[0][0].toFixed(1)},${h}Z`;
  const shade = win ? `<path d="M${x(win[0]).toFixed(1)},0 H${x(win[1]).toFixed(1)} V${h} H${x(win[0]).toFixed(1)}Z" fill="${C.mid}" fill-opacity=".1"/>` : '';
  return `<svg class="mini" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${shade}<path d="${area}" fill="${C.mid}" fill-opacity=".12"/><path d="${line}" fill="none" stroke="${C.deep}" stroke-width="1.5"/></svg>`;
}
// day strip bar: height = the day's best score; trend days hatched; selected deep
export function dayBar(score, { on = false, trend = false, w = 8, H = 34 } = {}) {
  const h = score == null ? 0 : Math.max(4, score / 10 * H), p = id('db');
  if (!h) return `<svg width="${w + 2}" height="${H}" aria-hidden="true"><rect x="1" y="${H - 2}" width="${w}" height="2" rx="1" fill="${C.ink4}" fill-opacity=".5"/></svg>`;
  return `<svg width="${w + 2}" height="${H}" viewBox="0 0 ${w + 2} ${H}" aria-hidden="true">${trend
    ? `<defs><pattern id="${p}" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="${on ? C.deep : C.mid}" stroke-opacity=".6" stroke-width="1.1"/></pattern></defs>
       <rect x="1.5" y="${H - h + .5}" width="${w - 1}" height="${h - 1}" rx="${w / 2}" fill="url(#${p})" stroke="${on ? C.deep : C.mid}" stroke-opacity="${on ? 1 : .55}"/>`
    : `<rect x="1" y="${H - h}" width="${w}" height="${h}" rx="${w / 2}" fill="${on ? C.deep : C.mid}" fill-opacity="${on ? 1 : .32}"/>`}</svg>`;
}
// a banded horizontal scale with a marker (sheets): stops [[upper, colour]], labels per band
export function scale(stops, labels, mark, w, fmt = null) {
  const max = stops[stops.length - 1][0];
  let s = `<svg class="tracks" width="${w}" height="60" viewBox="0 0 ${w} 60" aria-hidden="true">`, a = 0;
  stops.forEach(([b, col], i) => {
    const x0 = a / max * w, x1 = b / max * w;
    s += `<rect x="${x0 + 1}" y="16" width="${Math.max(0, x1 - x0 - 2)}" height="10" rx="3" fill="${col}"/>`;
    const tw = textW(labels[i], 11, 650), cx = clampX((x0 + x1) / 2, tw / 2, 0, w);
    s += `<text x="${cx}" y="50" text-anchor="middle" class="sl">${labels[i]}</text>`; a = b;   // clear of the marker (y 29-36)
  });
  stops.slice(0, -1).forEach(([b]) => { s += `<text x="${b / max * w}" y="10" text-anchor="middle" class="kn">${fmt ? fmt(b) : b}</text>`; });
  if (mark != null) { const x = Math.max(4, Math.min(w - 4, Math.min(mark, max) / max * w)); s += `<path d="M${x.toFixed(1)},29 l-4,7 h8Z" fill="${C.ink}"/>`; }
  return s + '</svg>';
}
export { f1, hh };

// ---------- track scales (V16 owner: "on the side show the height, like a normal graph") ----------
// One scale per spot for all its days, so swiping days compares like with like, on the TIGHTEST round maximum that covers the
// spot's days (manager review: loose scales squashed the data at the bottom): waves (break height, or the open-ocean swell for an
// unrated spot) and wind on round maxima, the tide on a round amplitude around the mean. views: the spot's day views
// ({hours, rated}); trendFrom: first day index of the trend tier (wider height ranges); o.h0 / o.h1: only the hours drawn count.
// the round maxima per unit live in units.js (niceMax)
// o.light: only daylight hours count (the board, which draws first to last light); otherwise every hour (the spot screen draws
// the whole day, v40)
export function trackScale(views, trendFrom = 99, o = {}) {
  const h0 = o.h0 ?? 0, h1 = o.h1 ?? 24, lightOnly = !!o.light;
  let wv = 0, kv = 0, tv = 0;
  views.forEach((v, d) => (v?.hours || []).forEach(h => {
    if (h.sea != null) tv = Math.max(tv, Math.abs(h.sea));   // the tide over every hour: the scrolling cards draw some night too
    if (h.hr < h0 || h.hr > h1) return;
    // the waves scale is daylight only (the night hours are drawn clipped to it); wind follows o.light
    if (h.light !== false) {
    const r = v.rated === false ? (h.swH == null ? null : [h.swH, h.swH]) : h.hb == null ? null : hRange(h.hb, d >= trendFrom);
    if (r) wv = Math.max(wv, r[1]);
    }
    if (h.wind != null && !(lightOnly && h.light === false)) kv = Math.max(kv, h.wind);
  }));
  return { wmax: U.niceMax('h', wv), kmax: U.niceMax('w', kv), tamp: U.niceMax('t', tv) };   // base units, on round numbers of the shown unit
}
// round tick values from 0 to max: the smallest step giving at most 3 intervals that land exactly on max
export function ticksTo(max, kind = null) {
  if (kind) return U.ticks(kind, max);   // round ticks of the shown unit, as base positions
  const st = [.25, .5, 1, 2, 2.5, 5, 10, 20, 25, 40, 50].find(x => max / x <= 3 + 1e-9 && Math.abs(max / x - Math.round(max / x)) < 1e-9) ?? max;
  const out = []; for (let v = 0; v <= max + 1e-9; v += st) out.push(+v.toFixed(2)); return out;
}
const tickTxt = v => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(+v.toFixed(2)));
const tickIn = kind => v => tickTxt(U.tickValue(kind, v));   // a base position -> the number printed in the shown unit

// ---------- day tracks as four cards (the board day card and the spot screen) ----------
// o: { w, hours, h0, h1, off, win: {from,to} | null, weak, tide: {highs, lows}, trend, scale: trackScale(...), sun, rated }.
// Each track has a vertical scale (light grey ticks, faint grid lines; the unit is in the card's name), so values read off it like
// an ordinary chart; the score keeps its value at the 3-hourly ticks, the tide its highs and lows. No night shading (owner, v40:
// the light look everywhere): o.marks, hours (first and last light), get a hairline each; the score is drawn in daylight only;
// o.rated false (facing unknown) drops the score track and draws the open-ocean swell; wind arrows then use the compass.
// Fitted (the board): every track fits the card width w, the scale labels inside each svg, one shared hour axis below.
// o.scroll {pxh, padL, padR} (the spot screen, P): each track is its own wide chart at pxh px per hour, padded at both ends so
// the first and last hour can reach the card's fixed marker; it carries its own hour axis at the bottom (class "hx", data-h), and
// its scale is a separate gutter svg (gutters.{score,…}) that stays put while the chart scrolls beside it. Returns ys, the value
// to y functions, and AXH, the hour axis height, for the overlay.
export const AXW = 34;   // the scale's gutter: "+1.5" at 12.5 px
export const AXH = 26;   // a scrolling chart's own hour axis
export const TRK_H = { score: 76, waves: 56, wind: 88, tide: 76, scoreTop: 20, windTop: 28 };   // v58: compact plots (scoreTop, windTop: the plot's own top margins for the score and the wind arrows' row)
// Zoom (v41): Detail (the default) scrolls; "Whole day" fits 00:00-24:00 in the plot (vw px) with a small pad at both ends and
// moves the marker instead. Pure, so the tests can check the geometry the spot screen uses.
export const zoomOf = prefs => (prefs && prefs.zoom === 'day' ? 'day' : 'detail');
// The board's hour range per zoom (v54, pinch on Home): Detail first light to last light (at least to the best window's end),
// Whole day 00-24. Pure, so the tests can check what the board draws.
export const boardRange = (zoom, sun, to = 0) => (zoom === 'day' ? { h0: 0, h1: 24 } : { h0: Math.floor(sun?.dawn ?? 6), h1: Math.max(Math.ceil(sun?.dusk ?? 18), to) });
export const ZOOM_PAD = 10;
export const dayZoom = vw => ({ pxh: (vw - 2 * ZOOM_PAD) / 24, pad: ZOOM_PAD });
export const hourAtX = (x, { pxh, pad }, h0 = 0, h1 = 24) => Math.min(h1, Math.max(h0, Math.round(h0 + (x - pad) / pxh)));
// the pills beside a moving marker at m in a card W wide: the time pill centred on it, the value pill right of it, or left
// of it when it would not fit; both kept inside the card
export const timePillX = (m, w, W) => Math.min(W - w / 2, Math.max(w / 2, m));
export const valuePillX = (m, w, W) => (m + 8 + w <= W ? m + 8 : Math.max(0, m - 8 - w));
export function boardTracks(o) {
  const { h0, h1, off = null, win = null, weak = false, trend = false, rated = true, marks = [], scroll = null, now = null } = o;   // now: the current hour (fractional), a hairline on today's cards (v59)
  const sc0 = o.scale || trackScale([{ hours: o.hours, rated }], trend ? 0 : 99);
  const PL = scroll ? scroll.padL : AXW + 12, PR = scroll ? scroll.padR : 14;
  const w = scroll ? Math.round(PL + PR + (h1 - h0) * scroll.pxh) : o.w;
  const X = hr => PL + (hr - h0) / (h1 - h0) * (w - PL - PR), st = (X(h1) - X(h0)) / (h1 - h0), x0 = scroll ? 0 : AXW;
  const hours = o.hours.filter(h => h.hr >= h0 && h.hr <= h1);
  const at = hr => hours.find(h => h.hr === hr);
  const xw0 = win ? X(win.from) : 0, xw1 = win ? X(win.to) : 0;
  const all = []; for (let h = Math.ceil(h0 / 3) * 3; h <= h1; h += 3) all.push(h);
  // tick values need about 44 px each (e.g. "7.8" plus room): on a narrow card keep every other tick
  const ticks = (X(all[1]) - X(all[0])) >= 48 ? all : all.filter((_, i) => i % 2 === 0);
  const hx = scroll ? (st >= 34 ? Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i) : all) : [];   // the scrolling chart's hour labels
  const AH = scroll ? AXH : 0;
  const colW = H => (win && !weak ? `<rect x="${xw0}" y="0" width="${Math.max(0, xw1 - xw0)}" height="${H}" fill="${C.mid}" fill-opacity=".07"/>` : '');
  const grid = H => all.map(h => `<line x1="${X(h)}" x2="${X(h)}" y1="0" y2="${H}" stroke="${C.grid}"/>`).join('');
  // first and last light: a hairline each, nothing else for night
  const night = H => marks.filter(m => m != null && X(m) > x0 && X(m) < w).map(m => `<line class="lt" x1="${X(m).toFixed(1)}" x2="${X(m).toFixed(1)}" y1="0" y2="${H}" stroke="${C.ink}" stroke-opacity=".3" stroke-width="1"/>`).join('');
  const nowLine = H => (now != null && now >= h0 && now <= h1 ? `<line class="nowl" x1="${X(now).toFixed(1)}" x2="${X(now).toFixed(1)}" y1="0" y2="${H}" stroke="${C.deep}" stroke-opacity=".5" stroke-width=".75"/>` : '');
  const hlab = h => (h < 0 ? h + 24 : h > 24 ? h - 24 : h);   // the neighbouring days' hours, run on past 0 and 24
  // the scale: faint lines across the plot at each tick; the labels in the gutter (inside the svg when fitted, a separate svg when scrolling)
  const lines = (vals, y, noLine = null) => vals.map(v => (v === noLine ? '' : `<line x1="${x0}" x2="${w}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="${C.grid}"/>`)).join('');
  // v58: the compact plots leave about 13 px between some ticks: the first and the top label always show (they give the scale), a
  // middle one only 16 px or more from both its kept neighbour below and the top (the grid lines stay), so the 12.5 px numbers never overlap
  const labels = (vals, y, label = tickTxt) => { const n = vals.length, top = n ? y(vals[n - 1]) : 0; let last = null;
    return vals.filter((v, i) => { const yy = y(v);
      if (i > 0 && i < n - 1 && (Math.abs(yy - last) < 14 || Math.abs(yy - top) < 14)) return false; last = yy; return true; })
      .map(v => `<text x="${AXW - 6}" y="${(y(v) + 4.5).toFixed(1)}" text-anchor="end" class="yl">${label(v)}</text>`).join(''); };
  const gutters = {};
  const hourAxis = H => (scroll ? `<line x1="${X(h0)}" x2="${X(h1)}" y1="${H + .5}" y2="${H + .5}" stroke="${C.grid}"/>` + hx.map(h => `<text x="${X(h).toFixed(1)}" y="${H + 18}" text-anchor="middle" class="ax hx" data-h="${h}">${hlab(h)}</text>`).join('') : '');
  const svg = (k, H, vals, y, body, label, noLine) => {
    if (scroll) gutters[k] = `<svg class="tracks gut" width="${AXW}" height="${H + AH}" viewBox="0 0 ${AXW} ${H + AH}" aria-hidden="true">${labels(vals, y, label)}</svg>`;
    return `<svg class="tracks" width="${w}" height="${H + AH}" viewBox="0 0 ${w} ${H + AH}" aria-hidden="true" data-track="${k}">${night(H)}${colW(H)}${grid(H)}${lines(vals, y, noLine)}${scroll ? '' : labels(vals, y, label)}${body}${nowLine(H)}${hourAxis(H)}</svg>`;
  };
  const tv = (x, y, t, used, halo = true) => {   // a value at a tick, centred on it, kept inside the plot and clear of earlier labels
    const tw = textW(t, 12.5, 650), cx = clampX(x, tw / 2, x0, w);
    // the box is the glyphs' real extent (12.5 px: about 10 above the baseline, 3 below) plus a little air
    if (used.some(([a, b, c, d]) => cx - tw / 2 < b + 3 && cx + tw / 2 > a - 3 && y - 13 < d && y + 3 > c)) return '';
    used.push([cx - tw / 2, cx + tw / 2, y - 13, y + 3]);
    return `<text x="${cx.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="tv${halo ? ' halo' : ''}">${t}</text>`;
  };
  const ys = {};

  // score: the curve (window filled) on a 0-10 scale, the score to one decimal above it at each tick; daylight only: each day's
  // line starts at its first daylight hour and stops at the end of its last, with a dot at both ends (run-on days are separate)
  let score = '';
  if (rated) {
    const H = TRK_H.score, top = TRK_H.scoreTop, sy = ys.score = s => top + (1 - s / 10) * (H - top - 8), base = sy(0), used = [];
    const g = id('sg'), cl = id('sc');
    let b = `<defs><linearGradient id="${g}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--c-mid);stop-opacity:.22"/><stop offset="1" style="stop-color:var(--c-mid);stop-opacity:.02"/></linearGradient>
      <clipPath id="${cl}"><rect x="${xw0}" y="0" width="${Math.max(0, xw1 - xw0)}" height="${H}"/></clipPath></defs>`;
    runs(hours, h => (h.light && h.score != null ? [X(h.hr), sy(h.score), h.hr] : null)).forEach(pts => {
      // an hour's score covers that hour: the line runs flat to the end of the last daylight hour (as the window column does)
      const [xl, yl, hl] = pts[pts.length - 1]; if (hl + 1 <= h1) pts = [...pts, [X(hl + 1), yl]];
      pts = pts.map(([x, y]) => [x, y]);
      const line = mono(pts), area = pts.length > 1 ? `${line} L${pts[pts.length - 1][0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base}Z` : '';
      b += `${area ? `<path d="${area}" fill="url(#${g})"/>` : ''}${win && !weak && area ? `<path d="${area}" fill="${C.mid}" fill-opacity=".5" clip-path="url(#${cl})"/>` : ''}
        ${pts.length > 1 ? `<path d="${line}" fill="none" stroke="${C.deep}" stroke-width="2.8" stroke-linecap="round"/>` : ''}`
        + [pts[0], pts[pts.length - 1]].map(([x, y]) => `<circle class="se" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${C.deep}"/>`).join('');
    });
    ticks.forEach(hr => { const h = at(hr); if (!h || !h.light || h.score == null) return;
      const y = sy(h.score);
      b += `<circle cx="${X(hr)}" cy="${y.toFixed(1)}" r="3.6" fill="${C.white}" stroke="${C.deep}" stroke-width="2"/>` + tv(X(hr), Math.max(13, y - 9), n1(h.score), used, false); });   // the score's numbers carry no white stroke (owner)
    score = svg('score', H, [0, 5, 10], sy, b);
  }

  // waves: one smooth swell profile (the swell height for an unrated spot): a monotone curve along the high estimate with a soft
  // fill down to the baseline, the low estimate as a stronger fill up to its own curve; an hour without a forecast is a gap
  let waves = '', wavePt = () => null;
  {
    const H = TRK_H.waves, top = 10, base = H - 8, wmax = sc0.wmax, hy = ys.waves = m => base - Math.max(0, Math.min(m, wmax)) / wmax * (base - top);
    const rg = h => (rated ? (h.hb == null ? null : hRange(h.hb, trend)) : h.swH == null ? null : [h.swH, h.swH]);
    wavePt = hr => { const h = at(hr), r = h && rg(h); return r ? [X(hr), hy(r[1])] : null; };
    const g = id('wg'), cl = id('wc'), mid = (o, op) => `fill="${C.mid}" fill-opacity="${op}"`, win1 = win && !weak && xw1 > xw0;
    let b = `<defs><linearGradient id="${g}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--c-mid);stop-opacity:.26"/><stop offset="1" style="stop-color:var(--c-mid);stop-opacity:.06"/></linearGradient>
      <clipPath id="${cl}"><rect x="${xw0}" y="0" width="${Math.max(0, xw1 - xw0)}" height="${H}"/></clipPath></defs>`;
    runs(hours, h => { const r = rg(h); return r ? [X(h.hr), hy(r[1]), hy(r[0]), r[0] < r[1] - 1e-9] : null; }).forEach(pts => {
      const sh = waveShape(pts, base), band = pts.some(p => p[3]);
      if (!sh) { const [x, y] = pts[0]; b += `<rect x="${(x - 2.5).toFixed(1)}" y="${y.toFixed(1)}" width="5" height="${Math.max(0, base - y).toFixed(1)}" rx="2.5" ${mid(0, .3)}/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="${C.deep}"/>`; return; }
      b += `<path d="${sh.areaHi}" fill="url(#${g})"/>${band ? `<path d="${sh.areaLo}" ${mid(0, .3)}/>` : ''}`
        + (win1 ? `<g clip-path="url(#${cl})"><path d="${sh.areaHi}" ${mid(0, .16)}/>${band ? `<path d="${sh.areaLo}" ${mid(0, .3)}/>` : ''}</g>` : '')
        + `${band ? `<path d="${sh.lo}" fill="none" stroke="${C.mid}" stroke-opacity=".75" stroke-width="1.4" stroke-linecap="round"/>` : ''}<path d="${sh.hi}" fill="none" stroke="${C.deep}" stroke-width="2.4" stroke-linecap="round"/>`;
    });
    b += `<circle class="wsel" r="4.6" cx="0" cy="0" fill="${C.white}" stroke="${C.deep}" stroke-width="2.4" style="display:none"/>`;   // the hour under the marker (spot.js moves it)
    waves = svg('waves', H, ticksTo(wmax, 'h'), hy, b, tickIn('h'));
  }

  // wind: one arrow per hour in a row along the top (all at full strength), the speed as a line on the spot's knot scale below it
  let wind = '';
  {
    const H = TRK_H.wind, top = TRK_H.windTop, base = H - 8, kmax = sc0.kmax, ky = ys.wind = k => base - Math.min(k, kmax) / kmax * (base - top), sc = Math.min(1.35, st / 16);
    let b = '';
    hours.filter(h => h.wind != null).forEach(h => { b += arrow(X(h.hr), 14, (off != null ? relOf(h.windD, off) : h.windD) ?? 0, rated ? kindOf(h.wind, h.windKind) : 'cross', 1, sc); });
    runs(hours, h => (h.wind == null ? null : [X(h.hr), ky(h.wind)])).forEach(r => { b += `<path d="${mono(r)}" fill="none" stroke="${C.deep}" stroke-width="2.2" stroke-linecap="round" stroke-opacity=".8"/>`; });
    wind = svg('wind', H, ticksTo(kmax, 'w'), ky, b, tickIn('w'));
  }

  // tide: sea level vs mean on the spot's round amplitude, the mean (0) dashed, extremes with time and height
  let tide = '';
  {
    const th = hours.filter(h => h.sea != null), H = TRK_H.tide;
    if (th.length > 3) {
      const amp = sc0.tamp, ty = ys.tide = s => 24 + (1 - (Math.max(-amp, Math.min(amp, s)) + amp) / (2 * amp)) * (H - 48), used = [];   // 24 above: a high's label; 24 below: a low's
      let b = `<line x1="${x0}" x2="${w}" y1="${ty(0).toFixed(1)}" y2="${ty(0).toFixed(1)}" stroke="${C.ink}" stroke-opacity=".18" stroke-dasharray="2 3"/>`;
      runs(hours, h => (h.sea == null ? null : [X(h.hr), ty(h.sea)])).forEach(r => { b += `<path d="${mono(r)}" fill="none" stroke="${C.aqua}" stroke-width="2.4" stroke-linecap="round"/>`; });
      [...(o.tide?.highs || []), ...(o.tide?.lows || [])].filter(e => e.hr >= h0 + .3 && e.hr <= h1 - .3).sort((a, b) => a.hr - b.hr).forEach(e => {
        const x = X(e.hr), yy = ty(e.sea), up = e.sea > 0;
        b += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="3.8" fill="${C.white}" stroke="${C.aqua}" stroke-width="2.2"/>` + tv(x, up ? Math.max(14, yy - 9) : Math.min(H - 3, yy + 19), `${hhmm(e.hr)} ${up ? '+' : ''}${U.hv(e.sea)} ${U.hUnit()}`, used);
      });
      tide = svg('tide', H, [amp, 0, -amp], ty, b, v => (v > 0 ? '+' : '') + tickIn('t')(v), 0);   // the mean keeps its dashed line
    } else tide = `<p class="trk-none">${trend ? 'Not forecast this far out' : 'Not forecast'}</p>`;
  }

  // fitted: one shared hour axis under the four cards
  const axis = scroll ? '' : `<svg class="tracks" width="${w}" height="18" viewBox="0 0 ${w} 18" aria-hidden="true">${all.map(h => `<text x="${X(h)}" y="14" text-anchor="middle" class="ax">${h}</text>`).join('')}</svg>`;
  return { score, waves, wind, tide, axis, gutters, ys, X, w, st, h0, h1, wavePt };
}
