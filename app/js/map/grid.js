// The forecast grid of one map box (format: the map data contract, data/map/meta.json + <box>.bin). Pure, no DOM: tests import it.
// Everything numeric comes from meta.json (scale, hours, box origin and size); nothing is hard-coded here.
//   byte offset of one value = ((f * C + c) * ny + j) * nx + i   (f frame, c channel, j row from the NORTH edge, i column from the WEST edge)
//   value = raw * k + o; raw == miss means no data (land / masked): decoded as NaN.
export const offset = (meta, boxKey, f, c, j, i) => { const b = meta.boxes[boxKey]; return ((f * meta.channels.length + c) * b.ny + j) * b.nx + i; };
export const expectedBytes = (meta, boxKey) => { const b = meta.boxes[boxKey]; return meta.hours.length * meta.channels.length * b.ny * b.nx; };

// the bytes of one (frame, channel) plane -> Float32Array (NaN where the value is missing)
export function decodePlane(meta, boxKey, bytes, f, ch) {
  const b = meta.boxes[boxKey], c = meta.channels.indexOf(ch), sc = meta.scale[ch], n = b.nx * b.ny, out = new Float32Array(n);
  const base = offset(meta, boxKey, f, c, 0, 0), signed = sc.type === 'int8';
  for (let k = 0; k < n; k++) {
    let r = bytes[base + k]; if (signed && r > 127) r -= 256;
    out[k] = r === sc.miss ? NaN : r * sc.k + sc.o;
  }
  return out;
}

// circular mean-free blend of two directions (degrees), the short way round
export const lerpDeg = (a, b, w) => { const d = ((b - a + 540) % 360) - 180; return (((a + d * w) % 360) + 360) % 360; };

// Bilinear sample of one plane at lon / lat; NaN outside the box or when any of the four corners is missing.
export function bilOf(b, a, lon, lat) {
  const fx = (lon - b.west) / b.step, fy = (b.north - lat) / b.step;
  if (!(fx >= 0 && fy >= 0 && fx <= b.nx - 1 && fy <= b.ny - 1)) return NaN;
  const x0 = Math.min(Math.floor(fx), b.nx - 2), y0 = Math.min(Math.floor(fy), b.ny - 2), tx = fx - x0, ty = fy - y0, i = y0 * b.nx + x0;
  return (a[i] * (1 - tx) + a[i + 1] * tx) * (1 - ty) + (a[i + b.nx] * (1 - tx) + a[i + b.nx + 1] * tx) * ty;
}

// The four corners around a point: [[index, weight], ...], or null outside the box.
function corners(b, lon, lat) {
  const fx = (lon - b.west) / b.step, fy = (b.north - lat) / b.step;
  if (!(fx >= 0 && fy >= 0 && fx <= b.nx - 1 && fy <= b.ny - 1)) return null;
  const x0 = Math.min(Math.floor(fx), b.nx - 2), y0 = Math.min(Math.floor(fy), b.ny - 2), tx = fx - x0, ty = fy - y0, i = y0 * b.nx + x0;
  return [[i, (1 - tx) * (1 - ty)], [i + 1, tx * (1 - ty)], [i + b.nx, (1 - tx) * ty], [i + b.nx + 1, tx * ty]];
}
// Like bilOf, but a missing corner (land, or a sea cell without a swell partition) is left out and the others renormalised: NaN only when none is valid.
export function bilPartial(b, a, lon, lat) {
  const cs = corners(b, lon, lat); if (!cs) return NaN;
  let s = 0, w = 0; for (const [i, k] of cs) if (a[i] === a[i]) { s += a[i] * k; w += k; }
  return w > 1e-9 ? s / w : NaN;
}
// the same for a direction in degrees, blended through sin and cos so 359 and 1 meet at north
export function bilDir(b, a, lon, lat) {
  const cs = corners(b, lon, lat); if (!cs) return NaN;
  let sx = 0, sy = 0, w = 0; for (const [i, k] of cs) if (a[i] === a[i]) { const r = a[i] * Math.PI / 180; sx += Math.sin(r) * k; sy += Math.cos(r) * k; w += k; }
  return w > 1e-9 ? (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360 : NaN;
}

export function makeGrid(meta, boxKey, bytes) {
  const b = meta.boxes[boxKey], hours = meta.hours, ch = meta.channels, n = b.nx * b.ny;
  if (bytes.length !== expectedBytes(meta, boxKey)) throw new Error('map data: wrong size');
  const cache = new Map();   // frame -> { u, v, ... }
  const frame = i => {
    i = Math.max(0, Math.min(hours.length - 1, i | 0));
    let fr = cache.get(i);
    if (!fr) { fr = {}; for (const c of ch) fr[c] = decodePlane(meta, boxKey, bytes, i, c); cache.set(i, fr); if (cache.size > 12) cache.delete(cache.keys().next().value); }
    return fr;
  };
  // forecast hour t -> [f0, f1, w]; clamped to the first and last frame
  const locate = t => {
    if (!(t > hours[0])) return [0, 0, 0];
    const last = hours.length - 1; if (t >= hours[last]) return [last, last, 0];
    let f = 0; while (hours[f + 1] <= t) f++;
    return [f, f + 1, (t - hours[f]) / (hours[f + 1] - hours[f])];
  };
  // every channel as one blended plane at forecast hour t (swell direction blended round the circle; a cell missing in one frame is missing)
  let memo = null;
  const at = t => {
    const [f0, f1, w] = locate(t), key = f0 + ':' + f1 + ':' + w;
    if (memo && memo.key === key) return memo.fr;
    const A = frame(f0), B = frame(f1), fr = {};
    for (const c of ch) {
      if (w === 0) { fr[c] = A[c]; continue; }
      const o = new Float32Array(n), a = A[c], bb = B[c];
      if (c === 'swd') for (let k = 0; k < n; k++) o[k] = lerpDeg(a[k], bb[k], w); else for (let k = 0; k < n; k++) o[k] = a[k] * (1 - w) + bb[k] * w;
      fr[c] = o;
    }
    memo = { key, fr }; return fr;
  };
  const bil = (a, lon, lat) => bilOf(b, a, lon, lat);
  // one point at forecast hour t: { u, v, swh, swp, swd, hs }; missing corners are left out of the blend, NaN only when all four are missing
  const sampleAt = (t, lon, lat) => {
    const [f0, f1, w] = locate(t), A = frame(f0), B = frame(f1), o = {};
    for (const c of ch) {
      const one = (fr) => (c === 'swd' ? bilDir(b, fr[c], lon, lat) : bilPartial(b, fr[c], lon, lat));
      const x = one(A), y = f0 === f1 ? x : one(B);
      o[c] = w === 0 ? x : c === 'swd' ? (x !== x || y !== y ? NaN : lerpDeg(x, y, w)) : x * (1 - w) + y * w;
    }
    return o;
  };
  return { meta, key: boxKey, box: b, hours, nx: b.nx, ny: b.ny, frame, at, bil, sampleAt, locate };
}

// fetches meta.json and the box file (the service worker answers network first, cache as fallback); rejects when anything is off
export async function load(boxKey, { base = 'data/map/', fetchFn = (typeof fetch === 'function' ? fetch : null) } = {}) {
  const mr = await fetchFn(base + 'meta.json'); if (!mr.ok) throw new Error('map data: meta');
  const meta = await mr.json();
  if (!meta || meta.v !== 1 || !meta.boxes?.[boxKey]) throw new Error('map data: box');
  // the box file is asked for with the run of the meta.json just read, so a meta.json and a box file of two different runs can never be
  // paired (the service worker keys its copies by exact URL: offline, an old meta.json finds the box file of its own run)
  const br = await fetchFn(base + meta.boxes[boxKey].file + '?run=' + encodeURIComponent(meta.run)); if (!br.ok) throw new Error('map data: bin');
  return makeGrid(meta, boxKey, new Uint8Array(await br.arrayBuffer()));
}
