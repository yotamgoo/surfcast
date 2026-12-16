// SurfCast app shell (V16): hash router, data load, service worker, bottom tab bar.
// Routes (js/route.js): #/ board = Home (?day=&win=&q=) · #/search the spot search (old #/?s=1 and #/?q= still land there) ·
// #/spot/<id> (?day=&hr=&view=table) · #/long 16 days (?spot=) · #/settings · #/map (?box=indo|med&layer=wind|swell, js/map/map.js). #/pulses = 16 days; #/add and #/how land on the board.
// The tab bar's active tab is derived from the route; the spot screen keeps the tab he came from.
// Page flags in location.search (screenshots and demos only): ?state=loading|offline|failed|stale, ?sheet=rating|height|facts|base, ?base=<id>,
// ?scroll=N, ?shot=1.
import * as S from './store.js';
import { watchUpdates } from './update.js';
import { applySky, setLook, lookOf } from './sky.js';
import { loadSpotDb } from './spotdb.js';
import { loadSat } from './sat.js';
import { parseHash, activeTab } from './route.js';
import { mountTabs, setActiveTab } from './ui/tabs.js';
import { initMotion, enterScreen } from './ui/motion.js';
import { initLife } from './ui/life.js';
import { board } from './ui/board.js';
import { settings } from './ui/settings.js';
import { spot } from './ui/spot.js';
import { long } from './ui/long.js';
import { map } from './map/map.js';
import { closeSheet, ageText } from './ui/kit.js';

const app = document.getElementById('app');
const flags = new URLSearchParams(location.search);
try { localStorage.removeItem('surfcast.glass'); } catch { /* the glass trial's remembered choice (?glass=1|2) is gone: one look for all */ }
if (flags.get('base')) S.prefs.base = flags.get('base');   // ?base=canggu: screenshots only, not saved
setLook(lookOf(S.prefs));   // the light look unless "Follow time of day" was chosen
const html = document.documentElement;
mountTabs();
initMotion(app);   // micro-animations, added from outside the screens (js/ui/motion.js)
initLife(app);   // ambient water, sheen, lens stretch, count-up (js/ui/life.js)
if (flags.get('shot')) html.dataset.shot = '1';
let cur = null, internalNav = false;

const parse = () => parseHash(location.hash);
let lastTab;   // the tab of the last non-spot screen (null: a map opened by a direct link): the spot screen shows it as active
function syncTab() { const r = parse(); const t = activeTab(r, lastTab); if (r.name !== 'spot') lastTab = t; setActiveTab(t); }
// Screens keep their own UI state in the hash without adding history entries.
function setQ(patch) {
  const raw = location.hash.replace(/^#/, '') || '/', [path, q = ''] = raw.split('?'), p = new URLSearchParams(q);
  for (const [k, v] of Object.entries(patch)) { if (v == null || v === '') p.delete(k); else p.set(k, v); }
  const s = p.toString();
  history.replaceState(history.state, '', `${location.pathname}${location.search}#${path}${s ? '?' + s : ''}`);
}
// push: move to another hash with a history entry but without re-mounting (a screen that already changed its own state, e.g. the
// board's field turning into the search, and needs the keyboard to open from the same tap)
function push(hash) { history.pushState(null, '', `${location.pathname}${location.search}${hash}`); syncTab(); html.toggleAttribute('data-searching', !!parse().p.get('q') && parse().name === 'board'); }
const ctx = { setQ, push, state: flags.get('state'), cameFromApp: () => internalNav };

function route() {
  const r = parse();
  closeSheet();
  html.dataset.route = r.name;
  document.body.classList.remove('scrolled');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', html.style.getPropertyValue('--band-top') || '#1B5CD0');   // the plain Settings page turns it white
  html.toggleAttribute('data-searching', r.name === 'board' && !!r.p.get('q'));
  if (r.name === 'long') applySky(null);   // the long range shows many days: the day band
  syncTab();
  enterScreen(location.hash);
  cur?.unmount?.();   // the map stops its animation when the page is left
  cur = { board, spot, long, settings, map }[r.name];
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
  const sh = { rating: '[data-rating]', height: '[data-est]', facts: '[data-facts]', base: '[data-base]' }[flags.get('sheet')];
  if (sh) document.querySelector(sh)?.click();
  document.body.dataset.ready = '1';
})();

watchUpdates();   // service worker: registration, update checks, one safe reload when a new release takes over
