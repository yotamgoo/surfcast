import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeMarine, GFS, DAYS } from '../app/js/data.js';

const hours = n => Array.from({ length: n }, (_, i) => `2026-12-${String(14 + Math.floor(i / 24)).padStart(2, '0')}T${String(i % 24).padStart(2, '0')}:00`);
const VARS = ['wave_height', 'swell_wave_height', 'swell_wave_period', 'swell_wave_direction', 'secondary_swell_wave_height',
  'secondary_swell_wave_period', 'secondary_swell_wave_direction', 'wind_wave_height', 'sea_level_height_msl'];

function best(n, cut) {          // best-match: values for the first `cut` hours, null after
  const t = hours(n), hourly = { time: t };
  for (const k of VARS) hourly[k] = t.map((_, i) => (i < cut ? 1 : null));
  return { latitude: -8.9, longitude: 116.3, hourly };
}
function gfs(n, suffix) {
  const t = hours(n), hourly = { time: t };
  for (const k of VARS) if (k !== 'sea_level_height_msl') hourly[suffix ? `${k}_${GFS}` : k] = t.map(() => 2);
  return { hourly };
}

test('16 days requested', () => assert.equal(DAYS, 16));

test('best-match wins where it has values; GFS fills the gap; sea level never filled; seam recorded', () => {
  const { m, seam } = mergeMarine(best(72, 40), gfs(72));
  assert.equal(m.hourly.swell_wave_height[10], 1);
  assert.equal(m.hourly.swell_wave_height[50], 2);
  assert.equal(m.hourly.sea_level_height_msl[50], null);
  assert.equal(m.hourly.sea_level_height_msl[10], 1);
  assert.equal(seam, m.hourly.time[40]);
});

test('model-suffixed GFS keys are read too', () => {
  const { m } = mergeMarine(best(48, 30), gfs(48, true));
  assert.equal(m.hourly.swell_wave_period[40], 2);
});

test('no GFS response: best-match only, no seam', () => {
  const { m, seam } = mergeMarine(best(48, 30), null);
  assert.equal(m.hourly.swell_wave_height[40], null);
  assert.equal(seam, null);
});

test('no gap: seam is null', () => {
  assert.equal(mergeMarine(best(48, 48), gfs(48)).seam, null);
});
