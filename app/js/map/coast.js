// Land polygons of one box (coast-<box>.json: { unit, rings: [[x0, y0, dx1, dy1, ...]] }, delta-coded in units of degrees). No DOM at import.
export function decodeRings(j) {
  const u = j.unit, out = [];
  for (const r of j.rings || []) {
    const n = r.length / 2, pts = new Float64Array(n * 2); let x = r[0], y = r[1];
    pts[0] = x * u; pts[1] = y * u;
    for (let i = 1; i < n; i++) { x += r[i * 2]; y += r[i * 2 + 1]; pts[i * 2] = x * u; pts[i * 2 + 1] = y * u; }
    out.push(pts);
  }
  return out;
}
export async function loadCoast(file, { base = 'data/map/', fetchFn = fetch } = {}) {
  const r = await fetchFn(base + file); if (!r.ok) throw new Error('map data: coast');
  return decodeRings(await r.json());
}
// the land path in screen pixels; project(lon, lat) -> [x, y]
export function landPath(rings, project) {
  const p = new Path2D();
  for (const pts of rings) { for (let i = 0; i < pts.length; i += 2) { const [x, y] = project(pts[i], pts[i + 1]); if (i) p.lineTo(x, y); else p.moveTo(x, y); } p.closePath(); }
  return p;
}
export const LAND = '#E3E7EE';
// the rectangle the rings were cut to (the box and a margin, tools/map-coast.py): the extent of all their points
const clipCache = new WeakMap();
export function clipOf(rings) {
  if (clipCache.has(rings)) return clipCache.get(rings);
  const c = { w: Infinity, e: -Infinity, s: Infinity, n: -Infinity };
  for (const pts of rings) for (let i = 0; i < pts.length; i += 2) { c.w = Math.min(c.w, pts[i]); c.e = Math.max(c.e, pts[i]); c.s = Math.min(c.s, pts[i + 1]); c.n = Math.max(c.n, pts[i + 1]); }
  clipCache.set(rings, c); return c;
}
// the coast line only: a ring is cut at that rectangle, and a stretch running along its edge is not coast, so it is not drawn
export function coastPath(rings, project) {
  const p = new Path2D(), e = 0.003, sp = rings.length ? clipOf(rings) : null;
  const edge = (a, b, c, d) => sp && ((Math.abs(a - sp.w) < e && Math.abs(c - sp.w) < e) || (Math.abs(a - sp.e) < e && Math.abs(c - sp.e) < e)
    || (Math.abs(b - sp.n) < e && Math.abs(d - sp.n) < e) || (Math.abs(b - sp.s) < e && Math.abs(d - sp.s) < e));
  for (const pts of rings) {
    const n = pts.length / 2;
    for (let k = 0; k < n; k++) {
      const i = 2 * k, j = 2 * ((k + 1) % n);
      if (edge(pts[i], pts[i + 1], pts[j], pts[j + 1])) continue;
      const [x0, y0] = project(pts[i], pts[i + 1]), [x1, y1] = project(pts[j], pts[j + 1]);
      p.moveTo(x0, y0); p.lineTo(x1, y1);
    }
  }
  return p;
}
export function drawLand(ctx, rings, project) {
  ctx.fillStyle = LAND; ctx.fill(landPath(rings, project), 'nonzero');
  ctx.lineWidth = 1.1; ctx.strokeStyle = '#8A93A8'; ctx.lineJoin = ctx.lineCap = 'round'; ctx.stroke(coastPath(rings, project));
}
// past the coast's rectangle (under the controls, or beside a small box on a tall screen) the land and sea at its edge run on to the
// screen's edge: one strip per few pixels along each visible side, land where the edge point is land. A stretch of sea narrower than
// minSea px along a side (a gulf the cut runs through) runs on as land, so it cannot show as a lone stripe. No seam where the data ends.
export function extendPastBox(ctx, rings, view, project, unproject, step = 3, minSea = 40) {
  if (!rings.length) return;
  const c = clipOf(rings), w0 = c.w, e0 = c.e, n0 = c.n, s0 = c.s, d = 0.01;
  const [bx0, by0] = project(w0, n0), [bx1, by1] = project(e0, s0), W = view.W, H = view.H;
  const land = (lon, lat) => onLand(rings, Math.min(e0 - d, Math.max(w0 + d, lon)), Math.min(n0 - d, Math.max(s0 + d, lat)));
  // samples along one side -> booleans, with sea runs under minSea px turned to land
  const side = (n, at) => {
    const v = Array.from({ length: n }, (_, k) => at(k * step + step / 2));
    for (let k = 0; k < n;) { if (v[k]) { k++; continue; } let j = k; while (j < n && !v[j]) j++; if ((j - k) * step < minSea && k > 0 && j < n) for (let q = k; q < j; q++) v[q] = true; k = j; }
    return v;
  };
  ctx.fillStyle = LAND;
  const nx = Math.ceil(W / step), ny = Math.ceil(H / step);
  if (by1 < H) side(nx, x => land(unproject(x, 0)[0], s0)).forEach((l, k) => l && ctx.fillRect(k * step, by1 - .5, step + .5, H - by1 + 1));
  if (by0 > 0) side(nx, x => land(unproject(x, 0)[0], n0)).forEach((l, k) => l && ctx.fillRect(k * step, 0, step + .5, by0 + .5));
  if (bx0 > 0) side(ny, y => land(w0, unproject(0, y)[1])).forEach((l, k) => l && ctx.fillRect(0, k * step, bx0 + .5, step + .5));
  if (bx1 < W) side(ny, y => land(e0, unproject(0, y)[1])).forEach((l, k) => l && ctx.fillRect(bx1 - .5, k * step, W - bx1 + 1, step + .5));
}

// is (lon, lat) on land? Land is decided by the coastline, never by a missing value (a sea cell can lack a swell partition)
export function onLand(rings, lon, lat) {
  let inside = false;
  for (const pts of rings) {
    let ins = false;
    for (let i = 0, n = pts.length / 2, j = n - 1; i < n; j = i++) {
      const xi = pts[i * 2], yi = pts[i * 2 + 1], xj = pts[j * 2], yj = pts[j * 2 + 1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) ins = !ins;
    }
    if (ins) inside = !inside;
  }
  return inside;
}
