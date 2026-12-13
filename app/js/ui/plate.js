// The spot instrument: a polar plate of the break (larger than the screen, cut at the edges like a technical
// drawing), the day strip (daylight, tide curve, hourly score cells, one cursor) and the motion that ties them:
// scrubbing the cursor turns the swell marks and the wind needle and moves the tide dot. Nothing moves on its own.
import { outsideWindow } from '../score.js';
import { s, clamp, lerp, wrap, lerpAng, pad, ramp, windTone, fmtScore } from './dom.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- geometry: the spot's facing is screen-up, bearings clockwise ----------
export const PW = 375, PH = 334, CX = 187.5, CY = 262, R = 236;
const T0 = 4, T1 = 18, RMAX = 170;                       // period 4..18 s across 0..170 px: marks stay on screen
const rT = T => RMAX * clamp((T - T0) / (T1 - T0), 0, 1.04);
const P = (a, r) => { const t = a * Math.PI / 180; return [CX + r * Math.sin(t), CY - r * Math.cos(t)]; };
const eN = (H, T) => clamp(Math.sqrt(Math.max(0, H * H * T)) / 10, 0, 1);   // fixed energy scale: comparable across spots

export function buildPlate(svg, spot, opts = {}) {
  svg.textContent = '';
  svg.setAttribute('viewBox', `0 0 ${PW} ${PH}`);
  const th = brg => wrap(brg - spot.facing);
  const defs = s('defs', {}, svg);
  const seaClip = s('clipPath', { id: 'seaClip' }, defs);
  s('rect', { x: -50, y: -50, width: PW + 100, height: CY + 50 }, seaClip);
  // user-space region: a mark lying exactly along the shore has a zero-height box and would vanish under a bbox filter
  const blurF = s('filter', { id: 'soft', filterUnits: 'userSpaceOnUse', x: -20, y: -20, width: PW + 40, height: PH + 40 }, defs);
  const blurN = s('feGaussianBlur', { stdDeviation: 0 }, blurF);

  const g = s('g', {}, svg);
  // land: everything behind the straight shore through the break (honest: we know the facing, not the cliff)
  s('rect', { x: 0, y: CY, width: PW, height: PH - CY, fill: 'var(--land)' }, g);

  // swell window: tinted sector to the rim plus a heavy rim band
  const w0 = th(spot.swell[0]), w1raw = th(spot.swell[1]);
  const w1 = w1raw < w0 ? w1raw + 360 : w1raw;
  const arc = (a0, a1, r) => { const [x0, y0] = P(a0, r), [x1, y1] = P(a1, r);
    return `M${x0} ${y0} A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
  const gWin = s('g', { 'clip-path': 'url(#seaClip)' }, g);
  { const ri = rT(6), [a0x, a0y] = P(w0, ri), [b0x, b0y] = P(w0, R), [b1x, b1y] = P(w1, R), [a1x, a1y] = P(w1, ri);
    s('path', { d: `M${a0x} ${a0y} L${b0x} ${b0y} A${R} ${R} 0 0 1 ${b1x} ${b1y} L${a1x} ${a1y} A${ri} ${ri} 0 0 0 ${a0x} ${a0y} Z`,
      fill: 'var(--win)' }, gWin); }
  s('path', { d: arc(w0, w1, R - 2.5), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 4 }, gWin);
  for (const a of [w0, w1]) { const [x0, y0] = P(a, rT(6)), [x1, y1] = P(a, R);
    s('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--ink3)', 'stroke-width': 'var(--hair)' }, gWin); }

  // period rings, sea side only, labelled on one quiet radial
  const gRings = s('g', { 'clip-path': 'url(#seaClip)' }, g);
  for (const T of [8, 12, 16]) s('circle', { cx: CX, cy: CY, r: rT(T), fill: 'none', stroke: 'var(--ink3)', 'stroke-width': 'var(--hair)' }, gRings);
  const quiet = [62, -62, 30, -30].find(a => !(a >= w0 - 8 && a <= w1 + 8)) ?? 62;
  for (const T of [8, 12, 16]) { const [x, y] = P(quiet, rT(T)), lab = T === 16 ? '16s' : String(T), wdt = lab.length * 6 + 6;
    s('rect', { x: x - wdt / 2, y: y - 6, width: wdt, height: 12, fill: 'var(--paper)' }, g);
    s('text', { x, y: y + 3.3, 'text-anchor': 'middle' }, g).textContent = lab; }

  // rim with graduations (5°/10°/30°), bearings every 30° on the sea half; the rim is cut by the screen edges
  const rim = s('g', { class: 'rim' }, g);
  s('circle', { cx: CX, cy: CY, r: R, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 'var(--hair)', class: 'rimc' }, rim);
  for (let b = 0; b < 360; b += 5) {
    const a = th(b), major = b % 30 === 0, mid = b % 10 === 0, len = major ? 8 : mid ? 4.5 : 2.2;
    if (Math.abs(a) > 100) continue;
    const [x0, y0] = P(a, R), [x1, y1] = P(a, R - len);
    s('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: 'var(--ink)', 'stroke-width': 'var(--hair)', 'stroke-opacity': mid ? 1 : 0.5 }, rim);
    if (major && Math.abs(a) <= 50) { const [lx, ly] = P(a, R - 17);
      s('text', { x: lx, y: ly, 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: `rotate(${a} ${lx} ${ly})` }, rim)
        .textContent = String(b).padStart(3, '0'); }
  }
  // facing index: a filled notch on the rim straight up (the break looks this way)
  s('path', { d: `M${CX} ${CY - R + 1} l-4 -7 h8 z`, fill: 'var(--ink)' }, rim);
  // shore: one straight line through the break, perpendicular to the facing
  s('line', { x1: 0, y1: CY, x2: PW, y2: CY, stroke: 'var(--ink)', 'stroke-width': 1 }, g);

  // ---------- dynamic layer ----------
  const gDyn = s('g', { class: 'dyn' }, svg);
  const leader = s('line', { stroke: 'var(--ink2)', 'stroke-width': 'var(--hair)', 'stroke-dasharray': '1.5 3' }, gDyn);
  const band = s('path', { class: 'band' }, gDyn);              // angular spread = model disagreement
  const gSw = s('g', { filter: 'url(#soft)', 'stroke-linecap': 'round' }, gDyn);
  const m2 = s('line', { stroke: 'var(--ink2)' }, gSw);
  const m1 = s('line', { stroke: 'var(--ink)' }, gSw);
  const m1x = s('line', { stroke: 'var(--paper)', 'stroke-width': 1.5 }, gDyn);   // exact period index across the mark
  const gWind = s('g', { 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill: 'none', class: 'windg' }, gDyn);
  // wind: an arrow flying into the break from where the wind comes (up = offshore from the land, down = onshore
  // from the sea, sideways = cross), feathered with standard barbs (full = 10 kn, half = 5 kn); calm = a ring
  const shaft = s('line', { 'stroke-width': 2.25 }, gWind);
  const head = s('path', { 'stroke-width': 2.25 }, gWind);
  const barbs = s('path', { 'stroke-width': 2 }, gWind);
  const calm = s('circle', { cx: CX, cy: CY, r: 8, 'stroke-width': 1.75 }, gWind);
  s('circle', { cx: CX, cy: CY, r: 2.4, fill: 'var(--ink)' }, gDyn);   // the break

  const target = x => {
    const calmish = x.wind != null && x.wind <= 4;
    const c = x.c;                                        // null = no ensemble: drawn as "unknown", not as certain
    const cc = c == null ? 0.55 : c;
    const sec = x.sw2H > 0.05 && x.sw2D != null && outsideWindow(x.sw2D, spot.swell) < 60;
    return {
      a1: th(x.swD), r1: rT(x.swT), L1: 22 + 50 * eN(x.swH, x.swT), W1: 3.5 + 6 * eN(x.swH, x.swT),
      // the secondary train is drawn only when it can reach the break (score.js: no exposure beyond 60° outside the window)
      a2: th(x.sw2D ?? x.swD), r2: rT(x.sw2T || x.swT), L2: sec ? 12 + 34 * eN(x.sw2H, x.sw2T) : 0, W2: sec ? 1.2 + 2 * eN(x.sw2H, x.sw2T) : 0,
      w: 3 + 18 * clamp(0.8 - cc, 0, 0.6), blur: c == null ? 0 : 1.8 * clamp(0.7 - c, 0, 0.45) / 0.45,
      aw: th(x.windD ?? 0), kn: x.wind ?? 0, calm: calmish ? 1 : 0,
    };
  };
  const ANG = new Set(['a1', 'a2', 'aw']);   // kn is followed too, so barbs step as you scrub
  const seg = (n, a, r, L, sw) => { const [x0, y0] = P(a, r - L / 2), [x1, y1] = P(a, r + L / 2);
    n.setAttribute('x1', x0); n.setAttribute('y1', y0); n.setAttribute('x2', x1); n.setAttribute('y2', y1); n.setAttribute('stroke-width', sw); };
  const draw = c => {
    const k = c.arr || 0;                                 // 1 = still arriving from outside the rim (a new day)
    const r1 = lerp(c.r1, R + 30, k), r2 = lerp(c.r2, R + 30, Math.min(1, k * 1.25));
    seg(m1, c.a1, r1, c.L1, c.W1); seg(m2, c.a2, r2, c.L2, c.W2);
    m2.style.opacity = c.L2 ? 1 : 0;
    { const [ax, ay] = P(c.a1 - 2.4, r1), [bx, by] = P(c.a1 + 2.4, r1);
      m1x.setAttribute('x1', ax); m1x.setAttribute('y1', ay); m1x.setAttribute('x2', bx); m1x.setAttribute('y2', by); m1x.style.opacity = 1 - k; }
    { const ri = r1 - c.L1 / 2 - 5, ro = r1 + c.L1 / 2 + 5, p0 = P(c.a1 - c.w, ri), p1 = P(c.a1 - c.w, ro), p2 = P(c.a1 + c.w, ro), p3 = P(c.a1 + c.w, ri);
      band.setAttribute('d', `M${p0} L${p1} A${ro} ${ro} 0 0 1 ${p2} L${p3} A${ri} ${ri} 0 0 0 ${p0} Z`); band.style.opacity = 1 - k; }
    gSw.style.opacity = 1 - k * 0.85;
    blurN.setAttribute('stdDeviation', c.blur.toFixed(2));
    { const [tx, ty] = P(c.a1, r1 - c.L1 / 2), [x2, y2] = P(c.a1, 10);
      leader.setAttribute('x1', tx); leader.setAttribute('y1', ty); leader.setAttribute('x2', x2); leader.setAttribute('y2', y2); leader.style.opacity = 1 - k; }
    { // shaft from upwind (r 58) to just short of the break; the land is 72 px deep, so an offshore arrow and its barbs stay on the plate
      const RT = 58, RH = 12, [tx, ty] = P(c.aw, RT), [hx, hy] = P(c.aw, RH);
      shaft.setAttribute('x1', tx); shaft.setAttribute('y1', ty); shaft.setAttribute('x2', hx); shaft.setAttribute('y2', hy);
      const [ux, uy] = [(CX - tx) / (RT), (CY - ty) / (RT)];                 // unit vector downwind (toward the break)
      const [px, py] = [-uy, ux];                                            // barb side
      head.setAttribute('d', `M${hx - ux * 7 + px * 4.5} ${hy - uy * 7 + py * 4.5} L${hx} ${hy} L${hx - ux * 7 - px * 4.5} ${hy - uy * 7 - py * 4.5}`);
      const n5 = Math.round(Math.max(0, c.kn) / 5), full = Math.floor(n5 / 2), half = n5 % 2;
      let d = '', at = 0;
      const barb = len => { const bx = tx + ux * at, by = ty + uy * at;      // feathers lean upwind, as on a chart
        d += `M${bx} ${by} L${bx + px * len - ux * len * 0.45} ${by + py * len - uy * len * 0.45} `; at += 6.5; };
      for (let i = 0; i < Math.min(full, 5); i++) barb(13);
      if (half) { if (!full) at = 6.5; barb(7); }
      barbs.setAttribute('d', d || 'M0 0');
      shaft.style.opacity = head.style.opacity = barbs.style.opacity = 1 - c.calm;
    }
    calm.setAttribute('r', 11); calm.style.opacity = c.calm;
  };

  // interruptible critically-damped follow on every value (a new target re-aims from where things are now)
  let cur = null, tgt = null, raf = 0, last = 0, stopped = false;
  // rAF, with a timer fallback so a throttled or backgrounded page still settles on the final state
  const frame = cb => { let done = false; const f = () => { if (done || stopped) return; done = true; cb(performance.now()); };
    requestAnimationFrame(f); setTimeout(f, 34); return 1; };
  const tick = now => {
    const raw = (now - (last || now)) / 1000, dt = Math.min(0.05, raw); last = now; let busy = false;
    const snap = raw > 0.25;                                  // throttled page (timers ~1 s): land on the target
    for (const k in tgt) {
      const tau = k === 'arr' ? 0.32 : 0.11, kf = reduce.matches || snap ? 1 : 1 - Math.exp(-dt / tau);
      const d = ANG.has(k) ? wrap(tgt[k] - cur[k]) : tgt[k] - cur[k];
      cur[k] += d * kf; if (Math.abs(d) > 0.01) busy = true;
    }
    draw(cur); if (busy) raf = frame(tick); else { raf = 0; last = 0; }
  };
  const go = (t, arrive) => {
    tgt = t;
    if (!cur) cur = { ...t, arr: arrive && !reduce.matches ? 1 : 0 };
    else if (arrive && !reduce.matches) cur.arr = 1;
    if (document.hidden || reduce.matches) { cur = { ...t }; draw(cur); return; }
    if (!raf) raf = frame(tick);
  };
  const setTone = tone => gWind.setAttribute('stroke', `var(--${tone})`);

  return {
    set(sample, { arrive = false } = {}) {
      if (!sample) { gDyn.style.display = 'none'; return; }
      gDyn.style.display = '';
      setTone(windTone(sample.windKind, sample.wind, sample.windF));
      band.classList.toggle('unknown', sample.c == null);
      go({ ...target(sample), arr: 0 }, arrive);
    },
    stop() { stopped = true; raf = 0; },
  };
}

// Interpolated hour (fractional x) from spotView hours.
export function sample(hours, x) {
  const i = clamp(Math.floor(x), 0, hours.length - 2), f = clamp(x - i, 0, 1), a = hours[i], b = hours[i + 1];
  if (!a || !b) return null;
  const L = (k) => (a[k] == null || b[k] == null ? (f < 0.5 ? a[k] : b[k]) : lerp(a[k], b[k], f));
  const n = f < 0.5 ? a : b;
  return {
    swH: L('swH'), swT: L('swT'), sw2H: L('sw2H'), sw2T: L('sw2T'), wind: L('wind'), gust: L('gust'), sea: L('sea'),
    swD: lerpAng(a.swD, b.swD, f), sw2D: a.sw2D != null && b.sw2D != null ? lerpAng(a.sw2D, b.sw2D, f) : n.sw2D,
    windD: lerpAng(a.windD ?? 0, b.windD ?? 0, f),
    c: a.conf && b.conf ? lerp(a.conf.c, b.conf.c, f) : n.conf ? n.conf.c : null,
    windKind: n.windKind, windF: n.factors ? n.factors.wind : null,
  };
}

// ---------- the day strip ----------
export const SW = 343, SH = 128;
const TY0 = 18, TY1 = 72, CY0 = 88, CH = 16;
const sx = hr => (hr + 0.5) / 24 * SW;
const nx = hr => hr / 24 * SW;

const smooth = pts => { let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`; }
  return d; };

export function buildStrip(svg, view, nowIso) {
  svg.textContent = '';
  svg.setAttribute('viewBox', `0 0 ${SW} ${SH}`);
  const H = view.hours, sun = view.sun, tide = view.tide;
  if (!H.length) { s('line', { x1: 0, y1: 45, x2: SW, y2: 45, stroke: 'var(--ink3)', 'stroke-dasharray': '2 3' }, svg); return { place() {} }; }
  const lo = tide.min ?? -1, hi = tide.max ?? 1, span = Math.max(0.4, hi - lo);
  const ty = v => TY1 - (v - lo) / span * (TY1 - TY0);
  // night is shade; daylight is the field
  if (sun) {
    s('rect', { x: 0, y: TY0 - 10, width: nx(sun.rise), height: CY0 + CH - TY0 + 10, fill: 'var(--night)' }, svg);
    s('rect', { x: nx(sun.set), y: TY0 - 10, width: SW - nx(sun.set), height: CY0 + CH - TY0 + 10, fill: 'var(--night)' }, svg);
  }
  s('line', { x1: 0, y1: CY0 + CH + 0.5, x2: SW, y2: CY0 + CH + 0.5, stroke: 'var(--ink3)', 'stroke-width': 'var(--hair)' }, svg);
  for (let hr = 0; hr <= 24; hr += 3) {
    const x = nx(hr);
    s('line', { x1: x, y1: CY0 + CH + 0.5, x2: x, y2: CY0 + CH + (hr % 6 ? 3 : 5.5), stroke: 'var(--ink2)', 'stroke-width': 'var(--hair)' }, svg);
    if (hr % 6 === 0 && hr < 24) s('text', { x, y: CY0 + CH + 16, 'text-anchor': hr === 0 ? 'start' : 'middle' }, svg).textContent = pad(hr);
  }
  // "now" on today: the past is veiled
  if (view.date === nowIso.slice(0, 10)) {
    const nh = +nowIso.slice(11, 13) + +nowIso.slice(14, 16) / 60;
    s('path', { d: `M${nx(nh) - 3.5} ${TY0 - 10} h7 l-3.5 4.5 z`, fill: 'var(--ink)' }, svg);
    var veil = [nx(nh)];
  }
  const gc = s('g', {}, svg);
  H.forEach((hh, i) => s('rect', { x: i / 24 * SW + 0.5, y: CY0, width: SW / 24 - 1, height: CH, fill: ramp(hh.light ? hh.score : null), opacity: hh.light ? 1 : 0.4 }, gc));
  if (veil) s('rect', { x: 0, y: CY0, width: veil[0], height: CH, fill: 'var(--paper)', opacity: 0.55 }, svg);
  const pts = H.map((hh, i) => [sx(i), ty(hh.sea ?? lo)]);
  s('path', { d: smooth(pts), fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1 }, svg);
  const ext = [...(tide.highs || []).map(e => ({ ...e, hi: true })), ...(tide.lows || []).map(e => ({ ...e, hi: false }))];
  const labels = ext.map(e => {
    const x = sx(e.hr), y = ty(e.sea);
    s('circle', { cx: x, cy: y, r: 1.7, fill: 'var(--ink)' }, svg);
    const t = s('text', { x: clamp(x, 12, SW - 12), y: e.hi ? y - 6 : y + 12, 'text-anchor': 'middle' }, svg);
    t.textContent = (Math.round(e.sea * 10) / 10).toFixed(1).replace('-', '−');
    return { t, x: clamp(x, 12, SW - 12) };
  });
  const cg = s('g', { style: 'pointer-events:none' }, svg);
  const line = s('line', { y1: TY0 - 8, y2: CY0 + CH + 2, stroke: 'var(--ink)', 'stroke-width': 1.25 }, cg);
  const dot = s('circle', { r: 4, fill: 'var(--paper)', stroke: 'var(--ink)', 'stroke-width': 1.5 }, cg);
  return {
    place(x, sea) {
      const X = sx(x); line.setAttribute('x1', X); line.setAttribute('x2', X);
      dot.setAttribute('cx', X); dot.setAttribute('cy', ty(sea ?? lo));
      // a high/low label under the cursor steps aside instead of hiding
      for (const L of labels) { const d = L.x - X, near = Math.abs(d) < 17, right = d >= 0 ? X + 6 < SW - 30 : X - 6 < 30;
        L.t.setAttribute('x', near ? (right ? X + 6 : X - 6) : L.x); L.t.setAttribute('text-anchor', near ? (right ? 'start' : 'end') : 'middle'); }
    },
    toHour(clientX) { const r = svg.getBoundingClientRect(); return clamp((clientX - r.left) / r.width * 24 - 0.5, 0, 23); },
  };
}

// Break-height tape: dot on a track against the spot's ideal band (min and max ticked).
export function buildTape(svg, size) {
  svg.textContent = '';
  const TW = 84, HMAX = size.max * 1.15, hx = v => clamp(v / HMAX, 0, 1) * TW;
  svg.setAttribute('viewBox', `0 0 ${TW} 10`);
  s('line', { x1: 0, y1: 5, x2: TW, y2: 5, stroke: 'var(--ink3)', 'stroke-width': 'var(--hair)' }, svg);
  s('rect', { x: hx(size.ideal[0]), y: 3.3, width: hx(size.ideal[1]) - hx(size.ideal[0]), height: 3.4, rx: 1, fill: 'var(--go)', opacity: 0.4 }, svg);
  for (const v of [size.min, size.max]) s('line', { x1: hx(v), y1: 1.5, x2: hx(v), y2: 8.5, stroke: 'var(--ink2)', 'stroke-width': 'var(--hair)' }, svg);
  const dot = s('circle', { cy: 5, r: 3.4, fill: 'var(--ink)' }, svg);
  return { set(hb) { dot.style.opacity = hb == null ? 0 : 1; if (hb != null) dot.setAttribute('cx', hx(hb)); } };
}
export { fmtScore };
