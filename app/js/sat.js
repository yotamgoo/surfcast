// S: the satellite card. A Sentinel-2 picture of the coast (true colour, sea brightened, north up, about 3 km wide) for spots that
// have one. data/sat.json is the manifest, { <database id>: { date, v } } (v: the first 8 hex of the file's SHA-1); the pictures are img/sat/<database id>.jpg, not precached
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
// -> { id, date, src } for the spot's picture, or null
export function satFor(spotId, list = [], man = MAN) {
  const id = satIds(spotId, list).find(x => man[x] && man[x].date);
  // the scene date and a hash of the file (v) in the address: a picture replaced under the same id (a newer scene, or the same scene
  // re-centred or re-toned) is a new address, so a phone never keeps the old one (the service worker keeps one picture per id)
  const v = man[id] && man[id].v ? `&v=${encodeURIComponent(man[id].v)}` : '';
  return id ? { id, date: man[id].date, src: `img/sat/${encodeURIComponent(id)}.jpg?d=${encodeURIComponent(man[id].date)}${v}` } : null;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const satDate = iso => { const [y, m, d] = String(iso).split('-').map(Number); return y && m && d ? `${d} ${MON[m - 1]} ${y}` : ''; };
// the caption and the credit the Copernicus licence asks for (year of the scene)
export const satCaption = s => `From above · ${satDate(s.date)} · about 3 km wide · north up`;
export const satCredit = s => `Contains modified Copernicus Sentinel data ${String(s.date).slice(0, 4)}`;
