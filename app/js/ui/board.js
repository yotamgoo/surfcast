// Board (V16): the sea band holds search and the selected day's best window within reach (prefs.maxDrive of the home base) (time range, spot, height, period, wind dial, score
// out of 10). Under it the hero spot's day as four glass track cards on a shared time axis (score, waves, wind, tide) with the
// best window carried through; the 16-day strip (bars by best score, score and top height; 7 in view); the time-of-day switch;
// every spot ranked by its DISPLAYED score for that day and window. Search (focus the field) filters the spot database (data/
// spot-db.json when present), match quality first, then score; with an empty query it lists every spot by score.
import * as S from '../store.js';
import { rate, tier, sortKey, range, windText, TREND_FROM } from '../rating.js';
import { searchSpots, dbList, dbSource, facingOf, pinOf, ratable } from '../spotdb.js';
import { esc, kn, dow, dnum, dayLong, ICON, band, scoreParts, wordHtml, statusBanner, rangeFor, revealDay, hrsT, capText, clock, heroTime, boardHeroPx, vw, bandW, scoreW, cardW, sheet, closeSheet, ratingHtml, ageSpan, buildTag, dayWx } from './kit.js';
import { titleIcon } from './icons.js';
import * as U from '../units.js';
import { dial, relOf, dayBar, mini, boardTracks, trackScale, hhmm, sgn1, zoomOf, boardRange } from './draw.js';
import { bindPinch } from './pinch.js';
import { skyAt, applySky } from '../sky.js';
import { WINDOWS } from '../score.js';
import { BASES, driveMin, km } from '../travel.js';

// time-of-day tabs: "Best", then each scoring window by its hours (score.js WINDOWS), its word kept for screen readers
const WINS = [{ id: 'best', label: 'Best' }, ...WINDOWS.map(w => ({ id: w.id, word: w.label, w: [w.from, w.to] }))];
// the time-of-day capsules say the window's word (five ":00" ranges would not fit at 360); the caption under them gives its hours
const tabText = W => (W.w ? W.word : W.label);
const tabAria = W => (W.w ? `${W.word}, ${clock(W.w[0])} to ${clock(W.w[1])}` : `${W.label} time at each spot`);
const ui = { day: 0, win: 'best', q: '', search: false, dayPicked: false, more: false };   // more: list expanded, kept for the visit
const TOP = 5;   // spots shown before "All N spots"
let app = null, ctx = null, cache = new Map(), reach = null;

const sv = (id, d) => { const k = id + '|' + d; if (!cache.has(k)) cache.set(k, S.spotView(id, d, { span: 16 })); return cache.get(k); };
const nDays = () => Math.max(1, Math.min(16, S.dayDates().length));
// 'best': the day's best 2-3 h session, the number the hero, strip and spot hero show; otherwise that window, as the spot table
const pickWin = (day, win) => (win === 'best' ? { score: day.best, size: day.bestSize, hr: day.bestHr, from: day.bestFrom, to: day.bestTo } : day.windows.find(x => x.id === win));
const reachDay = d => (reach ||= S.reachDays())[d] || {};   // per day, the best session in reach (store.reachDays)

// One spot on one day in one window: score, the hour, that hour's view, the day's hours for the mini curve.
function slot(id, d, win) {
  const v = sv(id, d); if (!v || !v.days[d]) return null;
  const w = pickWin(v.days[d], win);
  if (!w || w.score == null) return { score: null, hours: v.hours, off: v.spot.offshore };
  const h = v.hours.find(x => x.hr === w.hr);
  return { score: w.score, size: w.size, hr: w.hr, w, h, hours: v.hours, off: v.spot.offshore };
}
const rk = x => sortKey(x.score, x.size);   // the displayed (capped) score
const rows = () => S.state.entries.map(e => ({ id: e.spot.id, name: e.spot.name, ...slot(e.spot.id, ui.day, ui.win) })).sort((a, b) => rk(b) - rk(a));

// strip cell: the day's best reachable session, the same window and number the hero shows for that day
function dayInfo(d) {
  const { s, size } = reachDay(d), date = S.dayDates()[d];
  if (!s) return { date, score: null };
  return { date, score: s.score, size, hb: s.hb };
}

// ---------- band: hero ----------
function heroOf(d) {
  const { s } = reachDay(d), date = S.dayDates()[d];
  if (!s) return null;
  const v = sv(s.spotId, d), ph = v.hours.find(x => x.hr === s.peakHr);
  const p = scoreParts(s.score, ph?.factors?.size);
  return { s, v, ph, p, weak: p.r === 'n' || p.r < 2, date };
}
function heroHtml(H) {
  if (!H) {
    const late = ui.day === 0;
    return `<div class="hero none"><div class="lab">${late ? 'Today' : esc(dayLong(S.dayDates()[ui.day], ui.day))}</div>
      <div class="msg">${late ? 'No daylight window left' : 'Nothing within reach'}</div><div class="lab">${late ? 'Pick a day below' : `near <button class="basebtn press" type="button" data-base aria-haspopup="dialog">${esc(S.base().name)}${ICON.chev}</button>`}</div></div>`;
  }
  const { s, v, ph, p, weak } = H;
  // each label sits on what it names (owner: "What does this 06-08 symbolise?"): the home base on its own line ("Near Bukit",
  // tappable, opens the base sheet), then "Best time tomorrow" right over the time, the time as clock time beside the score,
  // then the spot (the chevron after its name says the rest of the hero opens it). No drive time (owner: "no need for it").
  const T = heroTime(s.from, s.to, bandW() - scoreW(p) - 12, boardHeroPx(vw()), 'board');
  return `<div class="hero"><div class="lab"><button class="basebtn press" type="button" data-base aria-haspopup="dialog" aria-label="Home base ${esc(S.base().name)}, change">Near ${esc(baseShort(S.base()))}${ICON.chev}</button></div>
    <a class="herolink press" href="#/spot/${s.spotId}?day=${ui.day}&hr=${s.peakHr}" aria-label="Open ${esc(s.name)}, best time ${esc(dayLong(H.date, ui.day))} ${T.aria}">
    <div class="lab when">Best time ${esc(dayLong(H.date, ui.day))}</div>
    <div class="hm"><div class="win${weak ? ' weak' : ''}" style="font-size:${T.size}px">${T.html}</div>
      <div class="score"><b>${p.num}<small>/10</small></b><span>${wordHtml(p)}</span></div></div>
    <div class="ess"><span class="spot">${esc(s.name)}${ICON.chev}</span><span class="nums"><span class="num">${rangeFor(s.hb, ui.day)}<u>${U.hUnit()}</u></span><span class="num">${Math.round(s.swT)}<u>s</u></span>
      <span class="num">${dial(relOf(ph?.windD, v.spot.offshore), 24, { band: true, min: true })}${kn(s.windKn)}<u>${U.wUnit()}</u></span></span></div>${(wx => (wx.length ? `<div class="bwx">${wx.map(x => `<span class="nw">${x}</span>`).join(' · ')}</div>` : ''))(dayWx(v.hours, s.peakHr))}</a></div>`;
}
// ---------- home base: a bottom sheet listing the bases; the choice is kept in prefs (no location prompt) ----------
const baseShort = b => b.name.split(',')[0].replace(/ \(.*\)$/, '');
function baseSheet() {
  const cur = S.base(), pool = {};   // the spots each base would rank: the Israeli coast for an Israeli base, the built-in spots otherwise
  const n = b => (pool[b.island === 'Israel' ? 'il' : 'id'] ||= S.spotsFor(b)).filter(s => { const m = driveMin(b, s); return m != null && m <= S.prefs.maxDrive; }).length;
  sheet('Home base', `<p>The board ranks the spots near your base.</p>
    <div class="bases" role="radiogroup" aria-label="Home base">${BASES.map(b => `<button class="press" type="button" role="radio" aria-checked="${b.id === cur.id}" data-pick="${b.id}">
      <span><b>${esc(b.name)}</b><small>${n(b)} spots in reach</small></span>${b.id === cur.id ? ICON.check : ''}</button>`).join('')}</div>`);
  document.querySelectorAll('[data-pick]').forEach(btn => btn.onclick = () => {
    S.setBase(btn.dataset.pick); closeSheet(); ui.dayPicked = true; render(); scrollTo(0, 0);
  });
}
// ---------- the day card ----------
function dayCard(H) {
  if (!H) return `<div class="card daycard empty"><p>The strip below has the other days.</p></div>`;
  return tracksCard(H);
}
// Separated tracks (owner's pick, V16 I): four small glass cards, each a name and its headline number, then its marks with
// values at the ticks; the shared hour axis under the last one.
function tracksCard(H) {
  const { s, v, p, ph, weak } = H, w = cardW(), href = `#/spot/${s.spotId}?day=${ui.day}&hr=${s.peakHr}`;
  // zoom (v54, the spot screen's pref, set by a pinch): Detail draws first light to last light (v40), Whole day 00:00-24:00 in
  // the same width; the score is daylight only either way, the other charts draw the real night hours
  const Z = zoomOf(S.prefs), R = boardRange(Z, v.sun, s.to);
  const T = boardTracks({ w, hours: v.hours, ...R, off: v.spot.offshore, win: { from: s.from, to: s.to }, weak, tide: v.tide, trend: tier(ui.day) === 'trend', scale: scaleOf(s.spotId, Z),
    marks: Z === 'day' ? [v.sun?.dawn, v.sun?.dusk] : [] });
  const ext = [...(v.tide?.highs || []).map(e => ({ ...e, k: 'high' })), ...(v.tide?.lows || []).map(e => ({ ...e, k: 'low' }))].filter(e => e.hr >= T.h0 && e.hr <= T.h1);
  const hi = ext.filter(e => e.k === 'high').sort((a, b) => b.sea - a.sea)[0] || ext.sort((a, b) => a.sea - b.sea)[0];
  const rowsT = [
    ['Score', '', `${p.num} · ${hrsT(s.from, s.to)}`, T.score],
    ['Waves', U.hUnit(), `${rangeFor(s.hb, ui.day)} ${U.hUnit()}`, T.waves],
    ['Wind', U.wUnit(), `${kn(s.windKn)} ${U.wUnit()} ${windText(s.windKn, s.windKind)}`, T.wind],
    ['Tide', U.hUnit(), hi ? `${hi.k} ${hhmm(hi.hr)} ${sgn1(hi.sea)} ${U.hUnit()}` : 'not forecast', T.tide],
  ];
  // the board's headers are not scrubbed, so what the hero already says is not said again (score and window, height, the tide's own chart label; wind keeps its word)
  const dup = { Score: '', Waves: '', Wind: windText(s.windKn, s.windKind), Tide: '' };
  const head = (n, unit, val) => `<div class="th"><span>${titleIcon(n, 17)}${n}${unit ? ` <i>${unit}</i>` : ''}</span>${dup[n] ? `<b>${esc(dup[n])}</b>` : ''}</div>`;
  // the cards are plain (owner: a tap anywhere on the board threw him to the spot screen); the hero and one explicit button
  // under the last card are the ways in, to the same day and peak hour
  return `<div class="trk2">${rowsT.map(([n, unit, val, g], i) => `<div class="card trkc">${head(n, unit, val)}${g}${i === 3 ? T.axis : ''}</div>`).join('')}</div>
    <a class="openbtn press" href="${href}" data-open><span>Open ${esc(s.name)}</span>${ICON.chev}</a>`;
}
// pinch on the board (v54): in = Whole day, out = first to last light; only the track cards are redrawn, the page stays put
function bindPinchCards() {
  app.querySelectorAll('.trk2 .trkc').forEach(c => bindPinch(c, { get: () => zoomOf(S.prefs), set: setZoom }));
}
function setZoom(z) {
  if (z === zoomOf(S.prefs)) return;
  const H = heroOf(ui.day), old = app.querySelector('.trk2'); if (!H || !old) return;
  S.prefs.zoom = z; S.savePrefs();
  const y = scrollY; const t = document.createElement('div'); t.innerHTML = tracksCard(H); old.replaceWith(t.querySelector('.trk2')); bindPinchCards(); scrollTo(0, y);
}
// the track scales of one spot over all its days (the same as on its spot screen), kept until the data changes
let scData = null, scUnits = ''; const scMemo = new Map();
function scaleOf(id, Z = 'detail') {
  if (scData !== S.state.data || scUnits !== U.signature()) { scData = S.state.data; scUnits = U.signature(); scMemo.clear(); }
  const key = id + '|' + Z;   // Whole day counts the night hours too (the cards draw them), as the spot screen does
  if (!scMemo.has(key)) {
    const v0 = S.spotView(id, 0, { span: 16 }), n = v0.days.filter(d => d.windows.length).length || 1;
    scMemo.set(key, trackScale(Array.from({ length: n }, (_, d) => ({ hours: d ? S.spotView(id, d, { span: 16 }).hours : v0.hours, rated: v0.spot.ratable })), TREND_FROM, { light: Z !== 'day' }));
  }
  return scMemo.get(key);
}
function strip() {
  return `<div class="strip" role="group" aria-label="Day">${Array.from({ length: nDays() }, (_, i) => {
    const c = dayInfo(i), on = i === ui.day, t = tier(i) === 'trend', p = scoreParts(c.score, c.size), r = c.hb == null ? null : range(c.hb, t);
    return `<button class="dc press${on ? ' on' : ''}${i === 10 ? ' t0' : ''}" aria-pressed="${on}" data-day="${i}" aria-label="${esc(dayLong(c.date, i))}, best ${p.num}">
      ${dayBar(c.score == null ? null : +p.num, { on, trend: t })}
      <span class="dn">${i === 0 ? 'Today' : `${dow(c.date)} ${dnum(c.date)}`}</span><span class="ds">${p.num}</span><span class="dh">${r ? `${t ? '~' : ''}${U.hv(r[1])}${U.hUnit()}` : ''}</span></button>`;
  }).join('')}<a class="dc more press" href="#/long" aria-label="16-day long range">${ICON.cal}<span class="dn">Long</span><span class="dn">range</span></a></div>`;
}

function rowHtml(r) {
  const href = `#/spot/${r.id}?day=${ui.day}${r.hr != null ? '&hr=' + r.hr : ''}`;
  if (r.score == null) return `<a class="row press" href="${href}">${dial(null, 28)}<div class="t"><div class="n">${esc(r.name)}</div><div class="m"><span>no daylight score</span></div></div><div class="sc"><b class="nil">-</b><span>dark</span></div></a>`;
  const h = r.h, W = WINS.find(w => w.id === ui.win), win = W.w || (r.w ? [r.w.from, r.w.to] : null), p = scoreParts(r.score, r.size);
  return `<a class="row press" href="${href}">${dial(relOf(h.windD, r.off), 28)}
    <div class="t"><div class="n">${esc(r.name)}</div><div class="m"><span>${rangeFor(h.hb, ui.day)} ${U.hUnit()}<i></i>${kn(h.wind)} ${U.wUnit()}</span>${mini(r.hours, win)}</div></div>
    <div class="sc"><b>${p.num}</b><span>${wordHtml(p)}</span></div></a>`;
}
// a database spot that is not a built-in spot: no forecast until opened; plain words say how rough its pin / facing are
function dbRowHtml(rec, alt) {
  const f = facingOf(rec), pn = pinOf(rec);
  const tags = [pn === 'town' ? 'pin: nearest town' : pn === 'approx' ? 'approx. pin' : '', ratable(rec) ? 'approx. rating' : rec.sheltered?.length ? 'sheltered, no rating' : 'facing unknown'].filter(Boolean);
  return `<a class="row db press" href="#/spot/db-${encodeURIComponent(rec.id)}">${dial(null, 28, { compass: true })}<div class="t"><div class="n">${esc(rec.name)}</div>
    <div class="m"><span>${esc([rec.type, rec.dir].filter(x => x && x !== 'unknown').join(' ') || 'spot')}</span></div>${rec.island || rec.region ? `<div class="plc">${esc(rec.island || rec.region)}</div>` : ''}${alt ? `<div class="alt">"${esc(alt)}"</div>` : ''}
    <div class="tg">${tags.map(t => `<span class="nw">${t}</span>`).join(' · ')}</div></div><div class="sc"><b class="nil">-</b><span>open</span></div></a>`;
}

const searchField = (n, active) => `<label class="search${ui.q ? ' has' : ''}">${ICON.search}
  <input id="q" type="search" placeholder="Search ${n} spots" value="${esc(ui.q)}" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Search spots">
  <button class="clear press" type="button" aria-label="Clear search">${ICON.close}</button></label>${active ? '<button class="cancel press" type="button">Cancel</button>' : ''}`;
const foot = () => `<footer class="foot"><div class="src"><span class="nw">Open-Meteo · ${ageSpan()} · ${buildTag()} ·</span> <span class="nw">height is our estimate at the break</span>${dbSource() === 'db' ? ' · <span class="nw">search: spot database</span>' : ''}</div></footer>`;

function render() {
  cache = new Map(); reach = null;
  if (ctx.state === 'loading' || (!S.state.entries.length && S.state.loading)) return renderLoading();
  if (!S.state.entries.length) return renderEmpty();
  ui.day = Math.min(ui.day, nDays() - 1);
  // after today's last daylight window (evening), the board opens on tomorrow unless a day was picked
  if (!ui.dayPicked && ui.day === 0 && nDays() > 1 && !heroOf(0)) ui.day = 1;
  const n = dbSource() === 'db' ? dbList().length : S.state.entries.length;
  if (ui.search || ui.q) return renderSearch(n);
  const H = heroOf(ui.day), all = rows(), W = WINS.find(w => w.id === ui.win);
  // N: the band follows the best window's hour at that spot (the hour its spot screen opens on); no window today: now
  const nowT = S.localNowIso(); applySky(H ? skyAt(H.s.peakHr, H.v.sun) : ui.day === 0 ? skyAt(+nowT.slice(11, 13) + +nowT.slice(14, 16) / 60, null) : null);
  app.innerHTML = `
  ${band(`<div class="bandtop">${searchField(n, false)}</div>${statusBanner(ctx.state)}${heroHtml(H)}`)}
  <main class="page">
    ${dayCard(H)}
    ${strip()}
    <div class="ctl"><div class="seg" role="group" aria-label="Time of day">${WINS.map(w => `<button class="press" aria-pressed="${w.id === ui.win}" data-win="${w.id}" aria-label="${tabAria(w)}">${tabText(w)}</button>`).join('')}</div></div>
    <div class="cap"><span>${capText(all.length, W.w, tier(ui.day) === 'trend')}</span>
      <button class="lk press" data-rating aria-label="Rating words">Rating words ${ICON.info}</button></div>
    <div class="card rows" id="spotrows">${(ui.more ? all : all.slice(0, TOP)).map(rowHtml).join('')}${all.length > TOP ? `<button class="morebtn press" type="button" aria-expanded="${ui.more}" aria-controls="spotrows" data-more>${ui.more ? 'Show less' : `All ${all.length} spots`}${ICON.chev}</button>` : ''}</div>
    ${foot()}
  </main>`;
  bind();
}
function renderSearch(n) {
  const all = rows(), byId = new Map(all.map(r => [r.id, r]));
  const res = searchSpots(ui.q, { scoreOf: rec => (rec.seedId && byId.has(rec.seedId) ? rk(byId.get(rec.seedId)) : -1), near: rec => km(S.base(), rec) });
  // empty query: the spots within reach of the home base first (by score), then the rest nearest first
  const near = id => { const e = S.state.entries.find(x => x.spot.id === id), m = e && driveMin(S.base(), e.spot); return m != null && m <= S.prefs.maxDrive; };
  const dist = id => { const e = S.state.entries.find(x => x.spot.id === id); return e ? km(S.base(), e.spot) : 1e9; };
  const byNear = [...all].sort((a, b) => near(b.id) - near(a.id) || (near(a.id) ? rk(b) - rk(a) : dist(a.id) - dist(b.id)));
  const W = WINS.find(w => w.id === ui.win), when = `${dayLong(S.dayDates()[ui.day], ui.day)} · ${W.w ? hrsT(W.w[0], W.w[1]) : 'best time'}`;
  let body;
  if (!ui.q) body = `<div class="card rows"><div class="gh"><span>Near ${esc(baseShort(S.base()))} first</span><span>${esc(when)}</span></div>${byNear.map(rowHtml).join('')}</div>`;
  else if (res.total) body = `<div class="card rows">${res.groups.map(g => `<div class="gh"><span>${esc(g.group)}</span><span>${g.hits.length}</span></div>${g.hits.map(h => {
      const r = h.rec.seedId && byId.get(h.rec.seedId); return r ? rowHtml(r) : dbRowHtml(h.rec, h.alt);
    }).join('')}`).join('')}${res.total > res.shown ? `<div class="gh"><span>${res.shown} of ${res.total} shown</span><span></span></div>` : ''}</div>`;
  else body = `<div class="card empty"><b>No spot called "${esc(ui.q)}"</b><p>Searched names and other names.</p><button class="btn press" data-clear>Clear search</button></div>`;
  app.innerHTML = `
  ${band(`<div class="bandtop">${searchField(n, true)}</div>${statusBanner(ctx.state)}${ui.q ? `<div class="sline">${res.total ? `${res.total} match${res.total === 1 ? '' : 'es'} · best match first, then score` : 'No match'}</div>` : ''}`, 'short')}
  <main class="page">${body}${foot()}</main>`;
  bind();
}
function renderLoading() {
  app.innerHTML = `${band(`<div class="bandtop"><div class="search dim">${ICON.search}<span>Loading forecast</span></div></div>
    <div class="hero"><div class="sk w40 band"></div><div class="sk w70 tall band"></div><div class="sk w60 band"></div></div>`)}
  <main class="page" aria-busy="true"><div class="card daycard"><div class="sk w30"></div><div class="sk tall2"></div><div class="sk w80"></div><div class="sk w60"></div></div>
    <div class="card rows">${Array.from({ length: 6 }, () => '<div class="row"><span class="sk dot"></span><div class="t"><div class="sk w60"></div><div class="sk w40 thin"></div></div><span class="sk sq"></span></div>').join('')}</div></main>`;
}
function renderEmpty() {
  app.innerHTML = `${band(`<div class="bandtop"><div class="search dim">${ICON.search}<span>Search 17 spots</span></div></div>${statusBanner(ctx.state)}
    <div class="hero none"><div class="msg">No forecast yet</div><div class="lab">SurfCast needs one connection to fetch the first forecast.</div></div>`)}
  <main class="page"><div class="card empty"><b>Nothing saved on this phone</b><p>Once a forecast loads it stays here for offline use.</p><button class="btn press" data-retry>Try again</button></div></main>`;
  bindRetry();
}
const bindRetry = () => app.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => S.load(true));
function focusQ() { const q = document.getElementById('q'); if (!q) return; q.focus({ preventScroll: true }); const n = q.value.length; q.setSelectionRange(n, n); }
function bind() {
  const q = document.getElementById('q');
  q.onfocus = () => { if (!ui.search) { ui.search = true; ctx.push('#/search'); render(); focusQ(); } };
  q.oninput = () => { ui.q = q.value; ctx.setQ({ q: ui.q || null }); const pos = q.selectionStart; render(); const nq = document.getElementById('q'); nq.focus({ preventScroll: true }); nq.setSelectionRange(pos, pos); };
  app.querySelector('.search .clear').onclick = e => { e.preventDefault(); ui.q = ''; ctx.setQ({ q: null }); render(); focusQ(); };
  app.querySelector('.cancel')?.addEventListener('click', () => { ui.q = ''; ctx.setQ({ q: null }); document.activeElement?.blur?.(); render(); scrollTo(0, 0); });   // Cancel (shown while the keyboard is up) clears and dismisses it; the Home tab leaves the search
  app.querySelector('[data-clear]')?.addEventListener('click', () => { ui.q = ''; ctx.setQ({ q: null }); render(); focusQ(); });
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { ui.day = +b.dataset.day; ui.dayPicked = true; ctx.setQ({ day: ui.day || null }); const x = app.querySelector('.strip')?.scrollLeft; render(); const st = app.querySelector('.strip'); if (st && x != null) st.scrollLeft = x; });
  app.querySelectorAll('[data-win]').forEach(b => b.onclick = () => { ui.win = b.dataset.win; ctx.setQ({ win: ui.win === 'best' ? null : ui.win }); const x = app.querySelector('.strip')?.scrollLeft; render(); const st = app.querySelector('.strip'); if (st && x != null) st.scrollLeft = x; });
  app.querySelector('[data-rating]')?.addEventListener('click', () => sheet('Rating words', ratingHtml(null)));
  app.querySelectorAll('[data-base]').forEach(b => b.onclick = baseSheet);
  app.querySelector('[data-more]')?.addEventListener('click', () => {
    ui.more = !ui.more; const y = scrollY, x = app.querySelector('.strip')?.scrollLeft; render(); const st = app.querySelector('.strip'); if (st && x != null) st.scrollLeft = x;
    scrollTo(0, y); app.querySelector('[data-more]')?.focus({ preventScroll: true });
  });
  bindRetry();
  bindPinchCards();
  revealDay(app, ui.day);
}

export const board = {
  mount(el, p, c) {
    app = el; ctx = c; if (p.get('list') === 'all') ui.more = true;   /* list=all: screenshots and checks only */ ui.day = +(p.get('day') || 0); ui.dayPicked = p.get('day') != null; ui.win = WINS.some(w => w.id === p.get('win')) ? p.get('win') : 'best';
    ui.q = p.get('q') || ''; ui.search = !!(p.get('s') || ui.q); render();
  },
  update() { if (document.activeElement?.id === 'q') return; render(); },   // never re-render under the user's typing
  resize() { if (document.activeElement?.id === 'q') return; const x = app.querySelector('.strip')?.scrollLeft; render(); const st = app.querySelector('.strip'); if (st && x) st.scrollLeft = x; },
};
// once the band has scrolled away, a glass strip sits behind the phone's status bar so rows never run under the clock
addEventListener('scroll', () => { if (document.documentElement.dataset.route === 'board') document.body.classList.toggle('scrolled', scrollY > 140); }, { passive: true });
