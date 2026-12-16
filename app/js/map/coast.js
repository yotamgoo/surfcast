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
export function drawLand(ctx, rings, project) {
  const p = landPath(rings, project);
  ctx.fillStyle = '#E3E7EE'; ctx.fill(p, 'nonzero');
  ctx.lineWidth = 1.1; ctx.strokeStyle = '#8A93A8'; ctx.lineJoin = 'round'; ctx.stroke(p);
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
