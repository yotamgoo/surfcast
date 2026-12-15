// 16 days (V16 H): which day, and where. A plain list of the 16 days: each row the best spot within reach of the home base
// that day (the board hero's pick), its window, height and score; tap = the board on that day; days 11-16 under "Trend, lower
// confidence". Below, collapsed: "Swell pulses" (per region the open-ocean swell as daily bars with pulse bands, and the pulse
// list) and "All spots by day" (spot x day grid of daily best ratings). Shades are the one blue family.
import * as S from '../store.js';
import { rate, rid, tier, TREND_FROM } from '../rating.js';
import { esc, dow, dnum, compass, ICON, band, sheet, TREND_BIAS, statusBanner, cardW, dayCol, scoreParts, wordHtml, rangeFor, hrs } from './kit.js';
import { tone, textW } from './draw.js';

let app = null, ctx = null, me = null;
const open = new Set();   // expanders: 'pulses', 'grid' (kept across a quiet refresh)
const short = n => n.replace(' (Gerupuk)', '').replace('Canggu · ', '');
let uid = 0;

function render() {
  // no title and no Board pill: the tab bar says where we are and Home is one tap away. Coming from a spot, a back pill to it stays.
  const info = `<button class="pill round press" data-info aria-label="How to read this page">${ICON.info}</button>`;
  const head = line => (me ? `<nav class="nav"><a class="pill press" href="#/spot/${me}">${ICON.back}Spot</a>${info}</nav><div class="sub">${line}</div>` : `<div class="bandtop lh"><div class="sub">${line}</div>${info}</div>`);
  if (!S.state.entries.length) {
    app.innerHTML = `${band(head(S.state.loading ? 'Loading forecast' : 'No forecast yet. Connect once to fetch it.'), 'short')}<main class="page"><div class="card out"><div class="sk tall2"></div></div></main>`;
    bindInfo(null); return;
  }
  const dates = S.dayDates(), views = new Map(S.state.entries.map(e => [e.spot.id, S.spotView(e.spot.id, 0, { span: 16 })]));
  const daySum = (id, i) => views.get(id)?.days[i] || null;
  const home = S.base().island;   // the home base's island first
  const regions = S.longPulses().sort((a, b) => (a.region === home ? -1 : b.region === home ? 1 : 0));
  const rd = S.reachDays(), np = regions.reduce((n, r) => n + r.pulses.length, 0);
  const xp = (id, title, aside, body) => `<section class="card xpc"><button class="xph press" type="button" aria-expanded="${open.has(id)}" aria-controls="xp-${id}" data-xp="${id}">
    <b>${title}</b><span>${aside}</span>${ICON.chev}</button>${open.has(id) ? `<div class="xpb" id="xp-${id}">${body()}</div>` : ''}</section>`;
  app.innerHTML = `
  ${me ? `<div class="minibar" aria-hidden="true"><a href="#/spot/${me}" class="mb-back press" tabindex="-1">${ICON.back}</a><span class="nm">16 days</span><span class="mb-info"></span></div>` : ''}
  ${band(`${head(`<span class="nw">Best spot each day</span> <span class="nw">within ${S.prefs.maxDrive} min of ${esc(S.base().name)}</span>`)}${statusBanner(ctx.state)}`, 'short')}
  <main class="page">
    <section class="card ldays"><div class="dl">${rd.map(r => (r.i === TREND_FROM ? `<div class="dsub"><b>Trend, lower confidence</b>
      <span>Tide is not scored and <span class="nw">GFS-Wave</span> periods run long: read these as swell or no swell.</span></div>` : '') + dayRow(r)).join('')}</div></section>
    ${xp('pulses', 'Swell pulses', `${np} in 16 days`, () => regions.map(r => pulsesHtml(r, dates, daySum)).join(''))}
    ${xp('grid', 'All spots by day', `${S.state.entries.length} spots`, () => `<div class="legend dk"><span><i class="lg firm"></i>days 1-3</span><span><i class="lg fade"></i>4-10</span><span><i class="lg trend"></i>11-16 trend</span></div>`
      + regions.map(r => gridHtml(r, dates, daySum)).join(''))}
  </main>`;
  bindInfo(S.seamIso());
  app.querySelectorAll('[data-xp]').forEach(b => b.onclick = () => { const id = b.dataset.xp, y = scrollY; open.has(id) ? open.delete(id) : open.add(id); render(); scrollTo(0, y); app.querySelector(`[data-xp="${id}"]`)?.focus({ preventScroll: true }); });
}
// one day: the best session in reach (store.reachDays, the board hero's pick); tap = the board on that day
function dayRow(r) {
  const cls = `row drow press${r.trend ? ' tr' : ''}`, href = `#/?day=${r.i}`;
  if (!r.s) { const msg = r.i === 0 ? 'No daylight window left' : 'Nothing within reach';
    return `<a class="${cls}" href="${href}" aria-label="${esc(msg)}">${dayCol(r.date, r.i)}<div class="t"><div class="n nil">${msg}</div></div><div class="sc"><b class="nil">-</b></div></a>`; }
  const s = r.s, p = scoreParts(s.score, r.size);
  return `<a class="${cls}" href="${href}" aria-label="${esc(s.name)}, ${hrs(s.from, s.to)}, ${rangeFor(s.hb, r.i)} m, ${p.num} ${p.word}">${dayCol(r.date, r.i)}
    <div class="t"><div class="n">${esc(s.name)}</div><div class="m"><span>${hrs(s.from, s.to)}<i></i>${rangeFor(s.hb, r.i)} m</span></div></div>
    <div class="sc"><b>${p.num}</b><span>${wordHtml(p)}</span></div></a>`;
}
function bindInfo(seam) { app.querySelector('[data-info]').onclick = () => sheet('How to read 16 days', infoHtml(seam)); app.querySelectorAll('[data-retry]').forEach(b => b.onclick = () => S.load(true)); }
const infoHtml = seam => `
  <p><b>The list</b>: for each day, the best 2-3 hours at any spot within ${S.prefs.maxDrive} min of your home base, the same pick as the board for that day. Tap a day to open the board on it.</p>
  <p><b>Swell pulses</b>: bars are the open-ocean swell as the day's maximum, with its period in seconds; hatched bars are the trend days. Bands run from a pulse's arrival to its fade, in the shade of the best spot it lights; the ringed dot is the peak. Pulses: rise of 1.5x or more and a peak of 0.9 m or more; none are counted at the model seam.</p>
  <p><b>All spots by day</b>: each spot's best rating per day, lighter to deeper blue for Skip, Weak, Surfable, Fun, Firing. Days 1-3 are full cells, days 4-10 shorter (lower confidence), days 11-16 outlined (trend, rates high).</p>
  <p>Days 1 to about 9: Open-Meteo best-match wave model; from ${seam ? dow(seam.slice(0, 10)) + ' ' + dnum(seam.slice(0, 10)) : 'about day 10'} on NCEP <span class="nw">GFS-Wave</span> only; wind from the 16-day forecast.
  Past day 10 we show a daily trend: wider height range (-40% / +40%), arrival day not hour, tide not scored. <b>${TREND_BIAS}</b></p>`;

const clampX = (x, half, lo, hi) => Math.max(lo + half, Math.min(hi - half, x));
function regionParts(r, dates, daySum) {
  const ents = S.state.entries.filter(e => e.spot.region === r.region), ref = ents[0];
  const daily = dates.map(d => ref.m.hours.filter(h => h.day === d && h.light && h.swH != null).reduce((a, h) => (!a || h.swH > a.swH ? h : a), null));
  const W = cardW(), N = dates.length, CW = W / N, CH = 90, mx = Math.max(1.5, ...daily.map(h => h?.swH || 0));
  const y = m => CH - (m / mx) * (CH - 32);   // headroom: the period labels sit under the "trend" label
  const di = iso => dates.indexOf(iso.slice(0, 10));
  const lsz = l => daySum(l.spotId, di(l.at))?.windows.find(w => w.hr === +l.at.slice(11, 13))?.size;
  const pid = `lp${++uid}`;
  const bars = daily.map((h, i) => {
    if (!h) return '';
    const x = i * CW + 2, w = CW - 4;
    const lbl = i % 2 === 0 && w + 4 >= textW(`${Math.round(h.swT)}s`, 9.5, 650) ? `<text x="${x + w / 2}" y="${y(h.swH) - 4}" text-anchor="middle" class="od">${Math.round(h.swT)}s</text>` : '';
    return tier(i) === 'trend'
      ? `<rect x="${x + .5}" y="${y(h.swH)}" width="${w - 1}" height="${CH - y(h.swH) - .5}" rx="2" fill="url(#${pid})" stroke="var(--c-mid)" stroke-opacity=".55"/>${lbl}`
      : `<rect x="${x}" y="${y(h.swH)}" width="${w}" height="${CH - y(h.swH)}" rx="2" fill="var(--c-mid)" fill-opacity=".32"/>${lbl}`;
  }).join('');
  const bands = r.pulses.map((p, k) => {
    const a = Math.max(0, di(p.arrival)), f = di(p.fade) < 0 ? N - 1 : di(p.fade), pk = di(p.peak);
    const best = p.lights[0], rr = best ? rid(best.score, lsz(best)) : 'n', trend = pk >= TREND_FROM;
    return `<g transform="translate(0,${CH + 10 + (k % 2) * 12})"><rect x="${a * CW + 2}" y="0" width="${Math.max(6, (f - a + 1) * CW - 4)}" height="7" rx="3.5" ${trend ? `fill="none" stroke="${tone(rr)}" stroke-width="1.5"` : `fill="${tone(rr)}"`}/>
      <circle cx="${pk * CW + CW / 2}" cy="3.5" r="4.5" fill="var(--white)" stroke="var(--ink)" stroke-width="2"/></g>`;
  }).join('');
  const ticks = dates.map((d, i) => {
    if (i % 2) return '';
    const t = `${dow(d)[0]}${dnum(d)}`, half = textW(t, 10, 600) / 2;
    return `<text x="${clampX(i * CW + CW / 2, half, 1, W - 1)}" y="${CH + 46}" text-anchor="middle" class="od">${t}</text>`;
  }).join('');
  const tLab = 'trend', TX = TREND_FROM * CW;
  const chart = `<svg class="tracks" width="${W}" height="${CH + 52}" viewBox="0 0 ${W} ${CH + 52}" aria-hidden="true">
    <defs><pattern id="${pid}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="4" stroke="var(--c-mid)" stroke-opacity=".55" stroke-width="1.3"/></pattern></defs>
    ${N > TREND_FROM ? `<line x1="${TX}" x2="${TX}" y1="0" y2="${CH + 34}" stroke="var(--c-grid2)" stroke-dasharray="2 3"/><text x="${Math.min(TX + 5, W - 1 - textW(tLab, 10, 650))}" y="11" class="ol">${tLab}</text>` : ''}
    <line x1="0" x2="${W}" y1="${CH}" y2="${CH}" stroke="var(--c-grid2)"/>${bars}${bands}${ticks}</svg>`;
  const grid = `<div class="mx" style="--n:${N}"><div class="mxh"><span>Best per day</span><span class="cells">${dates.map((d, i) => `<span class="${i === TREND_FROM ? 't0' : ''}">${dow(d)[0]}<br>${i % 2 === 0 ? dnum(d) : '&nbsp;'}</span>`).join('')}</span></div>
    ${ents.map(e => `<a class="mxr press${e.spot.id === me ? ' me' : ''}" href="#/spot/${e.spot.id}"><span class="nm">${esc(short(e.spot.name))}</span><span class="cells">${dates.map((d, i) => {
      const ds = daySum(e.spot.id, i), s = ds?.best, rr = rid(s, ds?.bestSize), t = tier(i);
      return `<i class="c ${t}${i === TREND_FROM ? ' t0' : ''}" style="--t:${tone(rr)}" title="${s == null ? 'no score' : rate(s, ds?.bestSize).word}"></i>`;
    }).join('')}</span></a>`).join('')}</div>`;
  return { chart, grid, lsz };
}
function pulsesHtml(r, dates, daySum) {
  const { chart, lsz } = regionParts(r, dates, daySum);
  return `<div class="region"><div class="oh"><b>${esc(r.region)}</b><span>${r.pulses.length} pulse${r.pulses.length === 1 ? '' : 's'}</span></div>
    <div class="olg"><span>Open-ocean swell, daily max, m · period</span></div>${chart}
    <div class="ph">Pulses: arrival, and which spots light up</div>
    ${r.pulses.map(p => pulseRow(p, dates, lsz)).join('') || '<p class="note">No new pulse in 16 days.</p>'}</div>`;
}
function gridHtml(r, dates, daySum) {
  return `<div class="region"><div class="oh"><b>${esc(r.region)}</b></div>${regionParts(r, dates, daySum).grid}</div>`;
}

function pulseRow(p, dates, lsz) {
  const pi = dates.indexOf(p.peak.slice(0, 10)), tr = pi >= TREND_FROM, best = p.lights[0], hr = +p.arrival.slice(11, 13);
  const ad = p.arrival.slice(0, 10), pd = p.peak.slice(0, 10);
  const when = p.ongoing ? 'Running now' : tr ? `Arrives ~${dow(ad)} ${dnum(ad)}` : `Arrives ${dow(ad)} ${dnum(ad)} ${hr < 12 ? 'am' : 'pm'}`;
  const arrow = `<svg width="11" height="11" viewBox="-7.5 -7.5 15 15" aria-hidden="true"><path d="M0,-6.5 L5,6 L0,3 L-5,6Z" transform="rotate(${(p.peakDir + 180) % 360})" fill="currentColor"/></svg>`;
  return `<div class="pl${tr ? ' trend' : ''}"><i class="rb" style="--t:${best ? tone(rid(best.score, lsz(best))) : 'var(--c-bar)'}"></i><div class="pt">
    <div class="t">${when}${tr ? '<span>trend</span>' : ''}</div>
    <div class="d">peak ${dow(pd)} ${dnum(pd)} · ${p.peakH.toFixed(1)} m · ${Math.round(p.peakT)} s · ${arrow} ${compass(p.peakDir)} ${Math.round(p.peakDir)}°</div>
    ${p.lights.slice(0, 3).map(l => { const r = rate(l.score, lsz(l));
      return `<a class="lt press" href="#/spot/${l.spotId}?day=${Math.max(0, dates.indexOf(l.at.slice(0, 10)))}"><b>${r.word}</b><span class="nm">${esc(short(l.name))}</span><span class="dd">${dow(l.at.slice(0, 10))}</span>${ICON.chev}</a>`; }).join('')}
  </div></div>`;
}

export const long = {
  mount(el, p, c) { app = el; ctx = c; me = p.get('spot'); for (const x of (p.get('open') || '').split(',')) if (x) open.add(x);   // ?open=pulses,grid: checks only
    render(); app.onscroll = () => document.body.classList.toggle('scrolled', app.scrollTop > 90); },
  update() { render(); },
  resize() { render(); },
};
addEventListener('scroll', () => { if (document.documentElement.dataset.route === 'long') document.body.classList.toggle('scrolled', scrollY > 90); }, { passive: true });
