// S: the satellite card shows only for a spot with a picture in the manifest; built-in spots use the database ids folded into them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { satIds, satFor, satDate, satCaption, satCredit } from '../app/js/sat.js';
import { buildDb } from '../app/js/spotdb.js';

const db = JSON.parse(fs.readFileSync(new URL('../app/data/spot-db.json', import.meta.url))).spots;
const list = buildDb(db);
const man = JSON.parse(fs.readFileSync(new URL('../app/data/sat.json', import.meta.url)));

test('manifest lookup: a database spot by its own id, nothing without an entry', () => {
  const m = { id_bali_medewi: { date: '2024-07-08' } };
  assert.deepEqual(satFor('db-id_bali_medewi', [], m), { id: 'id_bali_medewi', date: '2024-07-08', src: 'img/sat/id_bali_medewi.jpg?d=2024-07-08' });
  assert.equal(satFor('db-id_bali_nowhere', [], m), null, 'no entry: no card');
  assert.equal(satFor('db-id_bali_medewi', [], { id_bali_medewi: { date: '2024-07-08', v: '0a1b2c3d' } }).src, 'img/sat/id_bali_medewi.jpg?d=2024-07-08&v=0a1b2c3d', 'the file hash is in the address');
  assert.equal(satFor('db-id_bali_medewi', [], {}), null);
  assert.equal(satFor('db-id_bali_medewi', [], { id_bali_medewi: {} }), null, 'an entry without a date is not shown');
  assert.equal(satFor(null, [], m), null);
});

test('built-in spots use every database record folded into them, the first with a picture', () => {
  const med = list.find(r => r.id === 'medewi');
  assert.ok(med && med.dbIds && med.dbIds.length >= 1, 'Medewi has database records folded in');
  assert.deepEqual(satIds('medewi', list), med.dbIds);
  // a record folded in by a shared alt name far away ("The Peak" in Haifa into Uluwatu) never lends its picture
  assert.ok(satIds('uluwatu', list).every(id => id.startsWith('id_bali_')), satIds('uluwatu', list).join());
  assert.equal(satFor('uluwatu', list, { il_haifa_the_peak: { date: '2025-01-01' } }), null);
  assert.equal(satFor('medewi', list, { [med.dbIds[med.dbIds.length - 1]]: { date: '2025-05-01' } })?.id, med.dbIds[med.dbIds.length - 1], 'any folded record with a picture');
  assert.deepEqual(satIds('no-such-spot', list), []);
  // every picture in the shipped manifest exists, and every spot with a card has a file
  // every picture in the shipped manifest exists and its hash matches the file (a changed picture is a new address)
  for (const id of Object.keys(man)) {
    const f = new URL(`../app/img/sat/${id}.jpg`, import.meta.url); assert.ok(fs.existsSync(f), id); assert.match(man[id].date, /^\d{4}-\d\d-\d\d$/);
    assert.equal(man[id].v, createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8), id + ' hash');
  }
  assert.deepEqual(fs.readdirSync(new URL('../app/img/sat/', import.meta.url)).map(f => f.replace(/\.jpg$/, '')).sort(), Object.keys(man).sort(), 'no picture without an entry');
});

test('caption and credit: the app\'s date format, the scene year, no long dashes', () => {
  const s = { date: '2024-07-08' };
  assert.equal(satDate('2024-07-08'), '8 Jul 2024'); assert.equal(satDate('2026-12-01'), '1 Dec 2026'); assert.equal(satDate('x'), '');
  assert.equal(satCaption(s), 'From above · 8 Jul 2024 · about 3 km wide · north up');
  assert.equal(satCredit(s), 'Contains modified Copernicus Sentinel data 2024');
  assert.ok(!/[–—]/.test(satCaption(s) + satCredit(s)));
});
