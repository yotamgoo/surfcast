// Shared V16 view helpers: formatting, icons, the sea band, the score + word, status banners, bottom sheets, scroller edges.
// String templates (no framework). Display rules live in ../rating.js; drawing lives in ./draw.js.
import * as S from '../store.js';
import { BUILD } from '../update.js';
import { RANGE_SEP, RATING, rate, disp, capped, tier, fmtRange, BODY, windCls, windText, range } from '../rating.js';
import { scale, esc as escD, innerW, textW } from './draw.js';
import * as U from '../units.js';

export const esc = escD;
export const hh = h => String(h).padStart(2, '0');
export const hhmm = h => { if (h == null) return '-'; const m = Math.round(h * 60); return `${hh(Math.floor(m / 60) % 24)}:${hh(m % 60)}`; };
export const kn = v => (v == null ? '-' : U.speed(v));   // the wind figure in the chosen unit (the name is from when it was knots only)
const C16 = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = d => (d == null ? '' : C16[Math.round(((d % 360) + 360) % 360 / 22.5) % 16]);
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dow = iso => DOW[new Date(iso + 'T12:00Z').getUTCDay()];
export const dnum = iso => +iso.slice(8, 10);
export const dayName = (iso, i) => (i === 0 ? 'Today' : i === 1 ? 'Tmrw' : dow(iso));
export const dayLong = (iso, i) => (i === 0 ? 'today' : i === 1 ? 'tomorrow' : `${dow(iso)} ${dnum(iso)}`);
export const windWord = (k, kind) => (kind || windCls(k, kind) === 'glassy' ? windText(k, kind) : '');
export const rangeFor = (hb, dayIndex) => fmtRange(hb, tier(dayIndex) === 'trend');
export const hrs = (a, b) => `${hh(a)}${RANGE_SEP}${hh(b)}`;   // short form: only where a word right beside it names the window
// clock time (owner: "What does this 06-08 symbolise?"): an hour range shown to him reads as times of day, "06:00-08:00"
export const clock = h => `${hh(h)}:00`;
export const hrsT = (a, b) => `${clock(a)}${RANGE_SEP}${clock(b)}`;
// the board's caption over the spot list: "17 spots · 06:00-09:00" under a time-of-day capsule, "17 spots at their best" under
// Best (each spot's own best time), " · trend" on the trend days; it shares a 360 px row with "Rating words"
export const capText = (n, w, trend) => `${n} spots${w ? ` · ${hrsT(w[0], w[1])}` : ' at their best'}${trend ? ' · trend' : ''}`;
// the band's big time beside the score: the hours large with ":00" small and raised ('raised', the default), or the plain
// clock form ('full'), its size the largest that fits `avail` px (at most `max`, at least 28)
export const HERO_TIME = 'raised';
// the board's hero time (owner: "Remove the colon, make it smaller, and put the minutes small in the same position"): the hours
// 48 px at a 390 px viewport and 44 at 360 (linear between, at most 48), the minutes "00" small and raised so their top meets the
// top of the hours (about 15 px, never under 12.5), no colon; heroTime(..., 'board') shrinks it only if it will not fit beside the score
export const boardHeroPx = w => Math.min(48, Math.max(28, 44 + (w - 360) * 4 / 30));
export const MIN_PX = 12.5, DIGIT_H = .72;   // DIGIT_H: a digit's height in em
const boardMin = size => Math.max(MIN_PX, Math.round(size * .31 * 10) / 10);
function boardTime(a, b, avail, max) {
  const w = s => textW(`${hh(a)}${RANGE_SEP}${hh(b)}`, s, 700) * .96 + 2 * (textW('00', boardMin(s), 650) + .05 * boardMin(s));
  let size = Math.max(28, Math.floor(max));
  while (size > 28 && w(size) > avail) size--;
  const m = boardMin(size), raise = Math.round(DIGIT_H * (size - m) * 10) / 10, sup = `<sup style="font-size:${m}px;vertical-align:${raise}px">00</sup>`;
  return { html: `${hh(a)}${sup}${RANGE_SEP}${hh(b)}${sup}`, size, min: m, raise, aria: `${clock(a)} to ${clock(b)}` };
}
export function heroTime(a, b, avail, max, form = HERO_TIME) {
  if (form === 'board') return boardTime(a, b, avail, max);
  const full = form === 'full', text = full ? hrsT(a, b) : `${hh(a)}${RANGE_SEP}${hh(b)}`;
  const per = (textW(text, 100, 700) * .96 + (full ? 0 : 2 * textW(':00', 42, 650))) / 100;   // .96: the -.04em tracking
  const size = Math.max(28, Math.min(max, Math.floor(avail / per)));
  const html = full ? text : `${hh(a)}<sup>:00</sup>${RANGE_SEP}${hh(b)}<sup>:00</sup>`;
  return { html, size, aria: `${clock(a)} to ${clock(b)}` };
}
// the band's content width and the score block beside the time ("10.0/10" over its word)
export const bandW = () => vw() - 32;
export const scoreW = p => Math.max(textW(p.num, 40, 700) * .97 + textW('/10', 14, 600) + 2, textW(p.word || '', 13, 650)) + 4;
export const vw = () => Math.min(480, document.documentElement.clientWidth || innerWidth || 390);
export const cardW = (pad) => innerW(vw(), pad);

export const ICON = {
  back: '<svg width="9" height="15" viewBox="0 0 9 15" aria-hidden="true"><path d="M7.5,1.5 L1.8,7.5 L7.5,13.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  info: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.6" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="5.4" r="1.15" fill="currentColor"/><path d="M9,8 V13" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  search: '<svg width="16" height="16" viewBox="0 0 17 17" aria-hidden="true"><circle cx="7" cy="7" r="5.6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M11.3,11.3 L15.5,15.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  cal: '<svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="14" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M2.5 8h15M6.5 2v3M13.5 2v3" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
  check: '<svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true"><path d="M1.5,6.5 L6,10.5 L14.5,1.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chev: '<svg width="7" height="11" viewBox="0 0 7 11" aria-hidden="true"><path d="M1.5,1.5 L5.5,5.5 L1.5,9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  close: '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2,2 L10,10 M10,2 L2,10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
};

// The sea band: content-sized, so a banner, a long name or database tags grow it instead of being cut by its edge.
// The wave edge is drawn over its bottom in the page colour; the first card overlaps it.
export const band = (inner, cls = '') => `<header class="band ${cls}">${inner}
  <svg class="edge" viewBox="0 0 390 34" preserveAspectRatio="none" aria-hidden="true"><path d="M390,6 C310,30 220,0 130,20 C80,30 35,26 0,20 V34 H390Z" fill="var(--bg)"/></svg></header>`;

// Score number and word. Number, word and shade always agree: a capped "Fun" shows 7.4 and "Fun*".
export function scoreParts(s, size) {
  if (s == null) return { num: '-', word: 'no score', r: 'n', cap: false };
  const r = rate(s, size);
  return { num: disp(s, size).toFixed(1), word: r.word, r: r.id, cap: capped(s, size) };
}
export const wordHtml = p => `${p.word}${p.cap ? '<i title="Firing needs the ideal size">*</i>' : ''}`;

// ---------- status banner (real dataStatus, or forced by ?state=offline|failed|stale for screenshots) ----------
// day lists (spot 16 days, long range): the day as a fixed left column, "Wed" over "16" ("Today" on day 0)
export const dayCol = (date, i) => `<span class="dd"><b>${i === 0 ? 'Today' : dow(date)}</b><span>${dnum(date)}</span></span>`;
export const ageText = m => (m == null ? '' : m < 60 ? `${m} min old` : `${Math.round(m / 60)} h old`);
// footer age: re-written in place every minute by app.js, so it stays true without a re-render
// L: conditions a travelling surfer wants, as plain numbers (Celsius, mm); a missing value is left out, never shown as 0
export const degC = t => (t == null ? null : `${U.temp(t)}°`);   // in the chosen temperature unit
export const rainTxt = (p, mm) => (p == null && mm == null ? null : [p == null ? null : `${Math.round(p)}%`, mm != null && mm >= .1 ? `${mm < 1 ? mm.toFixed(1) : Math.round(mm)} mm` : null].filter(Boolean).join(' · '));
// the day's daylight hours in one line for the board: water at the peak hour, the highest rain chance and the daylight total
export function dayWx(hours, peakHr) {
  const lt = hours.filter(h => h.light), pk = hours.find(h => h.hr === peakHr) || lt[0];
  const ps = lt.map(h => h.rainP).filter(x => x != null), mm = lt.map(h => h.rain).filter(x => x != null);
  return [pk?.sst != null ? `Water ${degC(pk.sst)}` : null, ps.length || mm.length ? `Rain ${rainTxt(ps.length ? Math.max(...ps) : null, mm.length ? mm.reduce((a, b) => a + b, 0) : null)}` : null].filter(Boolean);
}
// the release, quiet grey, next to the data age in the footers: tells which version a screenshot is from
export const buildTag = () => `<span class="build">${BUILD}</span>`;
export const ageSpan = id => `<span data-age="${esc(id || '')}">${ageText(S.minutesOf(id)) || 'age unknown'}</span>`;
export function statusBanner(forced) {
  const st = S.dataStatus();
  const err = forced === 'offline' ? 'offline' : forced === 'failed' ? 'fetch-failed' : forced === 'stale' ? null : st.error;
  const age = forced ? 190 : st.minutes;
  const ageTxt = ageText(age);
  const kind = forced === 'stale' ? 'stale' : st.kind;
  if (err === 'offline') return `<div class="banner" role="status"><span><b>Offline</b>${ageTxt ? ` · forecast ${ageTxt}` : ''}</span></div>`;
  if (err === 'fetch-failed') return `<div class="banner" role="status"><span><b>Couldn't refresh</b>${ageTxt ? ` · data ${ageTxt}` : ''}</span><button class="press" data-retry>Retry</button></div>`;
  // while a quiet refetch is under way there is no banner; it shows only if that refetch fails or is not possible
  if ((kind === 'stale' || kind === 'old') && (forced || !st.loading)) return `<div class="banner" role="status"><span><b>Data ${ageTxt}</b></span><button class="press" data-retry>Refresh</button></div>`;
  return '';
}
// database spots: rough pin, unknown facing. Plain words, no colour.
export function approxTags(sp) {
  if (!sp || !sp.db) return '';
  const t = [];
  if (sp.pin === 'town') t.push('pin: nearest town'); else if (sp.pin !== 'exact') t.push('approx. pin');
  t.push(sp.ratable ? 'approx. rating' : sp.sheltered ? 'sheltered, no rating' : 'facing unknown');
  return t.join(' · ');
}

// ---------- sheet texts ----------
const sheetW = () => Math.min(480, vw()) - 16 - 40;
export const TREND_BIAS = 'Trend days rate high: tide is not scored and <span class="nw">GFS-Wave</span> periods run long. Read them as swell or no swell.';
export function ratingHtml(mark) {
  return `<p>Our score, 0${RANGE_SEP}10 = spot class × size × wind × tide, where tide is the level and, at some spots, whether it is rising or falling.</p>
    ${scale([[2.5, 'var(--r0)'], [4, 'var(--r1)'], [6, 'var(--r2)'], [7.5, 'var(--r3)'], [10, 'var(--r4)']], RATING.map(r => r.word), mark, sheetW())}
    <p>Firing needs the ideal size, about 2% of daylight hours. A score held back only by size stops at 7.4 and shows Fun*.</p>
    <p>Days 11${RANGE_SEP}16 are <span class="nw">GFS-Wave</span> trend: tide is not scored, so they rate high.</p>`;
}
// "head high", "chest high"; "overhead" and "double+" stand alone
export const bodyHigh = hb => { const w = hb == null ? '' : BODY.find(([t]) => hb < t)[1]; return !w || w === 'overhead' || w === 'double+' ? w : `${w} high`; };
export function estimateHtml(hb, trend = false, nowLabel = 'Now') {
  const r = hb == null ? null : range(hb, trend);
  return `<p>Open-ocean swell (Open-Meteo), times this spot's share of the swell window, times a period factor.</p>
    <p>Shown as a range around the estimate: <span class="nw">-20% to +15%</span>. Days 11${RANGE_SEP}16: <span class="nw">-40% to +40%</span>, marked ~.</p>
    <div class="sk2">Body scale, ${U.hUnit()}</div>
    ${scale([[0.5, '#E3E8F1'], [0.8, '#C9D5EC'], [1.2, '#A9C0EC'], [1.8, '#7FA2EA'], [2.5, '#4D7FE6'], [3.2, 'var(--c-deep)']], BODY.map(b => (b[1] === 'overhead' ? 'over' : b[1])), hb, sheetW(), U.hv)}
    ${r ? `<p class="sm">${esc(nowLabel)} ${U.hRange(r[0], r[1], trend, RANGE_SEP)} ${U.hUnit()}, ${bodyHigh(hb)}.</p>` : ''}`;
}

// ---------- bottom sheet (one per page) ----------
let lastFocus = null;
export function sheet(title, html) {
  let root = document.getElementById('sheet-root');
  if (!root) {
    root = document.createElement('div'); root.id = 'sheet-root';
    root.innerHTML = `<div class="scrim"></div><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><button class="x press" aria-label="Close">${ICON.close}</button><h3 id="sheet-t"></h3><div class="body"></div></div>`;
    document.body.append(root);
    root.querySelector('.scrim').onclick = closeSheet; root.querySelector('.x').onclick = closeSheet;
    addEventListener('keydown', e => e.key === 'Escape' && closeSheet());
  }
  root.querySelector('h3').textContent = title;
  root.querySelector('.body').innerHTML = html;
  lastFocus = document.activeElement;
  requestAnimationFrame(() => { root.classList.add('open'); root.querySelector('.x').focus({ preventScroll: true, focusVisible: false }); });
}
export function closeSheet() {
  const root = document.getElementById('sheet-root');
  if (!root || !root.classList.contains('open')) return;
  root.classList.remove('open');
  if (lastFocus?.focus) lastFocus.focus({ preventScroll: true });
}

// ---------- horizontal scroller edges ----------
// At rest the first item sits on the page margin and only the right edge fades; once scrolled, the left fades too; at the end
// only the left. The fade is a CSS mask (tokens --strip-mask*), so no glyph is ever hard-clipped.
let stripRO = null;
function stripEdge(strip) {
  const max = strip.scrollWidth - strip.clientWidth, x = strip.scrollLeft;
  strip.dataset.edge = max <= 1 ? 'none' : x <= 1 ? 'start' : x >= max - 1 ? 'end' : 'mid';
  // a day crossing either page margin is a peek: its bar shows under the fade, its words do not (no half word at the edge)
  const sr = strip.getBoundingClientRect(), px = parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0;
  for (const c of strip.children) { const r = c.getBoundingClientRect(); c.classList.toggle('peek', r.left < sr.left + px - 8 || r.right > sr.right - px + 8); }   // 8: the trend divider's 6 px shift; words sit inset in their cell
}
// scroll the strip so a cell boundary sits on the page margin with the selected day second when it is past the first view
export function revealDay(root, day) {
  const strip = root.querySelector('.strip'); if (!strip) return;
  const sel = strip.querySelector('[aria-pressed="true"]');
  if (sel && day > 5) {
    const prev = sel.previousElementSibling || sel, pad = parseFloat(getComputedStyle(strip).scrollPaddingLeft) || 0;
    strip.scrollLeft += prev.getBoundingClientRect().left - strip.getBoundingClientRect().left - pad;
  }
  stripEdge(strip); strip.addEventListener('scroll', () => stripEdge(strip), { passive: true });
  if (!stripRO) stripRO = new ResizeObserver(es => es.forEach(e => stripEdge(e.target)));
  stripRO.observe(strip);
}

// a line of parts joined by " · " that never wraps with a separator at the start of a line: each part keeps its own separator at its end
// and does not break inside (empty parts are dropped)
export const sepLine = parts => { const p = parts.filter(Boolean); return p.map((x, i) => `<span class="nw">${x}${i < p.length - 1 ? ' ·' : ''}</span>`).join(' '); };
