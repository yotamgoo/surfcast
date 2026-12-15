// SurfCast app shell (V16): hash router, data load, service worker.
// Routes: #/ board (?day=&win=&q=&s=1 search open) · #/spot/<id> (?day=&hr=&view=table) · #/long (?spot=). Old routes (#/pulses,
// #/settings, #/add, #/how) land on the board or 16 days: add-spot is gone (owner decision), settings/how have no screen.
// Page flags in location.search (screenshots and demos only): ?state=loading|offline|failed|stale, ?sheet=rating|height|facts|base|look, ?base=<id>,
// ?scroll=N, ?shot=1.
import * as S from './store.js';
import { watchUpdates } from './update.js';
import { applySky, setLook, lookOf } from './sky.js';
import { loadSpotDb } from './spotdb.js';
import { loadSat } from './sat.js';
import { board } from './ui/board.js';
import { spot } from './ui/spot.js';
import { long } from './ui/long.js';
import { closeSheet, ageText } from './ui/kit.js';

const app = document.getElementById('app');
const flags = new URLSearchParams(location.search);
try { localStorage.removeItem('surfcast.glass'); } catch { /* the glass trial's remembered choice (?glass=1|2) is gone: one look for all */ }
if (flags.get('base')) S.prefs.base = flags.get('base');   // ?base=canggu: screenshots only, not saved
setLook(lookOf(S.prefs));   // the light look unless "Follow time of day" was chosen
const html = document.documentElement;
if (flags.get('shot')) html.dataset.shot = '1';
let cur = null, internalNav = false;

function parse() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, q = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const p = new URLSearchParams(q);
  if (parts[0] === 'spot' && parts[1]) return { name: 'spot', id: decodeURIComponent(parts[1]), p };
  if (parts[0] === 'long' || parts[0] === 'pulses') return { name: 'long', p };
  return { name: 'board', p };
}
// Screens keep their own UI state in the hash without adding history entries.
function setQ(patch) {
  const raw = location.hash.replace(/^#/, '') || '/', [path, q = ''] = raw.split('?'), p = new URLSearchParams(q);
  for (const [k, v] of Object.entries(patch)) { if (v == null || v === '') p.delete(k); else p.set(k, v); }
  const s = p.toString();
  history.replaceState(history.state, '', `${location.pathname}${location.search}#${path}${s ? '?' + s : ''}`);
}
const ctx = { setQ, state: flags.get('state'), cameFromApp: () => internalNav };

function route() {
  const r = parse();
  closeSheet();
  html.dataset.route = r.name;
  document.body.classList.remove('scrolled');
  html.toggleAttribute('data-searching', r.name === 'board' && !!r.p.get('q'));
  if (r.name === 'long') applySky(null);   // the long range shows many days: the day band
  cur = { board, spot, long }[r.name];
  cur.mount(app, r.p, ctx, r.id);
  if (!flags.get('scroll')) scrollTo(0, 0);
}
addEventListener('hashchange', () => { internalNav = true; route(); });
S.subscribe(() => { html.toggleAttribute('data-searching', !!parse().p.get('q') && parse().name === 'board'); cur?.update(); });
addEventListener('online', () => S.load());
// about hourly: refetch quietly when the app opens, returns to the foreground, or has stayed open past the hour; keep the footer age true
const tick = () => {
  if (document.visibilityState === 'hidden' || flags.get('state')) return;
  S.refreshIfDue();
  document.querySelectorAll('[data-age]').forEach(el => { el.textContent = ageText(S.minutesOf(el.dataset.age || null)) || 'age unknown'; });
};
document.addEventListener('visibilitychange', tick);
addEventListener('pageshow', e => { if (e.persisted) tick(); });
setInterval(tick, 60 * 1000);
// charts are drawn at the card's real width: redraw when the width changes (rotation, split view), not on every resize event
let lastW = document.documentElement.clientWidth, rz = 0;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const w = document.documentElement.clientWidth; if (w !== lastW) { lastW = w; cur?.resize?.(); } }, 120); });

(async () => {
  if (!location.hash.includes('/spot/db-')) route();   // cached forecast (if any) renders at once; a database spot waits for the DB
  await Promise.all([loadSpotDb(), loadSat()]);   // local files, fast: search falls back to the built-in spots without the db; no manifest, no satellite card
  route();
  if (flags.get('state') !== 'loading') await S.load();
  if (flags.get('scroll')) { html.dataset.scrollshot = '1'; app.scrollTop = +flags.get('scroll'); document.body.classList.add('scrolled'); }
  const sh = { rating: '[data-rating]', height: '[data-est]', facts: '[data-facts]', base: '[data-base]', look: '[data-look]' }[flags.get('sheet')];
  if (sh) document.querySelector(sh)?.click();
  document.body.dataset.ready = '1';
})();

watchUpdates();   // service worker: registration, update checks, one safe reload when a new release takes over
