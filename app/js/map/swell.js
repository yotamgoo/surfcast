// Colour fields and swell marks. One blue family, light to deep, for BOTH layers: swell height 0..SWELL_MAX m and wind speed
// 0..WIND_MAX kn run along the same ramp, so strength reads at a glance. Marks come from swd (degrees FROM) and swp (period).
export const SWELL_MAX = 4, WIND_MAX = 20, KN = 1.94384;
// GROUND_S, per box: a primary partition shorter than this is local wind sea, not swell reaching a surf coast. The swell colour and marks
// show ground swell only; a tap still reads the wind sea. indo: 8 s (north of the islands 3-5 s from the north, the surf coast 11-16 s
// from the south west). med: 5 s (a surfable East Med swell is mostly 6-9 s; 8 s would hide it).
export const GROUND_S = { indo: 8, med: 5 }, GROUND_DEFAULT = 8;
export const groundS = key => GROUND_S[key] ?? GROUND_DEFAULT;
// on the period as shown (whole seconds), so a readout of "5 s" is never called wind sea under a 5 s caption
export const isGround = (h, t, g = GROUND_DEFAULT) => h === h && Math.round(t) >= g;
const hx = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
export const STOPS = [[0, '#EDF3FC'], [.125, '#C9DBF8'], [.25, '#93B3EF'], [.375, '#5A87E8'], [.5, '#1E5BE0'], [.75, '#0F3FB8'], [1, '#0A2A80']].map(([t, c]) => [t, hx(c)]);
export function blueAt(t) {   // t 0..1 -> [r, g, b]
  if (!(t > 0)) return STOPS[0][1]; if (t >= 1) return STOPS[STOPS.length - 1][1];
  let i = 1; while (STOPS[i][0] < t) i++;
  const a = STOPS[i - 1], b = STOPS[i], w = (t - a[0]) / (b[0] - a[0]);
  return a[1].map((c, k) => c + (b[1][k] - c) * w);
}
export const gradientCss = n => 'linear-gradient(90deg,' + Array.from({ length: n }, (_, i) => `rgb(${blueAt(i / (n - 1)).map(Math.round)})`).join(',') + ')';
// WCAG relative luminance of an [r, g, b] colour and the contrast of two luminances
export const lumOf = ([r, g, b]) => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
export const contrast = (l1, l2) => (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
// the luminance where ink and white strokes read equally well: darker than this, strokes go white; lighter, ink
const INK = [14, 23, 48], L_INK = lumOf(INK);
export const L_SWITCH = (() => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (contrast(m, L_INK) > contrast(1, m)) hi = m; else lo = m; } return (lo + hi) / 2; })();
export const strokeOn = lum => (lum > L_SWITCH ? 'ink' : 'white');

// Paints a scalar plane as a smooth colour field into an offscreen canvas of (W*res x H*res); toT(value) -> 0..1. Affine view, so a
// per-pixel bilinear lookup is a pair of adds per pixel.
export function paintField(cv, view, box, arr, toT, res = .5) {
  const w = Math.max(1, Math.ceil(view.W * res)), h = Math.max(1, Math.ceil(view.H * res));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  const c = cv.getContext('2d'), im = c.createImageData(w, h), d = new Uint32Array(im.data.buffer);
  const kx = view.kx * view.s, nx = box.nx, ny = box.ny;
  const lut = new Uint32Array(256); for (let i = 0; i < 256; i++) { const k = blueAt(i / 255); lut[i] = (255 << 24) | (Math.round(k[2]) << 16) | (Math.round(k[1]) << 8) | Math.round(k[0]); }
  for (let y = 0; y < h; y++) {
    const lat = view.latC - (y / res - view.H / 2) / view.s, ry = (box.north - lat) / box.step, fy = Math.min(ny - 1.0001, Math.max(0, ry)), y0 = fy | 0, ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const lon = view.lonC + (x / res - view.W / 2) / kx, rx = (lon - box.west) / box.step;
      const fx = Math.min(nx - 1.0001, Math.max(0, rx)), x0 = fx | 0, tx = fx - x0, i = y0 * nx + x0;   // past the box the edge values run on (no seam)
      const v = (arr[i] * (1 - tx) + arr[i + 1] * tx) * (1 - ty) + (arr[i + nx] * (1 - tx) + arr[i + nx + 1] * tx) * ty;
      d[y * w + x] = lut[Math.max(0, Math.min(255, Math.round(toT(v) * 255)))];
    }
  }
  c.putImageData(im, 0, 0); return cv;
}

// Swell marks on data nodes (never on land or where the swell is missing). -> [{ x, y, ang (rad, clockwise from up), len, deep }]
// rect: the clear part of the screen { x0, y0, x1, y1 }; spacing in px between marks, snapped to whole grid cells; avoid: rectangles { x, y, w, h } to keep clear.
export function swellMarks(fr, box, view, project, rect, spacing = 46, avoid = [], isLand = null, g = GROUND_DEFAULT) {
  const cell = view.s * box.step, n = Math.max(1, Math.round(spacing / cell)), out = [];
  for (let j = 0; j < box.ny; j += n) for (let i = 0; i < box.nx; i += n) {
    const k = j * box.nx + i, h = fr.swh[k], t = fr.swp[k], d = fr.swd[k];
    if (!(h >= .1) || !isGround(h, t, g) || !(d === d)) continue;   // no mark on wind sea
    const lon = box.west + i * box.step, lat = box.north - j * box.step;
    if (isLand && isLand(lon, lat)) continue;   // land is the coastline's, whatever the cell holds
    const [x, y] = project(lon, lat);
    if (x < rect.x0 || x > rect.x1 || y < rect.y0 || y > rect.y1) continue;
    if (avoid.some(a => x > a.x - 14 && x < a.x + a.w + 14 && y > a.y - 14 && y < a.y + a.h + 14)) continue;   // not under a pin or its label
    out.push({ x, y, ang: (d + 180) * Math.PI / 180, len: Math.max(10, Math.min(26, t * 1.6)), deep: h / SWELL_MAX > .45 });
  }
  return out;
}
export function drawMarks(ctx, marks) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 1.6;
  for (const m of marks) {
    const dx = Math.sin(m.ang), dy = -Math.cos(m.ang), x0 = m.x - dx * m.len / 2, y0 = m.y - dy * m.len / 2, x1 = m.x + dx * m.len / 2, y1 = m.y + dy * m.len / 2, hl = 5, a = .55;
    ctx.strokeStyle = m.deep ? 'rgba(255,255,255,.95)' : 'rgba(14,23,48,.78)';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - hl * Math.sin(m.ang - a), y1 + hl * Math.cos(m.ang - a));
    ctx.moveTo(x1, y1); ctx.lineTo(x1 - hl * Math.sin(m.ang + a), y1 + hl * Math.cos(m.ang + a));
    ctx.stroke();
  }
  ctx.restore();
}
