// Swell pulses: the week's open-ocean swell energy as one trace per region; each pulse is a hump with its
// arrival→fade span underneath. Tap a pulse to see which reachable spots it lights.
import { pulsesView, spotView, prefs, base, localNowIso, state } from '../store.js';
import { driveMin } from '../travel.js';
import { h, s, icon, ramp, height, unit, fmtScore, wd, dnum, pad, clamp, GO, noData } from './dom.js';

const sel = {};                    // region -> selected pulse index
const W = 343, H = 148, Y0 = 26, Y1 = 104;

export function renderPulses(root, params, nav) {
  root.append(h('header', { class: 'top' },
    h('button', { class: 'icon', 'aria-label': 'Back', onclick: () => nav.back(), html: icon('back') }),
    h('h1', {}, h('span', { class: 'h1ic', html: icon('pulses') })), h('span', { class: 'flex' }), nav.statusBadge()));
  if (!state.entries.length && state.error && !state.loading) { root.append(noData(nav.status(), () => nav.reload(true))); return; }
  if (!state.entries.length) { root.append(h('div', { class: 'state' }, h('span', { html: icon('clock') }), h('p', { class: 'mono dim' }, 'reading the sea…'))); return; }
  const home = base().island;
  const regions = pulsesView().filter(r => r.pulses.length || r.region === home)
    .sort((a, b) => (b.region === home) - (a.region === home));
  for (const r of regions) root.append(region(r, nav));
}

function region(r, nav) {
  const nowIso = localNowIso();
  const hrs = []; for (let d = 0; d < 7; d++) { const v = spotView(r.ref, d); if (v) hrs.push(...v.hours); }
  const sec = h('section', { class: 'sec pulse' });
  const trendGlyph = { building: 'M4 15L15 5M9.5 5H15v5.5', peaking: 'M3.5 10h13M13 6.5l3.5 3.5-3.5 3.5', fading: 'M4 5l11 10M15 9.5V15H9.5' }[r.trend] || '';
  sec.append(h('h2', { class: 'kick' }, r.region, trendGlyph ? h('span', { class: 'trend', 'aria-label': r.trend,
    html: `<svg class="ic" viewBox="0 0 20 20"><path d="${trendGlyph}"/></svg>` }) : null));
  if (!hrs.length) return sec;
  const t0 = Date.parse(hrs[0].t + ':00Z'), span = 7 * 24 * 3.6e6;
  const X = iso => clamp((Date.parse(iso + ':00Z') - t0) / span, 0, 1) * W;
  const E = hrs.map(x => (x.swH ?? 0) ** 2 * (x.swT ?? 0));
  // height = sqrt(energy) from zero, so the filled area does not overstate a dip
  const sMax = Math.sqrt(Math.max(4, ...E)), sMin = 0;
  const Y = e => Y1 - clamp((Math.sqrt(e) - sMin) / (sMax - sMin || 1), 0, 1) * (Y1 - Y0);
  const svg = s('svg', { class: 'ptrace', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${r.region} swell energy, 7 days` });
  // days: alternate shade for night, day ticks and labels
  for (let d = 0; d < 7; d++) {
    const x = d / 7 * W;
    s('line', { x1: x, y1: Y0 - 14, x2: x, y2: Y1 + 26, stroke: 'var(--ink4)', 'stroke-width': 'var(--hair)' }, svg);
    const iso = hrs[d * 24]?.t; if (iso) s('text', { x: x + 3, y: Y1 + 40 }, svg).textContent = `${wd(iso)} ${dnum(iso)}`;
  }
  const pts = hrs.map((x, i) => [X(x.t), Y(E[i])]);
  s('path', { d: `M${pts[0][0]} ${Y1} L${pts.map(p => p.join(' ')).join(' L')} L${pts.at(-1)[0]} ${Y1} Z`, fill: 'var(--ink)', 'fill-opacity': 0.07 }, svg);
  s('path', { d: `M${pts.map(p => p.join(' ')).join(' L')}`, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1 }, svg);
  s('line', { x1: 0, y1: Y1, x2: W, y2: Y1, stroke: 'var(--ink3)', 'stroke-width': 'var(--hair)' }, svg);
  // now
  const nx = X(nowIso); s('path', { d: `M${nx - 3.5} ${Y0 - 20} h7 l-3.5 4.5z`, fill: 'var(--ink)' }, svg);

  const pulses = r.pulses;
  if (sel[r.region] == null || sel[r.region] >= pulses.length) {
    const best = pulses.reduce((bi, p, i, a) => (p.lights[0]?.score ?? 0) > (a[bi]?.lights[0]?.score ?? 0) ? i : bi, 0);
    sel[r.region] = best;
  }
  const list = h('div', { class: 'lights' });
  const marks = pulses.map((p, i) => {
    const g = s('g', { class: 'pm', tabindex: 0, role: 'button', 'aria-label': `Pulse ${wd(p.peak)} ${pad(+p.peak.slice(11, 13))}:00, ${height(p.peakH)} ${unit()} ${Math.round(p.peakT)} s` }, svg);
    const xa = X(p.arrival), xf = X(p.fade), xp = X(p.peak), yp = Y((p.peakH ** 2) * p.peakT);
    const top = p.lights.filter(l => isReach(l.spotId))[0];
    s('rect', { x: xa, y: Y1 + 6, width: Math.max(3, xf - xa), height: 6, rx: 1, fill: ramp(top?.score ?? null), class: 'span' }, g);
    s('line', { x1: xp, y1: yp, x2: xp, y2: Y1 + 6, stroke: 'var(--ink)', 'stroke-width': 'var(--hair)', 'stroke-dasharray': '1.5 2.5' }, g);
    s('circle', { cx: xp, cy: yp, r: 3, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.25, class: 'pk' }, g);
    // direction the swell travels, as a short arrow above the peak
    const a = (p.peakDir + 180) * Math.PI / 180, dx = Math.sin(a) * 6, dy = -Math.cos(a) * 6, ay = yp - 14;
    s('path', { d: `M${xp - dx} ${ay - dy} L${xp + dx} ${ay + dy}`, stroke: 'var(--ink2)', 'stroke-width': 1.1, 'stroke-linecap': 'round', fill: 'none',
      'marker-end': '' }, g);
    s('circle', { cx: xp + dx, cy: ay + dy, r: 1.4, fill: 'var(--ink2)' }, g);
    { const x0 = Math.min(xa, xp - 24), x1 = Math.max(xf, xp + 24); s('rect', { x: x0, y: Y0 - 22, width: x1 - x0, height: Y1 + 26 - Y0, fill: 'transparent' }, g); }
    const pick = () => { sel[r.region] = i; marks.forEach((m, j) => m.classList.toggle('on', j === i)); fill(); };
    g.addEventListener('click', pick);
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
    return g;
  });
  marks[sel[r.region]]?.classList.add('on');
  const fill = () => {
    list.textContent = '';
    const p = pulses[sel[r.region]]; if (!p) return;
    list.append(h('p', { class: 'pmeta mono' },
      h('b', {}, `${height(p.peakH)} ${unit()} · ${Math.round(p.peakT)} s`),
      h('span', { class: 'dim' }, `\u2002${p.peakDir}° · ${p.ongoing ? 'now' : `${wd(p.arrival)} ${pad(+p.arrival.slice(11, 13))}`}→${wd(p.fade)} ${pad(+p.fade.slice(11, 13))}`)));
    const lit = p.lights.filter(l => isReach(l.spotId) && l.score >= 4).slice(0, 5);
    if (!lit.length) list.append(h('p', { class: 'mono dim empty' }, 'lights nothing in reach'));
    list.append(...lit.map(l => h('a', { class: 'srow', href: `#/spot/${l.spotId}?date=${l.at.slice(0, 10)}&h=${+l.at.slice(11, 13)}` },
      h('span', { class: 'mono sd' }, h('b', {}, wd(l.at)), ` ${pad(+l.at.slice(11, 13))}`),
      h('span', { class: 'sn' }, l.name),
      h('span', { class: 'lbar', 'aria-hidden': 'true' }, h('i', { style: `width:${l.score * 10}%;background:${ramp(l.score)}` })),
      h('span', { class: `ss ${l.score >= GO ? 'go' : ''}` }, fmtScore(l.score)))));
  };
  if (!pulses.length) list.append(h('p', { class: 'mono dim empty' }, 'no pulse this week'));
  else fill();
  sec.append(svg, list);
  return sec;
}
function isReach(id) { const e = state.entries.find(x => x.spot.id === id); if (!e) return false;
  const d = driveMin(base(), e.spot); return d != null && d <= prefs.maxDrive; }
