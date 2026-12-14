// L: water, air, rain, UV, first and last light. Pure parts: the request stays light, civil twilight, the display strings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { twilight, mergeMarine } from '../app/js/data.js';
import { degC, rainTxt, dayWx } from '../app/js/ui/kit.js';

const src = readFileSync(new URL('../app/js/data.js', import.meta.url), 'utf8');
const list = name => eval(src.match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]);`))[1]);

test('requests stay at 10 variables or fewer, so a refresh weighs what it did before', () => {
  const M = list('MARINE_VARS'), W = list('WEATHER_VARS');
  assert.ok(M.includes('sea_surface_temperature') && W.includes('precipitation_probability') && W.includes('uv_index'));
  assert.ok(M.length <= 10, `marine ${M.length}`);
  assert.ok(W.length + 2 <= 10, `weather ${W.length} hourly + sunrise, sunset`);
});

test('water temperature and sea level come from best-match only, never filled from GFS-Wave', () => {
  const t = ['2026-12-15T00:00', '2026-12-15T01:00'];
  const best = { hourly: { time: t, sea_surface_temperature: [28.4, null], sea_level_height_msl: [.2, null], swell_wave_height: [1, null] } };
  const gfs = { hourly: { time: t, sea_surface_temperature: [27, 27], swell_wave_height: [1, 1.1] } };
  const { m } = mergeMarine(best, gfs);
  assert.deepEqual(m.hourly.sea_surface_temperature, [28.4, null]);
  assert.deepEqual(m.hourly.swell_wave_height, [1, 1.1]);
});

test('first and last light: civil twilight; sunrise and sunset agree with Open-Meteo within 2 min', () => {
  const hm = h => Math.round(h * 60);
  // Kuta Lombok, 15 Dec 2026, UTC+8: Open-Meteo sunrise 05:50, sunset 18:29
  const sr = twilight(-8.9, 116.3, '2026-12-15', 28800, 90.833);
  assert.ok(Math.abs(hm(sr.dawn) - (5 * 60 + 50)) <= 2 && Math.abs(hm(sr.dusk) - (18 * 60 + 29)) <= 2);
  const c = twilight(-8.9, 116.3, '2026-12-15', 28800);
  assert.ok(c.dawn < sr.dawn && sr.dawn - c.dawn < .5 && c.dusk > sr.dusk && c.dusk - sr.dusk < .5, 'first light 20-30 min before sunrise');
  // Ericeira, 15 Dec, UTC+0: about 07:49 and 17:16
  const e = twilight(38.97, -9.42, '2026-12-15', 0, 90.833);
  assert.ok(Math.abs(hm(e.dawn) - (7 * 60 + 49)) <= 3 && Math.abs(hm(e.dusk) - (17 * 60 + 16)) <= 3);
  assert.deepEqual(twilight(78.2, 15.6, '2026-12-15', 3600), { dawn: null, dusk: null }, 'polar night: no light times');
});

test('display strings: Celsius, a rain chance with mm only when there is some, missing values left out', () => {
  assert.equal(degC(27.6), '28°'); assert.equal(degC(null), null);
  assert.equal(rainTxt(40, 2.3), '40% · 2 mm'); assert.equal(rainTxt(10, 0), '10%'); assert.equal(rainTxt(60, .4), '60% · 0.4 mm'); assert.equal(rainTxt(null, null), null);
  const hours = [6, 9, 12, 20].map(hr => ({ hr, light: hr < 19, sst: 28.2, rainP: hr === 12 ? 55 : 5, rain: hr === 12 ? 1.6 : 0 }));
  assert.deepEqual(dayWx(hours, 9), ['Water 28°', 'Rain 55% · 2 mm']);
  assert.deepEqual(dayWx(hours.map(h => ({ ...h, sst: null, rainP: null, rain: null })), 9), [], 'no data: nothing shown');
});
