// S: the satellite card. A Sentinel-2 picture of the coast (true colour, sea brightened, north up, about 3 km wide) for spots that
// have one. data/sat.json is the manifest, { <database id>: { date, c, v } } (c: the frame's centre [lat, lon]) (v: the first 8 hex of the file's SHA-1); the pictures are img/sat/<database id>.jpg, not precached
// (the service worker keeps each one after its first view). A database spot uses its own id; a built-in spot uses the database
// ids that fold into it (spotdb.js buildDb, dbIds), the first one with a picture. No manifest entry: no card, no empty frame.
// Pure lookups (tested in tests/sat.test.mjs); the fetch is in loadSat().
let MAN = {};
export const setSat = m => { MAN = m && typeof m === 'object' ? m : {}; return MAN; };
export async function loadSat(url = 'data/sat.json') {
  try { const r = await fetch(url); if (r.ok) return setSat(await r.json()); } catch {}
  return MAN;
}
// the database ids a spot can show: a database spot ("db-<id>") its own; a built-in spot those folded into it
export function satIds(spotId, list = []) {
  if (!spotId) return [];
  if (spotId.startsWith('db-')) return [decodeURIComponent(spotId.slice(3))];
  const rec = list.find(r => r.id === spotId);
  return rec ? [...new Set(rec.dbIds || [])] : [];   // only records within 3 km of the built-in spot (buildDb)
}
// -> { id, date, src, c } for the spot's picture (c: the frame's centre [lat, lon], when the manifest has it), or null
export function satFor(spotId, list = [], man = MAN) {
  const id = satIds(spotId, list).find(x => man[x] && man[x].date);
  // the scene date and a hash of the file (v) in the address: a picture replaced under the same id (a newer scene, or the same scene
  // re-centred or re-toned) is a new address, so a phone never keeps the old one (the service worker keeps one picture per id)
  const v = man[id] && man[id].v ? `&v=${encodeURIComponent(man[id].v)}` : '';
  return id ? { id, date: man[id].date, src: `img/sat/${encodeURIComponent(id)}.jpg?d=${encodeURIComponent(man[id].date)}${v}`, ...(Array.isArray(man[id].c) ? { c: man[id].c } : {}) } : null;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const satDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); return y && m && d ? `${d} ${MON[m - 1]} ${y}` : ''; };
// the caption and the credit the Copernicus licence asks for (year of the scene)
export const satCaption = s => `From above · ${satDate(s.date)} · about 3 km wide · north up`;
export const satCredit = s => `Contains modified Copernicus Sentinel data ${String(s.date).slice(0, 4)}`;

// ---------- wind and swell drawn on the picture (the "now" card's hour) ----------
// The picture is north up, so an arrow uses the true "from" bearing and points the way the wind or swell travels (from + 180).
// travelDeg: the rotation of an arrow drawn pointing up; travelVec: the same as a screen vector (x right, y down).
export const travelDeg = from => (((+from + 180) % 360) + 360) % 360;
export const travelVec = from => { const t = travelDeg(from) * Math.PI / 180; return [+Math.sin(t).toFixed(9) || 0, +(-Math.cos(t)).toFixed(9) || 0]; };
// a point's place in the frame (0-1 across, 0-1 down); the frame is 3 km wide and 2 km tall around its centre c = [lat, lon]
export const FRAME_KM = [3, 2];
export function framePos(c, lat, lon) {
  if (!Array.isArray(c) || lat == null || lon == null) return null;
  return [.5 + (lon - c[1]) * 111.32 * Math.cos(c[0] * Math.PI / 180) / FRAME_KM[0], .5 - (lat - c[0]) * 110.57 / FRAME_KM[1]];
}
// the part of a 3:2 frame a W x H box shows with object-fit: cover (centred), in frame fractions
export function coverView(W, H, ar = 1.5) {
  const a = W / H;
  if (a >= ar) { const f = ar / a; return { x0: 0, x1: 1, y0: (1 - f) / 2, y1: (1 + f) / 2 }; }
  const f = a / ar; return { x0: (1 - f) / 2, x1: (1 + f) / 2, y0: 0, y1: 1 };
}
// water or land from a pixel of these pictures (true colour, sea brightened): land has less blue than red, or is plainly green;
// near-white is foam or cloud. 0 water, 1 land, 2 bright.
export const pxKind = (r, g, b) => (Math.min(r, g, b) > 200 ? 2 : b < r - 4 || (g > b + 30 && g > r + 10 && b < 110) ? 1 : 0);
export function waterMask(data, w, h) { const m = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) m[i] = pxKind(data[4 * i], data[4 * i + 1], data[4 * i + 2]); return { w, h, m }; }
// Where the labelled arrows go in a W x H box showing `view` of the frame: each chip ({ w, h } in px) as far into the water as it can
// be, on the sea side of the break (facing), near it but never over it (a circle of pinR px around the pin), at least `margin` px
// from the picture's edge, `gap` px from the other chip and from each `avoid` box ({ x, y, w, h } in px: the compass letters). -> [{ x, y }] (top left, px) in the order given, or null (no room).
export function placeArrows({ W, H, view = { x0: 0, x1: 1, y0: 0, y1: 1 }, mask = null, pin = null, facing = null, chips, avoid = [], round = false, pinR = 0, margin = 8, gap = 8, step = 4 }) {
  if (!chips?.length || !(W > 0) || !(H > 0)) return null;
  const vw = view.x1 - view.x0, vh = view.y1 - view.y0;
  const toPx = p => [(p[0] - view.x0) / vw * W, (p[1] - view.y0) / vh * H];
  const P = pin ? toPx(pin) : [W / 2, H / 2], diag = Math.hypot(W, H);
  const fv = facing == null ? null : [Math.sin(facing * Math.PI / 180), -Math.cos(facing * Math.PI / 180)];
  const water = (x, y, w, h) => {   // share of water under the chip, sampled on a 6 x 3 grid (round: on an 11 x 11 grid, inside the circle)
    if (!mask) return .5;
    let s = 0, t = 0;
    const nx = round ? 11 : 6, ny = round ? 11 : 3;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (round && Math.hypot((i + .5) / nx - .5, (j + .5) / ny - .5) > .5) continue;
      t++;
      const fx = view.x0 + (x + (i + .5) / nx * w) / W * vw, fy = view.y0 + (y + (j + .5) / ny * h) / H * vh;
      const k = mask.m[Math.min(mask.h - 1, Math.max(0, Math.floor(fy * mask.h))) * mask.w + Math.min(mask.w - 1, Math.max(0, Math.floor(fx * mask.w)))];
      s += k === 0 ? 1 : k === 2 ? .5 : 0;
    }
    return s / t;
  };
  const hitsPin = (x, y, w, h) => { if (round) return Math.hypot(x + w / 2 - P[0], y + h / 2 - P[1]) < pinR + w / 2; const cx = Math.max(x, Math.min(P[0], x + w)), cy = Math.max(y, Math.min(P[1], y + h)); return Math.hypot(cx - P[0], cy - P[1]) < pinR; };
  const cands = chips.map(({ w, h }) => {
    const out = [];
    for (let y = margin; y <= H - margin - h + 1e-9; y += step) for (let x = margin; x <= W - margin - w + 1e-9; x += step) {
      if (hitsPin(x, y, w, h) || avoid.some(a => x < a.x + a.w + gap && a.x < x + w + gap && y < a.y + a.h + gap && a.y < y + h + gap)) continue;
      const cx = x + w / 2 - P[0], cy = y + h / 2 - P[1], d = Math.hypot(cx, cy) || 1;
      const sea = fv ? (cx * fv[0] + cy * fv[1]) / d : 0;
      out.push({ x, y, w, h, s: 2 * water(x, y, w, h) + .6 * sea - .5 * d / diag });
    }
    return out.sort((a, b) => b.s - a.s);
  });
  if (cands.some(c => !c.length)) return null;
  if (chips.length === 1) return [{ x: cands[0][0].x, y: cands[0][0].y }];
  const apart = (a, b) => a.x + a.w + gap <= b.x || b.x + b.w + gap <= a.x || a.y + a.h + gap <= b.y || b.y + b.h + gap <= a.y;
  // the best pair: each of the first chip's best places with the second chip's best place clear of it (the lists are sorted, so the
  // first one clear is that chip's best), and the same the other way round
  let best = null;
  const pair = (A, B, swap) => { for (const a of A.slice(0, 300)) { if (best && a.s + B[0].s <= best.s) break; const b = B.find(x => apart(a, x));
    if (b && (!best || a.s + b.s > best.s)) best = { s: a.s + b.s, p: swap ? [{ x: b.x, y: b.y }, { x: a.x, y: a.y }] : [{ x: a.x, y: a.y }, { x: b.x, y: b.y }] }; } };
  pair(cands[0], cands[1], false); pair(cands[1], cands[0], true);
  return best ? best.p : null;
}

// ---------- the round smoked-glass HUD: swell and wind in one disc ----------
// A ring with 12 fine ticks (the four cardinal ones longer). Each of swell and wind is a marker ON the ring at the bearing it comes FROM
// (north up: from 180 sits at the bottom, from 90 at the right) pointing inward. Swell: a solid light-blue triangle on a short thick
// arc of the ring (grey when the spot's window blocks it). Wind: a smaller, narrower white triangle drawn on top with a hairline dark
// edge, so when the two bearings are close the blue shows on both sides of it and the swell's tip still shows inside it.
// The figures (wave height in light blue, wind speed in white) are HTML in the middle (discHtml). viewBox -40..40, ring r 37.5.
export const RING = 37.5;
export const SWELL_M = { base: 37.5, tip: 23.5, hw: 6.5 }, WIND_M = { base: 37.5, tip: 25, hw: 3.4 };   // triangles: radii and half width at the base
export const markerHalfWidth = (m, r) => (r < m.tip || r > m.base ? 0 : m.hw * (r - m.tip) / (m.base - m.tip));
export const ringVec = from => { const t = +from * Math.PI / 180; return [+Math.sin(t).toFixed(9) || 0, +(-Math.cos(t)).toFixed(9) || 0]; };   // where on the ring (x right, y down)
const BLUE = '#6db6ff', GREY = '#9aa5ba';
const tri = m => `M0 ${-m.tip}L${-m.hw} ${-m.base}L${m.hw} ${-m.base}Z`;
export function discSvg(swellFrom, windFrom, blocked = false) {
  const f = n => +n.toFixed(2), P = (r, a) => [f(r * Math.sin(a * Math.PI / 180)), f(-r * Math.cos(a * Math.PI / 180))];
  let ticks = '';
  for (let a = 0; a < 360; a += 30) { const c = a % 90 === 0, [x0, y0] = P(RING, a), [x1, y1] = P(RING - (c ? 5 : 3), a);
    ticks += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke-opacity="${c ? .95 : .6}" stroke-width="${c ? 1.1 : .8}"/>`; }
  const col = blocked ? GREY : BLUE, [ax, ay] = P(RING, -16), [bx, by] = P(RING, 16);
  const swell = swellFrom == null ? '' : `<g transform="rotate(${(((+swellFrom) % 360 + 360) % 360).toFixed(1)})" fill="${col}" stroke="${col}"><path d="M${ax} ${ay}A${RING} ${RING} 0 0 1 ${bx} ${by}" fill="none" stroke-width="3.4" stroke-linecap="round"/><path d="${tri(SWELL_M)}" stroke="none"/></g>`;
  const wind = windFrom == null ? '' : `<g transform="rotate(${(((+windFrom) % 360 + 360) % 360).toFixed(1)})"><path d="${tri(WIND_M)}" fill="#fff" stroke="rgba(8,20,44,.55)" stroke-width=".6" stroke-linejoin="round"/></g>`;
  return `<svg viewBox="-40 -40 80 80" aria-hidden="true"><g stroke="#fff"><circle r="${RING}" fill="none" stroke-opacity=".85" stroke-width="1"/>${ticks}</g>${swell}${wind}</svg>`;
}
// the disc's markup: the ring and markers, and the two figures (as the app prints them) in the middle
export function discHtml({ swellFrom, windFrom, blocked = false, swell = '', wind = '' }) {
  return `<div class="satd">${discSvg(swellFrom, windFrom, blocked)}<span class="satf"><b class="${blocked ? 'g' : ''}">${swell}</b><b class="w">${wind}</b></span></div>`;
}
