// V16 drawing kit: pure functions, data and widths in, SVG strings out (no DOM except an optional canvas for text widths).
// Every chart is drawn at the real width of its card, so text never scales. Colours are the --c-* / --r* tokens of tokens.css.
// Wind is drawn against the coast: on a dial the hatched half is land, the plain half sea, and an arrow pointing DOWN blows
// from the land out to sea (offshore). rel = wind-from bearing minus the spot's offshore bearing (facing + 180).
import { rid, range as hRange, windCls } from '../rating.js';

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
// signed metres to one decimal; never "-0.0"
export const sgn1 = x => { const r = Math.round(x * 10) / 10 || 0; return `${r > 0 ? '+' : ''}${r.toFixed(1)}`; };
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

// ---------- wind ----------
// 'off' (offshore and glassy: deep, solid), 'cross' (clear blue, solid), 'on' (grey, open head)
export const kindOf = (kn, kind) => { const c = windCls(kn, kind); return c === 'offshore' || c === 'glassy' ? 'off' : c === 'cross' ? 'cross' : 'on'; };
// arrow rotation for a spot: 0 = straight down = straight offshore
export const relOf = (windFrom, offshore) => (windFrom == null || offshore == null ? null : norm(windFrom - offshore));
// The wind dial. rel: as relOf, or null (no arrow). o.compass: no coast known, so north is up and there is no land half
// (rel is then the wind-from bearing itself). o.band: white version for the sea band.
export function dial(rel, s, o = {}) {
  const r = s / 2 - 1, d = id('d'), big = s >= 30, L = r - (big ? 4 : 3), head = big ? 5 : 3.6;
  const ink = o.band ? C.white : C.ink, arrow = o.band ? C.white : C.ink;
  const land = o.band ? 'rgba(255,255,255,.14)' : C.land, sea = o.band ? 'rgba(170,236,255,.5)' : C.sea;
  const body = o.compass
    ? `<circle r="${r}" fill="${o.band ? 'rgba(255,255,255,.14)' : 'var(--fill)'}"/><path d="M0,${-r + 1.5} l-2.2,3.4 h4.4Z" fill="${ink}" fill-opacity=".6"/>`
    : `<defs><clipPath id="${d}c"><circle r="${r}"/></clipPath>
      <pattern id="${d}h" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="3" stroke="${ink}" stroke-opacity="${o.band ? .55 : .38}" stroke-width="1"/></pattern></defs>
      <g clip-path="url(#${d}c)"><rect x="${-s}" y="${-s}" width="${2 * s}" height="${s}" fill="${land}"/><rect x="${-s}" y="${-s}" width="${2 * s}" height="${s}" fill="url(#${d}h)"/>
        <rect x="${-s}" y="0" width="${2 * s}" height="${s}" fill="${sea}"/></g>
      <line x1="${-r}" x2="${r}" y1="0" y2="0" stroke="${ink}" stroke-opacity=".55" stroke-width="1.1"/>`;
  const arr = rel == null ? '' : `<g transform="rotate(${rel.toFixed(1)})"><line x1="0" y1="${-L}" x2="0" y2="${L - head}" stroke="${arrow}" stroke-width="${big ? 2.2 : 1.7}" stroke-linecap="round"/>
        <path d="M0,${L + .5} l${-head * .8},${-head * 1.3} l${head * 1.6},0Z" fill="${arrow}"/></g>`;
  return `<svg class="dial" width="${s}" height="${s}" viewBox="${-s / 2} ${-s / 2} ${s} ${s}" aria-hidden="true">${body}
    <circle r="${r - .5}" fill="none" stroke="${ink}" stroke-opacity="${o.band ? .5 : .22}" stroke-width="1"/>${arr}</svg>`;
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
export function scale(stops, labels, mark, w) {
  const max = stops[stops.length - 1][0];
  let s = `<svg class="tracks" width="${w}" height="60" viewBox="0 0 ${w} 60" aria-hidden="true">`, a = 0;
  stops.forEach(([b, col], i) => {
    const x0 = a / max * w, x1 = b / max * w;
    s += `<rect x="${x0 + 1}" y="16" width="${Math.max(0, x1 - x0 - 2)}" height="10" rx="3" fill="${col}"/>`;
    const tw = textW(labels[i], 11, 650), cx = clampX((x0 + x1) / 2, tw / 2, 0, w);
    s += `<text x="${cx}" y="50" text-anchor="middle" class="sl">${labels[i]}</text>`; a = b;   // clear of the marker (y 29-36)
  });
  stops.slice(0, -1).forEach(([b]) => { s += `<text x="${b / max * w}" y="10" text-anchor="middle" class="kn">${b}</text>`; });
  if (mark != null) { const x = Math.max(4, Math.min(w - 4, Math.min(mark, max) / max * w)); s += `<path d="M${x.toFixed(1)},29 l-4,7 h8Z" fill="${C.ink}"/>`; }
  return s + '</svg>';
}
export { f1, hh };

// ---------- board day card, separated tracks (V16 owner feedback): one svg per track on one shared X, values at the ticks ----------
// o: { w, hours, h0, h1, off, win: {from,to} | null, weak, tide: {highs, lows}, trend }. Returns { score, waves, wind, tide, axis } svg
// strings (same width, same X, so the best-window column lines up whether they sit in one card or four). Track names and
// headline numbers are HTML above each svg (board.js); here only the marks and the tick values, each value with its unit.
// Also the spot screen's day graph (V16 I): o.cursor {hr, at?, label} draws one line through every track (same X in every card)
// and a time pill on the axis; o.sun shades the night; o.rated false (facing unknown) drops the score track and draws the
// open-ocean swell instead of break height; wind arrows then use the compass (no coast known).
export function boardTracks(o) {
  const { w, h0, h1, off = null, win = null, weak = false, trend = false, rated = true, cursor = null, sun = null } = o;
  const P = 18, X = hr => P + (hr - h0) / (h1 - h0) * (w - 2 * P), st = (X(h1) - X(h0)) / (h1 - h0);
  const hours = o.hours.filter(h => h.hr >= h0 && h.hr <= h1), light = hours.filter(h => h.light);
  const at = hr => hours.find(h => h.hr === hr);
  const xw0 = win ? X(win.from) : 0, xw1 = win ? X(win.to) : 0;
  const xc = cursor ? X(Math.max(h0, Math.min(h1, cursor.at ?? cursor.hr))) : null;
  const all = []; for (let h = Math.ceil(h0 / 3) * 3; h <= h1; h += 3) all.push(h);
  // tick values need about 40 px each (e.g. "1.4 m", "12 kn" at 11 px): on a narrow card keep every other tick
  const ticks = (X(all[1]) - X(all[0])) >= 44 ? all : all.filter((_, i) => i % 2 === 0);
  const colW = win && !weak ? `<rect x="${xw0}" y="0" width="${Math.max(0, xw1 - xw0)}" height="100%" fill="${C.mid}" fill-opacity=".07"/>` : '';
  const grid = H => all.map(h => `<line x1="${X(h)}" x2="${X(h)}" y1="0" y2="${H}" stroke="${C.grid}"/>`).join('');
  const night = H => (sun?.rise == null || sun?.set == null ? '' : [[X(h0) - P, Math.max(X(h0) - P, X(sun.rise))], [Math.min(X(h1) + P, X(sun.set)), X(h1) + P]]
    .map(([a, b]) => (b > a ? `<rect x="${a.toFixed(1)}" y="0" width="${(b - a).toFixed(1)}" height="${H}" fill="${C.shade}"/>` : '')).join(''));
  const curLine = H => (xc == null ? '' : `<line class="cur" x1="${xc.toFixed(1)}" x2="${xc.toFixed(1)}" y1="0" y2="${H}" stroke="${C.ink}" stroke-width="1.3"/>`);
  const svg = (H, body, label) => `<svg class="tracks" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true"${label ? ` data-track="${label}"` : ''}>${night(H)}${colW}${grid(H)}${body}${curLine(H)}</svg>`;
  const tv = (x, y, t, used) => {   // a tick value, centred on its tick, kept inside the svg and off earlier marks
    const tw = textW(t, 11, 650), cx = clampX(x, tw / 2, 0, w);
    if (xc != null && cx - tw / 2 - 7 < xc && cx + tw / 2 + 7 > xc) return '';   // the cursor would cross it or touch it (7 px clear): the header has that hour
    if (used && used.some(([a, b, c, d]) => cx - tw / 2 < b + 3 && cx + tw / 2 > a - 3 && y - 10 < d && y + 1 > c)) return '';
    used?.push([cx - tw / 2, cx + tw / 2, y - 10, y + 1]);
    return `<text x="${cx.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="tv">${t}</text>`;
  };

  // score: the curve (window filled), the score to one decimal above it at each tick
  let score = '';
  if (rated) {
    const H = 78, top = 18, sy = s => top + (1 - s / 10) * (H - top - 4), base = H - 2, used = [];
    const sc = light.filter(h => h.score != null), pts = sc.map(h => [X(h.hr), sy(h.score)]);
    if (pts.length) { const xe = X(sc[sc.length - 1].hr + 1); if (xe <= X(h1) + .5 && xe > pts[pts.length - 1][0]) pts.push([xe, pts[pts.length - 1][1]]); }
    const g = id('sg'), cl = id('sc'), line = mono(pts);
    const area = pts.length > 1 ? `${line} L${pts[pts.length - 1][0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base}Z` : '';
    let b = `<defs><linearGradient id="${g}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--c-mid);stop-opacity:.22"/><stop offset="1" style="stop-color:var(--c-mid);stop-opacity:.02"/></linearGradient>
      <clipPath id="${cl}"><rect x="${xw0}" y="0" width="${Math.max(0, xw1 - xw0)}" height="${H}"/></clipPath></defs>
      ${area ? `<path d="${area}" fill="url(#${g})"/>` : ''}${win && !weak && area ? `<path d="${area}" fill="${C.mid}" fill-opacity=".5" clip-path="url(#${cl})"/>` : ''}
      ${line ? `<path d="${line}" fill="none" stroke="${C.deep}" stroke-width="2.2" stroke-linecap="round"/>` : ''}`;
    ticks.forEach(hr => { const h = at(hr); if (!h || !h.light || h.score == null) return;
      const y = sy(h.score);
      b += `<circle cx="${X(hr)}" cy="${y.toFixed(1)}" r="2.6" fill="${C.white}" stroke="${C.deep}" stroke-width="1.5"/>` + tv(X(hr), Math.max(11, y - 7), n1(h.score), used); });
    score = svg(H, b, 'score');
  }

  // waves: break height per daylight hour as a range bar, the top of the range in m under the bars at each tick
  let waves = '';
  {
    const H = 58, BH = 36, rg = h => (rated ? (h.hb == null ? null : hRange(h.hb, trend)) : h.swH == null ? null : [h.swH, h.swH]), used = [];
    const ymax = Math.max(1.2, Math.ceil(Math.max(1, ...light.map(h => rg(h)?.[1] ?? 0)) * 1.15 * 4) / 4), hy = m => 4 + BH - m / ymax * (BH - 4);
    const bw = Math.min(8, st * .55);
    let b = '';
    light.forEach(h => { const r = rg(h); if (!r) return;
      const x = X(h.hr), inWin = win && h.hr >= win.from && h.hr < win.to;
      b += `<rect x="${(x - bw / 2).toFixed(1)}" y="${hy(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(hy(0) - hy(r[1])).toFixed(1)}" rx="2.5" fill="${C.mid}" fill-opacity="${inWin && !weak ? .2 : .1}"/>
        <rect x="${(x - bw / 2).toFixed(1)}" y="${hy(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(3, hy(r[0]) - hy(r[1])).toFixed(1)}" rx="2.5" fill="${C.mid}" fill-opacity="${inWin && !weak ? .9 : .4}"/>`; });
    // the same range the header shows (e.g. "1.0-1.4 m"); fewer ticks if two ranges would not fit side by side
    const lab = r => (rated ? `${trend ? '~' : ''}${n1(r[0])}-${n1(r[1])} m` : `${n1(r[0])} m`), need = textW(lab([8.8, 8.8]), 11, 650) + 24;   // + room for the end ranges, which are pulled in from the card edge
    const wt = (X(ticks[1] ?? ticks[0]) - X(ticks[0])) >= need ? ticks : all.filter((_, i) => i % 2 === 0);
    const tl = wt.map(hr => { const h = at(hr), r = h && h.light && rg(h); return r ? [hr, lab(r)] : null; }).filter(Boolean);
    // every shown value the same: one label, at the tick nearest the middle of the daylight, is enough
    const mid = light.length ? (light[0].hr + light[light.length - 1].hr) / 2 : (h0 + h1) / 2;
    (tl.length > 1 && tl.every(([, t]) => t === tl[0][1]) ? [tl.reduce((a, x) => (Math.abs(x[0] - mid) < Math.abs(a[0] - mid) ? x : a))] : tl).forEach(([hr, t]) => { b += tv(X(hr), H - 4, t, used); });
    waves = svg(H, b, 'waves');
  }

  // wind: one arrow per hour (night faded), the speed in kn under the arrow at each tick
  let wind = '';
  {
    const H = 46, used = [], sc = Math.min(1, st / 20);
    let b = '';
    hours.filter(h => h.wind != null).forEach(h => { b += arrow(X(h.hr), 10, (off != null ? relOf(h.windD, off) : h.windD) ?? 0, rated ? kindOf(h.wind, h.windKind) : 'cross', h.light ? 1 : .45, sc); });
    ticks.forEach(hr => { const h = at(hr); if (h && h.wind != null) b += tv(X(hr), H - 6, `${Math.round(h.wind)} kn`, used); });
    wind = svg(H, b, 'wind');
  }

  // tide: sea level vs mean, dashed mean line, extremes with time and height
  let tide = '';
  {
    const th = hours.filter(h => h.sea != null), H = 52;
    if (th.length > 3) {
      const amp = Math.max(.5, ...th.map(h => Math.abs(h.sea))) * 1.08, ty = s => 20 + (1 - (s + amp) / (2 * amp)) * (H - 36), used = [];   // 20: room for a high's label above the line
      let b = `<line x1="${X(h0)}" x2="${X(h1)}" y1="${ty(0).toFixed(1)}" y2="${ty(0).toFixed(1)}" stroke="${C.ink}" stroke-opacity=".18" stroke-dasharray="2 3"/>`;
      runs(hours, h => (h.sea == null ? null : [X(h.hr), ty(h.sea)])).forEach(r => { b += `<path d="${mono(r)}" fill="none" stroke="${C.aqua}" stroke-width="1.8" stroke-linecap="round"/>`; });
      [...(o.tide?.highs || []), ...(o.tide?.lows || [])].filter(e => e.hr >= h0 + .3 && e.hr <= h1 - .3).sort((a, b) => a.hr - b.hr).forEach(e => {
        const x = X(e.hr), yy = ty(e.sea), up = e.sea > 0;
        b += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="3" fill="${C.white}" stroke="${C.aqua}" stroke-width="1.8"/>` + tv(x, up ? Math.max(12, yy - 7) : Math.min(H - 4, yy + 15), `${hhmm(e.hr)} ${up ? '+' : ''}${n1(e.sea)} m`, used);
      });
      tide = svg(H, b, 'tide');
    } else tide = `<p class="trk-none">${trend ? 'Not forecast this far out' : 'Not forecast'}</p>`;
  }

  // the shared time axis: hours at the ticks
  // with a cursor the axis carries its time pill; hour labels under the pill step aside
  const pw = cursor ? textW(cursor.label, 10.5, 700) + 16 : 0, px = cursor ? clampX(xc, pw / 2, 0, w) : 0, AH = cursor ? 22 : 16;
  const axis = `<svg class="tracks" width="${w}" height="${AH}" viewBox="0 0 ${w} ${AH}" aria-hidden="true">${all.filter(h => !cursor || Math.abs(X(h) - px) > pw / 2 + 8).map(h => `<text x="${X(h)}" y="${cursor ? 15 : 12}" text-anchor="middle" class="ax">${h}</text>`).join('')}${cursor
    ? `<rect x="${(px - pw / 2).toFixed(1)}" y="2" width="${pw.toFixed(1)}" height="18" rx="9" fill="${C.ink}"/><text x="${px.toFixed(1)}" y="15" text-anchor="middle" class="cp">${esc(cursor.label)}</text>` : ''}</svg>`;
  const hrAt = x => Math.max(h0, Math.min(h1, Math.round(h0 + (x - P) / (w - 2 * P) * (h1 - h0))));
  return { score, waves, wind, tide, axis, X, hrAt };
}
