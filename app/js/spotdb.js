// Spot database for search. Reads data/spot-db.json in the T9 export shape when present:
//   { note, spots: [{ id, name, alt_names[], island, lat, lon, type, dir, facing, facing_confidence: high|medium|low,
//                     facing_is_estimate, pin_precision: precise|approx|town, sources[] }] }   (a bare array is accepted too)
// and falls back to the built-in seed spots. Records that are the same wave as a seed spot (same normalised name or alt name,
// or a pin within 1.5 km with a shared name word) collapse into the seed spot: the curated record wins, the DB adds alt names.
// Pure logic (no DOM). The fetch is in loadSpotDb(); everything else is tested in tests/spotdb.test.mjs.
import { SEED, makeSpot } from './spots.js';
import { km } from './travel.js';
import { medSize, medClass, MED } from './score.js';

export const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\u0590-\u05ff]+/g, ' ').trim();
const words = s => new Set(norm(s).split(' ').filter(w => w.length > 2 && !['the', 'pantai', 'beach', 'point', 'reef', 'left', 'right', 'inside', 'outside'].includes(w)));

// How sure the record's spot geometry is. 'unknown' facing = low confidence: no rating is shown for it (see ratable()).
export const facingOf = r => (r.seed ? 'sourced' : r.facing == null ? 'unknown' : r.facing_confidence === 'low' ? 'unknown' : r.facing_confidence || 'unknown');
export const pinOf = r => (r.seed ? 'exact' : r.pin_precision === 'precise' ? 'exact' : r.pin_precision === 'town' ? 'town' : 'approx');
// A DB-only spot gets a score only when its facing is medium/high confidence; even then it is marked approximate in the UI.
// Israel records (id il_) take the med profile: ratable whatever the facing confidence (the coastline normal is the facing), unless the
// pin lies inside an enclosed harbour or marina basin (`sheltered`, written at build time; none does today). A pin within 300 m of a
// harbour, marina or port (or a breakwater belonging to one) is still rated, with its swell window marked an assumption (`harbour`).
export const isMed = r => !!r && !r.seed && String(r.id || '').startsWith('il_');
export const ratable = r => r.seed || (isMed(r) ? r.facing != null && !(r.sheltered && r.sheltered.length) : facingOf(r) !== 'unknown');

// Names in the data may carry en or em dashes; the app shows a plain hyphen (owner rule: no long dashes anywhere).
export const plainName = n => String(n || '').replace(/\s*[\u2013\u2014]\s*/g, ' - ');
const fromSeed = s => ({ id: s.id, seedId: s.id, seed: true, name: s.name, alt_names: s.alt_names || [], lat: s.lat, lon: s.lon,
  type: s.type, dir: s.dir, facing: s.facing, island: s.region, sources: s.sources || [] });

// How strongly a DB record is the same wave as a seed spot: 3 = its name is the seed's name/alt name, 2 = one of its alt names is,
// 1 = pin within 1.5 km and a shared name word, 0 = different spot (or more than 50 km apart).
export function matchScore(seed, rec) {
  if (km(seed, rec) > 50) return 0;   // a shared name far away is another wave ("The Peak" in Haifa and in Krui is not Uluwatu's)
  const sk = [seed.name, ...(seed.alt_names || [])].map(norm);
  if (sk.includes(norm(rec.name))) return 3;
  if ((rec.alt_names || []).some(a => sk.includes(norm(a)))) return 2;
  if (km(seed, rec) > 1.5) return 0;
  const sw = new Set(sk.flatMap(k => [...words(k)]));
  return [rec.name, ...(rec.alt_names || [])].some(k => [...words(k)].some(w => sw.has(w))) ? 1 : 0;
}
export const sameSpot = (seed, rec) => matchScore(seed, rec) > 0;

// group: the country or island ("Sri Lanka, Midigama" groups under "Sri Lanka"); rows show the full place label.
// -> merged list: every seed spot (with DB alt names added) + every DB record that is not a seed spot.
// Best match wins (score, then distance). An alt name that is another seed spot's name is not copied (DB records sometimes
// list neighbouring waves as alt names; "Don Don" must not find Gerupuk Inside).
export function buildDb(recs, seeds = SEED) {
  const list = seeds.map(fromSeed);
  const seedKeys = list.map(x => new Set([x.name, ...x.alt_names].map(norm)));
  for (const r of recs || []) {
    if (!r || !r.name || r.lat == null || r.lon == null) continue;
    let hit = -1, best = 0, bd = Infinity;
    list.forEach((x, i) => { if (!x.seed) return; const sc = matchScore(x, r), d = km(x, r); if (sc > best || (sc && sc === best && d < bd)) { hit = i; best = sc; bd = d; } });
    if (hit >= 0) {
      const h = list[hit], other = k => seedKeys.some((ks, j) => j !== hit && [...ks].some(x => x === k || x.startsWith(k + ' ')));
      h.alt_names = [...new Set([...h.alt_names, r.name, ...(r.alt_names || [])].filter(n => norm(n) !== norm(h.name) && !other(norm(n))))];
      h.dbId = h.dbId || r.id;
      // S: the satellite card may use a folded record's picture only when it is the same coast (alt names fold far records too)
      if (km(h, r) <= 3) h.dbIds = [...(h.dbIds || []), r.id];
      continue;
    }
    list.push({ ...r, name: plainName(r.name), alt_names: (r.alt_names || []).map(plainName), seed: false, seedId: null });
  }
  return list.map(r => ({ ...r, _keys: [r.name, ...(r.alt_names || [])].map(norm), group: String(r.island || r.region || 'Other').split(',')[0], _place: norm(r.island || r.region) }));
}

// The database ships with the app (owner's yes at Gate B): it is read on every host and precached by the service worker for
// offline search. Set SPOT_DB_PUBLIC = false to keep it off the public host again (then only a local dev host reads it).
export const SPOT_DB_PUBLIC = true;
const isDevHost = () => typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
export const dbEnabled = () => SPOT_DB_PUBLIC || isDevHost();

let DB = null, SOURCE = 'seed';
export const dbSource = () => SOURCE;          // 'db' when data/spot-db.json was read, else 'seed'
export const dbList = () => DB || (DB = buildDb([]));
export const dbRecord = id => dbList().find(r => r.id === id) || null;
export function setDb(recs) { DB = buildDb(recs); SOURCE = recs && recs.length ? 'db' : 'seed'; return DB; }
export async function loadSpotDb(url = 'data/spot-db.json') {
  let recs = null;
  if (!dbEnabled()) return setDb(null);
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    // offline, the service worker answers a missing file with index.html: anything that is not JSON falls back to the seed spots
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) { const j = await r.json(); recs = Array.isArray(j) ? j : j.spots; }
  } catch { /* no file, offline, bad JSON: built-in spots */ }
  return setDb(Array.isArray(recs) ? recs : null);
}

// -> { groups: [{ group, hits: [{ rec, alt, rank }] }], total, shown }.
// Order (manager decision, DESIGN-V10 "Decisions"): match quality first (0 = name/alt name starts with the query, 1 = a word
// starts with it, 2 = substring, 3 = only its place label matches, e.g. "sri" or "portugal"), then the displayed score (scoreOf(rec), higher first, no score last), then built-in spots,
// then name. Groups (island) keep that order; groups appear in the order of their first hit.
// near(rec) (optional): km from the home base; at equal match quality and score, the nearer spot comes first.
export function searchSpots(q, { limit = 60, list = dbList(), scoreOf = () => -1, near = () => 0 } = {}) {
  const nq = norm(q);
  if (!nq) return { groups: [], total: 0 };
  const hits = [];
  for (const rec of list) {
    let best = null;
    rec._keys.forEach((k, i) => {
      const rank = k.startsWith(nq) ? 0 : (' ' + k).includes(' ' + nq) ? 1 : k.includes(nq) ? 2 : null;
      if (rank != null && (!best || rank < best.rank)) best = { rank, alt: i ? rec.alt_names[i - 1] : null };
    });
    if (!best && rec._place && (rec._place.startsWith(nq) || (' ' + rec._place).includes(' ' + nq))) best = { rank: 3, alt: null };
    if (best) hits.push({ rec, ...best });
  }
  for (const h of hits) { h.score = scoreOf(h.rec) ?? -1; h.km = near(h.rec) ?? 0; }
  hits.sort((a, b) => a.rank - b.rank || b.score - a.score || (b.rec.seed - a.rec.seed) || a.km - b.km || a.rec.name.localeCompare(b.rec.name));
  const by = new Map();
  for (const h of hits.slice(0, limit)) { if (!by.has(h.rec.group)) by.set(h.rec.group, []); by.get(h.rec.group).push(h); }
  return { groups: [...by].map(([group, hs]) => ({ group, hits: hs })), total: hits.length, shown: Math.min(limit, hits.length) };
}

// A DB-only record as a scoring spot. Swell window, offshore wind and working size are derived from the facing (stated assumptions,
// same rules the removed add-spot form used); `approx` tells the UI to mark everything about it as approximate.
export function dbSpot(rec) {
  const med = isMed(rec);
  const s = makeSpot({ name: rec.name, lat: rec.lat, lon: rec.lon, facing: rec.facing ?? 0, swellHalf: med ? MED.WINDOW_HALF : 45 });
  const extra = med ? { profile: 'med', tide: 'all', sheltered: !!(rec.sheltered && rec.sheltered.length), harbour: !!(rec.harbour && rec.harbour.length), med: rec.med || null,
    size: medSize(rec.med, rec.type), quality: medClass(rec.med?.quality) } : {};
  return { ...s, ...extra, id: 'db-' + rec.id, region: rec.island || 'Other', type: rec.type || 'unknown', dir: rec.dir || '', user: false, db: true,
    approx: true, facingConf: med ? (rec.harbour?.length ? 'low' : rec.facing_confidence || 'low') : facingOf(rec), pin: pinOf(rec), ratable: ratable(rec), sources: rec.sources || [],
    conf: { coords: pinOf(rec) === 'exact' ? 's' : 'a', facing: 'a', swell: 'a', offshore: 'a', tide: 'a' } };
}
