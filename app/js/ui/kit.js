// Shared V10 view helpers: formatting, icons, score / wind / sparkline / hero-curve marks, day strip, bottom sheet, status banner.
// String templates (no framework). Display rules live in ../rating.js; this file only draws them.
import * as S from '../store.js';
import { RANGE_SEP, RATING, rate, rid, disp, capped, bandText, tier, fmtRange, BODY, windCls } from '../rating.js';

export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const hh = h => String(h).padStart(2, '0');
export const hhmm = h => { if (h == null) return '–'; const m = Math.round(h * 60); return `${hh(Math.floor(m / 60) % 24)}:${hh(m % 60)}`; };
export const kn = v => (v == null ? '–' : Math.round(v));
const C16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = d => (d == null ? '' : C16[Math.round(((d % 360) + 360) % 360 / 22.5) % 16]);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dow = iso => DOW[new Date(iso + 'T12:00Z').getUTCDay()];
export const dnum = iso => +iso.slice(8, 10);
export const dayName = (iso, i) => (i === 0 ? 'Today' : i === 1 ? 'Tmrw' : dow(iso));
export const windWord = (k, kind) => (windCls(k, kind) === 'glassy' ? 'glassy' : kind || '');
export const rangeFor = (hb, dayIndex) => fmtRange(hb, tier(dayIndex) === 'trend');

export const ICON = {
  back: '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path d="M13.5 4.5L7 11l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="8.5" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M11 10v5.5M11 6.8v.4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  search: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.25" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M11.5 11.5l4.5 4.5" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
  cal: '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.75"/><path d="M2.5 8h15M6.5 2v3M13.5 2v3" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/></svg>',
};
export const infoSmall = () => ICON.info.replace('width="22" height="22"', 'width="17" height="17"');

// Score number + optional word. Number, word and colour always agree: a capped "Fun" shows 7.4 and a "*".
export function scoreEl(s, size, { word = false, cls = '' } = {}) {
  if (s == null) return `<span class="sc ${cls}" data-r="n">–</span>${word ? '<span class="word">no score</span>' : ''}`;
  const r = rate(s, size), d = disp(s, size);
  return `<span class="sc ${cls}" data-r="${r.id}">${d.toFixed(1)}</span>${word ? `<span class="word" data-r="${r.id}">${r.word}${capped(s, size) ? '<i title="Firing needs the ideal size">*</i>' : ''}</span>` : ''}`;
}
// Wind pointer (toward where the wind blows). No hue: offshore solid ink, cross / glassy solid grey, onshore open grey.
export function wglyph(fromDeg, k, kind, size = 13) {
  if (fromDeg == null) return '';
  const c = windCls(k, kind), to = (fromDeg + 180) % 360, open = c === 'onshore';
  return `<svg class="wg wk-${c}" width="${size}" height="${size}" viewBox="-8 -8 16 16" aria-hidden="true"><path d="M0,-6.8 L5.4,6.2 L0,3.1 L-5.4,6.2Z" transform="rotate(${to})" ${open ? 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"' : 'fill="currentColor"'}/></svg>`;
}
export const svgWind = (fromDeg, cls, sc = 1) => (fromDeg == null ? '' : `<path d="M0,-6.8 L5.4,6.2 L0,3.1 L-5.4,6.2Z" transform="rotate(${(fromDeg + 180) % 360}) scale(${sc})" ${cls === 'onshore' ? 'fill="var(--bg)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"' : 'fill="currentColor"'}/>`);

const hsize = x => x.factors?.size ?? x.size;
// Row sparkline: bar height = wave height (06-18), one neutral tone; only Fun / Firing hours inside the row's window carry colour.
export function spark10(hours, { win = null, w = 92, h = 28, hmax = 1.6, rated = true } = {}) {
  const from = 6, to = 18, cw = w / (to - from + 1), bw = Math.max(3, cw - 2);
  const bars = hours.filter(x => x.hr >= from && x.hr <= to && x.hb != null).map(x => {
    const bh = Math.max(3, Math.min(1, x.hb / hmax) * h), X = (x.hr - from) * cw + (cw - bw) / 2;
    const r = rated && x.light ? rid(x.score, hsize(x)) : 0, inWin = !win || (x.hr >= win[0] && x.hr < win[1]);
    return `<rect x="${X.toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5" fill="${r >= 3 && inWin ? `var(--r${r})` : 'var(--c-mark)'}"/>`;
  }).join('');
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${bars}</svg>`;
}
// Hero day curve: the day's score 06-18 as one smooth line (domain 2..9); the best window is the only coloured stretch.
export function heroCurve(hours, win, { w = 318, h = 58 } = {}) {
  const from = 6, to = 18, top = 6, bot = h - 2;
  const hs = hours.filter(x => x.hr >= from && x.hr <= to);
  const X = hr => (hr - from) / (to - from) * w, Y = sc => bot - Math.max(0, Math.min(1, ((sc ?? 0) - 2) / 7)) * (bot - top);
  const pts = hs.map(x => [X(x.hr), Y(x.light ? x.score : 0)]);
  const curve = pts.map(([a, b], i) => { if (!i) return `M${a.toFixed(1)},${b.toFixed(1)}`; const [pa, pb] = pts[i - 1], m = (pa + a) / 2; return `C${m.toFixed(1)},${pb.toFixed(1)} ${m.toFixed(1)},${b.toFixed(1)} ${a.toFixed(1)},${b.toFixed(1)}`; }).join('');
  const area = `${curve}L${w},${bot}L0,${bot}Z`;
  const r = win ? Math.max(2, ...hs.filter(x => x.hr >= win[0] && x.hr < win[1]).map(x => rid(x.score, hsize(x))).filter(v => v !== 'n')) : 2;
  const cx1 = win ? X(win[0]) : 0, cx2 = win ? X(win[1]) : 0;
  return `<svg class="hstrip" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><clipPath id="hcw"><rect x="${cx1}" y="0" width="${cx2 - cx1}" height="${h}"/></clipPath></defs>
    <line x1="0" x2="${w}" y1="${bot + .5}" y2="${bot + .5}" stroke="var(--c-axis)"/>
    <path d="${area}" fill="var(--c-curve-fill)"/><path d="${curve}" fill="none" stroke="var(--c-curve)" stroke-width="1.5"/>
    ${win ? `<g clip-path="url(#hcw)"><path d="${area}" fill="var(--r${r})" fill-opacity=".22"/><path d="${curve}" fill="none" stroke="var(--r${r})" stroke-width="2.5"/></g>` : ''}</svg>`;
}

// 16-day strip. cells: [{ date, hb, dash:[4 window scores], sizes:[4], best, bestSize }]. Days 0-2 firm, 3-9 fade, 10-15 trend
// (one outlined daily mark, "~" wider range). The last cell links to the 16-day screen.
export function dayStrip(cells, sel, longHref, { rated = true } = {}) {
  return `<div class="strip" role="tablist" aria-label="Day">${cells.map((c, i) => {
    const t = tier(i);
    const marks = !rated ? '' : t === 'trend'
      ? `<span class="wm tr" data-r="${rid(c.best, c.bestSize)}"></span>`
      : c.dash.map((s, k) => `<span class="wm${t === 'fade' ? ' f' : ''}" data-r="${rid(s, c.sizes?.[k])}"></span>`).join('');
    return `<button class="dc press${i === 10 ? ' t0' : ''}" role="tab" aria-selected="${i === sel}" data-day="${i}">
      <span class="dn">${i < 2 ? dayName(c.date, i) : dow(c.date) + ' ' + dnum(c.date)}</span>
      <span class="dr num">${rangeFor(c.hb, i)}</span><span class="wms">${marks}</span></button>`;
  }).join('')}<a class="dc more press" href="${longHref}"><span class="dn">16 days</span><span class="dr">Long range</span></a></div>`;
}

// ---------- bottom sheet (one per page) ----------
let lastFocus = null;
export function sheet(title, html) {
  let root = document.getElementById('sheet-root');
  if (!root) {
    root = document.createElement('div'); root.id = 'sheet-root';
    root.innerHTML = '<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><h3><span id="sheet-t"></span><button aria-label="Close">×</button></h3><div class="body"></div></div>';
    document.body.append(root);
    root.querySelector('.scrim').onclick = closeSheet; root.querySelector('h3 button').onclick = closeSheet;
    addEventListener('keydown', e => e.key === 'Escape' && closeSheet());
  }
  root.querySelector('h3 span').textContent = title;
  root.querySelector('.body').innerHTML = html;
  lastFocus = document.activeElement;
  requestAnimationFrame(() => { root.classList.add('open'); root.querySelector('h3 button').focus({ preventScroll: true, focusVisible: false }); });
}
export function closeSheet() {
  const root = document.getElementById('sheet-root');
  if (!root || !root.classList.contains('open')) return;
  root.classList.remove('open');
  if (lastFocus?.focus) lastFocus.focus({ preventScroll: true });
}

export const CAP_NOTE = '<p>* A score of 7.5 or more whose height is outside the spot\'s ideal range shows as Fun and is capped at 7.4, so number, word and list order always agree.</p>';
export const RATING_HTML = `
  <p>Our score 0${RANGE_SEP}10 = spot class × size × wind × tide. Five words, cut where the real scores split. “Firing” also needs the height near the spot's ideal range (about 2% of daylight hours).</p>
  <table>${RATING.map((r, i) => `<tr><td><span class="chip" data-r="${r.id}">${r.word}</span></td><td>${bandText(i)}</td></tr>`).join('')}</table>${CAP_NOTE}
  <p>Days 11${RANGE_SEP}16 are a trend from one wave model (GFS-Wave): tide is not scored and they rate high. Read them as “swell or no swell”.</p>`;
export const ESTIMATE_HTML = `
  <p>Height is <b>our estimate at the break</b>, not a measured spot forecast: open-ocean swell (Open-Meteo) × how much of it the
  spot's swell window lets in × a period factor. Shown as a range: estimate −20% to +15% (days 11${RANGE_SEP}16: −40% to +40%, marked “~”).</p>
  <table>${BODY.map(([t, w], i) => `<tr><td>${w}</td><td>${i ? `${BODY[i - 1][0]}${RANGE_SEP}` : '< '}${t === Infinity ? '+' : t} m</td></tr>`).join('')}</table>`;
export const TREND_BIAS = 'Trend days rate high: tide is not scored and GFS-Wave periods run long. Read them as “swell or no swell”.';

// Data status banner (real dataStatus, or forced by ?state=offline|failed for screenshots).
export function statusBanner(forced) {
  const st = S.dataStatus();
  const err = forced === 'offline' ? 'offline' : forced === 'failed' ? 'fetch-failed' : st.error;
  const age = forced ? 190 : st.minutes;
  const ageTxt = age == null ? '' : age < 60 ? `${age} min old` : `${Math.round(age / 60)} h old`;
  if (err === 'offline') return `<div class="banner" role="status"><b>Offline</b><span class="muted">· forecast ${ageTxt}</span></div>`;
  if (err === 'fetch-failed') return `<div class="banner" role="status"><b>Couldn't refresh</b><span class="muted">· showing data ${ageTxt}</span><button class="press" data-retry>Retry</button></div>`;
  if (st.kind === 'stale' || st.kind === 'old') return `<div class="banner" role="status"><b>Data ${ageTxt}</b><button class="press" data-retry>Refresh</button></div>`;
  return '';
}
// Marks for database spots: rough pin, unknown facing. Plain words, no colour.
export function approxTags(sp) {
  if (!sp || !sp.db) return '';
  const t = [];
  if (sp.pin === 'town') t.push('pin: nearest town'); else if (sp.pin !== 'exact') t.push('approx. pin');
  t.push(sp.ratable ? 'approx. rating' : 'facing unknown');
  return t.map(x => `<span class="tag2">${x}</span>`).join('');
}

// Horizontal scroller edges: at rest the first item sits on the page margin and only the right edge fades; once scrolled, the left
// edge fades too; at the end only the left. The fade is a CSS mask (tokens --strip-mask*), so no glyph is ever hard-clipped.
function stripEdge(strip) {
  const max = strip.scrollWidth - strip.clientWidth, x = strip.scrollLeft;
  strip.dataset.edge = max <= 1 ? 'none' : x <= 1 ? 'start' : x >= max - 1 ? 'end' : 'mid';
}
// Scroll the day strip so a cell boundary sits on the page margin, the selected cell second (no clipped fragment at the left edge).
export function revealDay(root, day) {
  const strip = root.querySelector('.strip'); if (!strip) return;
  const sel = strip.querySelector('[aria-selected="true"]');
  if (sel && day > 4) {
    const prev = sel.previousElementSibling || sel, pad = parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0;
    strip.scrollLeft += prev.getBoundingClientRect().left - strip.getBoundingClientRect().left - pad;
  }
  stripEdge(strip); strip.addEventListener('scroll', () => stripEdge(strip), { passive: true });
}
