// One rating system: an Israeli database record (id il_) is scored by exactly the same path as any other database record.
// Also the ratable rule (one rule for every record), the harbour flag (display only) and the shipped Israeli facing data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dbSpot, ratable, facingOf, setDb } from '../app/js/spotdb.js';
import { pack, mergeMarine, model } from '../app/js/data.js';
import { rate } from '../app/js/rating.js';

const fx = f => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url)));
const M = fx('marine'), W = fx('weather');
const REC = { name: 'Probe', island: 'Israel, Tel Aviv', lat: 32.08, lon: 34.77, type: 'beach', dir: 'both', facing: 285, facing_confidence: 'medium', pin_precision: 'approx', sources: [] };
const hoursOf = spot => model(spot, pack(mergeMarine(structuredClone(M[0]), null).m, structuredClone(W[0]))).hours;

test('an il_ record and an identical non-il record give identical spot parameters (except the id) and identical ratings', () => {
  const a = dbSpot({ ...REC, id: 'il_x' }), b = dbSpot({ ...REC, id: 'pt_x' });
  const { id: ia, ...pa } = a, { id: ib, ...pb } = b;
  assert.deepEqual(pa, pb);
  assert.ok(!('profile' in a) && a.swell[1] - a.swell[0] === 90 && a.tide === b.tide && a.quality === b.quality);
  const ha = hoursOf(a), hb = hoursOf(b);
  assert.ok(ha.filter(h => h.r).length > 100);
  assert.deepEqual(ha.map(h => h.r), hb.map(h => h.r));
  assert.deepEqual(ha.map(h => h.r && rate(h.r.score, h.r.size).word), hb.map(h => h.r && rate(h.r.score, h.r.size).word));
});

test('ratable is one rule: seed, or medium/high facing, and not sheltered', () => {
  assert.equal(ratable({ seed: true }), true);
  for (const id of ['il_x', 'pt_x']) {
    assert.equal(ratable({ ...REC, id }), true);
    assert.equal(ratable({ ...REC, id, facing_confidence: 'high' }), true);
    assert.equal(ratable({ ...REC, id, facing_confidence: 'low' }), false);
    assert.equal(ratable({ ...REC, id, facing: null }), false);
    assert.equal(ratable({ ...REC, id, sheltered: ['way/1'] }), false);
    assert.equal(ratable({ ...REC, id, sheltered: [] }), true);
  }
});

test('harbour is a display flag: same rating with or without it; sheltered is unrated', () => {
  const plain = dbSpot({ ...REC, id: 'il_x' }), harb = dbSpot({ ...REC, id: 'il_x', harbour: ['way/1'] }), sh = dbSpot({ ...REC, id: 'il_x', sheltered: ['way/2'] });
  assert.equal(plain.harbour, false); assert.equal(harb.harbour, true);
  assert.equal(harb.ratable, true); assert.equal(sh.ratable, false); assert.equal(sh.sheltered, true);
  const { harbour: _h, ...rest } = harb, { harbour: _p, ...restPlain } = plain;
  assert.deepEqual(rest, restPlain);
  assert.deepEqual(hoursOf(harb).map(h => h.r), hoursOf(plain).map(h => h.r));
});

test('shipped Israeli rows: no med fields, each says how its facing was checked, only the passing rows were upgraded', () => {
  const il = JSON.parse(readFileSync(new URL('../app/data/spot-db.json', import.meta.url))).spots.filter(r => r.id.startsWith('il_'));
  assert.equal(il.length, 46);
  for (const r of il) {
    assert.ok(!('med' in r) && !('med_source' in r), r.id);
    assert.ok(typeof r.facing_method === 'string' && r.facing_method.length > 0, r.id);
    if (r.facing_method === 'OSM coastline normal, open stretch') assert.equal(r.facing_confidence, 'medium', r.id);
    else assert.ok(/differs \d+ deg|bends \d+ deg/.test(r.facing_method), r.id);
    assert.equal(ratable(r), facingOf(r) !== 'unknown' && !(r.sheltered && r.sheltered.length), r.id);
  }
  setDb(il);
});
