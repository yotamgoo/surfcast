// SurfCast UI entry: hash router, theme, data status and re-render policy. Screens live in js/ui/.
// Routes: #/ board (?tt=0|1&d=dayIndex&w=dawn|morning|midday|late) · #/spot/<id> (?d=|date=, h=hour, sheet=why|src)
//         #/pulses · #/settings · #/add · #/how
// Demo switches for designed states (screenshots): ?state=loading|stale|offline|old|empty  ?theme=light|dark
import { load, subscribe, prefs, dataStatus, state } from './store.js';
import { h, icon, resetRamp, $ } from './ui/dom.js';
import { initSheet, isOpen, closeSheet } from './ui/sheet.js';
import { renderBoard, fitBig } from './ui/board.js';
import { renderSpot, unmountSpot, spotBusy } from './ui/spot.js';
import { renderPulses } from './ui/pulses.js';
import { renderSettings, renderAdd, renderHow } from './ui/forms.js';

const qs = new URLSearchParams(location.search);
const DEMO = qs.get('state');
const view = $('#view');

// ---------- theme: day = chart paper, night = ultramarine on hard black ----------
function applyTheme() {
  const t = qs.get('theme') || prefs.theme;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', dark ? '#000000' : '#F3F0E8');
  resetRamp();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (prefs.theme === 'auto') { applyTheme(); render({ keep: true }); } });

// ---------- data status ----------
function status() {
  const st = dataStatus();
  if (DEMO === 'stale') return { ...st, kind: 'stale', minutes: 260, error: null };
  if (DEMO === 'old') return { ...st, kind: 'old', minutes: 1900, error: null };
  if (DEMO === 'offline') return { ...st, kind: 'stale', minutes: 540, error: 'offline' };
  return st;
}
function statusBadge() {
  const st = status();
  const age = st.minutes == null ? '' : st.minutes < 60 ? `${st.minutes}′` : st.minutes < 1440 ? `${Math.round(st.minutes / 60)}h` : `${Math.round(st.minutes / 1440)}d`;
  if (st.error === 'offline') return h('button', { class: 'badge warn', 'aria-label': `Offline, forecast ${age} old`, onclick: () => nav('#/settings'), html: icon('offline') + `<span class="mono">${age}</span>` });
  if (st.error === 'fetch-failed' || st.kind === 'stale' || st.kind === 'old')
    return h('button', { class: 'badge warn', 'aria-label': `Forecast ${age} old, refresh`, onclick: () => nav.reload(true), html: icon('clock') + `<span class="mono">${age}</span>` });
  if (st.loading && state.entries.length) return h('span', { class: 'badge dim', 'aria-label': 'Refreshing', html: icon('refresh') });
  return h('span', { class: 'badge' });
}

// ---------- router ----------
function parse() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, q = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  return { name: parts[0] || 'board', id: parts[1] ? decodeURIComponent(parts[1]) : null, params: new URLSearchParams(q) };
}
let lastRoute = null, pending = false, scrolls = {};
function render({ keep = false } = {}) {
  if (isOpen() || spotBusy()) { pending = true; return; }
  pending = false;
  const r = parse();
  const key = r.name + (r.id || '');
  if (!keep) scrolls[lastRoute] = scrollY;
  unmountSpot();
  const y = keep ? scrollY : (scrolls[key] ?? 0);
  view.textContent = '';
  view.dataset.route = r.name;
  const app = $('#app');
  app.dataset.state = status().kind === 'old' ? 'old' : status().error === 'offline' || status().kind === 'stale' ? 'stale' : 'live';
  ({ board: renderBoard, spot: (root, p, n) => renderSpot(root, r.id, p, n, keep), pulses: renderPulses, settings: renderSettings, add: renderAdd, how: renderHow }[r.name] || renderBoard)(view, r.params, nav);
  if (!keep && lastRoute !== key) { view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter'); }
  lastRoute = key;
  scrollTo(0, y);
}

function nav(hash, { replace = false } = {}) {
  closeSheet();
  if (replace) { history.replaceState(null, '', hash); render(); } else location.hash = hash;
}
let moved = false;                                 // an in-app step exists to go back to
nav.back = () => { if (moved) history.back(); else nav('#/', { replace: true }); };
nav.refresh = (o = {}) => render({ keep: true, ...o });
nav.reload = force => { if (!DEMO) load(force); };
nav.status = status;
nav.statusBadge = statusBadge;
nav.applyTheme = applyTheme;

addEventListener('hashchange', () => { moved = true; closeSheet(); pending = false; render(); });
addEventListener('resize', () => fitBig(view));
subscribe(() => { if (parse().name !== 'add') render({ keep: true }); });   // never wipe a half-filled form

// ---------- boot ----------
applyTheme();
initSheet();
if (DEMO === 'empty') prefs.maxDrive = 5;            // not saved: shows the designed "nothing in reach" state
if (DEMO !== 'loading') load();
render();
if (document.fonts) document.fonts.ready.then(() => fitBig(view));
// sheet closing re-runs a render that was held back while it was open
new MutationObserver(() => { if (!isOpen() && pending) render({ keep: true }); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* in-app preview panes can't run workers; the app works without */ });
}
addEventListener('online', () => nav.reload());
