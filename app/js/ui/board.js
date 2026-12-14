// Board (V10): search + 16 days in the glass top bar, the best window of the week as the one glass hero card with its day curve,
// then every spot ranked by its DISPLAYED score for the chosen day and time of day, each with a legible day sparkline.
// Typing in search filters the whole spot database (data/spot-db.json when present), grouped by island.
import * as S from '../store.js';
import { rate, tier, sortKey } from '../rating.js';
import { searchSpots, dbList, dbSource, facingOf, pinOf } from '../spotdb.js';
import { esc, hh, kn, dayName, dnum, ICON, infoSmall, scoreEl, wglyph, windWord, spark10, heroCurve, dayStrip, sheet, RATING_HTML, statusBanner, rangeFor } from './kit.js';

const WINS = [{ id: 'best', label: 'Best' }, { id: 'dawn', label: 'Dawn', w: [6, 9] }, { id: 'morning', label: 'Morning', w: [9, 12] }, { id: 'midday', label: 'Midday', w: [12, 15] }, { id: 'late', label: 'Late', w: [15, 18] }];
const ui = { day: 0, win: 'best', q: '' };
let app = null, ctx = null, cache = new Map();

const sv = (id, d) => { const k = id + '|' + d; if (!cache.has(k)) cache.set(k, S.spotView(id, d, { span: 16 })); return cache.get(k); };
const nDays = () => Math.max(1, Math.min(16, S.dayDates().length));
const pickWin = (ws, win) => (win === 'best' ? ws.reduce((a, x) => (x.score != null && (!a || x.score > a.score) ? x : a), null) : ws.find(x => x.id === win));

// One spot on one day in one window: score, the hour, that hour's view, and the day's hours for the sparkline.
function slot(id, d, win) {
  const v = sv(id, d); if (!v || !v.days[d]) return null;
  const w = pickWin(v.days[d].windows, win);
  if (!w || w.score == null) return { score: null, hours: v.hours };
  const h = v.hours.find(x => x.hr === w.hr);
  return { score: w.score, size: w.size, hr: w.hr, w, h, drive: v.spot.drive, hours: v.hours };
}
const rk = x => sortKey(x.score, x.size);   // the displayed (capped) score
const rows = () => S.state.entries.map(e => ({ id: e.spot.id, name: e.spot.name, ...slot(e.spot.id, ui.day, ui.win) })).sort((a, b) => rk(b) - rk(a));

// Day strip cell for the board: per window, the best reachable spot (rating first, then score); the range of the day's top spot.
function dayInfo(d) {
  const WID = ['dawn', 'morning', 'midday', 'late'], reach = S.reachableEntries().length ? S.reachableEntries() : S.state.entries;
  const key = x => (x && x.score != null ? rate(x.score, x.size).id * 100 + x.score : -1);
  const top = xs => xs.filter(x => x && x.score != null).sort((a, b) => key(b) - key(a))[0];
  const per = WID.map(w => top(reach.map(e => slot(e.spot.id, d, w))));
  const best = top(reach.map(e => slot(e.spot.id, d, 'best')));
  return { date: S.dayDates()[d], dash: per.map(x => x?.score ?? null), sizes: per.map(x => x?.size), best: best?.score ?? null, bestSize: best?.size, hb: best?.h?.hb };
}

function hero() {
  const s = S.bestSessions({ limit: 1 })[0];
  if (!s) return `<div class="hero card"><div class="hd"><span class="tag">Best window · next 7 days</span><span></span></div><div class="nm">Nothing worth the drive</div><div class="ln">within ${S.prefs.maxDrive} min of ${esc(S.base().name)}</div></div>`;
  const di = S.dayDates().indexOf(s.day), v = sv(s.spotId, di), ph = v.hours.find(x => x.hr === s.peakHr), sz = ph?.factors?.size;
  return `<a class="hero card press" href="#/spot/${s.spotId}?day=${di}&hr=${s.peakHr}">
    <div class="hd"><span class="tag">Best window · next 7 days</span><span>${dayName(s.day, di)} ${dnum(s.day)} · ${s.drive} min</span></div>
    <div class="mid"><div class="tm">${hh(s.from)}–${hh(s.to)}</div><div class="rt">${scoreEl(s.score, sz, { word: true })}</div></div>
    <div class="nm">${esc(s.name)}</div>
    <div class="ln"><b>${rangeFor(s.hb, di)} m</b><span style="width:6px"></span>${wglyph(ph?.windD, s.windKn, s.windKind, 13)}${kn(s.windKn)} kn ${windWord(s.windKn, s.windKind)}</div>
    <div class="hsp">${heroCurve(v.hours, [s.from, s.to])}<div class="axis"><span>06</span><span>09</span><span>12</span><span>15</span><span>18</span></div></div></a>`;
}

function rowHtml(r) {
  const href = `#/spot/${r.id}?day=${ui.day}${r.hr != null ? '&hr=' + r.hr : ''}`;
  if (r.score == null) return `<li><a class="row rowp none" href="${href}"><div style="min-width:0"><div class="nm">${esc(r.name)}</div><div class="meta">no daylight score</div></div><span></span><div class="rt">${scoreEl(null)}</div></a></li>`;
  const h = r.h, W = WINS.find(w => w.id === ui.win), win = W.w || (r.w ? [r.w.from, r.w.to] : null);
  return `<li><a class="row rowp" href="${href}"><div style="min-width:0"><div class="nm">${esc(r.name)}</div>
    <div class="meta"><b>${rangeFor(h.hb, ui.day)}</b> m<span class="gap"></span>${wglyph(h.windD ?? h.swD, h.wind, h.windKind, 12)}${kn(h.wind)} kn</div></div>
    ${r.hours ? spark10(r.hours, { win }) : '<span></span>'}
    <div class="rt">${scoreEl(r.score, r.size, { word: true })}</div></a></li>`;
}
// A database spot that is not one of the built-in spots: no forecast until opened. Marks say how rough its pin / facing are.
function dbRowHtml(rec, alt) {
  const f = facingOf(rec), p = pinOf(rec);
  const tags = [p === 'town' ? 'pin: nearest town' : p === 'approx' ? 'approx. pin' : '', f === 'unknown' ? 'facing unknown' : ''].filter(Boolean);
  return `<li><a class="row rowp db" href="#/spot/db-${encodeURIComponent(rec.id)}"><div style="min-width:0"><div class="nm">${esc(rec.name)}</div>
    <div class="meta">${esc([rec.type, rec.dir].filter(x => x && x !== 'unknown').join(' ') || 'spot')}${alt ? ` · “${esc(alt)}”` : ''}</div>
    ${tags.length ? `<div class="tags">${tags.map(t => `<span class="tag2">${t}</span>`).join('')}</div>` : ''}</div>
    <span></span><div class="rt"><span class="sc" data-r="n">–</span><span class="word">open</span></div></a></li>`;
}

function render() {
  cache = new Map();
  if (ctx.state === 'loading' || (!S.state.entries.length && S.state.loading)) return renderLoading();
  if (!S.state.entries.length) { app.innerHTML = `${statusBanner(ctx.state)}<div class="empty" style="padding-top:120px"><b>No forecast yet</b>SurfCast needs one connection to fetch the first forecast.<br><button class="press" data-retry>Try again</button></div>`; bindRetry(); return; }
  ui.day = Math.min(ui.day, nDays() - 1);
  document.documentElement.toggleAttribute('data-searching', !!ui.q);   // no hero = no bloom behind the results
  const all = rows(), byId = new Map(all.map(r => [r.id, r])), res = searchSpots(ui.q, { scoreOf: rec => (rec.seedId && byId.has(rec.seedId) ? rk(byId.get(rec.seedId)) : -1) }), W = WINS.find(w => w.id === ui.win), n = dbSource() === 'db' ? dbList().length : S.state.entries.length;
  app.innerHTML = `
  ${statusBanner(ctx.state)}
  <header class="bar" style="box-shadow:none"><div class="top"><label class="search ${ui.q ? 'has' : ''}">${ICON.search}
    <input id="q" type="search" placeholder="Search ${n} spots" value="${esc(ui.q)}" enterkeyhint="search" autocomplete="off" aria-label="Search spots">
    <button class="clear" aria-label="Clear search">×</button></label>
    <a class="tb press" href="#/long" aria-label="16-day forecast">${ICON.cal}16 days</a></div></header>
  ${ui.q ? '' : hero()}
  <div class="ctlp bar">
    ${dayStrip(Array.from({ length: nDays() }, (_, i) => dayInfo(i)), ui.day, '#/long')}
    <div class="seg" role="group" aria-label="Time of day">${WINS.map(w => `<button class="press" aria-pressed="${w.id === ui.win}" data-win="${w.id}">${w.label}</button>`).join('')}</div>
  </div>
  <div class="cap2"><span>${ui.q ? `${res.shown} spot${res.shown === 1 ? '' : 's'}${res.total > res.shown ? ` of ${res.total}` : ''}` : `${all.length} spots`} · ${W.w ? `${hh(W.w[0])}–${hh(W.w[1])}` : 'best hour'}${tier(ui.day) === 'trend' ? ' · trend' : ''}</span>
    <button data-rating aria-label="Rating words">Rating ${infoSmall()}</button></div>
  ${!ui.q ? `<ul class="list">${all.map(rowHtml).join('')}</ul>`
    : res.total ? res.groups.map(g => `<div class="grp">${esc(g.group)}<span>${g.hits.length}</span></div><ul class="list">${g.hits.map(h => {
        const r = h.rec.seedId && byId.get(h.rec.seedId); return r ? rowHtml(r) : dbRowHtml(h.rec, h.alt);
      }).join('')}</ul>`).join('')
    : `<div class="empty"><b>No spot called “${esc(ui.q)}”</b>Searched names and other names.<br><button class="press" data-clear>Clear search</button></div>`}
  <div class="foot">Open-Meteo · ${S.dataStatus().minutes ?? '–'} min old · height is our estimate at the break${dbSource() === 'db' ? ' · search: spot database' : ''}</div>`;
  bind();
}
function renderLoading() {
  app.innerHTML = `<header class="bar" style="box-shadow:none"><div class="top"><div class="search">Loading forecast…</div></div></header><div class="hero card"><div class="sk" style="height:14px;width:140px"></div><div class="sk" style="height:26px;width:220px;margin-top:10px"></div></div>
  <ul class="list" aria-busy="true">${Array.from({ length: 9 }, () => '<li class="row"><div><div class="sk" style="height:15px;width:60%"></div><div class="sk" style="height:12px;width:40%;margin-top:7px"></div></div><span></span><span class="sk" style="height:22px;width:40px"></span></li>').join('')}</ul>`;
}
const bindRetry = () => app.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => S.load(true));
function bind() {
  const q = document.getElementById('q');
  q.oninput = () => { ui.q = q.value; ctx.setQ({ q: ui.q || null }); const pos = q.selectionStart; render(); const nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(pos, pos); };
  app.querySelector('.search .clear').onclick = e => { e.preventDefault(); ui.q = ''; ctx.setQ({ q: null }); render(); };
  app.querySelector('[data-clear]')?.addEventListener('click', () => { ui.q = ''; ctx.setQ({ q: null }); render(); });
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { ui.day = +b.dataset.day; ctx.setQ({ day: ui.day || null }); render(); });
  app.querySelectorAll('[data-win]').forEach(b => b.onclick = () => { ui.win = b.dataset.win; ctx.setQ({ win: ui.win === 'best' ? null : ui.win }); render(); });
  app.querySelector('[data-rating]').onclick = () => sheet('Rating words', RATING_HTML);
  bindRetry();
  const sel = app.querySelector('.strip [aria-selected="true"]'); if (sel && ui.day > 4) sel.scrollIntoView({ inline: 'center', block: 'nearest' });
}

export const board = {
  mount(el, p, c) { app = el; ctx = c; ui.day = +(p.get('day') || 0); ui.win = WINS.some(w => w.id === p.get('win')) ? p.get('win') : 'best'; ui.q = p.get('q') || ''; render(); },
  update() { if (document.activeElement?.id === 'q') return; render(); },   // never re-render under the user's typing
};
