import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDb, searchSpots, setDb, dbSpot, facingOf, pinOf, ratable, norm } from '../app/js/spotdb.js';
import { SEED } from '../app/js/spots.js';

const R = (o) => ({ id: 'x_' + o.name, alt_names: [], island: 'Lombok', type: 'reef', facing: 200, facing_confidence: 'medium', pin_precision: 'approx', sources: [], ...o });
const desert = SEED.find(s => s.id === 'desert-point');

test('norm: accents, punctuation, case', () => assert.equal(norm('Don-Don (Gerupuk)'), 'don don gerupuk'));

test('a DB record of a seed spot collapses into the seed; its names become alt names', () => {
  const db = buildDb([R({ name: 'Desert Point', alt_names: ['Bangko Bangko'], lat: desert.lat, lon: desert.lon })]);
  assert.equal(db.length, SEED.length);
  const d = db.find(r => r.id === 'desert-point');
  assert.ok(d.seed && d.alt_names.includes('Bangko Bangko'));
});

test('near pin + shared name word collapses; far pin with a different name does not', () => {
  const near = R({ name: 'Desert reef Bangko', lat: desert.lat + 0.003, lon: desert.lon, alt_names: ['Desert'] });
  assert.equal(buildDb([near]).length, SEED.length);
  const other = R({ name: 'Tanjung Desert', lat: -8.2, lon: 116.9 });
  assert.equal(buildDb([other]).length, SEED.length + 1);
});

test('search: prefix before substring, alt names searchable, grouped by island, seed first on ties', () => {
  setDb([R({ name: 'Desert Point', alt_names: ['Bangko Bangko'], lat: desert.lat, lon: desert.lon }), R({ name: 'Mawun', lat: -8.92, lon: 116.2 }), R({ name: 'Bangko Bangko Right', lat: -8.0, lon: 115.0, island: 'Bali' })]);
  const r = searchSpots('bangko');
  assert.ok(r.total >= 2);
  const flat = r.groups.flatMap(g => g.hits);
  assert.equal(flat[0].rank, 0);
  assert.ok(flat.some(h => h.rec.id === 'desert-point' && h.alt));
  assert.deepEqual(searchSpots('').groups, []);
  assert.equal(searchSpots('zzzz').total, 0);
});

test('facing / pin rules: low or missing facing = unknown, no rating; seed always ratable', () => {
  assert.equal(facingOf(R({ name: 'a', facing_confidence: 'low' })), 'unknown');
  assert.equal(facingOf(R({ name: 'a', facing: null })), 'unknown');
  assert.equal(facingOf(R({ name: 'a', facing_confidence: 'high' })), 'high');
  assert.ok(!ratable(R({ name: 'a', facing_confidence: 'low' })));
  assert.ok(ratable({ seed: true }));
  assert.equal(pinOf(R({ name: 'a', pin_precision: 'town' })), 'town');
  assert.equal(pinOf(R({ name: 'a', pin_precision: 'precise' })), 'exact');
});

test('real-world merge rules: neighbour waves listed as alt names are not copied onto another seed', () => {
  const db = buildDb([R({ name: 'Gerupuk Inside', alt_names: ['Don Don', 'Grupuk'], lat: -8.92, lon: 116.35 })]);
  const gi = db.find(r => r.id === 'gerupuk-inside');
  assert.ok(gi.alt_names.includes('Grupuk') && !gi.alt_names.includes('Don Don'));
});

test('dbSpot: derived scoring spot, stable id, marked approximate', () => {
  const s = dbSpot(R({ name: 'Mawun', lat: -8.92, lon: 116.2, facing: 180 }));
  assert.equal(s.id, 'db-x_Mawun');
  assert.ok(s.approx && s.ratable && s.db);
  assert.deepEqual(s.swell, [135, 225]);
  assert.equal(s.offshore, 0);
});

test('search order: match quality first, displayed score breaks ties, caption count = shown', () => {
  setDb([R({ name: 'Ekas Point', lat: -8.0, lon: 116.0 }), R({ name: 'Old Ekas', lat: -8.1, lon: 116.1 })]);
  const score = { 'ekas-inside': 5.5, 'ekas-outside': 7.9 };
  const r = searchSpots('ekas', { scoreOf: rec => score[rec.id] ?? -1 });
  const flat = r.groups.flatMap(g => g.hits);
  // prefix hits (rank 0) first: Ekas Outside (7.9) > Ekas Inside (5.5) > Ekas Point (no score); then word hit 'Old Ekas'
  assert.deepEqual(flat.map(h => h.rec.name), ['Ekas Outside', 'Ekas Inside', 'Ekas Point', 'Old Ekas']);
  assert.equal(r.shown, 4);
  assert.equal(searchSpots('ekas', { limit: 2 }).shown, 2);
});

test('published: loadSpotDb reads the file on the public host too; the shipped file gives 17 seed + 577 database-only entries', async () => {
  const { loadSpotDb, dbSource, SPOT_DB_PUBLIC, dbList } = await import('../app/js/spotdb.js');
  assert.equal(SPOT_DB_PUBLIC, true);
  const body = readFileSync(new URL('../app/data/spot-db.json', import.meta.url), 'utf8');
  let called = 0; const f = globalThis.fetch;
  globalThis.fetch = async () => { called++; return { ok: true, headers: { get: () => 'application/json' }, json: async () => JSON.parse(body) }; };
  globalThis.location = { hostname: 'example.github.io' };
  await loadSpotDb();
  globalThis.fetch = f; delete globalThis.location;
  assert.equal(called, 1); assert.equal(dbSource(), 'db');
  assert.equal(JSON.parse(body).spots.length, 599);
  assert.equal(dbList().length, 594, '17 seed spots + 577 database-only; the other 22 records are seed spots');
  assert.ok(dbList().every(r => !/[\u2013\u2014]/.test(r.name)), 'no long dash in any shown name');
  assert.ok(dbList().some(r => r.group === 'Portugal' && /^Portugal, /.test(r.island)), 'outside Indonesia results group by country');
});

test('worldwide records: null facing is unrated, a foreign place label is kept, long dashes become a hyphen', () => {
  const db = buildDb([R({ name: 'Reef Pass One', island: 'Maldives, North Male', lat: 4.3, lon: 73.5, facing: null, facing_confidence: null }),
    R({ name: 'Coconuts \u2013 Le Ba', island: 'Sri Lanka, Midigama', lat: 5.96, lon: 80.39, facing: 190, facing_confidence: 'medium' })]);
  const pass = db.find(r => r.name === 'Reef Pass One'), coco = db.find(r => r.name === 'Coconuts - Le Ba');
  assert.ok(pass && coco);
  assert.equal(facingOf(pass), 'unknown'); assert.equal(ratable(pass), false); assert.equal(dbSpot(pass).ratable, false);
  assert.equal(pass.group, 'Maldives'); assert.equal(pass.island, 'Maldives, North Male'); assert.equal(dbSpot(coco).region, 'Sri Lanka, Midigama'); assert.equal(ratable(coco), true);
  assert.equal(searchSpots('coconuts', { list: db }).groups[0].hits[0].rec, coco, 'the old en-dash name is still found');
  const sri = searchSpots('sri', { list: db }); assert.equal(sri.total, 1); assert.equal(sri.groups[0].group, 'Sri Lanka', 'a place label matches too');
  assert.equal(searchSpots('reef', { list: db }).groups[0].hits[0].rec, pass, 'a name match ranks before a place match');
});

test('search: at equal match and score the spot nearer the home base comes first', () => {
  const db = buildDb([R({ name: 'Zed Far Point', island: 'Portugal, Ericeira', lat: 38.96, lon: -9.42 }), R({ name: 'Zed Near Reef', lat: -8.9, lon: 116.3 })]);
  const kuta = { lat: -8.8955, lon: 116.283 }, kmTo = r => Math.hypot(r.lat - kuta.lat, r.lon - kuta.lon);
  const names = searchSpots('zed', { list: db, near: kmTo }).groups.flatMap(g => g.hits.map(h => h.rec.name));
  assert.deepEqual(names, ['Zed Near Reef', 'Zed Far Point']);
});

test('Israel spots: found by English name and by Hebrew name, facing checked against the OSM coast', async () => {
  const recs = JSON.parse(readFileSync(new URL('../app/data/spot-db.json', import.meta.url), 'utf8')).spots;
  const il = recs.filter(r => r.id.startsWith('il_'));
  assert.equal(il.length, 46);
  assert.equal(new Set(recs.map(r => r.id)).size, recs.length, 'ids are unique');
  setDb(recs);
  const find = (q, id) => searchSpots(q).groups.flatMap(g => g.hits).some(h => h.rec.id === id);
  for (const [en, he, id] of [['Gordon', 'גורדון', 'il_telaviv_gordon'], ['Poleg', 'פולג', 'il_netanya_poleg'], ['Hakshtot', 'הקשתות', 'il_ashdod_hakshtot'], ['Hilton', 'הילטון', 'il_telaviv_hilton'], ['Bat Galim Casino', 'קזינו', 'il_haifa_bat_galim_casino'], ['Shimshon', 'שמשון', 'il_ashkelon_shimshon']]) {
    assert.ok(find(en, id), en + ' by English name'); assert.ok(find(he, id), en + ' by Hebrew name');
  }
  assert.ok(il.every(r => r.facing_method && !('med' in r) && !('med_source' in r)), 'each Israel row says how its facing was checked; no med fields');
  assert.ok(il.filter(r => r.facing_method.startsWith('general coastline fit, open stretch')).every(r => r.facing_confidence === 'medium'));
  assert.equal(norm('הילטון'), 'הילטון', 'Hebrew letters survive norm');
  for (const r of il) { if (r.facing_confidence === 'low') assert.equal(facingOf(r), 'unknown', r.id + ' low facing is unrated'); assert.ok(r.alt_names.some(a => /[\u0590-\u05ff]/.test(a)), r.id + ' has a Hebrew name'); assert.ok(r.sources.length >= 1 && r.sources.every(u => !/google/i.test(u))); }
});
test('a shared name far away is another wave: "The Peak" in Haifa and in Krui stay their own rows, not Uluwatu', async () => {
  const fs = await import('node:fs'), m = await import('../app/js/spotdb.js');
  const recs = JSON.parse(fs.readFileSync(new URL('../app/data/spot-db.json', import.meta.url))).spots;
  const L = m.buildDb(recs), ids = new Set(L.filter(x => !x.seed).map(x => x.id));
  for (const id of ['il_haifa_the_peak', 'id_sumatra_the_peak_krui']) assert.ok(ids.has(id), id);
  const ulu = L.find(x => x.seed && x.name === 'Uluwatu');
  assert.ok(!['il_haifa_the_peak', 'id_sumatra_the_peak_krui'].includes(ulu.dbId), 'Uluwatu keeps its own record');
  m.setDb(recs);
  const hits = m.searchSpots('Israel').groups.flatMap(g => g.hits.map(h => h.rec.id));
  assert.equal(hits.filter(id => id.startsWith('il_')).length, recs.filter(r => r.id.startsWith('il_')).length, 'every Israel spot is found by "Israel"');
});
