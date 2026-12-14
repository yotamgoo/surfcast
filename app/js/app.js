// SurfCast app shell (V10): hash router, data load, service worker.
// Routes: #/ board (?day=&win=&q=) · #/spot/<id> (?day=&hr=&view=table) · #/long (?spot=). Old routes (#/pulses, #/settings,
// #/add, #/how) land on the board or 16 days: add-spot is gone (owner decision), settings/how have no V10 screen yet.
// Page flags in location.search (screenshots and demos only): ?state=loading|offline|failed, ?sheet=rating, ?scroll=N, ?shot=1.
import * as S from './store.js';
import { loadSpotDb } from './spotdb.js';
import { board } from './ui/board.js';
import { spot } from './ui/spot.js';
import { long } from './ui/long.js';
import { sheet, closeSheet, RATING_HTML } from './ui/kit.js';

const app = document.getElementById('app');
const flags = new URLSearchParams(location.search);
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
  html.toggleAttribute('data-searching', r.name === 'board' && !!r.p.get('q'));
  cur = { board, spot, long }[r.name];
  cur.mount(app, r.p, ctx, r.id);
  if (!flags.get('scroll')) scrollTo(0, 0);
}
addEventListener('hashchange', () => { internalNav = true; route(); });
S.subscribe(() => { html.toggleAttribute('data-searching', !!parse().p.get('q') && parse().name === 'board'); cur?.update(); });
addEventListener('online', () => S.load());

(async () => {
  if (!location.hash.includes('/spot/db-')) route();   // cached forecast (if any) renders at once; a database spot waits for the DB
  await loadSpotDb();                       // local file, fast; search falls back to the built-in spots without it
  route();
  if (flags.get('state') !== 'loading') await S.load();
  if (flags.get('scroll')) { html.dataset.scrollshot = '1'; app.scrollTop = +flags.get('scroll'); document.body.classList.add('scrolled'); }
  if (flags.get('sheet') === 'rating') sheet('Rating words', RATING_HTML);
  document.body.dataset.ready = '1';
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
