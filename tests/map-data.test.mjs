import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'data', 'map');
const meta = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8'));
const C = meta.channels.length;

test('meta: version, run, hours ascending, channels', () => {
  assert.equal(meta.v, 1);
  assert.match(meta.run, /^\d{4}-\d\d-\d\dT\d\d:00Z$/);
  assert.match(meta.made, /^\d{4}-\d\d-\d\dT\d\d:\d\dZ$/);
  assert.ok(meta.made >= meta.run);
  assert.deepEqual(meta.channels, ['u', 'v', 'swh', 'swp', 'swd', 'hs']);
  assert.ok(meta.hours.length > 1 && meta.hours[0] === 0);
  for (let i = 1; i < meta.hours.length; i++) assert.ok(meta.hours[i] > meta.hours[i - 1]);
  for (const c of meta.channels) assert.ok(meta.scale[c] && meta.scale[c].k > 0);
});

const LIM = { u: [-60, 60], v: [-60, 60], swh: [0, 20], hs: [0, 20], swp: [0, 40], swd: [0, 360] };

for (const [name, b] of Object.entries(meta.boxes)) {
  test(`bin ${name}: size matches formula, channels have data, values in range`, () => {
    const buf = readFileSync(join(dir, b.file));
    assert.equal(buf.length, meta.hours.length * C * b.ny * b.nx);
    const per = b.ny * b.nx;
    meta.channels.forEach((c, ci) => {
      const s = meta.scale[c];
      let valid = 0, min = Infinity, max = -Infinity;
      for (let f = 0; f < meta.hours.length; f++) {
        let validF = 0;
        const base = (f * C + ci) * per;
        for (let k = 0; k < per; k++) {
          const raw = s.type === 'int8' ? buf.readInt8(base + k) : buf[base + k];
          if (raw === s.miss) continue;
          validF++;
          const v = raw * s.k + s.o;
          if (v < min) min = v; if (v > max) max = v;
        }
        assert.ok(validF > 0, `${name} ${c} frame ${f} is all missing`);
        valid += validF;
      }
      assert.ok(valid > 0);
      assert.ok(min >= LIM[c][0] && max <= LIM[c][1], `${name} ${c} range ${min}..${max}`);
      if (c === 'u' || c === 'v') assert.equal(valid, per * meta.hours.length, 'wind has no missing cells');
    });
  });

  test(`coast ${name}: rings closed, inside box plus margin`, () => {
    const j = JSON.parse(readFileSync(join(dir, b.coast), 'utf8'));
    assert.ok(j.unit > 0 && j.rings.length > 0);
    const west = b.west, east = b.west + (b.nx - 1) * b.step;
    const north = b.north, south = b.north - (b.ny - 1) * b.step;
    const m = 0.5 + 0.01;
    for (const r of j.rings) {
      assert.ok(r.length % 2 === 0 && r.length >= 8);
      let x = r[0], y = r[1];
      const x0 = x, y0 = y;
      for (let i = 0; i < r.length; i += 2) {
        if (i) { x += r[i]; y += r[i + 1]; }
        const lon = x * j.unit, lat = y * j.unit;
        assert.ok(lon >= west - m && lon <= east + m && lat >= south - m && lat <= north + m, `point ${lon},${lat} outside`);
      }
      assert.equal(x, x0); assert.equal(y, y0);
    }
  });
}

test('boxes: spec geometry', () => {
  assert.deepEqual(Object.keys(meta.boxes).sort(), ['indo', 'med']);
  assert.equal(meta.boxes.indo.nx * meta.boxes.indo.ny, 49 * 41);
  assert.equal(meta.boxes.med.nx * meta.boxes.med.ny, 29 * 29);
});
