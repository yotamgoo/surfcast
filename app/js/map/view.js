// The map view: an equirectangular projection with a latitude correction (longitude degrees are drawn cos(lat0) as wide as latitude
// degrees, lat0 = the box's middle), fitted to the screen, panned and pinch-zoomed inside the box. Pure.
// View: { W, H, lonC, latC, s (px per degree of latitude), kx (cos lat0), minS, maxS, box }
export const MAX_ZOOM = 5;
export const boxSpan = b => ({ lon0: b.west, lon1: b.west + (b.nx - 1) * b.step, lat1: b.north, lat0: b.north - (b.ny - 1) * b.step });

// top / bot: the height of the controls over the map. The box covers the clear part between them (no empty edge in view); under the
// controls the map may run past the box.
export function makeView(box, W, H, { lon, lat, zoom = 1, top = 0, bot = 0 } = {}) {
  const sp = boxSpan(box), latM = (sp.lat0 + sp.lat1) / 2, kx = Math.cos(latM * Math.PI / 180);
  const minS = Math.max(W / ((sp.lon1 - sp.lon0) * kx), (H - top - bot) / (sp.lat1 - sp.lat0));
  const v = { W, H, top, bot, kx, minS, maxS: minS * MAX_ZOOM, s: minS * Math.min(MAX_ZOOM, Math.max(1, zoom)), lonC: lon ?? (sp.lon0 + sp.lon1) / 2, latC: lat ?? latM, box };
  v.latC += (v.top - v.bot) / 2 / v.s;   // the asked-for point sits in the middle of the clear part, not of the screen
  return clampView(v);
}
export const project = (v, lon, lat) => [v.W / 2 + (lon - v.lonC) * v.kx * v.s, v.H / 2 + (v.latC - lat) * v.s];
export const unproject = (v, x, y) => [v.lonC + (x - v.W / 2) / (v.kx * v.s), v.latC - (y - v.H / 2) / v.s];

// keep the screen inside the box
export function clampView(v) {
  const sp = boxSpan(v.box), s = Math.min(v.maxS, Math.max(v.minS, v.s));
  const hw = v.W / 2 / (v.kx * s), hh = (v.H - (v.top || 0) - (v.bot || 0)) / 2 / s, sh = ((v.top || 0) - (v.bot || 0)) / 2 / s;   // sh: the clear part's centre sits sh degrees below the screen's
  const lonC = Math.min(sp.lon1 - hw, Math.max(sp.lon0 + hw, v.lonC)), cl = Math.min(sp.lat1 - hh, Math.max(sp.lat0 + hh, v.latC - sh));
  return { ...v, s, lonC: hw * 2 >= sp.lon1 - sp.lon0 ? (sp.lon0 + sp.lon1) / 2 : lonC, latC: (hh * 2 >= sp.lat1 - sp.lat0 ? (sp.lat0 + sp.lat1) / 2 : cl) + sh };
}
export const panBy = (v, dx, dy) => clampView({ ...v, lonC: v.lonC - dx / (v.kx * v.s), latC: v.latC + dy / v.s });
// zoom by factor f keeping the point under (x, y) fixed
export function zoomAt(v, f, x, y) {
  const [lon, lat] = unproject(v, x, y), s = Math.min(v.maxS, Math.max(v.minS, v.s * f));
  return clampView({ ...v, s, lonC: lon - (x - v.W / 2) / (v.kx * s), latC: lat + (y - v.H / 2) / s });
}
// a resize keeps the centre and the zoom factor
export const resizeView = (v, W, H, top = v.top, bot = v.bot) => {
  const sh = ((v.top || 0) - (v.bot || 0)) / 2 / v.s;   // the centre of the clear part, which makeView wants back
  return makeView(v.box, W, H, { lon: v.lonC, lat: v.latC - sh, zoom: v.s / v.minS, top, bot });
};

// the centre and zoom a view can be rebuilt from (makeView's own terms): kept per box while the app runs, so a return from a spot
// screen finds the map as it was left
export const viewState = v => ({ lon: v.lonC, lat: v.latC - ((v.top || 0) - (v.bot || 0)) / 2 / v.s, zoom: v.s / v.minS });
// the opening view on a point (the home base): about `deg` degrees of longitude wide, the point fx of the way across and fy of the way
// down the clear part, so the sea the swell comes from fills the rest. Clamped to the box like any view.
export function focusView(box, W, H, { lon, lat, deg = 4, fx = 1 / 2, fy = 1 / 3, top = 0, bot = 0 }) {
  const v0 = makeView(box, W, H, { top, bot }), s = Math.min(v0.maxS, Math.max(v0.minS, W / (deg * v0.kx)));
  return makeView(box, W, H, { lon: lon + (.5 - fx) * W / (v0.kx * s), lat: lat - (.5 - fy) * (H - top - bot) / s, zoom: s / v0.minS, top, bot });
}
