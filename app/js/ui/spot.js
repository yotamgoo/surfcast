// Spot (V16): the sea band holds the nav, the spot and the day's best window with its score; then the hour under the cursor as a
// glass card; the 16 days as a plain day list (day, best window, height, wind, score; days 11-16 under "Trend, lower confidence";
// first 7, then all; tap a day to show it below);
// Graph | Table. Graph (P): four cards (score, surf bars, wind arrows against the coast with a speed line, tide relative to mean sea
// level), each its own chart wider than the screen that scrolls sideways on its own under a fixed marker; the value at the marker
// sits in a glass pill above the plot, the hour in one on the card's own axis. Table: every day, four windows each.
// Database spots (search results that are not built-in spots) are fetched on open; facing unknown = no rating, swell and wind only.
import * as S from '../store.js';
import { rate, body, tier, range, TREND_FROM, windText } from '../rating.js';
import { outsideWindow } from '../score.js';
import { sepLine, esc, hh, hhmm, clock, hrsT, heroTime, bandW, scoreW, kn, compass, dayName, dayLong, dow, dnum, ICON, band, scoreParts, wordHtml, windWord, sheet, ratingHtml, estimateHtml, bodyHigh, TREND_BIAS, statusBanner, rangeFor, approxTags, hrs, cardW, ageSpan, buildTag, dayCol, degC, rainTxt } from './kit.js';
import { skyAt, applySky } from '../sky.js';
import { satFor, satCaption, satCredit, framePos, coverView, waterMask, placeArrows, discHtml } from '../sat.js';
import { dbList } from '../spotdb.js';
import { icon, titleIcon } from './icons.js';
import * as U from '../units.js';
import { bindPinch } from './pinch.js';
import { crossfade } from './life.js';
import { dial, swellDial, relOf, boardTracks, trackScale, arrowSvg, sgn1, AXW, textW, C, zoomOf, dayZoom, hourAtX, timePillX, valuePillX } from './draw.js';

const ui = { id: null, from: null, day: 0, view: 'graph', hr: null, dayPicked: false, more: false, sx: {}, nowHr: 9 };   // hr: the hour the cards open on (?hr=); sx: each card's hour
const HERO_PX = 36;   // the band's time numerals: the size Home's .win has (app.css v58)
const DIAL = 50;   // the now card's wind and swell dials (v60; 62 before)
const SHOW = 7;   // the day list shows a week, then "All 16 days"
let app = null, ctx = null, cache = new Map(), pending = null, SCALE = null;

const nowH = () => { const t = S.spotNowIso(ui.id); return +t.slice(11, 13) + +t.slice(14, 16) / 60; };
const SV = d => { if (!cache.has(d)) cache.set(d, S.spotView(ui.id, d, { span: 16 })); return cache.get(d); };
const bestW = d => (d.best == null ? null : { score: d.best, size: d.bestSize, hr: d.bestHr });   // the day's best 2-3 h session
const nDays = v => v.days.filter(d => d.windows.length).length || 1;
const W4 = { dawn: 'Dawn', morning: 'Morn', midday: 'Mid', late: 'Late' };

function render() {
  cache = new Map();
  const isDb = ui.id.startsWith('db-');
  if (!S.hasEntry(ui.id)) {
    if (isDb && !pending) pending = S.loadDbSpot(decodeURIComponent(ui.id.slice(3))).then(e => { pending = null; if (!e) failDb(); });
    const msg = isDb || S.state.loading || !S.state.entries.length ? (S.state.loading || pending ? 'Loading forecast' : 'No forecast yet') : 'Unknown spot';
    app.innerHTML = `${band(`${nav()}<h1>${esc(msg)}</h1><div class="sub">${msg === 'No forecast yet' ? 'Connect once to fetch it.' : msg === 'Unknown spot' ? 'This spot is not in SurfCast.' : '&nbsp;'}</div>`)}
      <main class="page" aria-busy="${msg === 'Loading forecast'}"><div class="card hero2"><div class="sk w30"></div><div class="sk tall2"></div><div class="sk w80"></div></div></main>`;
    bindNav(); return;
  }
  const v0 = SV(0); ui.day = Math.min(ui.day, nDays(v0) - 1);
  // opened with no day after today's last daylight hour: show tomorrow, as the board does
  if (!ui.dayPicked && ui.day === 0 && ui.hr == null && nDays(v0) > 1 && !v0.hours.some(h => h.light && h.hr >= Math.floor(nowH()))) ui.day = 1;
  const v = SV(ui.day), sp = v.spot, rated = sp.ratable, isToday = ui.day === 0;
  if (ui.sxDay !== ui.day) { ui.sx = {}; ui.sxDay = ui.day; }   // another day: all four cards start over
  // one scale per track for all the spot's days, so swiping days compares like with like
  SCALE = trackScale(Array.from({ length: nDays(v0) }, (_, d) => ({ hours: SV(d).hours, rated })), TREND_FROM);   // every hour: the cards draw the whole day
  // the day's best 2-3 h: the session for a built-in spot; a database spot has no session list, so its day best (same rule)
  const dB = v.days[ui.day], own = dB && dB.best != null ? { score: dB.best, from: dB.bestFrom, to: dB.bestTo, peakHr: dB.bestHr } : null;
  const sess = rated ? S.bestSessions({ reachableOnly: false, limit: 100000, days: 16 }).find(s => s.spotId === ui.id && s.day === v.date) || own : null;
  // the "now" card (P: it no longer follows a cursor): now for today, the best window's first hour for another day
  ui.nowHr = isToday ? Math.floor(nowH()) : (sess?.from ?? bestW(v.days[ui.day])?.hr ?? 9);
  const sub = [sp.region, [sp.type, sp.dir].filter(x => x && x !== 'unknown').join(' ') || 'spot'].filter(Boolean).map(esc).join(' · ');
  app.innerHTML = `
  <div class="minibar" aria-hidden="true"><a href="${backHref()}" class="mb-back press" data-back tabindex="-1">${ICON.back}</a><span class="nm">${esc(sp.name)}</span><button class="mb-info press" data-facts tabindex="-1" aria-label="Spot facts">${ICON.info}</button></div>
  ${band(`${nav(true)}${statusBanner(ctx.state)}<h1>${esc(sp.name)}</h1><div class="sub">${sub}</div>${sp.db ? `<div class="sub tags">${approxTags(sp)}</div>` : ''}${heroHtml(v, sess, rated)}`)}
  <main class="page">
    <section class="card hero2" id="now"></section>
    ${satCard(v, isToday)}
    ${daysCard()}
    <div class="views"><div class="seg" role="group" aria-label="View"><button class="press" data-view="graph" aria-pressed="${ui.view === 'graph'}">Graph</button><button class="press" data-view="table" aria-pressed="${ui.view === 'table'}">Table</button></div>${ui.view === 'graph' ? zoomSeg() : ''}</div>
    ${ui.view === 'graph' ? `<div class="trk2 gw" id="gw"></div>${tier(ui.day) === 'trend' ? `<p class="note">${TREND_BIAS}</p>` : ''}` : `<div class="card tbl">${tableHtml(v0)}</div>`}
    <footer class="foot"><div class="src">${sepLine(['Open-Meteo', ageSpan(S.state.extra[ui.id] ? ui.id : ''), buildTag()])}${satFor(ui.id, dbList()) ? '<br>Satellite pictures contain modified Copernicus Sentinel data' : ''}</div>
      <div class="links"><button class="press" data-est>How height is estimated</button><button class="press" data-rating>Rating words</button></div></footer>
  </main>`;
  fitTitle();
  draw(v, isToday, sess);
  bind(v, isToday, sess);
}
function failDb() {
  app.innerHTML = `${band(`${nav()}<h1>Couldn't load this spot</h1><div class="sub">It needs one connection to fetch its forecast.</div>`)}
    <main class="page"><div class="card empty"><b>No forecast for this spot yet</b><button class="btn press" data-again>Try again</button></div></main>`;
  bindNav(); app.querySelector('[data-again]').onclick = () => render();
}
// opened from a map pin (?from=map&box=): back goes to that map; else to the board on the same day
const backHref = () => (ui.from ? `#/map${ui.from.box ? `?box=${encodeURIComponent(ui.from.box)}` : ''}` : `#/${ui.day ? `?day=${ui.day}` : ''}`);
const nav = (facts = false) => `<nav class="nav"><a href="${backHref()}" class="pill press" data-back>${ICON.back}${ui.from ? 'Map' : 'Board'}</a>
  ${facts ? `<button class="pill round press" data-facts aria-label="Spot facts">${ICON.info}</button>` : ''}</nav>`;
function bindNav() { app.querySelectorAll('[data-back]').forEach(a => a.onclick = e => { if (history.length > 1 && ctx.cameFromApp()) { e.preventDefault(); history.back(); } }); }
// the spot name is one line: shrink it (not below 22 px) rather than wrap or cut it; below that it may wrap to a second line
function fitTitle() {
  const h1 = app.querySelector('.band h1'); if (!h1) return;
  h1.style.fontSize = ''; h1.classList.remove('wrap');
  for (let fs = 30; fs > 22 && h1.scrollWidth > h1.clientWidth + 0.5; fs -= 1) h1.style.fontSize = fs - 1 + 'px';
  if (h1.scrollWidth > h1.clientWidth + 0.5) h1.classList.add('wrap');
}

// ---------- band hero: the day's best window, tap to put the cursor on it ----------
// the hour the spot hero shows, for life.js (the swell line follows it): the same object Home's hero sends (board.js heroHour)
const sendHeroHour = d => document.dispatchEvent(new CustomEvent('surfcast:herohour', { detail: d }));
function heroHtml(v, s, rated) {
  const when = dayLong(v.date, ui.day);
  sendHeroHour(null);
  if (!rated) {
    const pk = v.hours.filter(h => h.light && h.swH != null).reduce((a, h) => (!a || h.swH > a.swH ? h : a), null);
    return `<div class="hero sp"><div class="bw"><small>Open-ocean swell, ${esc(when)}</small><b class="mid">${pk ? `${U.hv(pk.swH)}<u>${U.hUnit()}</u>` : '-'}</b></div>
      <div class="score"><span class="nr">no rating</span></div></div>`;
  }
  if (!s) return `<div class="hero sp"><div class="bw"><small>${ui.day === 0 ? 'Today' : esc(when)}</small><b class="msg">No daylight window left</b></div></div>`;
  const ph = v.hours.find(h => h.hr === s.peakHr), p = scoreParts(s.score, ph?.factors?.size), weak = p.r === 'n' || p.r < 2;
  sendHeroHour({ mode: 'spot', spotId: ui.id, name: v.spot.name, day: ui.day, hr: s.peakHr, hb: ph?.hb ?? null, periodS: ph?.dominantSwT ?? null, windKn: ph?.wind ?? null, windD: ph?.windD ?? null, score: s.score, num: p.num, word: p.word });
  // "Best time today" right over the time, the time as clock time beside the score (owner: "What does this 06-08 symbolise?")
  const T = heroTime(s.from, s.to, bandW() - scoreW(p) - 12, HERO_PX, 'board');   // v60: Home's hero style (no colon, small raised minutes) at Home's 36 px
  return `<div class="hero sp"><button class="bw press" data-gohr="${s.from}" aria-label="Best time ${esc(when)}, ${T.aria}: scroll the graphs to it"><small>Best time ${esc(when)}</small><b class="tm${weak ? ' weak' : ''}" style="font-size:${T.size}px">${T.html}</b></button>
    <div class="score"><b>${p.num}<small>/10</small></b><span>${wordHtml(p)}</span></div></div>`;
}
const weakSess = (v, s) => { if (!s) return true; const p = scoreParts(s.score, v.hours.find(h => h.hr === s.peakHr)?.factors?.size); return p.r === 'n' || p.r < 2; };

// ---------- the cursor hour ----------
function tideNext(v, isToday, hr) {
  const ev = d => [...(d?.tide?.highs || []).map(x => ({ ...x, k: 'high' })), ...(d?.tide?.lows || []).map(x => ({ ...x, k: 'low' }))];
  if (!isToday) { const n = ev(v).filter(x => x.hr >= (hr ?? 4)).sort((a, b) => a.hr - b.hr)[0]; return n ? `${n.k} ${hhmm(n.hr)}` : ''; }
  const all = [...ev(v), ...ev(SV(1)).map(x => ({ ...x, hr: x.hr + 24 }))].sort((a, b) => a.hr - b.hr);
  const n = all.find(x => x.hr > (hr ?? nowH()));
  if (!n) return '';
  const m = Math.round((n.hr - (hr ?? nowH())) * 60);
  return `${n.k} in ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}
// the two figures inside the satellite disc (swell height, wind speed) in the chosen units
export const discFigures = h => ({ swell: h.swD != null && h.swH != null ? U.hu(h.swH) : '', wind: h.windD != null && h.wind != null ? `${kn(h.wind)} ${U.wUnit()}` : '' });
export { nowCard, ui as _ui };   // for tests
function nowCard(v, isToday, s) {
  const h = v.hours.find(x => x.hr === ui.nowHr), rated = v.spot.ratable, trend = tier(ui.day) === 'trend';
  if (!h) return '<p class="hl">No data for this hour.</p>';
  const label = isToday ? `Now · ${hhmm(nowH())}` : `${dayName(v.date, ui.day)} ${dnum(v.date)} · ${hh(ui.nowHr)}:00${s?.from === ui.nowHr ? ' · best window starts' : ''}`;
  const dark = !h.light, p = scoreParts(h.score, h.factors?.size);
  const conf = !trend && h.conf ? ` · ${({ medium: 'med.', high: 'high', low: 'low' })[h.conf.label] ?? h.conf.label} conf.` : '';
  // a night hour: just "night", no lone dash over it (manager review; "night", not "dark", since v40)
  const right = !rated ? '<b class="nil">-</b><span>no rating</span>' : dark ? '<span class="dk">night</span>' : `<b>${p.num}</b><span>${wordHtml(p)}</span>`;
  const blocked = rated && outsideWindow(h.dominantSwD, v.spot.swell) > 0, pic = !!satFor(ui.id, dbList());
  const tideTxt = h.sea == null ? 'not forecast' : tideNext(v, isToday, isToday ? nowH() : ui.nowHr);
  return `<div class="hl">${label}${trend ? ' · trend' : ''}</div>
    <div class="hm"><div class="hh"><div class="hv">${rated ? `<b>${rangeFor(h.hb, ui.day)}</b><u>${U.hUnit()}</u><button class="est press" data-est aria-label="Height is an estimate">est.</button>` : `<b>${U.hv(h.swH)}</b><u>${U.hUnit()} swell</u>`}</div>
      <div class="hc">${rated ? `${bodyHigh(h.hb)}${conf}` : `open ocean · ${v.spot.sheltered ? 'inside a harbour or marina' : 'facing unknown'}, so no break height or rating`}</div></div>
      <div class="hs">${right}</div></div>
    <div class="facts">
      <div class="f">${dial(rated ? relOf(h.windD, v.spot.offshore) : h.windD, DIAL, { compass: !rated })}<div><b>${kn(h.wind)}<u>${U.wUnit()}</u></b><span data-windw="${esc(windLine(h, rated))}">${rated ? windWord(h.wind, h.windKind) : `from ${compass(h.windD)}`}</span><span>gust ${kn(h.gust)}</span></div></div>
      <div class="f">${swDial(v, h)}<div><b>${U.hv(h.swH)}<u>${U.hUnit()}</u> ${h.swT == null ? '' : Math.round(h.swT)}<u>s</u></b><span>Swell ${compass(h.swD)} ${h.swD == null ? '' : Math.round(h.swD) + '°'}</span>${blocked ? '<span>blocked</span>' : ''}${(!blocked || pic) && sec(h) ? `<span>+ ${sec(h)}</span>` : ''}</div></div>
    </div>
    <div class="tline">${icon('tide', 20, 'Tide')}<b>${h.sea == null || !h.tideWord ? '-' : h.tideWord[0].toUpperCase() + h.tideWord.slice(1)}${h.sea == null ? '' : ` <i>${h.rising ? '↑' : '↓'}</i>`}</b><span>${tideTxt}</span></div>${wxStrip(h)}`;
}
// once the dial goes, the wind column names its subject as the swell one does ("Wind offshore", "Wind from S"; a calm hour
// "Glassy"); beside a dial it keeps the short word, which the dial already frames (the longer one wraps there)
const windLine = (h, rated) => { const w = rated ? windWord(h.wind, h.windKind) : ''; return w ? (/^glassy$/i.test(w) ? 'Glassy' : `Wind ${w}`) : `Wind from ${compass(h.windD)}`; };
// M: the swell drawn as the wind is: from its direction against the coast, the spot's window as a pale arc, deep blue
// inside it and grey outside (blocked); a secondary swell as a thinner arrow; facing unknown: a compass only
const SEC_MIN = .3;   // a secondary swell under 0.3 m is left out
const sec = h => (h.sw2H != null && h.sw2H >= SEC_MIN && h.sw2D != null ? `${U.hu(h.sw2H)} ${h.sw2T == null ? '' : Math.round(h.sw2T) + ' s '}${compass(h.sw2D)}` : '');
function swDial(v, h) {
  const sp = v.spot, rated = sp.ratable, two = sec(h) ? h.sw2D : null;
  if (!rated) return swellDial(h.swD, DIAL, { compass: true, rel2: two });
  return swellDial(relOf(h.swD, sp.offshore), DIAL, { win: [relOf(sp.swell[0], sp.offshore), relOf(sp.swell[1], sp.offshore)],
    in: (h.dominantSwD ?? h.swD) != null && outsideWindow(h.dominantSwD ?? h.swD, sp.swell) === 0, rel2: two == null ? null : relOf(two, sp.offshore), in2: two != null && outsideWindow(two, sp.swell) === 0 });
}
// L: water, air, rain and UV at the cursor hour, one slim row of plain numbers; a value the forecast lacks is left out
function wxStrip(h) {
  const it = [['Water', degC(h.sst), 'waves'], ['Air', degC(h.temp), 'air'], ['Rain', rainTxt(h.rainP, h.rain), 'rain'], ['UV', h.uv == null ? null : String(Math.round(h.uv)), null]].filter(([, x]) => x);
  // an icon stands for the word where it is plain (water, air, rain); "UV" stays a word, a sun beside a number would read as a temperature
  return it.length ? `<div class="wxs">${it.map(([k, x, ic]) => `<div>${ic ? icon(ic, 19, k) : `<span>${k}</span>`}<b>${x}</b></div>`).join('')}</div>` : '';
}

// ---------- S: the coast from above (a Sentinel-2 picture), only for spots that have one ----------
// No marker on the picture: most pins are approximate, a dot would claim more than we know. A picture that fails to load takes
// its card with it. Wind and swell at the "now" card's hour are drawn on it as two labelled arrows (true bearing, the way each
// travels); once they are placed the now card drops its two dials. Until then (loading, a failed picture, no room) the dials stay,
// so a direction is always on screen; the facts row keeps its height, so nothing below moves.
const satAlt = sp => `Satellite picture of the coast at ${esc(sp.name)}`;
const arrowWhen = (v, isToday) => (isToday ? `now, ${hhmm(nowH())}` : `${dayName(v.date, ui.day)} ${dnum(v.date)}, ${hh(ui.nowHr)}:00`);
// the sheet's one line about the disc (the card has no text under its picture)
const arrowCap = (v, isToday) => `<p class="satc satx">Markers sit where swell (blue) and wind (white) come from, ${arrowWhen(v, isToday)}</p>`;
function satCard(v, isToday) {
  const sp = v.spot, s = satFor(ui.id, dbList()); if (!s) return '';
  return `<section class="card sat" id="sat"><button class="satb press" type="button" data-sat aria-label="${satAlt(sp)}, open larger">
    <img src="${s.src}" width="780" height="520" decoding="async" alt="${satAlt(sp)}"><div class="sato" aria-hidden="true"></div></button></section>`;
}
// the water mask of a loaded picture, read once from a small canvas (same-origin); null if the browser will not give the pixels
const MASKS = new Map();
function maskOf(img) {
  if (MASKS.has(img.src)) return MASKS.get(img.src);
  let m = null;
  try { const w = 78, h = 52, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); m = waterMask(g.getImageData(0, 0, w, h).data, w, h); } catch { m = null; }
  MASKS.set(img.src, m); return m;
}
const PIN_M = 250;   // the break: no arrow within 250 m of the pin (300 m left no room at 360 when the pin is central)
// put the two labelled arrows in `box` (over `img`): the card shows the middle of the frame (object-fit: cover), the sheet all of it
function arrowsOn(box, img, v, h, full) {
  const s = satFor(ui.id, dbList()), sp = v.spot;
  if (!s || !box || !h || !img.complete || !img.naturalWidth) return false;
  const W = img.clientWidth, H = img.clientHeight; if (!W || !H) return false;
  const blocked = sp.ratable && h.swD != null && outsideWindow(h.dominantSwD ?? h.swD, sp.swell) > 0;
  if (h.swD == null && h.windD == null) return false;
  box.classList.remove('on'); box.innerHTML = discHtml({ swellFrom: h.swD, windFrom: h.windD, blocked, ...discFigures(h) });
  const el = box.firstChild;
  const view = full ? { x0: 0, x1: 1, y0: 0, y1: 1 } : coverView(W, H), pinR = PIN_M * W / ((view.x1 - view.x0) * 3000);
  const pin = framePos(s.c, sp.lat, sp.lon);
  const pos = placeArrows({ W, H, view, mask: maskOf(img), pin, facing: sp.ratable ? sp.facing ?? null : null, chips: [{ w: el.offsetWidth, h: el.offsetHeight }], round: true, pinR });
  if (!pos) { box.innerHTML = ''; return false; }
  el.style.left = pos[0].x + 'px'; el.style.top = pos[0].y + 'px';
  if (pin) box.dataset.pin = [(pin[0] - view.x0) / (view.x1 - view.x0) * W, (pin[1] - view.y0) / (view.y1 - view.y0) * H, pinR].map(x => x.toFixed(1)).join();   // for the checks
  box.classList.add('on'); return true;
}
const arrowLabel = h => [h.windD != null ? `wind from ${compass(h.windD)}` : '', h.swD != null ? `swell from ${compass(h.swD)}` : ''].filter(Boolean).join(' and ');
// the card: arrows on, dials off (the facts row keeps the height it had with them)
function satArrows(v) {
  const card = document.getElementById('sat'), facts = document.querySelector('#now .facts'); if (!card || !facts) return;
  const img = card.querySelector('img'), h = v.hours.find(x => x.hr === ui.nowHr);
  if (!arrowsOn(card.querySelector('.sato'), img, v, h, false)) return;
  const was = facts.getBoundingClientRect().height;   // fractional: not even a pixel moves
  facts.querySelectorAll('.dial').forEach(d => d.remove()); facts.classList.add('nod'); facts.style.minHeight = was + 'px';
  facts.querySelectorAll('[data-windw]').forEach(e => { e.textContent = e.dataset.windw; });
  card.querySelector('[data-sat]').setAttribute('aria-label', `${satAlt(v.spot)}, arrows show ${arrowLabel(h)}, open larger`);
}
function satSheet(v, isToday) {
  const sp = v.spot, s = satFor(ui.id, dbList()); if (!s) return;
  sheet('From above', `<div class="satw"><img class="satfull" src="${s.src}" width="780" height="520" decoding="async" alt="${satAlt(sp)}"><div class="sato" aria-hidden="true"></div></div>
    ${arrowCap(v, isToday)}<p class="satc">${satCaption(s)}</p><p class="satl">${satCredit(s)}</p>`);
  const root = document.getElementById('sheet-root'), img = root.querySelector('.satfull'), h = v.hours.find(x => x.hr === ui.nowHr);
  const put = () => { if (arrowsOn(root.querySelector('.sato'), img, v, h, true)) root.querySelector('.satx')?.classList.add('on'); };
  if (img.complete) put(); else img.addEventListener('load', put, { once: true });
}
function bindSat(v, isToday) {
  const card = document.getElementById('sat'); if (!card) return;
  const img = card.querySelector('img'), gone = () => card.remove();
  img.addEventListener('error', gone);
  if (img.complete && img.naturalWidth === 0 && img.currentSrc) gone();   // failed before this ran
  else if (!img.complete) img.addEventListener('load', () => { if (card.isConnected) satArrows(v); }, { once: true });   // a card already replaced (another day) is left alone
  card.querySelector('[data-sat]').onclick = () => satSheet(v, isToday);
}

// ---------- 16 days: a day list ----------
function dayRow(r) {
  const on = r.i === ui.day, cls = `row drow press${on ? ' on' : ''}${r.trend ? ' tr' : ''}`, when = `${dayLong(r.date, r.i)}`;
  const windHtml = (rel, compassMode) => r.wind == null ? '' : `<i></i>${dial(rel, 20, compassMode ? { compass: true } : {})}<span class="kn">${kn(r.wind)} ${U.wUnit()}</span>`;
  if (!r.rated) {   // facing unknown: open-ocean swell and wind only, no score, no break height
    const sw = r.swH == null ? '-' : `${r.trend ? '~' : ''}${U.hu(r.swH)}`;
    return `<button class="${cls}" type="button" data-day="${r.i}" aria-pressed="${on}" aria-label="${esc(when)}, swell ${sw}">${dayCol(r.date, r.i)}
      <div class="t"><div class="n">${sw}</div><div class="m"><span>open-ocean swell${windHtml(r.windD, true)}</span></div></div></button>`;
  }
  if (r.score == null) return `<button class="${cls}" type="button" data-day="${r.i}" aria-pressed="${on}" aria-label="${esc(when)}, no daylight window left">${dayCol(r.date, r.i)}
      <div class="t"><div class="n">No window</div><div class="m"><span>no daylight left</span></div></div><div class="sc"><b class="nil">-</b><span>night</span></div></button>`;
  const p = scoreParts(r.score, r.size);
  return `<button class="${cls}" type="button" data-day="${r.i}" aria-pressed="${on}" aria-label="${esc(when)}, best ${clock(r.from)} to ${clock(r.to)}, ${rangeFor(r.hb, r.i)} ${U.hUnit()}, ${p.num} ${p.word}">${dayCol(r.date, r.i)}
    <div class="t"><div class="n">${hrsT(r.from, r.to)}</div><div class="m"><span>${rangeFor(r.hb, r.i)} ${U.hUnit()}${windHtml(relOf(r.windD, r.off), false)}</span></div></div>
    <div class="sc"><b>${p.num}</b><span>${wordHtml(p)}</span></div></button>`;
}
function daysCard() {
  const rows = S.spotDays(ui.id), n = rows.length, all = ui.more || ui.day >= SHOW || n <= SHOW;   // the selected day is never hidden
  const list = (all ? rows : rows.slice(0, SHOW)).map(r => (r.i === TREND_FROM ? `<div class="dsub"><b>Trend, lower confidence</b>
    <span>Tide is not scored and <span class="nw">GFS-Wave</span> periods run long: read these as swell or no swell.</span></div>` : '') + dayRow(r)).join('');
  return `<section class="card days"><div class="oh"><b>${n} days</b><a class="press" href="#/long?spot=${ui.id}">Long range${ICON.chev}</a></div>
    <div class="dl" id="daylist">${list}</div>
    ${n > SHOW && ui.day < SHOW ? `<button class="morebtn press" type="button" aria-expanded="${all}" aria-controls="daylist" data-moredays>${all ? 'Show less' : `All ${n} days`}${ICON.chev}</button>` : ''}</section>`;
}

// ---------- graph (P): four independent cards, each scrolling sideways under its own fixed marker ----------
const MARK = .4;   // the marker sits 40% from the scale: more of the coming hours in view than the past ones
// the day's range (owner, v40: "why after eight does it become dark and the graph end?"): the whole day, 00:00 to 24:00, real
// data at every hour; past both ends the chart runs on into the neighbouring days' real hours (their hr shifted by 24), as far
// as the screen shows. 24:00 is the next day's 00:00. No grey: first and last light are hairlines.
const span = () => ({ h0: 0, h1: 24 });
const shift = (v, by) => (v ? { hours: v.hours.map(h => ({ ...h, hr: h.hr + by })), tide: v.tide, sun: v.sun } : null);
const shiftT = (t, by) => (t?.hr == null ? null : { ...t, hr: t.hr + by });
function fullDay(v) {
  const n = nDays(SV(0)), pv = ui.day > 0 ? shift(SV(ui.day - 1), -24) : null, nv = ui.day < n - 1 ? shift(SV(ui.day + 1), 24) : null;
  const hours = [...(pv?.hours || []), ...v.hours, ...(nv?.hours || [])];
  const ex = (k, x, by) => (x?.tide?.[k] || []).map(e => shiftT(e, by)).filter(Boolean);
  const tide = { highs: [...ex('highs', pv && SV(ui.day - 1), -24), ...ex('highs', v, 0), ...ex('highs', nv && SV(ui.day + 1), 24)],
    lows: [...ex('lows', pv && SV(ui.day - 1), -24), ...ex('lows', v, 0), ...ex('lows', nv && SV(ui.day + 1), 24)] };
  const marks = [pv?.sun?.dusk != null ? pv.sun.dusk - 24 : null, v.sun?.dawn, v.sun?.dusk, nv?.sun?.dawn != null ? nv.sun.dawn + 24 : null];
  return { hours, tide, marks, prev: !!pv, next: !!nv };
}
let GR = null;   // the drawn graph: geometry and per-card values, read on scroll
// zoom (owner, v41: "an option to zoom out so the whole day is seen"): Detail scrolls each card under a fixed marker (the
// default); Day fits the 24 hours in the card and the marker moves instead (tap or drag along the plot, per card). Kept in
// prefs.zoom; switching redraws the cards in place and keeps each card's hour.
const zoomDay = () => zoomOf(S.prefs) === 'day';
const zoomSeg = () => `<div class="seg zoom" role="group" aria-label="Zoom">${[['detail', 'Detail'], ['day', 'Whole day']].map(([z, n]) => `<button class="press" data-zoom="${z}" aria-pressed="${(z === 'day') === zoomDay()}">${n}</button>`).join('')}</div>`;
function draw(v, isToday, s) {
  const el = document.getElementById('now');
  el.innerHTML = nowCard(v, isToday, s);
  el.querySelector('[data-est]')?.addEventListener('click', () => estSheet(v, isToday));
  satArrows(v);   // a picture already loaded: its arrows replace the dials before this paints
  // N: the band follows the spot's local time today, the best window's first hour on another day
  applySky(skyAt(isToday ? nowH() : ui.nowHr, v.sun));
  const gw = document.getElementById('gw'); if (!gw) return;
  const weak = weakSess(v, s), rated = v.spot.ratable, { h0, h1 } = span(), F = fullDay(v);
  // about 1.8 screens for the daylight hours (owner: "bigger, with scrolling"), never under 36 px an hour
  const vwS = cardW() - AXW, mx = Math.round(vwS * MARK), day = Math.max(6, (v.sun?.dusk ?? 19) - (v.sun?.dawn ?? 5)), Z = zoomDay(), ZP = dayZoom(vwS).pad;
  const pxh = Z ? dayZoom(vwS).pxh : Math.max(36, Math.min(72, Math.round(vwS * 1.8 / day)));
  // the marker runs from 00:00 to 24:00; beyond them the chart goes on into the neighbouring days' hours as far as the screen
  // shows, so the first and last positions are not empty; the first day's start and the last day's end are padding. The marker's
  // hour stays h0 + scrollLeft / pxh.
  const d0 = F.prev && !Z ? h0 - Math.floor(mx / pxh) : h0, d1 = F.next && !Z ? h1 + Math.floor((vwS - mx) / pxh) : h1;
  const T = boardTracks({ hours: F.hours, h0: d0, h1: d1, rated, off: rated ? v.spot.offshore : null, scale: SCALE,
    win: s ? { from: s.from, to: s.to } : null, weak, tide: F.tide, marks: F.marks, trend: tier(ui.day) === 'trend',
    scroll: Z ? { pxh, padL: ZP, padR: ZP } : { pxh, padL: mx - (h0 - d0) * pxh, padR: (vwS - mx) - (d1 - h1) * pxh } });
  const val = (k, h) => {   // the value pill's text at an hour; past the forecast's ends (today's first tide hour, the last
    // day's evening) it says so rather than going blank
    if (!h) return k === 'score' ? 'night' : 'not forecast';
    if (k === 'score') { if (!h.light || h.score == null) return 'night'; const p = scoreParts(h.score, h.factors?.size); return `${p.num} ${p.word}`; }   // the score is daylight only
    const NF = 'not forecast';
    if (k === 'waves') return rated ? (h.hb == null ? NF : `${rangeFor(h.hb, ui.day)} ${U.hUnit()}`) : h.swH == null ? NF : `${U.hu(h.swH)} · ${Math.round(h.swT)} s`;
    if (k === 'wind') return h.wind == null ? NF : `${kn(h.wind)} ${U.wUnit()} ${rated ? windText(h.wind, h.windKind) : compass(h.windD)}`;
    return h.sea == null ? NF : `${h.tideWord ? h.tideWord + ' ' : ''}${sgn1(h.sea)} ${U.hUnit()} ${h.rising ? '↑' : '↓'}`;
  };
  const cards = [...(rated ? [['score', 'Score', '']] : []), ['waves', rated ? 'Waves' : 'Swell', rated ? `${U.hUnit()} · estimate` : U.hUnit()], ['wind', 'Wind', U.wUnit()], ['tide', 'Tide', U.hUnit()]];
  const rise = v.sun?.rise, set = v.sun?.set;
  // first light (civil dawn) beside sunrise, last light beside sunset (L); the swell is in the "now" card
  const lt = (k, x) => (x == null ? '' : `<span>${icon({ 'First light': 'firstlight', Sunrise: 'sunrise', Sunset: 'sunset', 'Last light': 'lastlight' }[k], 15)}<i>${k}</i> ${hhmm(x)}</span>`);
  const foot = `<div class="gfoot"><div>${lt('First light', v.sun?.dawn)}${lt('Sunrise', rise)}</div><div>${lt('Sunset', set)}${lt('Last light', v.sun?.dusk)}</div></div>`;
  gw.innerHTML = cards.map(([k, n, unit], i) => {
    const g = T[k], chart = g.startsWith('<svg');
    return `<div class="card trkc" data-k="${k}" data-name="${n}"><div class="th"><span>${titleIcon(k, 17)}${n}${unit ? ` <i>${unit}</i>` : ''}</span></div>${chart
      ? `<div class="tw${Z ? ' day' : ''}" style="--mx:${AXW + mx}px"><div class="lane"><span class="vpill"></span></div><div class="trow">${T.gutters[k]}<div class="scr" tabindex="0" role="group" aria-label="${n} through the day: ${Z ? 'tap or drag along the chart, or use the arrow keys, to read any hour' : 'scroll sideways to read any hour'}">${g}</div></div><i class="mk"></i><span class="tpill"></span></div><p class="vh" aria-live="polite"></p>`
      : g}${i === cards.length - 1 ? foot : ''}</div>`;
  }).join('');
  GR = { h0, h1, pxh, mx, val, hours: F.hours, isToday, T, Z, ZP, vwS };
  // each card opens on its own last hour (kept across re-renders), else ?hr=, else now (today) or the best window's start
  const open = isToday ? Math.min(h1, Math.max(h0, nowH())) : (s?.from ?? bestW(v.days[ui.day])?.hr ?? 9);
  gw.querySelectorAll('.trkc[data-k]').forEach(c => {
    const scr = c.querySelector('.scr'); if (!scr) return;
    const k = c.dataset.k, hr = Math.min(h1, Math.max(h0, ui.sx[k] ?? ui.hr ?? open));
    if (Z) c._f = Math.round(hr); else scr.scrollLeft = (hr - h0) * pxh;
    // every chart label with its extent: hour labels hide under the time pill, any label hides in the edge fades
    c._vw = scr.clientWidth;
    c._lab = [...scr.querySelectorAll('.hx, .tv')].map(t => { const b = t.getBBox(); return [t, b.x, b.x + b.width, t.classList.contains('hx')]; });
    upd(c, true);
  });
}
// one card's pills from its scroll position: text only (and the hour labels under the time pill hidden), no layout work
function upd(c, now = false) {
  const scr = c.querySelector('.scr'), k = c.dataset.k, { h0, h1, pxh, val, hours, isToday, Z, T } = GR;
  // Detail: the hour is under the fixed marker (scrollLeft); Day: the marker stands on the card's own hour (c._f)
  const sl = Z ? 0 : scr.scrollLeft, f = Math.min(h1, Math.max(h0, Z ? c._f : h0 + sl / pxh)), hr = Math.round(f), mx = Z ? T.X(f) : GR.mx;
  ui.sx[k] = f;
  const t = isToday && hr === Math.round(nowH()) ? 'Now' : `${hh(hr)}:00`;
  // labels: none in the edge fades (nothing half shown beside the scale), no hour label under the time pill, no point label
  // on the marker line (every frame)
  const half = textW(t, 12.5, 700) / 2 + 14, FADE = Z ? 0 : 18;   // Day zoom has no edge fades
  for (const L of c._lab) { const [el, a, b, isH] = L, l = a - sl, r = b - sl;
    const hide = l < FADE || r > c._vw - FADE || (isH ? r > mx - half && l < mx + half : r > mx - 6 && l < mx + 6);   // a point label under the marker: the pill says it
    if (el._h !== hide) { el._h = hide; el.style.visibility = hide ? 'hidden' : ''; } }
  if (c._hr === hr && !now) return;
  c._hr = hr;
  const dot = k === 'waves' && c.querySelector('.wsel');   // the wave profile's dot on the hour under the marker
  if (dot) { const p = T.wavePt(hr); dot.style.display = p ? '' : 'none'; if (p) { dot.setAttribute('cx', p[0].toFixed(1)); dot.setAttribute('cy', p[1].toFixed(1)); } }
  const h = hours.find(x => x.hr === hr), vt = val(k, h);
  const vp = c.querySelector('.vpill'), tp = c.querySelector('.tpill');
  vp.textContent = vt; vp.hidden = !vt; tp.textContent = t;
  if (Z) {   // the marker moves: the time pill centred on it and the value pill beside it, both kept inside the card
    const tw = c.querySelector('.tw'), W = AXW + GR.vwS, m = AXW + mx, PW = s => textW(s, 12.5, 700) + 22;
    tw.style.setProperty('--mx', m + 'px');
    tp.style.left = timePillX(m, PW(t), W) + 'px'; vp.style.left = valuePillX(m, PW(vt), W) + 'px';
  }
  clearTimeout(c._sum);
  c._sum = setTimeout(() => { const p = c.querySelector('p.vh'), name = c.dataset.name, s = `${name} at ${t}: ${vt || 'none'}`; if (p.textContent !== s) p.textContent = s; }, now ? 0 : 400);
}
let ZSET = null;   // setZoom of the open spot screen (set in bind): the Zoom switch and the pinch both go through it
const stamp = c => { c._pz = performance.now(); };
function bindGraph() {
  const gw = document.getElementById('gw'); if (!gw) return;
  gw.querySelectorAll('.trkc[data-k]').forEach(c => {
    const scr = c.querySelector('.scr'); if (!scr) return;
    let raf = 0;
    // pinch (v54): in or out on any chart card switches the zoom like the switch does. The card's scroll position (and hour) at
    // the second finger's landing is kept: two fingers must not leave it half scrolled.
    let kept = null;
    const k = c.dataset.k, restore = () => { if (!kept) return; if (scr.isConnected && !GR?.Z) scr.scrollLeft = kept.sl; if (kept.f != null) ui.sx[k] = kept.f; kept = null; };
    bindPinch(c, { get: () => zoomOf(S.prefs),
      start: () => { kept = { sl: scr.scrollLeft, f: ui.sx[k] }; stamp(c); },
      set: z => { restore(); stamp(c); ZSET?.(z); },
      end: () => { restore(); stamp(c); } });
    if (GR.Z) return dayZoomBind(c, scr);
    scr.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; upd(c); }); }, { passive: true });
    // a tap scrolls that hour under the marker
    scr.addEventListener('click', e => {
      if (performance.now() - (c._pz ?? -1e9) < 600) return;   // the end of a pinch is not a tap
      const { h0, h1, pxh, mx } = GR, x = e.clientX - scr.getBoundingClientRect().left + scr.scrollLeft;
      const hr = Math.min(h1, Math.max(h0, Math.round(h0 + (x - mx) / pxh)));
      scr.scrollTo({ left: (hr - h0) * pxh, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  });
}

// Day zoom: a tap puts the marker on that hour; a sideways drag moves it (the card has touch-action pan-y, so a vertical swipe
// still scrolls the page and cancels the drag); the arrow keys step it. One update per animation frame at most.
function dayZoomBind(c, scr) {
  const hourAt = e => hourAtX(e.clientX - scr.getBoundingClientRect().left, { pxh: GR.pxh, pad: GR.ZP }, GR.h0, GR.h1);
  let raf = 0, want = null;
  const go = hr => { want = hr; if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (want !== c._f) { c._f = want; upd(c); } }); };
  let st = null, dead = false;
  const touches = new Set();   // a second finger makes it a pinch (spot.js bindPinch): no tap, no drag until every finger is up
  const lift = e => { touches.delete(e.pointerId); if (!touches.size) dead = false; };
  scr.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') { touches.add(e.pointerId); if (touches.size > 1) { dead = true; st = null; return; } }
    if (dead) return;
    st = { x: e.clientX, y: e.clientY, drag: e.pointerType === 'mouse', id: e.pointerId }; if (st.drag) { scr.setPointerCapture(e.pointerId); go(hourAt(e)); } });
  scr.addEventListener('pointermove', e => {
    if (!st || dead || e.pointerId !== st.id) return;
    if (!st.drag) { const dx = Math.abs(e.clientX - st.x), dy = Math.abs(e.clientY - st.y); if (dx > 6 && dx > dy) { st.drag = true; scr.setPointerCapture(e.pointerId); } else return; }
    go(hourAt(e));
  });
  scr.addEventListener('pointerup', e => { const was = st && !dead && !st.drag && performance.now() - (c._pz ?? -1e9) > 600; lift(e); if (was) go(hourAt(e)); st = null; });
  scr.addEventListener('pointercancel', e => { lift(e); st = null; });
  scr.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); go(Math.min(GR.h1, Math.max(GR.h0, c._f + d))); });
}

// ---------- table ----------
function tableHtml(v0) {
  const rated = v0.spot.ratable;
  return v0.days.slice(0, nDays(v0)).map((d, i) => {
    const dv = SV(i), bw = bestW(d), trend = tier(i) === 'trend';
    return `<div class="tday${i === ui.day ? ' sel' : ''}" id="td${i}"><div class="th"><b>${i < 2 ? dayName(d.date, i) : dow(d.date)} ${dnum(d.date)}</b><span>${rated && bw ? 'best ' + rate(bw.score, bw.size).word.toLowerCase() : ''}${trend ? ' · trend' : ''}</span></div>${
      d.windows.map(w => {
        const h = dv.hours.find(x => x.hr === w.hr);
        if (!h || w.score == null) return `<div class="tr nil"><div class="c1"><b>${W4[w.id] ?? w.label.slice(0, 4)}</b><span>${hrs(w.from, w.to)}</span></div><div class="c2"><span>no daylight data</span></div></div>`;
        const out = rated && outsideWindow(h.dominantSwD, v0.spot.swell) > 0, p = scoreParts(w.score, w.size);
        return `<button class="tr press" data-goday="${i}" data-gohr="${w.hr}" aria-label="${esc(W4[w.id] ?? w.label)}, open in the graph">
          <div class="c1"><b>${W4[w.id] ?? w.label.slice(0, 4)}</b><span>${hrs(w.from, w.to)}</span></div>
          <div class="c2"><b>${rated ? `${rangeFor(h.hb, i)} ${U.hUnit()}` : '-'}</b><span>${rated ? bodyHigh(h.hb) : 'no estimate'}</span></div>
          <div class="c3${out ? ' dim' : ''}"><b>${U.hv(h.swH)} ${Math.round(h.swT)}s</b><span>${compass(h.swD)}${out ? ' · blocked' : ''}</span></div>
          <div class="c4">${dial(rated ? relOf(h.windD, v0.spot.offshore) : h.windD, 22, { compass: !rated })}<b>${kn(h.wind)}</b></div>
          <div class="c5">${rated ? `<b>${p.num}</b><span>${wordHtml(p)}</span>` : '<b class="nil">-</b>'}</div></button>`;
      }).join('')}</div>`;
  }).join('');
}

// ---------- sheets ----------
function estSheet(v, isToday) {
  const h = v.hours.find(x => x.hr === ui.nowHr);
  sheet('Height is an estimate', estimateHtml(v.spot.ratable ? h?.hb : null, tier(ui.day) === 'trend', isToday ? 'Now' : `${dayName(v.date, ui.day)} ${hh(ui.nowHr)}:00`));
}
function factsSheet(v) {
  const s = v.spot, f = k => (s.conf[k] === 's' ? 'sourced' : 'assumption');
  // a source is a URL, optionally followed by a note in brackets ("https://www.openstreetmap.org (surf-break points)")
  const src = (s.sources || []).map(u => { const m = String(u).match(/^(https?:\/\/[^\s]+)\s*(?:\((.+)\))?/); if (!m) return ''; try { const host = new URL(m[1]).hostname.replace(/^www\./, '');
    return `<a href="${esc(m[1])}" target="_blank" rel="noopener">${esc(host)}</a>${m[2] ? ` <span>(${esc(m[2])})</span>` : ''}`; } catch { return ''; } }).filter(Boolean);
  const row = (k, val) => `<dt>${k}</dt><dd>${val}</dd>`;
  sheet(s.name, `<dl>
    ${row('Type', esc([s.type, s.dir, s.level].filter(x => x && x !== 'unknown').join(', ') || 'unknown'))}
    ${row('Position', `${s.pin === 'town' ? 'nearest town only' : s.pin === 'approx' ? 'approximate' : 'exact'}${s.db ? '' : ' · sourced'}`)}
    ${s.db && !s.ratable && !s.sheltered ? row('Faces', 'unknown') : `${row('Faces', `${compass(s.facing)} ${Math.round(s.facing)}° · ${s.db ? `${s.facingConf} conf., estimate` : f('facing')}`)}
    ${row('Offshore wind from', `${compass(s.offshore)} ${Math.round(s.offshore)}°${s.db ? ' · from the facing' : ''}`)}
    ${row('Swell window', `${s.swell[0]}-${s.swell[1]}° · ${f('swell')}${s.harbour ? ', harbour wall nearby' : ''}`)}
    ${row('Best tide', `${esc(s.tide)} · ${f('tide')}`)}
    ${row('Working size', `${U.sizeRange(s.size.min, s.size.max)} ${U.hUnit()} · assumption`)}`}</dl>
    ${src.length ? `<p class="src">Sources: ${src.map(x => `<span class="s1">${x}</span>`).join(' ')}</p>` : ''}
    ${s.db ? `<p class="sm">${s.ratable ? 'From the spot database. Swell window, offshore wind and working size are derived from its estimated facing, so the rating is approximate.' : s.sheltered ? 'From the spot database. Its pin lies inside a harbour or marina basin, so the open-sea swell does not describe it: SurfCast shows swell and wind only and gives no break height or rating.' : 'From the spot database. Its facing is unknown, so SurfCast shows swell and wind only and gives no break height or rating.'}</p>` : ''}
    <div class="lg"><span>${arrowSvg(0, 'off')} offshore</span><span>${arrowSvg(90, 'cross')} cross</span><span>${arrowSvg(180, 'on')} onshore</span>
      <span><svg width="10" height="16" aria-hidden="true"><line x1="5" x2="5" y1="1" y2="15" stroke="var(--ink)" stroke-opacity=".3"/></svg> first and last light</span></div>
    <p class="sm">Scroll a graph sideways to read any hour at its marker; tap an hour to bring it there. Coloured bars are Fun and Firing hours (on a day whose best is Surfable, Surfable too); the shaded column is the best window; the score is for daylight hours only. Arrows point where the wind blows, drawn against the coast: down is offshore.</p>`);
}

function bind(v, isToday, s) {
  bindNav();
  const rerender = () => { render(); scrollToTableDay(); };
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
    ui.day = +b.dataset.day; ui.dayPicked = true; ui.hr = null; ui.sx = {}; if (ui.day >= SHOW) ui.more = true; ctx.setQ({ day: ui.day || null, hr: null }); render(); showDay(); });
  const mb = app.querySelector('[data-moredays]');
  if (mb) mb.onclick = () => { const y = scrollY; ui.more = !ui.more; render(); scrollTo(0, y); app.querySelector('[data-moredays]')?.focus({ preventScroll: true }); };
  // the one path for the Zoom switch and the pinch (pinch.js): prefs, the switch's aria-pressed, the cards redrawn in place
  const setZoom = z => {
    if ((z === 'day') === zoomDay()) return;
    S.prefs.zoom = z; S.savePrefs();
    app.querySelectorAll('[data-zoom]').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.zoom === 'day') === (z === 'day'))));
    const gw = document.getElementById('gw'), snap = gw?.cloneNode(true), sl = gw ? [...gw.querySelectorAll('.scr')].map(e => e.scrollLeft) : [];   // the old cards fade out under the new (life.js)
    draw(v, isToday, s); bindGraph();   // in place: each card keeps its hour (ui.sx)
    if (snap) crossfade(snap, gw, sl);
  };
  ZSET = setZoom;
  app.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => setZoom(b.dataset.zoom));
  app.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { ui.view = b.dataset.view; ctx.setQ({ view: ui.view === 'graph' ? null : ui.view }); rerender(); });
  app.querySelectorAll('[data-goday]').forEach(b => b.onclick = () => { ui.day = +b.dataset.goday; ui.dayPicked = true; ui.hr = +b.dataset.gohr; ui.sx = {}; ui.view = 'graph'; ctx.setQ({ day: ui.day || null, hr: ui.hr, view: null }); render(); scrollTo({ top: 0 }); });
  app.querySelectorAll('[data-facts]').forEach(b => b.onclick = () => factsSheet(v));
  bindSat(v, isToday);
  app.querySelector('.foot [data-rating]').onclick = () => { const h = v.hours.find(x => x.hr === ui.nowHr); sheet('Rating words', ratingHtml(h?.light && v.spot.ratable ? scoreParts(h.score, h.factors?.size).num : null)); };
  app.querySelector('.foot [data-est]').onclick = () => estSheet(v, isToday);
  app.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => S.load(true));
  const go = app.querySelector('.hero [data-gohr]');
  // the hero's best window: all four cards to its first hour
  if (go) go.onclick = () => { ui.hr = +go.dataset.gohr; ui.sx = {}; ctx.setQ({ hr: ui.hr }); if (ui.view === 'graph') { draw(v, isToday, s); bindGraph(); } else { ui.view = 'graph'; ctx.setQ({ view: null }); render(); } };
  bindGraph();
}

// a tapped day is shown below: bring the Graph / Table into view (on a tap only, never on open)
function showDay() {
  if (ui.view === 'table') return scrollToTableDay();
  requestAnimationFrame(() => {
    const el = app.querySelector('.seg'); if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY - 64;
    if (document.documentElement.dataset.shot) { document.documentElement.dataset.scrollshot = '1'; app.scrollTop = top; } else scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}
// the table opens on the selected day
function scrollToTableDay() {
  if (ui.view !== 'table' || !ui.day) return;
  requestAnimationFrame(() => {
    const el = document.getElementById('td' + ui.day); if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY - 80;
    // headless screenshots cannot capture a scrolled window: in ?shot=1 mode the page scrolls inside #app instead
    if (document.documentElement.dataset.shot) { document.documentElement.dataset.scrollshot = '1'; app.scrollTop = top; } else scrollTo({ top });
  });
}
const onScroll = y => document.body.classList.toggle('scrolled', y > 110);
addEventListener('scroll', () => { if (document.documentElement.dataset.route === 'spot') onScroll(scrollY); }, { passive: true });
export const spot = {
  mount(el, p, c, id) {
    app = el; ctx = c; if (ui.id !== id) { pending = null; ui.more = false; ui.sx = {}; } ui.id = id; ui.from = p.get('from') === 'map' ? { box: p.get('box') || '' } : null; ui.day = +(p.get('day') || 0); ui.dayPicked = p.get('day') != null; ui.view = p.get('view') === 'table' ? 'table' : 'graph'; if (p.get('days') === 'all') ui.more = true;   // ?days=all: checks only
    const hr = p.get('hr') != null ? +p.get('hr') : null; if (hr !== ui.hr) ui.sx = {}; ui.hr = hr; render(); scrollToTableDay();
    app.onscroll = () => onScroll(app.scrollTop);   // ?shot=1 screenshots scroll #app, not the window
  },
  update() { render(); },
  resize() { render(); },
};
