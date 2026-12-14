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

// ---------- the day graph: score curve, surf or wave bars, wind, tide on one time axis ----------
// o: { w, hours (store hourView), h0, h1, mode: 'board' | 'spot', rated, off (offshore bearing or null), win: {from,to} | null,
//      weak (no window fill), tide: {highs, lows} | null, sun: {rise,set} | null, trend, cursor: {hr, x?, label} | null, winLabel }
export function dayGraph(o) {
  const { w, h0, h1, mode, rated = true, off = null, win = null, weak = false, trend = false } = o;
  const spotMode = mode === 'spot', GUT = 46, PAD = spotMode ? 6 : 4, PR = spotMode ? 6 : 10;
  const X = hr => GUT + PAD + (hr - h0) / (h1 - h0) * (w - GUT - PAD - PR);
  const st = (X(h1) - X(h0)) / (h1 - h0);
  const hours = o.hours.filter(h => h.hr >= h0 && h.hr <= h1);
  const light = hours.filter(h => h.light);
  const xw0 = win ? X(win.from) - (spotMode ? st / 2 : 0) : 0, xw1 = win ? X(win.to) - (spotMode ? st / 2 : 0) : 0;
  const cur = o.cursor, xc = cur ? X(cur.at ?? cur.hr) : null;   // cur.at: an exact time ("Now"), else the hour
  const near = (x, d) => xc != null && Math.abs(x - xc) < d;
  const top0 = cur ? 26 : 0;            // room for the cursor pill
  const T = [];
  let y = top0;
  const labels = [];                     // [x0, x1, y0, y1] of placed texts, to keep later ones apart
  const free = (x0, x1, y0, y1) => !labels.some(([a, b, c, d]) => x0 < b + 3 && x1 > a - 3 && y0 < d + 2 && y1 > c - 2);
  const put = (x0, x1, y0, y1) => labels.push([x0, x1, y0, y1]);

  // score (rated spots only)
  let scoreY = null;
  if (rated) {
    const SH = spotMode ? 78 : 92, sy = s => y + 8 + (1 - s / 10) * (SH - 8), base = y + SH;
    scoreY = sy;
    const sc = light.filter(h => h.score != null), pts = sc.map(h => [X(h.hr), sy(h.score)]);
    // each score holds for its whole hour: carry the last one to the end of that hour, so a window that runs to the
    // last daylight hour (e.g. 16-18) is filled to its end
    if (pts.length) { const xe = X(sc[sc.length - 1].hr + 1); if (xe <= w + .5 && xe > pts[pts.length - 1][0]) pts.push([xe, pts[pts.length - 1][1]]); }
    const g = id('sg'), cl = id('sc');
    const line = mono(pts);
    const area = pts.length > 1 ? `${line} L${pts[pts.length - 1][0].toFixed(1)},${base} L${pts[0][0].toFixed(1)},${base}Z` : '';
    T.push(`<defs><linearGradient id="${g}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" style="stop-color:var(--c-mid);stop-opacity:.22"/><stop offset="1" style="stop-color:var(--c-mid);stop-opacity:.02"/></linearGradient>
      <clipPath id="${cl}"><rect x="${xw0}" y="${y}" width="${Math.max(0, xw1 - xw0)}" height="${SH}"/></clipPath></defs>
      ${area ? `<path d="${area}" fill="url(#${g})"/>` : ''}
      ${win && !weak && area ? `<path d="${area}" fill="${C.mid}" fill-opacity=".5" clip-path="url(#${cl})"/>` : ''}
      ${line ? `<path d="${line}" fill="none" stroke="${C.deep}" stroke-width="2.2" stroke-linecap="round"/>` : ''}
      <text x="0" y="${y + 12}" class="tl">Score</text>`);
    put(0, textW('Score', 11, 700), y + 2, y + 13);
    if (win && o.winLabel) {
      // board: inside the window in white when it fits; else beside it. spot: "Best 10-12" beside the window, clear of the cursor.
      const t = o.winLabel, tw = textW(t, 11, 700), lastX = pts.length ? pts[pts.length - 1][0] : xw0, firstX = pts.length ? pts[0][0] : xw1;
      const fx0 = Math.max(xw0, firstX), fx1 = Math.min(xw1, lastX);   // the white label needs the filled area under it
      const inside = !spotMode && !weak && fx1 - fx0 >= tw + 8;
      if (inside) { T.push(`<text x="${(fx0 + fx1) / 2}" y="${base - 8}" text-anchor="middle" class="wl">${esc(t)}</text>`); }
      else {
        // weak day (board): no fill, so the grey label sits centred over the window at the top, where a low curve never reaches
        const wc = Math.max(GUT, Math.min(w - tw, (xw0 + xw1) / 2 - tw / 2));
        const ly = spotMode || weak ? y + 12 : base - 8, cands = weak ? [wc, xw1 + 5, xw0 - 5 - tw] : [xw1 + 5, xw0 - 5 - tw, Math.max(GUT, xw0)];
        let lx = cands.find(x => x >= GUT && x + tw <= w && !(xc != null && xc > x - 6 && xc < x + tw + 6) && free(x, x + tw, ly - 10, ly + 1));
        const clear = (x, ww) => x >= GUT && x + ww <= w && !(xc != null && xc > x - 6 && xc < x + ww + 6);
        let tt = t, ww = tw;
        if (lx == null) lx = cands.find(x => clear(x, tw));
        if (lx == null) {   // the cursor is in the way: the hours alone ("06-08"), at the window
          tt = t.replace(/^Best( hours)? /, ''); ww = textW(tt, 11, 700);
          const c = Math.max(GUT, Math.min(w - ww, (xw0 + xw1) / 2 - ww / 2));
          lx = [c, xw1 + 5, xw0 - 5 - ww].find(x => clear(x, ww));
          if (lx == null) { tt = t; ww = tw; lx = Math.max(GUT, Math.min(w - tw, xw1 + 5)); }
        }
        T.push(`<text x="${lx}" y="${ly}" class="${weak ? 'tn' : 'bl'} halo">${esc(tt)}</text>`); put(lx, lx + ww, ly - 10, ly + 1);
      }
    }
    y = base + 14;
  }

  // surf (spot) or waves (board): per hour, on a zero line
  {
    const val = h => (rated ? h.hb : h.swH);
    const rg = h => (val(h) == null ? null : rated ? hRange(h.hb, trend) : [val(h), val(h)]);
    const vals = hours.map(h => rg(h)?.[1]).filter(v => v != null);
    const H = spotMode ? 58 : 46, ymax = Math.max(1.2, Math.ceil(Math.max(1, ...vals) * 1.15 * 4) / 4);
    const hy = m => y + H - m / ymax * (H - 6);
    let s = `<text x="0" y="${y + 12}" class="tl">${rated ? (spotMode ? 'Surf' : 'Waves') : 'Swell'}</text><text x="0" y="${y + 25}" class="tu">${rated && spotMode ? 'm, est.' : 'm'}</text>`;
    put(0, 44, y + 2, y + 27);
    if (spotMode) {
      [1, 2, 3].filter(m => m < ymax).forEach(m => {
        s += `<line x1="${X(h0) - 6}" x2="${w}" y1="${hy(m).toFixed(1)}" y2="${hy(m).toFixed(1)}" stroke="${C.grid2}" stroke-dasharray="2 3"/>`;
        const ly = hy(m) + 3.5;
        if (free(X(h0) - 20, X(h0) - 8, ly - 9, ly + 1)) { s += `<text x="${X(h0) - 9}" y="${ly}" text-anchor="end" class="kn">${m}</text>`; put(X(h0) - 20, X(h0) - 8, ly - 9, ly + 1); }
      });
      const dayTop = rated ? Math.max(0, ...light.map(h => rid(h.score, h.factors?.size)).filter(r => typeof r === 'number')) : 0;
      const cFrom = dayTop >= 3 ? 3 : 2;   // a day whose best is Surfable keeps its Surfable hours coloured
      hours.forEach(h => {
        const v = val(h); if (v == null) return;
        const x = X(h.hr), t = hy(rg(h)[1]), b = hy(0), bw = Math.min(8, st * .62);
        if (!h.light) { s += `<rect x="${(x - bw / 2 + .5).toFixed(1)}" y="${t.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${Math.max(1, b - t).toFixed(1)}" rx="2" fill="none" stroke="${C.ink4}" stroke-dasharray="2 2"/>`; return; }
        const r = rated ? rid(h.score, h.factors?.size) : 'n';
        const col = r !== 'n' && r >= cFrom ? tone(r) : C.bar;
        s += `<rect x="${(x - bw / 2).toFixed(1)}" y="${t.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1.5, b - t).toFixed(1)}" rx="2.5" fill="${col}"/>`;
      });
    } else {
      const bw = Math.min(8, st * .55);
      light.forEach(h => {
        const r = rg(h); if (!r) return;
        const x = X(h.hr), inWin = win && h.hr >= win.from && h.hr < win.to;
        s += `<rect x="${(x - bw / 2).toFixed(1)}" y="${hy(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(hy(0) - hy(r[1])).toFixed(1)}" rx="2.5" fill="${C.mid}" fill-opacity="${inWin && !weak ? .2 : .1}"/>
          <rect x="${(x - bw / 2).toFixed(1)}" y="${hy(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(3, hy(r[0]) - hy(r[1])).toFixed(1)}" rx="2.5" fill="${C.mid}" fill-opacity="${inWin && !weak ? .9 : .4}"/>`;
      });
    }
    // label the highest daylight range (board: and the lowest), clear of the cursor and of each other
    const lit = light.filter(h => rg(h));
    if (lit.length) {
      const hi = lit.reduce((a, h) => (rg(h)[1] > rg(a)[1] ? h : a));
      const lo = lit.reduce((a, h) => (rg(h)[1] < rg(a)[1] ? h : a));
      const fmt = h => (rated ? `${trend ? '~' : ''}${n1(rg(h)[0])}-${n1(rg(h)[1])}` : n1(val(h)));
      [hi, ...(spotMode || lo === hi || Math.abs(rg(lo)[1] - rg(hi)[1]) < .15 ? [] : [lo])].forEach(h => {
        const t = fmt(h), tw = textW(t, 10.5, 650), ly = hy(rg(h)[1]) - 5;
        let x = clampX(X(h.hr), tw / 2, GUT, w);
        if (near(x, tw / 2 + 6)) x = xc + 6 + tw <= w ? xc + 6 + tw / 2 : xc - 6 - tw / 2;
        if (!free(x - tw / 2, x + tw / 2, ly - 9, ly + 1)) return;
        s += `<text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" class="tn">${t}</text>`; put(x - tw / 2, x + tw / 2, ly - 9, ly + 1);
      });
    }
    T.push(s); y += H + 16;
  }

  // wind: arrows (night faded), then a thin speed ribbon; only its lowest and highest points are labelled, in kn
  {
    const wh = hours.filter(h => h.wind != null);
    let g = `<text x="0" y="${y + 12}" class="tl">Wind</text>`;
    put(0, 30, y + 2, y + 13);
    if (wh.length) {
      const sc = Math.min(1, st / 20), maxKn = Math.max(10, ...wh.map(h => h.wind)) * 1.1;
      const RT = y + 19, RB = y + 34, ry = kn => RB - kn / maxKn * (RB - RT);
      wh.forEach(h => {
        const rel = off != null ? relOf(h.windD, off) : h.windD;
        g += arrow(X(h.hr), y + 8, rel ?? 0, rated ? kindOf(h.wind, h.windKind) : 'cross', h.light ? 1 : .45, sc);
      });
      const pts = wh.map(h => [X(h.hr), ry(h.wind)]), line = mono(pts);
      g += `<path d="${line} L${pts[pts.length - 1][0].toFixed(1)},${RB} L${pts[0][0].toFixed(1)},${RB}Z" fill="${C.mid}" fill-opacity=".1"/>
        <path d="${line}" fill="none" stroke="${C.mid}" stroke-opacity=".55" stroke-width="1.3"/>`;
      const lo = wh.reduce((m, h) => (h.wind < m.wind ? h : m)), hi = wh.reduce((m, h) => (h.wind >= m.wind ? h : m));
      const mid = (X(h0) + X(h1)) / 2;
      (lo === hi ? [lo] : [lo, hi]).forEach(h => {
        const x = X(h.hr), right = x > mid, t = `${Math.round(h.wind)} kn`, tw = textW(t, 10, 650);
        let tx = right ? x + 3 - tw : x - 3; tx = Math.max(GUT - 6, Math.min(w - tw, tx));
        if (near(tx + tw / 2, tw / 2 + 5)) tx = right ? Math.min(tx, xc - 5 - tw) : Math.max(tx, xc + 5);
        g += `<circle cx="${x.toFixed(1)}" cy="${ry(h.wind).toFixed(1)}" r="2.2" fill="${C.mid}"/>`;
        if (tx >= GUT - 6 && tx + tw <= w && free(tx, tx + tw, RB + 3, RB + 13)) { g += `<text x="${tx.toFixed(1)}" y="${RB + 12}" class="kn">${t}</text>`; put(tx, tx + tw, RB + 3, RB + 13); }
      });
    }
    T.push(g); y += 46 + 16;
  }

  // tide: sea level relative to mean sea level, a dashed mean line, extremes with time and height
  {
    const th = hours.filter(h => h.sea != null), TH = 46;
    let g = `<text x="0" y="${y + 12}" class="tl">Tide</text>`;
    if (th.length > 3) {
      const amp = Math.max(.5, ...th.map(h => Math.abs(h.sea))) * 1.08;
      const ty = s => y + 15 + (1 - (s + amp) / (2 * amp)) * (TH - 28);
      g += `<text x="0" y="${y + 25}" class="tu">m vs</text><text x="0" y="${y + 36}" class="tu">mean</text>
        <line x1="${X(h0)}" x2="${X(h1)}" y1="${ty(0).toFixed(1)}" y2="${ty(0).toFixed(1)}" stroke="${C.ink}" stroke-opacity=".18" stroke-dasharray="2 3"/>`;
      runs(hours, h => (h.sea == null ? null : [X(h.hr), ty(h.sea)])).forEach(r => { g += `<path d="${mono(r)}" fill="none" stroke="${C.aqua}" stroke-width="1.8" stroke-linecap="round"/>`; });
      const ext = [...(o.tide?.highs || []), ...(o.tide?.lows || [])].filter(e => e.hr >= h0 + .3 && e.hr <= h1 - .3).sort((a, b) => a.hr - b.hr);
      ext.forEach(e => {
        const x = X(e.hr), yy = ty(e.sea), up = e.sea > 0, t = `${hhmm(e.hr)} ${e.sea > 0 ? '+' : ''}${n1(e.sea)}`, tw = textW(t, 10.5, 650);
        g += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="3" fill="${C.white}" stroke="${C.aqua}" stroke-width="1.8"/>`;
        let lx = clampX(x, tw / 2, GUT, w); const ly = up ? yy - 8 : yy + 15;
        if (near(lx, tw / 2 + 5)) lx = xc + 6 + tw <= w ? xc + 6 + tw / 2 : xc - 6 - tw / 2;
        if (!free(lx - tw / 2, lx + tw / 2, ly - 9, ly + 1)) return;
        g += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" class="tn" text-anchor="middle">${t}</text>`; put(lx - tw / 2, lx + tw / 2, ly - 9, ly + 1);
      });
      T.push(g); y += TH + 4;
    } else {
      g += `<text x="${GUT}" y="${y + 12}" class="tu">${trend ? 'not forecast this far out' : 'not forecast'}</text>`;
      T.push(g); y += 20;
    }
  }

  // grid every 3 hours, night shade, best window carried through every track, cursor, axis
  const axisY = y + 12;
  let gr = '';
  if (spotMode && o.sun) {
    const sr = Math.max(X(h0) - 6, X(o.sun.rise)), ss = Math.min(X(h1) + 6, X(o.sun.set));
    gr += `<rect x="${X(h0) - 6}" y="${top0}" width="${Math.max(0, sr - X(h0) + 6)}" height="${y - top0}" fill="${C.shade}"/>
      <rect x="${ss}" y="${top0}" width="${Math.max(0, X(h1) + 6 - ss)}" height="${y - top0}" fill="${C.shade}"/>
      ${[sr, ss].map(x => `<line x1="${x}" x2="${x}" y1="${top0}" y2="${y}" stroke="${C.ink}" stroke-opacity=".22" stroke-dasharray="1.5 2.5"/>`).join('')}`;
  }
  if (win && !weak) gr += `<rect x="${xw0}" y="${top0}" width="${Math.max(0, xw1 - xw0)}" height="${y - top0}" fill="${C.mid}" fill-opacity=".05"/>`;
  for (let h = Math.ceil(h0 / 3) * 3; h <= h1; h += 3) {
    gr += `<line x1="${X(h)}" x2="${X(h)}" y1="${top0}" y2="${y}" stroke="${C.grid}"/>`;
    if (!near(X(h), 14)) gr += `<text x="${X(h)}" y="${axisY}" text-anchor="middle" class="ax">${h}</text>`;
  }
  let cs = '';
  if (cur) {
    const pw = textW(cur.label, 10.5, 700) + 16, px = Math.max(pw / 2, Math.min(w - pw / 2, xc));
    cs = `<line x1="${xc}" x2="${xc}" y1="18" y2="${y}" stroke="${C.ink}" stroke-width="1.3"/>
      <rect x="${px - pw / 2}" y="2" width="${pw}" height="18" rx="9" fill="${C.ink}"/><text x="${px}" y="15" text-anchor="middle" class="cp">${esc(cur.label)}</text>
      ${scoreY && cur.score != null ? `<circle cx="${xc}" cy="${scoreY(cur.score).toFixed(1)}" r="3.6" fill="${C.white}" stroke="${C.ink}" stroke-width="1.6"/>` : ''}
`;
  }
  const H = axisY + 6;
  return { svg: `<svg class="tracks" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}">${gr}${T.join('')}${cs}</svg>`, h: H, X, hrAt: px => Math.max(h0, Math.min(h1, Math.round(h0 + (px - GUT - PAD) / (X(h1) - X(h0)) * (h1 - h0)))) };
}

// ---------- 16-day outlook (spot): per day four window bars (score), a best-height ribbon, days 11-16 hatched ----------
// days: [{ i, dow, date, wins:[score x4], sizes:[x4], best, bestSize, hb }] (hb: best window's estimate), sel, trendFrom, rated
export function outlook({ w, days, sel, trendFrom = 10, rated = true }) {
  const N = days.length, cw = w / Math.max(N, 1), TB = Math.min(N, trendFrom) * cw;
  const BT = 18, BH = rated ? 44 : 0, BB = BT + BH,   // unrated: no score bars, so no empty score area
    RT = BB + 24, RB = RT + 24, AX = RB + 16;
  const rg = d => (d.hb == null ? null : hRange(d.hb, d.i >= trendFrom));
  const maxR = Math.max(.5, ...days.map(d => rg(d)?.[1] || 0)) * 1.05, ry = m => RB - m / maxR * (RB - RT);
  const p = id('tr'), cs = id('su'), ct = id('tn');
  let o = `<defs><pattern id="${p}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="${C.mid}" stroke-opacity=".55" stroke-width="1.3"/></pattern>
    <clipPath id="${cs}"><rect x="0" y="0" width="${TB}" height="${AX + 30}"/></clipPath><clipPath id="${ct}"><rect x="${TB}" y="0" width="${Math.max(0, w - TB)}" height="${AX + 30}"/></clipPath></defs>
    <rect x="${sel * cw + 1}" y="${BT - 6}" width="${cw - 2}" height="${AX + 20 - BT}" rx="7" fill="${C.mid}" fill-opacity=".08"/>`;
  if (N > trendFrom) {
    const t = 'Trend, lower confidence', tw = textW(t, 10, 650);
    o += `<line x1="${TB}" x2="${TB}" y1="2" y2="${AX + 18}" stroke="${C.ink}" stroke-opacity=".14" stroke-dasharray="2 3"/>
      <text x="${TB + 6 + tw <= w ? TB + 6 : w - tw}" y="10" class="ol">${t}</text>`;
  }
  days.forEach(d => {
    const x0 = d.i * cw, g = cw - 6, gx = x0 + 3;
    if (rated && d.i < trendFrom) {
      const bw = (g - 3) / 4;
      d.wins.forEach((s, j) => {
        if (s == null) return;
        const h = Math.max(2.5, s / 10 * BH), r = rid(s, d.sizes?.[j]);
        o += `<rect x="${(gx + j * (bw + 1)).toFixed(1)}" y="${(BB - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1.2" fill="${r >= 2 ? tone(r) : C.bar}" fill-opacity="${d.i <= 2 ? 1 : .6}"/>`;
      });
    } else if (rated && d.best != null) {
      const h = Math.max(3, d.best / 10 * BH);
      o += `<rect x="${gx + 1}" y="${BB - h}" width="${g - 2}" height="${h}" rx="2" fill="url(#${p})" stroke="${C.mid}" stroke-opacity=".6" stroke-width="1"/>`;
    }
    const on = d.i === sel;
    o += `<text x="${x0 + cw / 2}" y="${AX}" text-anchor="middle" class="od${on ? ' on' : ''}">${d.dow[0]}</text>
      <text x="${x0 + cw / 2}" y="${AX + 13}" text-anchor="middle" class="oe${on ? ' on' : ''}">${d.date}</text>`;
  });
  if (rated) o += `<line x1="0" x2="${w}" y1="${BB + .5}" y2="${BB + .5}" stroke="${C.ink}" stroke-opacity=".1"/>`;
  const rs = days.filter(rg);
  if (rs.length > 1) {
    const top = rs.map(d => [d.i * cw + cw / 2, ry(rg(d)[1])]), bot = rs.map(d => [d.i * cw + cw / 2, ry(rg(d)[0])]).reverse();
    const topD = mono(top), botD = mono(bot).replace(/^M/, 'L');
    o += `<path d="${topD} ${botD} Z" fill="${C.mid}" fill-opacity=".2" clip-path="url(#${cs})"/>
      <path d="${topD} ${botD} Z" fill="url(#${p})" clip-path="url(#${ct})"/>
      <path d="${topD}" fill="none" stroke="${C.deep}" stroke-width="1.5" clip-path="url(#${cs})"/>
      <path d="${topD}" fill="none" stroke="${C.mid}" stroke-width="1.3" stroke-dasharray="3 2.5" stroke-opacity=".8" clip-path="url(#${ct})"/>`;
    // labels: the selected day's and the biggest day's height
    const big = rs.reduce((m, d) => (rg(d)[1] > rg(m)[1] ? d : m)), seld = rs.find(d => d.i === sel);
    const placed = [];
    [seld, big].filter((d, k, a) => d && a.indexOf(d) === k).forEach(d => {
      const r = rg(d), t = `${d.i >= trendFrom ? '~' : ''}${n1(r[0])}-${n1(r[1])} m`, tw = textW(t, 10.5, 650), x = d.i * cw + cw / 2;
      // sit above the band's top line over the label's whole width (the line may rise next to the day)
      const xx = clampX(x, tw / 2, 0, w), under = rs.filter(e => Math.abs(e.i * cw + cw / 2 - xx) <= tw / 2 + cw / 2);
      const ly = Math.max(12, Math.min(...under.map(e => ry(rg(e)[1])), ry(r[1])) - 8);
      o += `<circle cx="${x}" cy="${ry(r[1]).toFixed(1)}" r="2.4" fill="${d.i >= trendFrom ? C.white : C.deep}" stroke="${C.deep}" stroke-width="1.2"/>`;
      if (placed.some(([a, b, c]) => xx - tw / 2 < b + 4 && xx + tw / 2 > a - 4 && Math.abs(ly - c) < 12)) return;
      o += `<text x="${xx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" class="tn">${t}</text>`; placed.push([xx - tw / 2, xx + tw / 2, ly]);
    });
  }
  // tap targets, one per day
  days.forEach(d => { o += `<rect class="hit" data-day="${d.i}" x="${d.i * cw}" y="0" width="${cw}" height="${AX + 18}" fill="transparent"><title>${d.dow} ${d.date}</title></rect>`; });
  return `<svg class="tracks outlook" width="${w}" height="${AX + 18}" viewBox="0 0 ${w} ${AX + 18}" role="group" aria-label="16 days, tap a day">${o}</svg>`;
}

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
export function boardTracks(o) {
  const { w, h0, h1, off = null, win = null, weak = false, trend = false } = o;
  const P = 18, X = hr => P + (hr - h0) / (h1 - h0) * (w - 2 * P), st = (X(h1) - X(h0)) / (h1 - h0);
  const hours = o.hours.filter(h => h.hr >= h0 && h.hr <= h1), light = hours.filter(h => h.light);
  const at = hr => hours.find(h => h.hr === hr);
  const xw0 = win ? X(win.from) : 0, xw1 = win ? X(win.to) : 0;
  const all = []; for (let h = Math.ceil(h0 / 3) * 3; h <= h1; h += 3) all.push(h);
  // tick values need about 40 px each (e.g. "1.4 m", "12 kn" at 11 px): on a narrow card keep every other tick
  const ticks = (X(all[1]) - X(all[0])) >= 44 ? all : all.filter((_, i) => i % 2 === 0);
  const colW = win && !weak ? `<rect x="${xw0}" y="0" width="${Math.max(0, xw1 - xw0)}" height="100%" fill="${C.mid}" fill-opacity=".07"/>` : '';
  const grid = H => all.map(h => `<line x1="${X(h)}" x2="${X(h)}" y1="0" y2="${H}" stroke="${C.grid}"/>`).join('');
  const svg = (H, body, label) => `<svg class="tracks" width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true"${label ? ` data-track="${label}"` : ''}>${colW}${grid(H)}${body}</svg>`;
  const tv = (x, y, t, used) => {   // a tick value, centred on its tick, kept inside the svg and off earlier marks
    const tw = textW(t, 11, 650), cx = clampX(x, tw / 2, 0, w);
    if (used && used.some(([a, b, c, d]) => cx - tw / 2 < b + 3 && cx + tw / 2 > a - 3 && y - 10 < d && y + 1 > c)) return '';
    used?.push([cx - tw / 2, cx + tw / 2, y - 10, y + 1]);
    return `<text x="${cx.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="middle" class="tv">${t}</text>`;
  };

  // score: the curve (window filled), the score to one decimal above it at each tick
  let score = '';
  {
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
    const H = 58, BH = 36, rg = h => (h.hb == null ? null : hRange(h.hb, trend)), used = [];
    const ymax = Math.max(1.2, Math.ceil(Math.max(1, ...light.map(h => rg(h)?.[1] ?? 0)) * 1.15 * 4) / 4), hy = m => 4 + BH - m / ymax * (BH - 4);
    const bw = Math.min(8, st * .55);
    let b = '';
    light.forEach(h => { const r = rg(h); if (!r) return;
      const x = X(h.hr), inWin = win && h.hr >= win.from && h.hr < win.to;
      b += `<rect x="${(x - bw / 2).toFixed(1)}" y="${hy(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(hy(0) - hy(r[1])).toFixed(1)}" rx="2.5" fill="${C.mid}" fill-opacity="${inWin && !weak ? .2 : .1}"/>
        <rect x="${(x - bw / 2).toFixed(1)}" y="${hy(r[1]).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(3, hy(r[0]) - hy(r[1])).toFixed(1)}" rx="2.5" fill="${C.mid}" fill-opacity="${inWin && !weak ? .9 : .4}"/>`; });
    // the same range the header shows (e.g. "1.0-1.4 m"); fewer ticks if two ranges would not fit side by side
    const lab = r => `${trend ? '~' : ''}${n1(r[0])}-${n1(r[1])} m`, need = textW(lab([8.8, 8.8]), 11, 650) + 24;   // + room for the end ranges, which are pulled in from the card edge
    const wt = (X(ticks[1] ?? ticks[0]) - X(ticks[0])) >= need ? ticks : all.filter((_, i) => i % 2 === 0);
    wt.forEach(hr => { const h = at(hr), r = h && h.light && rg(h); if (r) b += tv(X(hr), H - 4, lab(r), used); });
    waves = svg(H, b, 'waves');
  }

  // wind: one arrow per hour (night faded), the speed in kn under the arrow at each tick
  let wind = '';
  {
    const H = 46, used = [], sc = Math.min(1, st / 20);
    let b = '';
    hours.filter(h => h.wind != null).forEach(h => { b += arrow(X(h.hr), 10, relOf(h.windD, off) ?? 0, kindOf(h.wind, h.windKind), h.light ? 1 : .45, sc); });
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
        b += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="3" fill="${C.white}" stroke="${C.aqua}" stroke-width="1.8"/>` + tv(x, up ? Math.max(12, yy - 7) : yy + 15, `${hhmm(e.hr)} ${up ? '+' : ''}${n1(e.sea)} m`, used);
      });
      tide = svg(H, b, 'tide');
    } else tide = `<p class="trk-none">${trend ? 'Not forecast this far out' : 'Not forecast'}</p>`;
  }

  // the shared time axis: hours at the ticks
  const axis = `<svg class="tracks" width="${w}" height="16" viewBox="0 0 ${w} 16" aria-hidden="true">${all.map(h => `<text x="${X(h)}" y="12" text-anchor="middle" class="ax">${h}</text>`).join('')}</svg>`;
  return { score, waves, wind, tide, axis, X };
}
