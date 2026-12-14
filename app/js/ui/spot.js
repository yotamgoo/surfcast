// Spot (V16): the sea band holds the nav, the spot and the day's best window with its score; then the hour under the cursor as a
// glass card; the 16 days as a plain day list (day, best window, height, wind, score; days 11-16 under "Trend, lower confidence";
// first 7, then all; tap a day to show it below);
// Graph | Table. Graph: score curve, surf bars (Fun and Firing hours coloured), wind arrows drawn against the coast with a speed
// line, tide relative to mean sea level; drag across it to read any hour. Table: every day, four windows each.
// Database spots (search results that are not built-in spots) are fetched on open; facing unknown = no rating, swell and wind only.
import * as S from '../store.js';
import { rate, body, tier, range, TREND_FROM, windText } from '../rating.js';
import { outsideWindow } from '../score.js';
import { esc, hh, hhmm, kn, compass, dayName, dayLong, dow, dnum, ICON, band, scoreParts, wordHtml, windWord, sheet, ratingHtml, estimateHtml, bodyHigh, TREND_BIAS, statusBanner, rangeFor, approxTags, hrs, cardW, ageSpan, buildTag, dayCol, degC, rainTxt } from './kit.js';
import { isFar } from '../travel.js';
import { skyAt, applySky } from '../sky.js';
import { dial, swellDial, relOf, boardTracks, trackScale, arrowSvg, sgn1 } from './draw.js';

const H0 = 4, H1 = 20;
const ui = { id: null, day: 0, view: 'graph', hr: null, dayPicked: false, more: false };
const SHOW = 7;   // the day list shows a week, then "All 16 days"
let app = null, ctx = null, cache = new Map(), pending = null, G = null, SCALE = null;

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
  // one scale per track for all the spot's days, so swiping days compares like with like
  SCALE = trackScale(Array.from({ length: nDays(v0) }, (_, d) => ({ hours: SV(d).hours, rated })), TREND_FROM);
  if (ui.hr == null) ui.hr = isToday ? Math.min(H1, Math.max(H0, Math.floor(nowH()))) : (bestW(v.days[ui.day])?.hr ?? 9);
  // the day's best 2-3 h: the session for a built-in spot; a database spot has no session list, so its day best (same rule)
  const dB = v.days[ui.day], own = dB && dB.best != null ? { score: dB.best, from: dB.bestFrom, to: dB.bestTo, peakHr: dB.bestHr } : null;
  const sess = rated ? S.bestSessions({ reachableOnly: false, limit: 100000, days: 16 }).find(s => s.spotId === ui.id && s.day === v.date) || own : null;
  const sub = [sp.region, [sp.type, sp.dir].filter(x => x && x !== 'unknown').join(' ') || 'spot', sp.drive != null ? `${sp.drive} min drive` : isFar(S.base(), sp) ? '' : 'boat'].filter(Boolean).map(esc).join(' · ');
  app.innerHTML = `
  <div class="minibar" aria-hidden="true"><a href="${backHref()}" class="mb-back press" data-back tabindex="-1">${ICON.back}</a><span class="nm">${esc(sp.name)}</span><button class="mb-info press" data-facts tabindex="-1" aria-label="Spot facts">${ICON.info}</button></div>
  ${band(`${nav(true)}${statusBanner(ctx.state)}<h1>${esc(sp.name)}</h1><div class="sub">${sub}</div>${sp.db ? `<div class="sub tags">${approxTags(sp)}</div>` : ''}${heroHtml(v, sess, rated)}`)}
  <main class="page">
    <section class="card hero2" id="now"></section>
    ${daysCard()}
    <div class="seg" role="group" aria-label="View"><button class="press" data-view="graph" aria-pressed="${ui.view === 'graph'}">Graph</button><button class="press" data-view="table" aria-pressed="${ui.view === 'table'}">Table</button></div>
    ${ui.view === 'graph' ? `<div class="trk2 gw" id="gw" aria-label="The day hour by hour; drag across to read any hour"></div><p class="vh" id="gsum" aria-live="polite"></p>${tier(ui.day) === 'trend' ? `<p class="note">${TREND_BIAS}</p>` : ''}` : `<div class="card tbl">${tableHtml(v0)}</div>`}
    <footer class="foot"><div class="src">Open-Meteo · ${ageSpan(S.state.extra[ui.id] ? ui.id : '')} · ${buildTag()}</div>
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
const backHref = () => `#/${ui.day ? `?day=${ui.day}` : ''}`;
const nav = (facts = false) => `<nav class="nav"><a href="${backHref()}" class="pill press" data-back>${ICON.back}Board</a>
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
function heroHtml(v, s, rated) {
  const when = dayLong(v.date, ui.day);
  if (!rated) {
    const pk = v.hours.filter(h => h.light && h.swH != null).reduce((a, h) => (!a || h.swH > a.swH ? h : a), null);
    return `<div class="hero sp"><div class="bw"><small>Open-ocean swell, ${esc(when)}</small><b class="mid">${pk ? `${pk.swH.toFixed(1)}<u>m</u>` : '-'}</b></div>
      <div class="score"><span class="nr">no rating</span></div></div>`;
  }
  if (!s) return `<div class="hero sp"><div class="bw"><small>${ui.day === 0 ? 'Today' : esc(when)}</small><b class="msg">No daylight window left</b></div></div>`;
  const p = scoreParts(s.score, v.hours.find(h => h.hr === s.peakHr)?.factors?.size), weak = p.r === 'n' || p.r < 2;
  return `<div class="hero sp"><button class="bw press" data-gohr="${s.peakHr}" aria-label="Put the cursor on the best window"><small>${weak ? 'Best hours' : 'Best'} ${esc(when)}</small><b${weak ? ' class="weak"' : ''}>${hrs(s.from, s.to)}</b></button>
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
const atNow = isToday => isToday && ui.hr === Math.floor(nowH());
function nowCard(v, isToday) {
  const h = v.hours.find(x => x.hr === ui.hr), rated = v.spot.ratable, trend = tier(ui.day) === 'trend';
  if (!h) return '<p class="hl">No data for this hour.</p>';
  const label = atNow(isToday) ? `Now · ${hhmm(nowH())}` : `${dayName(v.date, ui.day)} ${dnum(v.date)} · ${hh(ui.hr)}:00`;
  const dark = !h.light, p = scoreParts(h.score, h.factors?.size);
  const conf = !trend && h.conf ? ` · ${({ medium: 'med.', high: 'high', low: 'low' })[h.conf.label] ?? h.conf.label} conf.` : '';
  const right = !rated ? '<b class="nil">-</b><span>no rating</span>' : dark ? '<b class="nil">-</b><span>dark</span>' : `<b>${p.num}</b><span>${wordHtml(p)}</span>`;
  const blocked = rated && outsideWindow(h.dominantSwD, v.spot.swell) > 0;
  const tideTxt = h.sea == null ? 'not forecast' : tideNext(v, isToday, atNow(isToday) ? nowH() : ui.hr);
  return `<div class="hl">${label}${dark ? ' · dark' : ''}${trend ? ' · trend' : ''}</div>
    <div class="hm"><div class="hh"><div class="hv">${rated ? `<b>${rangeFor(h.hb, ui.day)}</b><u>m</u><button class="est press" data-est aria-label="Height is an estimate">est.</button>` : `<b>${h.swH?.toFixed(1) ?? '-'}</b><u>m swell</u>`}</div>
      <div class="hc">${rated ? `${bodyHigh(h.hb)}${conf}` : 'open ocean · facing unknown, so no break height or rating'}</div></div>
      <div class="hs">${right}</div></div>
    <div class="facts">
      <div class="f">${dial(rated ? relOf(h.windD, v.spot.offshore) : h.windD, 30, { compass: !rated })}<div><b>${kn(h.wind)}<u>kn</u></b><span>${rated ? windWord(h.wind, h.windKind) : `from ${compass(h.windD)}`}</span><span>gust ${kn(h.gust)}</span></div></div>
      <div class="f">${swDial(v, h)}<div><b>${h.swH?.toFixed(1) ?? '-'}<u>m</u> ${h.swT == null ? '' : Math.round(h.swT)}<u>s</u></b><span>Swell ${compass(h.swD)} ${h.swD == null ? '' : Math.round(h.swD) + '°'}</span>${blocked ? '<span>blocked</span>' : sec(h) ? `<span>+ ${sec(h)}</span>` : ''}</div></div>
    </div>
    <div class="tline"><span>Tide</span><b>${h.sea == null || !h.tideWord ? '-' : h.tideWord[0].toUpperCase() + h.tideWord.slice(1)}${h.sea == null ? '' : ` <i>${h.rising ? '↑' : '↓'}</i>`}</b><span>${tideTxt}</span></div>${wxStrip(h)}`;
}
// M: the swell drawn as the wind is: from its direction against the coast, the spot's window as a pale arc, deep blue
// inside it and grey outside (blocked); a secondary swell as a thinner arrow; facing unknown: a compass only
const SEC_MIN = .3;   // a secondary swell under 0.3 m is left out
const sec = h => (h.sw2H != null && h.sw2H >= SEC_MIN && h.sw2D != null ? `${h.sw2H.toFixed(1)} m ${h.sw2T == null ? '' : Math.round(h.sw2T) + ' s '}${compass(h.sw2D)}` : '');
function swDial(v, h) {
  const sp = v.spot, rated = sp.ratable, two = sec(h) ? h.sw2D : null;
  if (!rated) return swellDial(h.swD, 30, { compass: true, rel2: two });
  return swellDial(relOf(h.swD, sp.offshore), 30, { win: [relOf(sp.swell[0], sp.offshore), relOf(sp.swell[1], sp.offshore)],
    in: (h.dominantSwD ?? h.swD) != null && outsideWindow(h.dominantSwD ?? h.swD, sp.swell) === 0, rel2: two == null ? null : relOf(two, sp.offshore), in2: two != null && outsideWindow(two, sp.swell) === 0 });
}
// L: water, air, rain and UV at the cursor hour, one slim row of plain numbers; a value the forecast lacks is left out
function wxStrip(h) {
  const it = [['Water', degC(h.sst)], ['Air', degC(h.temp)], ['Rain', rainTxt(h.rainP, h.rain)], ['UV', h.uv == null ? null : String(Math.round(h.uv))]].filter(([, x]) => x);
  return it.length ? `<div class="wxs">${it.map(([k, x]) => `<div><span>${k}</span><b>${x}</b></div>`).join('')}</div>` : '';
}

// ---------- 16 days: a day list ----------
function dayRow(r) {
  const on = r.i === ui.day, cls = `row drow press${on ? ' on' : ''}${r.trend ? ' tr' : ''}`, when = `${dayLong(r.date, r.i)}`;
  const windHtml = (rel, compassMode) => r.wind == null ? '' : `<i></i>${dial(rel, 16, compassMode ? { compass: true } : {})}<span class="kn">${kn(r.wind)} kn</span>`;
  if (!r.rated) {   // facing unknown: open-ocean swell and wind only, no score, no break height
    const sw = r.swH == null ? '-' : `${r.trend ? '~' : ''}${r.swH.toFixed(1)} m`;
    return `<button class="${cls}" type="button" data-day="${r.i}" aria-pressed="${on}" aria-label="${esc(when)}, swell ${sw}">${dayCol(r.date, r.i)}
      <div class="t"><div class="n">${sw}</div><div class="m"><span>open-ocean swell${windHtml(r.windD, true)}</span></div></div></button>`;
  }
  if (r.score == null) return `<button class="${cls}" type="button" data-day="${r.i}" aria-pressed="${on}" aria-label="${esc(when)}, no daylight window left">${dayCol(r.date, r.i)}
      <div class="t"><div class="n">No window</div><div class="m"><span>no daylight left</span></div></div><div class="sc"><b class="nil">-</b><span>dark</span></div></button>`;
  const p = scoreParts(r.score, r.size);
  return `<button class="${cls}" type="button" data-day="${r.i}" aria-pressed="${on}" aria-label="${esc(when)}, best ${hrs(r.from, r.to)}, ${rangeFor(r.hb, r.i)} m, ${p.num} ${p.word}">${dayCol(r.date, r.i)}
    <div class="t"><div class="n">${hrs(r.from, r.to)}</div><div class="m"><span>${rangeFor(r.hb, r.i)} m${windHtml(relOf(r.windD, r.off), false)}</span></div></div>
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

// ---------- graph ----------
function draw(v, isToday, s) {
  const el = document.getElementById('now');
  el.innerHTML = nowCard(v, isToday);
  el.querySelector('[data-est]')?.addEventListener('click', () => estSheet(v, isToday));
  const gw = document.getElementById('gw'); if (!gw) return;
  const h = v.hours.find(x => x.hr === ui.hr), weak = weakSess(v, s), rated = v.spot.ratable;
  const label = atNow(isToday) ? 'Now' : `${hh(ui.hr)}:00`;
  // the four track cards the board uses, with a cursor through all of them; the headers read the cursor hour
  applySky(skyAt(atNow(isToday) ? nowH() : ui.hr, v.sun));   // N: the band follows the cursor hour at the spot
  G = boardTracks({ w: cardW(), hours: v.hours, h0: H0, h1: H1, rated, off: rated ? v.spot.offshore : null,
    win: s ? { from: s.from, to: s.to } : null, weak, tide: v.tide, sun: v.sun, trend: tier(ui.day) === 'trend',
    cursor: { hr: ui.hr, at: atNow(isToday) ? Math.min(H1, nowH()) : null, label } });
  const dark = !h?.light, p = h && !dark && h.score != null ? scoreParts(h.score, h.factors?.size) : null;
  // the value at the cursor hour sits in a pill beside the cursor in each track (owner); the card names keep only name and unit
  const pills = {
    score: p ? `${p.num} ${p.word}` : 'dark',
    waves: rated ? (dark || h?.hb == null ? '-' : `${rangeFor(h.hb, ui.day)} m`) : h?.swH == null ? '-' : `${h.swH.toFixed(1)} m · ${Math.round(h.swT)} s`,
    wind: h?.wind == null ? '-' : `${kn(h.wind)} kn ${rated ? windText(h.wind, h.windKind) : compass(h.windD)}`,
    tide: h?.sea == null ? '-' : `${h.tideWord ? h.tideWord + ' ' : ''}${sgn1(h.sea)} m ${h.rising ? '↑' : '↓'}`,
  };
  G = boardTracks({ w: cardW(), hours: v.hours, h0: H0, h1: H1, rated, off: rated ? v.spot.offshore : null, scale: SCALE,
    win: s ? { from: s.from, to: s.to } : null, weak, tide: v.tide, sun: v.sun, trend: tier(ui.day) === 'trend',
    cursor: { hr: ui.hr, at: atNow(isToday) ? Math.min(H1, nowH()) : null, label, pills } });
  const cards = [
    ...(rated ? [['Score', '', G.score, pills.score]] : []),
    rated ? ['Waves', 'm · estimate', G.waves, pills.waves] : ['Swell', 'm', G.waves, pills.waves],
    ['Wind', 'kn', G.wind, pills.wind],
    ['Tide', 'm', G.tide, h?.sea == null ? 'not forecast' : pills.tide.replace('↑', 'rising').replace('↓', 'falling')],
  ];
  const rise = v.sun?.rise, set = v.sun?.set;
  // first light (civil dawn) beside sunrise, last light beside sunset (L); the swell is in the "now" card
  const lt = (k, x) => (x == null ? '' : `<span><i>${k}</i> ${hhmm(x)}</span>`);
  const foot = `<div class="gfoot"><div>${lt('First light', v.sun?.dawn)}${lt('Sunrise', rise)}</div><div>${lt('Sunset', set)}${lt('Last light', v.sun?.dusk)}</div></div>`;
  gw.innerHTML = cards.map(([n, unit, g], i) => `<div class="card trkc"><div class="th"><span>${n}${unit ? ` <i>${unit}</i>` : ''}</span></div>${g}${i === cards.length - 1 ? G.axis + foot : ''}</div>`).join('');
  // one polite summary for screen readers, not one per card
  const sum = document.getElementById('gsum'), txt = `${label}: ${cards.map(([n, , , val]) => `${n.toLowerCase()} ${val === '-' ? 'none' : val}`).join('; ')}`;
  if (sum && sum.textContent !== txt) sum.textContent = txt;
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
          <div class="c2"><b>${rated ? `${rangeFor(h.hb, i)} m` : '-'}</b><span>${rated ? bodyHigh(h.hb) : 'no estimate'}</span></div>
          <div class="c3${out ? ' dim' : ''}"><b>${h.swH.toFixed(1)} ${Math.round(h.swT)}s</b><span>${compass(h.swD)}${out ? ' · blocked' : ''}</span></div>
          <div class="c4">${dial(rated ? relOf(h.windD, v0.spot.offshore) : h.windD, 18, { compass: !rated })}<b>${kn(h.wind)}</b></div>
          <div class="c5">${rated ? `<b>${p.num}</b><span>${wordHtml(p)}</span>` : '<b class="nil">-</b>'}</div></button>`;
      }).join('')}</div>`;
  }).join('');
}

// ---------- sheets ----------
function estSheet(v, isToday) {
  const h = v.hours.find(x => x.hr === ui.hr);
  sheet('Height is an estimate', estimateHtml(v.spot.ratable ? h?.hb : null, tier(ui.day) === 'trend', atNow(isToday) ? 'Now' : `${dayName(v.date, ui.day)} ${hh(ui.hr)}:00`));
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
    ${s.db && !s.ratable ? row('Faces', 'unknown') : `${row('Faces', `${compass(s.facing)} ${Math.round(s.facing)}° · ${s.db ? `${s.facingConf} conf., estimate` : f('facing')}`)}
    ${row('Offshore wind from', `${compass(s.offshore)} ${Math.round(s.offshore)}°${s.db ? ' · from the facing' : ''}`)}
    ${row('Swell window', `${s.swell[0]}-${s.swell[1]}° · ${f('swell')}`)}
    ${row('Best tide', `${esc(s.tide)} · ${f('tide')}`)}
    ${row('Working size', `${s.size.min}-${s.size.max} m · assumption`)}`}</dl>
    ${src.length ? `<p class="src">Sources: ${src.map(x => `<span class="s1">${x}</span>`).join(' ')}</p>` : ''}
    ${s.db ? `<p class="sm">${s.ratable ? 'From the spot database. Swell window, offshore wind and working size are derived from its estimated facing, so the rating is approximate.' : 'From the spot database. Its facing is unknown, so SurfCast shows swell and wind only and gives no break height or rating.'}</p>` : ''}
    <div class="lg"><span>${arrowSvg(0, 'off')} offshore</span><span>${arrowSvg(90, 'cross')} cross</span><span>${arrowSvg(180, 'on')} onshore</span>
      <span><svg width="10" height="16" aria-hidden="true"><rect x="1.5" y="1.5" width="7" height="13" rx="2" fill="none" stroke="var(--ink4)" stroke-dasharray="2 2"/></svg> dark</span></div>
    <p class="sm">Drag across the graph to read any hour. Coloured bars are Fun and Firing hours (on a day whose best is Surfable, Surfable too); the shaded column is the best window. Arrows point where the wind blows, drawn against the coast: down is offshore.</p>`);
}

function bind(v, isToday, s) {
  bindNav();
  const rerender = () => { render(); scrollToTableDay(); };
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => {
    ui.day = +b.dataset.day; ui.dayPicked = true; ui.hr = null; if (ui.day >= SHOW) ui.more = true; ctx.setQ({ day: ui.day || null, hr: null }); render(); showDay(); });
  const mb = app.querySelector('[data-moredays]');
  if (mb) mb.onclick = () => { const y = scrollY; ui.more = !ui.more; render(); scrollTo(0, y); app.querySelector('[data-moredays]')?.focus({ preventScroll: true }); };
  app.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { ui.view = b.dataset.view; ctx.setQ({ view: ui.view === 'graph' ? null : ui.view }); rerender(); });
  app.querySelectorAll('[data-goday]').forEach(b => b.onclick = () => { ui.day = +b.dataset.goday; ui.dayPicked = true; ui.hr = +b.dataset.gohr; ui.view = 'graph'; ctx.setQ({ day: ui.day || null, hr: ui.hr, view: null }); render(); scrollTo({ top: 0 }); });
  app.querySelectorAll('[data-facts]').forEach(b => b.onclick = () => factsSheet(v));
  app.querySelector('.foot [data-rating]').onclick = () => { const h = v.hours.find(x => x.hr === ui.hr); sheet('Rating words', ratingHtml(h?.light && v.spot.ratable ? scoreParts(h.score, h.factors?.size).num : null)); };
  app.querySelector('.foot [data-est]').onclick = () => estSheet(v, isToday);
  app.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => S.load(true));
  const go = app.querySelector('.hero [data-gohr]');
  if (go) go.onclick = () => { ui.hr = +go.dataset.gohr; ctx.setQ({ hr: ui.hr }); if (ui.view === 'graph') draw(v, isToday, s); else { ui.view = 'graph'; ctx.setQ({ view: null }); render(); } };
  const gw = document.getElementById('gw');
  if (gw) {
    const pick = e => { const r = gw.querySelector('svg.tracks').getBoundingClientRect(), hr = G.hrAt(e.clientX - r.left); if (hr !== ui.hr) { ui.hr = hr; draw(v, isToday, s); } };
    gw.addEventListener('pointerdown', e => { pick(e); gw.setPointerCapture(e.pointerId); });
    gw.addEventListener('pointermove', e => { if (e.buttons || e.pointerType !== 'mouse') pick(e); });
    gw.addEventListener('pointerup', () => ctx.setQ({ hr: ui.hr }));
  }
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
    app = el; ctx = c; if (ui.id !== id) { pending = null; ui.more = false; } ui.id = id; ui.day = +(p.get('day') || 0); ui.dayPicked = p.get('day') != null; ui.view = p.get('view') === 'table' ? 'table' : 'graph'; if (p.get('days') === 'all') ui.more = true;   // ?days=all: checks only
    ui.hr = p.get('hr') != null ? +p.get('hr') : null; render(); scrollToTableDay();
    app.onscroll = () => onScroll(app.scrollTop);   // ?shot=1 screenshots scroll #app, not the window
  },
  update() { render(); },
  resize() { render(); },
};
