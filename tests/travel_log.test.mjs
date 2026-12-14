import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASES, driveMin, reachable } from '../app/js/travel.js';
import { calibration, MIN_LOGS } from '../app/js/log.js';
import { rate } from '../app/js/score.js';
import { SEED } from '../app/js/spots.js';
const kuta = BASES[0], by = id => SEED.find(s => s.id === id);

test('drive times from Kuta Lombok are in the right ballpark', () => {
  const g = driveMin(kuta, by('gerupuk-inside')), d = driveMin(kuta, by('desert-point'));
  assert.ok(g >= 15 && g <= 40, `gerupuk ${g}`);
  assert.ok(d >= 120 && d <= 200, `desert ${d}`);
  assert.equal(driveMin(kuta, by('uluwatu')), null);       // other island
  assert.ok(reachable(kuta, by('mawi')) && !reachable(kuta, by('desert-point')));
});
test('calibration needs MIN_LOGS and is clamped', () => {
  const logs = Array.from({ length: MIN_LOGS - 1 }, () => ({ spotId: 'x', size: 1, good: true }));
  assert.equal(calibration(logs, 'x').factor, 1);
  logs.push({ spotId: 'x', size: 1, good: false });
  assert.equal(calibration(logs, 'x').factor, 1.2);
  assert.equal(calibration(logs, 'x').good, 0.75);
  assert.equal(calibration([], 'y').active, false);
});
test('calibration scales the break height in the score', () => {
  const s = by('uluwatu'), h = { swH: 1.5, swT: 12, swD: 215, wind: 3, windD: 70 };
  const a = rate(s, h, 0.5), b = rate({ ...s, calib: 1.2 }, h, 0.5);
  assert.ok(Math.abs(b.hb / a.hb - 1.2) < 1e-9);
});

test('Bali bases: known drives land in a sane band, Lombok spots need a boat', () => {
  const b = id => BASES.find(x => x.id === id), s = id => SEED.find(x => x.id === id);
  const near = (m, lo, hi, what) => assert.ok(m >= lo && m <= hi, `${what}: ${m} min`);
  near(driveMin(b('canggu'), s('uluwatu')), 40, 75, 'Canggu to Uluwatu (about 45-75 min)');
  near(driveMin(b('canggu'), s('keramas')), 45, 80, 'Canggu to Keramas (about 50-75 min)');
  near(driveMin(b('canggu'), s('medewi')), 90, 150, 'Canggu to Medewi (about 1.5-2.5 h)');
  near(driveMin(b('uluwatu'), s('bingin')), 3, 20, 'Bukit to Bingin');
  assert.equal(driveMin(b('canggu'), s('mawi')), null, 'Lombok from Bali = boat');
});

test('a spot far from the base (another country) has no drive time and is never reachable', () => {
  const kuta = BASES.find(b => b.id === 'kuta-lombok'), ericeira = { region: 'Portugal, Ericeira', lat: 38.96, lon: -9.42 };
  const sumbawa = { region: 'Sumbawa', lat: -8.75, lon: 116.83 }, lombok = { region: 'Lombok', lat: -8.92, lon: 116.33 }, pin = { lat: 38.96, lon: -9.42 };
  assert.equal(driveMin(kuta, ericeira), null); assert.equal(reachable(kuta, ericeira, 100000), false);
  assert.equal(driveMin(kuta, sumbawa), null, 'another island, 60 km away: a boat, not a drive');
  assert.ok(driveMin(kuta, lombok) > 0); assert.equal(driveMin(kuta, pin), null, 'no label, 12000 km: far');
});
