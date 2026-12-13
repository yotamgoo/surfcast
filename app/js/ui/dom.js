// Small DOM/SVG helpers, formatting, the colour ramp and the one icon family (20×20, 1.25 stroke, round caps).
import { prefs } from '../store.js';

export const NS = 'http://www.w3.org/2000/svg';
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = d => ((d % 360) + 540) % 360 - 180;          // shortest signed angle difference
export const lerpAng = (a, b, t) => a + wrap(b - a) * t;
export const pad = n => String(n).padStart(2, '0');

// HTML element from a tag, attributes and children (strings become text nodes).
export function h(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(c));
  return n;
}
// SVG element.
export function s(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
export const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------- formatting ----------
export const fmtScore = v => (v == null ? '–' : v.toFixed(1));
const FT = 3.28084;
export const height = m => (m == null ? '–' : prefs.units === 'ft' ? String(Math.round(m * FT)) : m.toFixed(1));
export const unit = () => (prefs.units === 'ft' ? 'ft' : 'm');
export const drive = m => (m == null ? null : m < 60 ? `${m}′` : `${Math.floor(m / 60)}h${pad(m % 60)}`);
const WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export const wd = iso => WD[new Date(iso.slice(0, 10) + 'T00:00:00Z').getUTCDay()];
export const dnum = iso => +iso.slice(8, 10);
export const hhmm = hr => `${pad(Math.floor(hr))}:${pad(Math.round((hr % 1) * 60) % 60)}`;
export const GO = 7;         // a score that deserves the signal colour
export const POOR = 4;

// One ramp: field → ultramarine. Read per paint so it follows the theme.
function hex(x) { x = x.replace('#', ''); if (x.length === 3) x = [...x].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(x.substr(i, 2), 16)); }
let rampCache = null;
export const resetRamp = () => { rampCache = null; };
export function ramp(score) {
  if (score == null) return 'var(--ink4)';
  if (!rampCache) rampCache = [hex(css('--ramp0')), hex(css('--ramp1'))];
  const [a, b] = rampCache, t = Math.pow(clamp((score - 2) / 7.5, 0, 1), 1.15);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

// Wind colour: glassy (<= 4 kn, as score.js) or offshore = go, cross = ink, onshore = rust.
// Rust only when the wind actually costs score: score.js windFactor f < 0.85 when known,
// else onshore from 8 kn (where f drops under 0.85 at the onshore boundary).
export const windTone = (kind, kn, f) => (kn != null && kn <= 4) || kind === 'offshore' ? 'go'
  : (f != null ? f < 0.85 : kind === 'onshore' && kn >= 8) ? 'warn' : 'cross';

// ---------- icons ----------
const P = {
  back: '<path d="M12.5 4.5L7 10l5.5 5.5"/>',
  info: '<circle cx="10" cy="10" r="7.25"/><path d="M10 9v4.6"/><circle cx="10" cy="6.4" r=".5" fill="currentColor" stroke="none"/>',
  close: '<path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>',
  theme: '<circle cx="10" cy="10" r="6.5"/><path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor" stroke="none"/>',
  settings: '<path d="M3.5 6.5h13M3.5 13.5h13"/><circle cx="7.5" cy="6.5" r="1.9" fill="var(--paper)"/><circle cx="12.5" cy="13.5" r="1.9" fill="var(--paper)"/>',
  pulses: '<path d="M2.5 14.5c2 0 2.6-7 4.8-7s2.2 4 3.7 4 1.8-6 3.7-6 1.5 9 2.8 9"/><path d="M2.5 17h15" opacity=".5"/>',
  add: '<path d="M10 4.5v11M4.5 10h11"/>',
  log: '<path d="M4 15.5h12"/><path d="M5 12.5c1.6-4.5 3.4-6 5-6 2.2 0 3.2 2.6 3.2 4.1 0 1-.6 1.9-1.6 1.9"/>',
  source: '<path d="M8.6 11.4a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-1 1"/><path d="M11.4 8.6a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l1-1"/>',
  clock: '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.2V10l2.6 1.6"/>',
  offline: '<path d="M6.2 15h7.3a3 3 0 0 0 .6-5.9A4.3 4.3 0 0 0 6.5 7.7 3.7 3.7 0 0 0 6.2 15z"/><path d="M3.5 3.5l13 13"/>',
  refresh: '<path d="M15.5 9.5a5.5 5.5 0 1 1-1.7-4"/><path d="M14.5 2.8v3.1h-3.1"/>',
  car: '<path d="M4 12.5l1.4-4.1a1.5 1.5 0 0 1 1.4-1h6.4a1.5 1.5 0 0 1 1.4 1l1.4 4.1v2.5H4z"/><circle cx="7" cy="12.6" r=".6" fill="currentColor"/><circle cx="13" cy="12.6" r=".6" fill="currentColor"/>',
  boat: '<path d="M3.5 12.5h13l-2 3h-9z"/><path d="M10 4.5v8M10 5l4 5.5h-4"/>',
  plus: '<path d="M10 5v10M5 10h10"/>',
  minus: '<path d="M5 10h10"/>',
  check: '<path d="M5 10.5l3.2 3.2L15 6.5"/>',
  undo: '<path d="M7 5.5L4 8.5l3 3"/><path d="M4.5 8.5H12a4 4 0 0 1 0 8H9"/>',
  smaller: '<path d="M3 14c2.5 0 3-2.5 7-2.5s4.5 2.5 7 2.5"/>',
  same: '<path d="M3 14c2.5 0 3.2-5 7-5s4.5 5 7 5"/>',
  bigger: '<path d="M3 14c2.5 0 3.2-9 7-9s4.5 9 7 9"/>',
  good: '<circle cx="10" cy="10" r="6.5"/><path d="M7 11.5c1.6 1.8 4.4 1.8 6 0"/>',
  bad: '<circle cx="10" cy="10" r="6.5"/><path d="M7 13c1.6-1.8 4.4-1.8 6 0"/>',
  pin: '<path d="M10 17s5.5-5 5.5-9.2a5.5 5.5 0 0 0-11 0C4.5 12 10 17 10 17z"/><circle cx="10" cy="7.8" r="1.8"/>',
  trash: '<path d="M4.5 6h11M8 6V4.5h4V6M6 6l.7 9.5h6.6L14 6"/>',
};
export const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 20 20" aria-hidden="true">${P[name] || ''}</svg>`;
export const iconEl = (name, cls) => { const t = document.createElement('template'); t.innerHTML = icon(name, cls); return t.content.firstChild; };

// Daylight window glyph: the sun's arc with the sun where the window sits (dawn low left … late low right).
const WIN_POS = { dawn: 0.12, morning: 0.36, midday: 0.6, late: 0.86 };
export function winIcon(id) {
  const t = WIN_POS[id] ?? 0.5, a = Math.PI * (1 - t), x = 10 + 7 * Math.cos(a), y = 14 - 7 * Math.sin(a);
  return `<svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 14h15" opacity=".45"/><path d="M3 14a7 7 0 0 1 14 0" opacity=".45" stroke-dasharray="1 2"/><circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="2.1" fill="currentColor" stroke="none"/></svg>`;
}

// Wind glyph against the shore: shore line below, sea above. Offshore points out to sea, onshore into the shore.
export function windIcon(kind, kn) {
  const tone = windTone(kind, kn);
  if (kn != null && kn <= 4) return `<svg class="ic wind ${tone}" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 16.5h14" class="shore"/><circle cx="10" cy="9.5" r="3"/></svg>`;
  const path = kind === 'offshore' ? '<path d="M10 15V4.5M6.8 7.6L10 4.4l3.2 3.2"/>'
    : kind === 'onshore' ? '<path d="M10 3.5V14M6.8 10.9L10 14.1l3.2-3.2"/>'
      : '<path d="M3.5 9.5h12.5M12.9 6.3l3.2 3.2-3.2 3.2"/>';
  return `<svg class="ic wind ${tone}" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 16.5h14" class="shore"/>${path}</svg>`;
}

// Tide glyph: a level in a small vessel, arrow for rising/falling.
export function tideIcon(word, rising) {
  const lv = { low: 0.15, 'low-mid': 0.33, mid: 0.5, 'mid-high': 0.67, high: 0.85 }[word];
  if (lv == null) return '';
  const y = 16 - lv * 11;
  const ar = rising == null ? '' : rising ? '<path d="M15.5 8.5l1.5-2 1.5 2" />' : '<path d="M15.5 11.5l1.5 2 1.5-2"/>';
  return `<svg class="ic" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 4v12h10V4" opacity=".55"/><path d="M3 ${y.toFixed(1)}h10" /><path d="M3.6 ${y.toFixed(1)}V16h8.8V${y.toFixed(1)}z" fill="currentColor" stroke="none" opacity=".18"/>${ar}</svg>`;
}

// The week stripe: 7 days × 4 windows, one ramp. mark = [day, window] to underline.
export function stripe(rows, mark, cls = '') {
  const w = h('div', { class: 'stripe ' + cls, 'aria-hidden': 'true' });
  rows.forEach((d, i) => {
    const g = h('span', { class: 'sd' });
    d.forEach((c, k) => {
      const cell = h('i'); cell.style.background = ramp(c.score); cell.style.height = `${Math.round(5 + 15 * Math.min(1, Math.max(0, (c.score ?? 0) / 10)))}px`;
      if (mark && mark[0] === i && mark[1] === k) cell.className = 'on';
      g.append(cell);
    });
    w.append(g);
  });
  return w;
}

// First open with nothing cached and the fetch failed: say so and offer one retry, never an endless skeleton.
export function noData(st, retry) {
  const off = st.error === 'offline';
  return h('div', { class: 'state' }, h('span', { html: icon(off ? 'offline' : 'clock') }),
    h('p', { class: 'mono dim' }, off ? 'no signal · no forecast yet' : 'forecast did not load'),
    h('button', { class: 'retry', 'aria-label': 'Try again', onclick: retry, html: icon('refresh') + '<span>Retry</span>' }));
}
