// 16 days (V10): per region, the open-ocean swell as daily bars (days 11-16 dashed = trend), swell pulses as arrival->fade bands
// coloured by the best spot they light, a spot x day grid of daily best ratings, and the pulse list.
// Confidence is never shown by fading a ramp colour (lightness IS the rating): days 1-3 full cells, 4-10 shorter cells,
// 11-16 outlined cells.
import * as S from '../store.js';
import { RANGE_SEP, rate, rid, tier, TREND_FROM } from '../rating.js';
import { esc, dow, dnum, compass, ICON, sheet, TREND_BIAS, statusBanner } from './kit.js';

let app = null, ctx = null, me = null;
const C = n => `var(--r${n})`;
const short = n => n.replace(' (Gerupuk)', '').replace('Canggu · ', '');

function render() {
  if (!S.state.entries.length) { app.innerHTML = `${navHtml()}<p class="muted" style="padding:100px 24px;text-align:center">${S.state.loading ? 'Loading forecast…' : 'No forecast yet. Connect once to fetch it.'}</p>`; return; }
  const dates = S.dayDates(), views = new Map(S.state.entries.map(e => [e.spot.id, S.spotView(e.spot.id, 0, { span: 16 })]));
  const daySum = (id, i) => views.get(id)?.days[i] || null;
  const seam = S.seamIso();
  const myRegion = me ? S.state.entries.find(e => e.spot.id === me)?.spot.region : null;
  const regions = S.longPulses().sort((a, b) => (a.region === (myRegion || 'Lombok') ? -1 : b.region === (myRegion || 'Lombok') ? 1 : 0));
  app.innerHTML = `
  ${statusBanner(ctx.state)}
  ${navHtml()}
  <div class="hd"><h1>16 days</h1></div>
  <div class="legend"><span class="k">Days</span><span><i class="lg firm"></i>1${RANGE_SEP}3</span><span><i class="lg fade"></i>4${RANGE_SEP}10</span><span><i class="lg trend"></i>11${RANGE_SEP}16 trend</span></div>
  ${regions.map(r => regionHtml(r, dates, daySum)).join('')}`;
  app.querySelector('[data-info]').onclick = () => sheet('How to read 16 days', infoHtml(seam));
}
// Everything the page used to explain in running text lives here, behind the info button.
const infoHtml = seam => `
  <p><b>Bars</b>: the open-ocean swell as the day's maximum, with its period in seconds. Dashed bars are the trend days.</p>
  <p><b>Pulse bars</b> run from arrival to fade; the colour is the best spot the pulse lights. The ringed dot is the peak. Pulses: rise ≥ 1.5× and peak ≥ 0.9 m; none are counted at the model seam.</p>
  <p><b>Grid</b>: each spot's best rating per day. Days 1${RANGE_SEP}3 are full cells, days 4${RANGE_SEP}10 are shorter (lower confidence), days 11${RANGE_SEP}16 are outlined (trend, rates high).</p>
  <p>Days 1 to about 9: Open-Meteo best-match wave model; from ${seam ? dow(seam.slice(0, 10)) + ' ' + dnum(seam.slice(0, 10)) : 'about day 10'} on NCEP GFS-Wave only; wind from the 16-day forecast.
  Past day 10 we show a daily trend: wider height range (−40%/+40%), arrival day not hour, tide not scored. <b>${TREND_BIAS}</b></p>`;
const navHtml = () => `<header class="bar"><div class="nav"><a class="press" href="${me ? `#/spot/${me}` : '#/'}" aria-label="Back"><svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>${me ? 'Spot' : 'Board'}</a><button class="ib press" data-info aria-label="How to read this page">${ICON.info}</button></div></header>`;

function regionHtml(r, dates, daySum) {
  const ents = S.state.entries.filter(e => e.spot.region === r.region), ref = ents[0];
  const daily = dates.map(d => ref.m.hours.filter(h => h.day === d && h.light && h.swH != null).reduce((a, h) => (!a || h.swH > a.swH ? h : a), null));
  const W = 358, CW = W / 16, CH = 96, mx = Math.max(1.5, ...daily.map(h => h?.swH || 0));
  const y = m => CH - (m / mx) * (CH - 18);
  const di = iso => dates.indexOf(iso.slice(0, 10));
  const lsz = l => daySum(l.spotId, di(l.at))?.windows.find(w => w.hr === +l.at.slice(11, 13))?.size;
  const bars = daily.map((h, i) => {
    if (!h) return '';
    const t = tier(i), x = i * CW + 2, w = CW - 4;
    const lbl = (i % 2 === 0 || i === 15) ? `<text x="${x + w / 2}" y="${y(h.swH) - 4}" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--t2)">${Math.round(h.swT)}s</text>` : '';
    return t === 'trend'
      ? `<rect x="${x + .75}" y="${y(h.swH)}" width="${w - 1.5}" height="${CH - y(h.swH) - .75}" rx="2" fill="none" stroke="var(--t3)" stroke-width="1.25" stroke-dasharray="3 2"/>${lbl}`
      : `<rect x="${x}" y="${y(h.swH)}" width="${w}" height="${CH - y(h.swH)}" rx="2" fill="var(--c-swell)"/>${lbl}`;
  }).join('');
  const bands = r.pulses.map((p, k) => {
    const a = Math.max(0, di(p.arrival)), f = di(p.fade) < 0 ? 15 : di(p.fade), pk = di(p.peak);
    const best = p.lights[0], rr = best ? rid(best.score, lsz(best)) : 'n';
    const trend = pk >= TREND_FROM;
    return `<g transform="translate(0,${CH + 10 + (k % 2) * 12})"><rect x="${a * CW + 2}" y="0" width="${(f - a + 1) * CW - 4}" height="7" rx="3.5" ${trend ? `fill="none" stroke="${rr === 'n' ? 'var(--line2)' : C(rr)}" stroke-width="1.5"` : `fill="${rr === 'n' ? 'var(--line2)' : C(rr)}"`}/>
      <circle cx="${pk * CW + CW / 2}" cy="3.5" r="4.5" fill="var(--bg)" stroke="var(--t1)" stroke-width="2"/></g>`;
  }).join('');
  const ticks = dates.map((d, i) => i % 2 ? '' : `<text x="${i * CW + CW / 2}" y="${CH + 46}" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--t3)">${dow(d)[0]}${dnum(d)}</text>`).join('');
  const chart = `<svg width="${W}" height="${CH + 52}" viewBox="0 0 ${W} ${CH + 52}">
    <line x1="${TREND_FROM * CW}" x2="${TREND_FROM * CW}" y1="0" y2="${CH + 34}" stroke="var(--line2)" stroke-dasharray="2 3"/>
    <text x="${TREND_FROM * CW + 5}" y="10" font-size="10.5" font-weight="600" fill="var(--t3)">trend →</text>
    <line x1="0" x2="${W}" y1="${CH}" y2="${CH}" stroke="var(--line2)"/>${bars}${bands}${ticks}</svg>`;
  return `<section>
    <h2>${esc(r.region)}<span>open-ocean swell, daily max · ${r.pulses.length} pulse${r.pulses.length === 1 ? '' : 's'}</span></h2>
    <div class="chart"><div class="k" style="margin-bottom:6px">Swell m · period</div>${chart}</div>
    <div class="mx"><div class="mxh"><span>Spot · best/day</span>${dates.map((d, i) => `<span class="${i === TREND_FROM ? 't0' : ''}">${dow(d)[0]}<br>${i % 2 === 0 ? dnum(d) : '&nbsp;'}</span>`).join('')}</div>
      ${ents.map(e => `<a class="mxr press ${e.spot.id === me ? 'me' : ''}" href="#/spot/${e.spot.id}"><span class="nm">${esc(short(e.spot.name))}</span>${dates.map((d, i) => {
        const ds = daySum(e.spot.id, i), s = ds?.best, rr = rid(s, ds?.bestSize), t = tier(i);
        return `<i class="c ${t}${i === TREND_FROM ? ' t0' : ''}" data-r="${rr}" title="${s == null ? 'no score' : rate(s, ds?.bestSize).word}"></i>`;
      }).join('')}</a>`).join('')}</div>
    <div class="k" style="padding:16px 16px 6px">Pulses: arrival, and which spots light up</div>
    ${r.pulses.map(p => pulseRow(p, dates, lsz)).join('') || '<p class="pl muted" style="display:block">No new pulse in 16 days.</p>'}
  </section>`;
}

function pulseRow(p, dates, lsz) {
  const pi = dates.indexOf(p.peak.slice(0, 10)), tr = pi >= TREND_FROM, best = p.lights[0], hr = +p.arrival.slice(11, 13);
  const ad = p.arrival.slice(0, 10), pd = p.peak.slice(0, 10);
  const when = p.ongoing ? 'Running now' : tr ? `Arrives ~${dow(ad)} ${dnum(ad)}` : `Arrives ${dow(ad)} ${dnum(ad)} ${hr < 12 ? 'am' : 'pm'}`;
  const arrow = `<svg width="12" height="12" viewBox="-7.5 -7.5 15 15" aria-hidden="true" style="vertical-align:-1px"><path d="M0,-6.5 L5,6 L0,3 L-5,6Z" transform="rotate(${(p.peakDir + 180) % 360})" fill="currentColor"/></svg>`;
  return `<div class="pl ${tr ? 'trend' : ''}"><i class="rb${tr ? ' tr' : ''}" data-r="${best ? rid(best.score, lsz(best)) : 'n'}"></i><div>
    <div class="t">${when}</div>
    <div class="d">peak ${dow(pd)} ${dnum(pd)} · ${p.peakH.toFixed(1)} m · ${Math.round(p.peakT)} s · ${arrow} ${compass(p.peakDir)} ${Math.round(p.peakDir)}°</div>
    <div class="lights">${p.lights.slice(0, 3).map(l => { const r = rate(l.score, lsz(l));
      return `<a class="press" href="#/spot/${l.spotId}?day=${Math.max(0, dates.indexOf(l.at.slice(0, 10)))}"><span class="chip" data-r="${r.id}"><i></i>${r.word}</span>${esc(short(l.name))} <span class="muted">${dow(l.at.slice(0, 10))}</span></a>`; }).join('')}</div>
  </div></div>`;
}

export const long = {
  mount(el, p, c) { app = el; ctx = c; me = p.get('spot'); render(); },
  update() { render(); },
};
