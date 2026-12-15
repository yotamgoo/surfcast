// S: the satellite card shows only for a spot with a picture in the manifest; built-in spots use the database ids folded into them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { satIds, satFor, satDate, satCaption, satCredit, travelDeg, travelVec, framePos, coverView, pxKind, waterMask, placeArrows, discSvg, discHtml, ringVec, SWELL_M, WIND_M, markerHalfWidth, RING } from '../app/js/sat.js';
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

// wind and swell on the picture: north up, true bearings; a marker sits on the ring at the bearing it comes FROM, pointing inward
test('markers: at the source bearing on a north-up ring, pointing in', () => {
  assert.deepEqual(ringVec(180), [0, 1], 'swell from the south sits at the bottom');
  assert.deepEqual(ringVec(90), [1, 0], 'wind from the east sits on the right');
  assert.deepEqual(ringVec(0), [0, -1]); assert.deepEqual(ringVec(270), [-1, 0]);
  assert.equal(travelDeg(210), 30); assert.equal(travelDeg(-90), 90);   // (the travel helpers stay for other uses)
  assert.deepEqual(travelVec(180), [0, -1]);
  const svg = discSvg(180, 90);
  assert.ok(svg.includes('rotate(180.0)') && svg.includes('rotate(90.0)'), 'the markers are drawn at the from bearing');
  assert.ok(SWELL_M.tip < SWELL_M.base && SWELL_M.base === RING && WIND_M.base === RING && SWELL_M.base - SWELL_M.tip > 2 * SWELL_M.hw && WIND_M.base - WIND_M.tip > 2 * WIND_M.hw && WIND_M.tip < WIND_M.base, 'tips point inward, on the ring side');
});

test('frame geometry: pin place, the cover crop keeps the aspect', () => {
  const c = [-8.8, 115.1];
  assert.deepEqual(framePos(c, -8.8, 115.1), [.5, .5]);
  const e = framePos(c, -8.8, 115.1 + 1.5 / (111.32 * Math.cos(-8.8 * Math.PI / 180)));
  assert.ok(Math.abs(e[0] - 1) < 1e-9 && Math.abs(e[1] - .5) < 1e-9, '1.5 km east is the right edge');
  assert.ok(Math.abs(framePos(c, -8.8 + 1 / 110.57, 115.1)[1]) < 1e-9, '1 km north is the top edge');
  assert.equal(framePos(null, 1, 2), null);
  const v = coverView(358, 150);
  assert.deepEqual([v.x0, v.x1], [0, 1]); assert.ok(Math.abs((v.y1 - v.y0) - 1.5 / (358 / 150)) < 1e-9, 'the card shows the middle band, same scale both ways');
  assert.deepEqual(coverView(300, 200), { x0: 0, x1: 1, y0: 0, y1: 1 }, 'the sheet (3:2) shows all of it');
  // every shipped picture carries its frame centre, and the pin of its record lies inside the frame
  const byId = Object.fromEntries(db.map(r => [r.id, r]));
  for (const [id, m] of Object.entries(man)) {
    assert.ok(Array.isArray(m.c) && m.c.length === 2 && m.c.every(Number.isFinite), id + ' centre');
    const p = framePos(m.c, byId[id].lat, byId[id].lon); assert.ok(p.every(x => x >= 0 && x <= 1), id + ' pin in frame ' + p);
  }
});

test('water and land from the picture\'s pixels', () => {
  assert.equal(pxKind(46, 84, 122), 0, 'deep water'); assert.equal(pxKind(58, 151, 126), 0, 'turquoise shallows');
  assert.equal(pxKind(128, 150, 135), 0, 'pale grey-green water (Yeh Sumbul)'); assert.equal(pxKind(71, 165, 187), 0);
  assert.equal(pxKind(110, 137, 90), 1, 'fields'); assert.equal(pxKind(167, 156, 122), 1, 'roofs and soil'); assert.equal(pxKind(90, 150, 70), 1, 'forest');
  assert.equal(pxKind(230, 235, 240), 2, 'foam or cloud');
  const m = waterMask(new Uint8ClampedArray([46, 84, 122, 255, 110, 137, 90, 255]), 2, 1); assert.deepEqual([...m.m], [0, 1]);
});

test('arrow placement: in the water, off the break, apart, inside the picture', () => {
  const w = 40, h = 20, mm = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = w / 2; x < w; x++) mm[y * w + x] = 1;   // sea left, land right
  const mask = { w, h, m: mm }, chips = [{ w: 110, h: 38 }, { w: 74, h: 38 }], W = 330, H = 150, pinR = 30, pin = [.5, .5];
  const ok = (pos, side) => {
    assert.ok(pos && pos.length === 2);
    pos.forEach((p, i) => {
      const c = chips[i]; assert.ok(p.x >= 8 && p.y >= 8 && p.x + c.w <= W - 8 && p.y + c.h <= H - 8, 'off the edge');
      if (side === 'left') assert.ok(p.x + c.w <= W / 2 + 4, 'over the water ' + JSON.stringify(p)); else assert.ok(p.x >= W / 2 - 4, 'seaward ' + JSON.stringify(p));
      const cx = Math.max(p.x, Math.min(W / 2, p.x + c.w)), cy = Math.max(p.y, Math.min(H / 2, p.y + c.h)); assert.ok(Math.hypot(cx - W / 2, cy - H / 2) >= pinR, 'off the break');
    });
    const [a, b] = pos.map((p, i) => ({ ...p, ...chips[i] }));
    assert.ok(a.x + a.w + 8 <= b.x || b.x + b.w + 8 <= a.x || a.y + a.h + 8 <= b.y || b.y + b.h + 8 <= a.y, 'apart');
  };
  ok(placeArrows({ W, H, mask, pin, facing: 270, chips, pinR }), 'left');
  ok(placeArrows({ W, H, mask, pin, facing: 90, chips, pinR }), 'left');   // the picture outranks a wrong facing
  ok(placeArrows({ W, H, pin, facing: 90, chips, pinR }), 'right');   // no pixels: the facing decides
  assert.equal(placeArrows({ W: 120, H: 60, mask, pin, chips, pinR }), null, 'no room: the dials stay');
  assert.equal(placeArrows({ W, H, chips: [] }), null);
  assert.equal(placeArrows({ W, H, mask, pin, chips: [chips[0]], pinR }).length, 1, 'one arrow when the other is missing');
});

test('the disc: no text in the svg, blocked swell grey, figures as given, missing parts left out', () => {
  assert.ok(!/<text/.test(discSvg(180, 90)), 'the figures are HTML, not svg');
  assert.ok(discSvg(180, 90, true).includes('#9aa5ba') && !discSvg(180, 90, false).includes('#9aa5ba'));
  assert.ok(!discSvg(null, 90).includes('#6db6ff') && !discSvg(180, null).includes('#fff" stroke="rgba'));
  const h = discHtml({ swellFrom: 200, windFrom: 90, swell: '1.4 m', wind: '5 kn' });
  assert.ok(h.includes('1.4 m') && h.includes('5 kn') && h.includes('satd'));
});

test('close bearings: wind on top, narrower and shorter than the swell marker, so neither is hidden (0, 10, 20 degrees)', () => {
  // wind drawn after (on top); the swell's tip lies deeper in than the wind's (never covered); at every radius the wind is narrower than the swell
  assert.ok(SWELL_M.tip < WIND_M.tip && SWELL_M.hw > WIND_M.hw);
  for (let r = WIND_M.tip; r <= WIND_M.base; r += .25) assert.ok(markerHalfWidth(SWELL_M, r) > markerHalfWidth(WIND_M, r) + .3, 'blue shows beside the wind at r ' + r);
  const svg = discSvg(200, 200);
  assert.ok(svg.indexOf('#6db6ff') < svg.lastIndexOf('#fff"'), 'wind after swell');
  for (const sep of [0, 10, 20]) {   // sample the swell triangle: the share not under the wind triangle (angle sep, drawn on top)
    let free = 0, n = 0;
    for (let r = SWELL_M.tip + .2; r < SWELL_M.base; r += .5) for (let d = -SWELL_M.hw; d <= SWELL_M.hw; d += .5) {
      if (Math.abs(d) > markerHalfWidth(SWELL_M, r)) continue; n++;
      // swell point (r, d) in a frame with the swell on the y axis; the wind's axis is turned by sep about the centre
      const a = sep * Math.PI / 180;
      const wr = r * Math.cos(a) - d * Math.sin(a), wd = r * Math.sin(a) + d * Math.cos(a);   // the point in the wind's frame: radius along its axis, offset across
      if (!(Math.abs(wd) <= markerHalfWidth(WIND_M, wr))) free++;
    }
    assert.ok(free / n > .5, `sep ${sep}: the swell marker stays mostly visible (${(free / n).toFixed(2)})`);
  }
});

test('placement keeps clear of a box it is told to avoid', () => {
  const W = 330, H = 150, avoid = [{ x: 155, y: 4, w: 20, h: 20 }, { x: 155, y: 126, w: 20, h: 20 }, { x: 4, y: 65, w: 20, h: 20 }, { x: 306, y: 65, w: 20, h: 20 }];
  const p = placeArrows({ W, H, chips: [{ w: 88, h: 88 }], avoid, pin: [.5, .5], pinR: 25 });
  assert.ok(p && p.length === 1);
  for (const a of avoid) assert.ok(p[0].x + 88 + 8 <= a.x || a.x + a.w + 8 <= p[0].x || p[0].y + 88 + 8 <= a.y || a.y + a.h + 8 <= p[0].y, 'clear of ' + JSON.stringify(a));
});

test('the Copernicus credit lives in the sheet and the footer, not under the card picture', () => {
  const src = fs.readFileSync(new URL('../app/js/ui/spot.js', import.meta.url), 'utf8');
  const card = src.slice(src.indexOf('function satCard'), src.indexOf('// the water mask'));
  const sheet = src.slice(src.indexOf('function satSheet'), src.indexOf('function bindSat'));
  assert.ok(!/<p|satCredit|satCaption/.test(card), 'no text under the card picture');
  assert.ok(sheet.includes('satCredit(s)') && sheet.includes('satCaption(s)'), 'the sheet carries the credit, the date and the width');
  assert.match(src, /Satellite pictures contain modified Copernicus Sentinel data/);
});
