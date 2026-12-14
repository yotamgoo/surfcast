// Spot (V10): glass nav, the hour under the cursor as the glass hero card, then the 16-day strip and Graph | Table.
// Graph: height bars on a zero baseline, neutral except Fun / Firing (and Surfable on a day whose best is Surfable), the best
// window as a tinted band with a "Best HH–HH" label; wind lane with neutral arrows; tide lane. Drag across it to read any hour.
// Days 11-16 are trend: "~" wider ranges, tide not scored, a note says they rate high.
// Database spots (search results that are not built-in spots) are fetched on open; facing unknown = no rating, only height/wind.
import * as S from '../store.js';
import { RANGE_SEP, rate, rid, body, tier, fmtRange } from '../rating.js';
import { outsideWindow } from '../score.js';
import { esc, hh, hhmm, kn, compass, dayName, dow, dnum, ICON, scoreEl, wglyph, svgWind, windWord, dayStrip, sheet, RATING_HTML, ESTIMATE_HTML, TREND_BIAS, statusBanner, rangeFor, approxTags, revealDay } from './kit.js';
import { windCls } from '../rating.js';

const H0 = 4, H1 = 20, NH = H1 - H0 + 1, W = 358, CW = W / NH;
const X = hr => (hr - H0) * CW + CW / 2;
const ui = { id: null, day: 0, view: 'graph', hr: null };
let app = null, ctx = null, cache = new Map(), pending = null;

const nowH = () => { const t = S.localNowIso(); return +t.slice(11, 13) + +t.slice(14, 16) / 60; };
const SV = d => { if (!cache.has(d)) cache.set(d, S.spotView(ui.id, d, { span: 16 })); return cache.get(d); };
// Below Surfable there is no "best window": the pill and the chart band turn neutral grey (DESIGN-V10 Decisions, 2026-12-14).
const weakBest = (v, s) => rate(s.score, v.hours.find(h => h.hr === s.peakHr)?.factors?.size).id < 2;
const bestW = d => d.windows.reduce((a, w) => (w.score != null && (!a || w.score > a.score) ? w : a), null);
const nDays = v => v.days.filter(d => d.windows.length).length || 1;

function render() {
  cache = new Map();
  const isDb = ui.id.startsWith('db-');
  if (!S.hasEntry(ui.id)) {
    if (isDb && !pending) pending = S.loadDbSpot(decodeURIComponent(ui.id.slice(3))).then(e => { pending = null; if (!e) failDb(); });
    if (isDb || S.state.loading || !S.state.entries.length) { app.innerHTML = `${nav(null)}<p class="muted" style="padding:100px 24px;text-align:center">${S.state.loading || pending ? 'Loading forecast…' : 'No forecast yet. Connect once to fetch it.'}</p>`; bindNav(); return; }
    app.innerHTML = `${nav(null)}<p class="muted" style="padding:100px 24px;text-align:center">Unknown spot.</p>`; bindNav(); return;
  }
  const v0 = SV(0); ui.day = Math.min(ui.day, nDays(v0) - 1);
  const v = SV(ui.day), sp = v.spot, rated = sp.ratable, isToday = ui.day === 0, t = tier(ui.day);
  if (ui.hr == null) ui.hr = isToday ? Math.min(H1, Math.max(H0, Math.floor(nowH()))) : (bestW(v.days[ui.day])?.hr ?? 9);
  const sess = rated ? S.bestSessions({ reachableOnly: false, limit: 200 }).find(s => s.spotId === ui.id && s.day === v.date) || null : null;
  app.innerHTML = `
  ${statusBanner(ctx.state)}
  ${nav(sp)}
  <div class="title"><h1>${esc(sp.name)}</h1><div class="sub">${esc(sp.region)} · ${esc([sp.type, sp.dir].filter(x => x && x !== 'unknown').join(' ') || 'spot')} · ${sp.drive == null ? 'boat' : sp.drive + ' min drive'}</div>
    ${sp.db ? `<div class="tags">${approxTags(sp)}</div>` : ''}</div>
  <section class="hero card" id="now"></section>
  <div class="ctlp">
    ${dayStrip(cells(v0), ui.day, `#/long?spot=${ui.id}`, { rated })}
    <div class="ctl"><div class="seg" role="group" aria-label="View"><button class="press" data-view="graph" aria-pressed="${ui.view === 'graph'}">Graph</button><button class="press" data-view="table" aria-pressed="${ui.view === 'table'}">Table</button></div>
      <span class="sp"></span><a class="tb press" href="#/long?spot=${ui.id}">${ICON.cal}16 days</a></div>
  </div>
  ${t === 'trend' && ui.view === 'graph' ? `<p class="note2">${TREND_BIAS}</p>` : ''}
  ${ui.view === 'graph' ? stackHtml(v, sess, isToday) : tableHtml(v0)}
  <div class="foot">Open-Meteo · ${S.dataStatus().minutes ?? '–'} min old<br><button data-est>How height is estimated</button> · <button data-rating>Rating words</button></div>`;
  renderNow(v, isToday, sess);
  bind(v, isToday, sess);
  revealDay(app, ui.day);
}
function failDb() { app.innerHTML = `${nav(null)}<div class="empty" style="padding-top:100px"><b>Couldn't load this spot</b>It needs one connection to fetch its forecast.<br><button class="press" data-again>Try again</button></div>`; bindNav(); app.querySelector('[data-again]').onclick = () => render(); }
const nav = sp => `<header class="bar"><nav class="nav"><a href="#/${ui.day ? `?day=${ui.day}` : ''}" class="press" data-back>${ICON.back}Board</a><span class="nm">${sp ? esc(sp.name) : ''}</span>
    ${sp ? `<button class="ib press" data-facts aria-label="Spot facts">${ICON.info}</button>` : ''}</nav></header>`;
function bindNav() { app.querySelector('[data-back]').onclick = e => { if (history.length > 1 && ctx.cameFromApp()) { e.preventDefault(); history.back(); } }; }

function cells(v0) {
  return v0.days.slice(0, nDays(v0)).map((d, i) => ({ date: d.date, dash: d.windows.map(w => w.score), sizes: d.windows.map(w => w.size), best: d.best, bestSize: d.bestSize, hb: d.bestHb ?? SV(i).hours.find(h => h.hr === 12)?.hb }));
}
function tideNext(v, isToday, hr) {
  const ev = d => [...(d?.tide?.highs || []).map(x => ({ ...x, k: 'high' })), ...(d?.tide?.lows || []).map(x => ({ ...x, k: 'low' }))];
  if (!isToday) { const n = ev(v).filter(x => x.hr >= (hr ?? 4)).sort((a, b) => a.hr - b.hr)[0]; return n ? `${n.k} ${hhmm(n.hr)}` : ''; }
  const all = [...ev(v), ...ev(SV(1)).map(x => ({ ...x, hr: x.hr + 24 }))].sort((a, b) => a.hr - b.hr);
  const from = hr ?? nowH(), n = all.find(x => x.hr > from);
  if (!n) return '';
  const m = Math.round((n.hr - from) * 60);
  return `${n.k} in ${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}
function renderNow(v, isToday, s) {
  const h = v.hours.find(x => x.hr === ui.hr), el = document.getElementById('now'), rated = v.spot.ratable, trend = tier(ui.day) === 'trend';
  if (!h) { el.innerHTML = '<p class="muted">No data for this hour.</p>'; return; }
  const atNow = isToday && ui.hr === Math.floor(nowH());
  const label = atNow ? `Now · ${hhmm(nowH())}` : `${dayName(v.date, ui.day)} ${dnum(v.date)} · ${hh(ui.hr)}:00`;
  const dark = !h.light, sz = h.factors?.size;
  const conf = trend ? ' · trend' : '', confTxt = !trend && h.conf ? ` · ${({ medium: 'med.', high: 'high', low: 'low' })[h.conf.label] ?? h.conf.label} conf.` : '';
  const right = !rated ? `<span class="sc" data-r="n">–</span><span class="word">no rating</span>`
    : dark ? `<span class="sc" data-r="n">–</span><span class="word">dark</span>` : scoreEl(h.score, sz, { word: true });
  const tideTxt = h.sea == null ? 'not forecast' : tideNext(v, isToday, atNow ? nowH() : ui.hr);
  el.innerHTML = `
    <div class="hd"><span>${label}${dark ? ' · dark' : ''}${conf}</span>
      ${s ? (weakBest(v, s) ? `<button class="go weak press" data-gohr="${s.peakHr}" aria-label="Jump to best hours">Best hours ${hh(s.from)}${RANGE_SEP}${hh(s.to)}</button>` : `<button class="go press" data-gohr="${s.peakHr}" aria-label="Jump to best window">Best ${hh(s.from)}${RANGE_SEP}${hh(s.to)}</button>`) : ''}</div>
    <div class="main"><div><div class="hv">${rated ? `${rangeFor(h.hb, ui.day)}<span class="u">m</span><button data-est aria-label="Height is an estimate">est.</button>` : `${h.swH?.toFixed(1) ?? '–'}<span class="u">m swell</span>`}</div>
      <div class="hs">${rated ? `${body(h.hb)} high${confTxt}` : 'open-ocean swell · facing unknown, so no break height or rating'}</div></div>
      <div class="rt">${right}</div></div>
    <div class="facts">
      <div><b>${wglyph(h.windD, h.wind, h.windKind, 15)}${kn(h.wind)}<span class="u">kn</span></b><span>${rated ? windWord(h.wind, h.windKind) + ' · ' : ''}gust ${kn(h.gust)}</span></div>
      <div><b>${h.swH?.toFixed(1)}<span class="u">m</span>&nbsp;${Math.round(h.swT)}<span class="u">s</span></b><span>${compass(h.swD)} ${Math.round(h.swD)}°${rated && outsideWindow(h.dominantSwD, v.spot.swell) > 0 ? ' · blocked' : ''}</span></div>
      <div><b>${h.tideWord ? h.tideWord[0].toUpperCase() + h.tideWord.slice(1) : '–'}<span class="u arr">${h.sea == null ? '' : h.rising ? '↑' : '↓'}</span></b><span>${tideTxt}</span></div>
    </div>`;
  el.querySelector('[data-est]')?.addEventListener('click', () => sheet('Height is an estimate', ESTIMATE_HTML));
  const g = el.querySelector('[data-gohr]'); if (g) g.onclick = () => { ui.hr = +g.dataset.gohr; ctx.setQ({ hr: ui.hr }); if (ui.view === 'graph') setLine(v, isToday, s); else render(); };
}

function barPath(x, y, w, h, r) { r = Math.min(r, w / 2, h); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; }
function stackHtml(v, s, isToday) {
  const rated = v.spot.ratable, hs = v.hours.filter(h => h.hr >= H0 && h.hr <= H1);
  const val = h => (rated ? h.hb : h.swH);
  const top = Math.max(1, ...hs.map(h => val(h) || 0)), ymax = Math.max(1.5, Math.ceil(top * 1.15 / 0.25) * 0.25);
  const BH = 118, bw = CW - 5, y = m => BH - (m / ymax) * BH;
  const peak = hs.filter(h => h.light && val(h) != null).reduce((a, h) => (!a || val(h) > val(a) ? h : a), null);
  const sr = s ? rate(s.score, v.hours.find(h => h.hr === s.peakHr)?.factors?.size).id : -1;
  const dayTop = rated ? Math.max(0, ...hs.filter(h => h.light && h.hb != null).map(h => rid(h.score, h.factors?.size)).filter(r => typeof r === 'number')) : 0;
  const cFrom = dayTop >= 3 ? 3 : 2;               // mediocre day (best = Surfable): Surfable hours keep their shade
  const bc = `var(--r${Math.max(2, sr)})`;
  const weak = sr < 2, bx = X(s?.from) - CW / 2 + 1, bwid = s ? (s.to - s.from) * CW - 2 : 0;
  const best = s ? `<rect x="${bx}" y="-20" width="${bwid}" height="${BH + 20}" rx="7" fill="${weak ? 'var(--ink-a12)' : bc}" fill-opacity="${weak ? 1 : .12}"/>
    <rect x="${bx + 6}" y="-20" width="${Math.max(0, bwid - 12)}" height="2" rx="1" fill="${weak ? 'var(--ink-a25)' : bc}"/>` : '';
  const HALO = 'stroke="var(--bg)" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"';
  // the label is left-aligned to the band; setLine() measures it, shortens a weak-day label that is wider than its band, and moves it
  // clear of the cursor line (to the cursor's other side) so the line never crosses a glyph
  const rng = `${hh(s?.from)}${RANGE_SEP}${hh(s?.to)}`;
  const blabel = s ? `<text id="blab" x="${bx}" y="-7" font-size="11.5" font-weight="700" fill="${weak ? 'var(--t3)' : 'var(--t1)'}" ${HALO} data-bx="${bx}" data-bw="${bwid}" data-weak="${weak ? 1 : 0}" data-full="Best ${weak ? 'hours ' : ''}${rng}" data-short="${rng}">Best ${weak ? 'hours ' : ''}${rng}</text>` : '';
  const grid = [1, 2, 3].filter(m => m < ymax).map(m => `<line x1="0" x2="${W}" y1="${y(m)}" y2="${y(m)}" stroke="var(--c-grid)" stroke-dasharray="2 4"/><text x="${W}" y="${y(m) - 3}" text-anchor="end" font-size="10" fill="var(--t3)">${m} m</text>`).join('');
  const bars = hs.map(h => {
    if (val(h) == null) return '';
    const rr = rated && h.light ? rid(h.score, h.factors?.size) : 'n';
    const fill = !h.light ? 'var(--rn)' : rr !== 'n' && rr >= cFrom ? `var(--r${rr})` : 'var(--c-mark)';
    return `<path d="${barPath(X(h.hr) - bw / 2, y(val(h)), bw, BH - y(val(h)), 4)}" fill="${fill}"${!h.light ? ' class="night"' : ''}/>`;
  }).join('');
  const plabel = peak ? `<text id="plab" data-px="${Math.min(W - 24, Math.max(24, X(peak.hr)))}" x="${Math.min(W - 24, Math.max(24, X(peak.hr)))}" y="${y(val(peak)) - 8}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--t1)" ${HALO}>${rated ? fmtRange(peak.hb, tier(ui.day) === 'trend') : peak.swH.toFixed(1)}</text>` : '';
  const surf = `${best}${grid}<line x1="0" x2="${W}" y1="${BH + .5}" y2="${BH + .5}" stroke="var(--c-base)"/>${bars}`;
  const over = `${blabel}${plabel}`;   // labels sit in a second svg above the cursor line, with a page-colour halo
  const WH = 34;
  const wind = hs.map(h => { const c = rated ? windCls(h.wind, h.windKind) : 'cross';
    return `<g opacity="${h.light ? 1 : .45}"><g transform="translate(${X(h.hr)},8)" class="wk-${c}">${svgWind(h.windD, c, .72)}</g>
      ${(h.hr - H0) % 2 === 0 ? `<text x="${X(h.hr)}" y="31" text-anchor="middle" font-size="11" font-weight="500" fill="var(--t3)">${kn(h.wind)}</text>` : ''}</g>`; }).join('');
  const seas = hs.map(h => h.sea).filter(x => x != null), TH = 58;
  let tide = `<div class="lane"><div class="lh">Tide <em>not forecast this far out</em></div></div>`;
  if (seas.length > 3) {
    const smin = Math.min(...seas), smax = Math.max(...seas), ty = m => 16 + (1 - (m - smin) / (smax - smin || 1)) * (TH - 30);
    const tp = hs.filter(h => h.sea != null).map(h => [X(h.hr), ty(h.sea)]);
    const path = tp.map(([a, b], i) => { if (!i) return `M${a.toFixed(1)},${b.toFixed(1)}`; const [pa, pb] = tp[i - 1], mx = (pa + a) / 2; return `C${mx.toFixed(1)},${pb.toFixed(1)} ${mx.toFixed(1)},${b.toFixed(1)} ${a.toFixed(1)},${b.toFixed(1)}`; }).join('');
    const ext = [...v.tide.highs.map(x => ({ ...x, k: 'H' })), ...v.tide.lows.map(x => ({ ...x, k: 'L' }))].filter(x => x.hr >= H0 && x.hr <= H1);
    const tlab = ext.map(x => { const cy = ty(x.sea), up = x.k === 'H';
      return `<circle cx="${X(x.hr)}" cy="${cy}" r="3" fill="var(--c-tide)" stroke="var(--bg)" stroke-width="2"/><text x="${Math.min(W - 30, Math.max(30, X(x.hr)))}" y="${up ? cy - 8 : cy + 15}" text-anchor="middle" font-size="11" font-weight="600" fill="var(--t2)" class="tl" data-x="${X(x.hr)}">${x.k} ${hhmm(x.hr)}</text>`; }).join('');
    tide = `<div class="lane"><div class="lh">Tide${isToday ? `<span class="r">${tideNext(v, true, null)}</span>` : ''}</div>
      <svg width="${W}" height="${TH}" viewBox="0 0 ${W} ${TH}"><path d="${path}" fill="none" stroke="var(--c-tide)" stroke-width="1.5" stroke-linecap="round"/>${tlab}</svg></div>`;
  }
  const rise = v.sun?.rise ?? 6, set = v.sun?.set ?? 18, px = hr => (hr - H0) * CW, ref = hs.find(h => h.hr === ui.hr) || hs[8];
  return `
  <div class="stack" id="stack" aria-label="Hourly forecast, drag to read any hour">
    <div class="shade" style="left:0;width:${Math.max(0, px(rise)) / W * 100}%"></div><div class="shade" style="left:${px(set) / W * 100}%;right:0"></div>
    <div class="line" id="line"></div><div class="pill" id="pill"></div>
    <div class="ticks">${Array.from({ length: NH }, (_, i) => H0 + i).filter(h => h % 3 === 0).map(h => `<span data-t="${h}" style="left:${X(h) / W * 100}%">${hh(h)}</span>`).join('')}</div>
    <div class="lane"><div class="lh">${rated ? 'Surf <em>m, est.</em>' : 'Swell <em>m, open ocean</em>'}</div>
      <div class="sv"><svg width="${W}" height="${BH + 2}" viewBox="0 0 ${W} ${BH + 2}">${surf}</svg>
      <svg class="ov" width="${W}" height="${BH + 2}" viewBox="0 0 ${W} ${BH + 2}" aria-hidden="true">${over}</svg></div></div>
    <div class="lane"><div class="lh">Wind <em>kn</em></div>
      <svg width="${W}" height="${WH}" viewBox="0 0 ${W} ${WH}" style="margin-top:4px">${wind}</svg></div>
    ${tide}
    <div class="sun"><span>Sunrise<b>${hhmm(rise)}</b></span><span>Swell <b>${ref?.swH?.toFixed(1)} m · ${Math.round(ref?.swT)} s</b></span><span>Sunset<b>${hhmm(set)}</b></span></div>
  </div>`;
}

function tableHtml(v0) {
  const rated = v0.spot.ratable;
  return v0.days.slice(0, nDays(v0)).map((d, i) => {
    const dv = SV(i), bw = bestW(d), trend = tier(i) === 'trend';
    return `<div class="tday${i === ui.day ? ' sel' : ''}" id="td${i}">${i < 2 ? dayName(d.date, i) : dow(d.date)} ${dnum(d.date)}<span>${rated && bw ? 'best ' + rate(bw.score, bw.size).word.toLowerCase() : ''}${trend ? ' · trend' : ''}</span></div>
      <div class="tlist">${d.windows.map(w => {
        const h = dv.hours.find(x => x.hr === w.hr);
        if (!h || w.score == null) return `<div class="trow nil"><span><b>${w.label.slice(0, 4)}</b></span><span>no daylight data</span><span></span><span></span><span></span></div>`;
        const out = rated && outsideWindow(h.swD, v0.spot.swell) > 0;
        return `<button class="trow rowp" data-goday="${i}" data-gohr="${w.hr}">
          <span><b>${({ dawn: 'Dawn', morning: 'Morn', midday: 'Mid', late: 'Late' })[w.id] ?? w.label.slice(0, 4)}</b><span class="sm">${hh(w.from)}${RANGE_SEP}${hh(w.to)}</span></span>
          <span><b>${rated ? fmtRange(h.hb, trend) : '–'}</b><span class="sm">${rated ? body(h.hb) : 'no estimate'}</span></span>
          <span${out ? ' class="dim"' : ''}><b>${h.swH.toFixed(1)}</b> ${Math.round(h.swT)}s<span class="sm">${compass(h.swD)}</span></span>
          <span class="tw">${wglyph(h.windD, h.wind, h.windKind, 12)}<b>${kn(h.wind)}</b></span>
          <span class="ts">${rated ? scoreEl(w.score, w.size, { word: true }) : '<span class="sc" data-r="n">–</span>'}</span></button>`;
      }).join('')}</div>`;
  }).join('');
}

function bind(v, isToday, s) {
  bindNav();
  app.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { ui.day = +b.dataset.day; ui.hr = null; ctx.setQ({ day: ui.day || null, hr: null }); render(); scrollToTableDay(); });
  app.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { ui.view = b.dataset.view; ctx.setQ({ view: ui.view === 'graph' ? null : ui.view }); render(); scrollToTableDay(); });
  app.querySelectorAll('[data-goday]').forEach(b => b.onclick = () => { ui.day = +b.dataset.goday; ui.hr = +b.dataset.gohr; ui.view = 'graph'; ctx.setQ({ day: ui.day || null, hr: ui.hr, view: null }); render(); scrollTo({ top: 0 }); });
  app.querySelector('[data-facts]').onclick = () => factsSheet(v);
  app.querySelector('.foot [data-rating]').onclick = () => sheet('Rating words', RATING_HTML);
  app.querySelector('.foot [data-est]').onclick = () => sheet('Height is an estimate', ESTIMATE_HTML);
  app.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => S.load(true));
  const st = document.getElementById('stack');
  if (st) {
    const pick = e => { const r = st.getBoundingClientRect(); const hr = Math.max(H0, Math.min(H1, Math.floor((e.clientX - r.left) / (r.width / NH)) + H0)); if (hr !== ui.hr) { ui.hr = hr; setLine(v, isToday, s); } };
    st.addEventListener('pointerdown', e => { pick(e); st.setPointerCapture(e.pointerId); });
    st.addEventListener('pointermove', e => { if (e.buttons || e.pointerType !== 'mouse') pick(e); });
    st.addEventListener('pointerup', () => ctx.setQ({ hr: ui.hr }));
    setLine(v, isToday, s);
  }
}
function setLine(v, isToday, s) {
  const line = document.getElementById('line');
  if (line) {
    const atNow = isToday && ui.hr === Math.floor(nowH()), x = atNow ? Math.max(0, (nowH() - H0) * CW) : X(ui.hr);
    const stk = document.getElementById('stack'), cw = stk.clientWidth || W;   // the chart scales with the page width; the cursor stays in chart units
    line.style.left = `${x / W * 100}%`;
    const pill = document.getElementById('pill'); pill.style.left = `${Math.min(cw - 22, Math.max(22, x / W * cw))}px`; pill.textContent = atNow ? 'Now' : `${hh(ui.hr)}:00`;
    placeLabel(x);
    app.querySelectorAll('.ticks span').forEach(t => { t.style.visibility = Math.abs(X(+t.dataset.t) - x) < 28 ? 'hidden' : ''; });
    app.querySelectorAll('.tl').forEach(t => { t.style.visibility = Math.abs(+t.dataset.x - x) < 26 ? 'hidden' : ''; });   // tide labels never under the cursor
  }
  renderNow(v, isToday, s);
}
function placeLabel(cx) {
  const lab = document.getElementById('blab'); if (!lab) return;
  const bx = +lab.dataset.bx, bw = +lab.dataset.bw;
  lab.textContent = lab.dataset.full; let lw = lab.getComputedTextLength();
  if (lab.dataset.weak === '1' && lw > bw) { lab.textContent = lab.dataset.short; lw = lab.getComputedTextLength(); }
  let lx = Math.max(0, Math.min(bx, W - lw));
  if (cx > lx - 6 && cx < lx + lw + 6) lx = cx + 8 + lw <= W ? cx + 8 : Math.max(0, cx - 8 - lw);
  lab.setAttribute('x', lx);
  // the peak-height label also steps aside when the cursor is on it
  const pl = document.getElementById('plab'); if (!pl) return;
  const px = +pl.dataset.px, pw = pl.getComputedTextLength();
  if (cx > px - pw / 2 - 5 && cx < px + pw / 2 + 5) {
    if (cx + 7 + pw <= W) { pl.setAttribute('text-anchor', 'start'); pl.setAttribute('x', cx + 7); }
    else { pl.setAttribute('text-anchor', 'end'); pl.setAttribute('x', cx - 7); }
  } else { pl.setAttribute('text-anchor', 'middle'); pl.setAttribute('x', px); }
}
function factsSheet(v) {
  const s = v.spot, f = k => (s.conf[k] === 's' ? 'sourced' : 'assumption');
  const src = (s.sources || []).map(u => { try { return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname.replace(/^www\./, ''))}</a>`; } catch { return ''; } }).filter(Boolean);
  sheet(s.name, `<table>
    <tr><td>Type</td><td>${esc([s.type, s.dir, s.level].filter(x => x && x !== 'unknown').join(', ') || 'unknown')}</td></tr>
    <tr><td>Position${s.db ? '' : ' (sourced)'}</td><td>${s.pin === 'town' ? 'nearest town only' : s.pin === 'approx' ? 'approximate' : 'exact'}</td></tr>
    <tr><td>Faces (${s.db ? (s.facingConf === 'unknown' ? 'unknown' : s.facingConf + ' confidence') : f('facing')})</td><td>${compass(s.facing)} ${Math.round(s.facing)}°</td></tr>
    <tr><td>Offshore wind from</td><td>${compass(s.offshore)} ${Math.round(s.offshore)}°</td></tr>
    <tr><td>Swell window (${f('swell')})</td><td>${s.swell[0]}${RANGE_SEP}${s.swell[1]}°</td></tr>
    <tr><td>Best tide (${f('tide')})</td><td>${s.tide}</td></tr>
    <tr><td>Working size (assumption)</td><td>${s.size.min}${RANGE_SEP}${s.size.max} m</td></tr></table>
    ${s.db ? `<p>${s.ratable ? 'From the spot database. Swell window, offshore wind and working size are derived from its estimated facing, so the rating is approximate.' : 'From the spot database. Its facing is unknown (low confidence), so SurfCast shows swell and wind only and gives no break height or rating.'}</p>` : ''}
    ${src.length ? `<p>Sources: ${src.join(' · ')}</p>` : ''}
    <p>Drag across the chart to read any hour. Dashed = dark. Bars: height estimate; grey = below Fun (on a day whose best is Surfable, Surfable hours are coloured too); darker blue = better; the tinted band = the best window. Wind arrows point where the wind blows: solid black = offshore, solid grey = cross or glassy, open grey = onshore.</p>`);
}

// the table opens on the day selected in the strip
function scrollToTableDay() { if (ui.view === 'table' && ui.day) requestAnimationFrame(() => { const el = document.getElementById('td' + ui.day); if (!el) return;
  const top = el.getBoundingClientRect().top + scrollY - 140;
  // headless screenshots cannot capture a scrolled window: in ?shot=1 mode the page scrolls inside #app instead
  if (document.documentElement.dataset.shot) { document.documentElement.dataset.scrollshot = '1'; app.scrollTop = top; } else scrollTo({ top }); }); }
addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 60), { passive: true });
export const spot = {
  mount(el, p, c, id) { app = el; ctx = c; if (ui.id !== id) pending = null; ui.id = id; ui.day = +(p.get('day') || 0); ui.view = p.get('view') === 'table' ? 'table' : 'graph'; ui.hr = p.get('hr') != null ? +p.get('hr') : null; render(); scrollToTableDay(); },
  update() { render(); },
};
