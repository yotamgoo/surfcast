// The med profile (Israel): every factor at its edges, the spot rows, sheltered spots, the bases. Rules: docs/HANDOFF.md "Israel".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medPeriodFactor, medBreakHeight, medWindFactor, chopFactor, medSize, medClass, medDominant, rate, sizeFactor, exposure } from '../app/js/score.js';
import { dbSpot, buildDb, ratable, isMed } from '../app/js/spotdb.js';
import { rate as word } from '../app/js/rating.js';
import { BASES, driveMin, reachable, areaOf } from '../app/js/travel.js';
import { explain } from '../app/js/sessions.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
const RECS = JSON.parse(readFileSync(new URL('../app/data/spot-db.json', import.meta.url))).spots.filter(r => r.id.startsWith('il_'));
const rec = id => RECS.find(r => r.id === id);
const spotOf = id => dbSpot(rec(id));

test('period factor: 0.45 up to 3.5 s (0.3 before the one hindcast round), linear to 1 at 8 s, missing 0.45', () => {
  assert.equal(medPeriodFactor(2), 0.45); assert.equal(medPeriodFactor(3.5), 0.45);
  near(medPeriodFactor(5.75), 0.725); assert.equal(medPeriodFactor(8), 1); assert.equal(medPeriodFactor(14), 1);
  assert.equal(medPeriodFactor(null), 0.45); assert.equal(medPeriodFactor(undefined), 0.45); assert.equal(medPeriodFactor(0), 0.45);
  assert.ok(medPeriodFactor(6) < medPeriodFactor(7));
});

test('dominant component: swell when its height is at least the wind-wave height, else the wind sea (wind direction)', () => {
  assert.deepEqual(medDominant({ swH: 0.8, swT: 6, swD: 280, wwH: 0.8, wwT: 3, windD: 250 }), { kind: 'swell', H: 0.8, T: 6, D: 280 });
  const w = medDominant({ swH: 0.5, swT: 8, swD: 280, wwH: 0.9, wwT: 3, windD: 250 });
  assert.equal(w.kind, 'wind sea'); assert.equal(w.T, 3); assert.equal(w.D, 250);
  assert.equal(medDominant({ swH: 0.4, swT: 5, swD: 270 }).kind, 'swell');   // no wind-wave data: swell
});

test('break height: total sea x exposure x period factor of the dominant component', () => {
  const s = { swell: [220, 340] };
  const h = { waveH: 1.2, swH: 1, swT: 8, swD: 280, wwH: 0.4, wwT: 3, windD: 270 };
  near(medBreakHeight(s, h).hb, 1.2);                                   // inside the window, T 8 s
  near(medBreakHeight(s, { ...h, swT: 5.75 }).hb, 1.2 * 0.725);
  assert.equal(medBreakHeight(s, { ...h, swD: 100 }).hb, 0);            // swell from behind the coast
  assert.ok(medBreakHeight(s, { ...h, swD: 350 }).hb < 1.2 && medBreakHeight(s, { ...h, swD: 350 }).hb > 0);   // 10 deg outside: cosine falloff
  near(medBreakHeight(s, { ...h, swH: 0.3, wwH: 0.9, wwT: 6, windD: 280 }).hb, 1.2 * medPeriodFactor(6));   // wind sea dominant: its own period
  assert.equal(medBreakHeight(s, { ...h, swD: null }).hb, 0);
  assert.equal(medBreakHeight(s, h).parts[0].name, 'swell');
});

test('chop: only below 4 s of wind-wave period, 1 - 0.5 x share, clamped 0.5-1', () => {
  assert.equal(chopFactor(4.0, 0.5, 1), 1);
  near(chopFactor(3.9, 0.5, 1), 0.75);
  assert.equal(chopFactor(3.9, 0, 1), 1);
  assert.equal(chopFactor(3.9, 2, 1), 0.5);           // share above 1: clamp at 0.5
  assert.equal(chopFactor(null, 0.5, 1), 1); assert.equal(chopFactor(2, 0.5, 0), 1);
  near(chopFactor(2, 1, 1), 0.5);
});

test('wind: speed = max(wind, 0.8 gust); glassy under 4 kn; offshore full marks; onshore full at 16 kn; too strong offshore', () => {
  const s = { facing: 270 };            // offshore wind from 90
  assert.equal(medWindFactor(s, 3, 4, 270).f, 1);                        // glassy (4 kn effective: 0.8 x 4 = 3.2)
  assert.equal(medWindFactor(s, 3, 4, 270).glassy, true);
  assert.equal(medWindFactor(s, 10, 14, 90).f, 1);                       // offshore
  assert.equal(medWindFactor(s, 10, 14, 90).kind, 'offshore');
  near(medWindFactor(s, 16, 0, 270).f, 0.1);                              // straight onshore at 16 kn: 1 - 1 x 1 x 1 = 0, floor 0.1
  near(medWindFactor(s, 10, 0, 270).f, 1 - 0.5);                          // onshoreness 1, strength (10-4)/12
  near(medWindFactor(s, 6, 20, 270).f, 0.1);                              // gust 20 -> 16 kn effective -> onshore full -> floor
  assert.equal(medWindFactor(s, 6, 20, 270).speed, 16);
  // rel 150 = full onshoreness; rel 90 = onshoreness 0.5
  near(medWindFactor(s, 10, 0, 0).f, 1 - 0.5 * 0.5);                      // wind from 0: rel 90 from offshore (90): cross, onshoreness .5
  assert.equal(medWindFactor(s, 10, 0, 0).kind, 'cross');
  near(medWindFactor(s, 25, 0, 90).f, 1 - 0.1);                           // offshore over 20 kn: (25-20) x 0.02
  near(medWindFactor(s, 40, 0, 90).f, 0.7);                               // capped at 0.3
  assert.equal(medWindFactor(s, null, null, null).f, 1);
});

test('size: research min/max with ideal at 30%-70%; type defaults; one-sided research row takes the other from the type', () => {
  assert.deepEqual(medSize({ min: 0.3, max: 2.5 }, 'beach'), { min: 0.3, ideal: [0.96, 1.84], max: 2.5 });
  assert.deepEqual(medSize(null, 'beach'), { min: 0.4, ideal: [0.7, 1.5], max: 2.5 });
  assert.deepEqual(medSize({ min: null, max: null, quality: 2 }, 'other'), { min: 0.4, ideal: [0.7, 1.5], max: 2.5 });
  assert.deepEqual(medSize(null, 'reef'), { min: 0.6, ideal: [1, 2], max: 3 });
  assert.deepEqual(medSize(undefined, 'rivermouth'), { min: 0.4, ideal: [0.7, 1.5], max: 2.5 });
  const one = medSize({ min: null, max: 1.0 }, 'beach');                  // min from the type
  assert.equal(one.min, 0.4); assert.equal(one.max, 1.0); near(one.ideal[0], 0.58); near(one.ideal[1], 0.82);
  const two = medSize({ min: 1.0, max: null }, 'reef');                   // max from the type
  assert.equal(two.min, 1.0); assert.equal(two.max, 3.0);
  assert.ok(medSize({ min: 1.5, max: null }, 'beach').max > 1.5);         // never an empty range
});

test('size factor below min x 0.5 reaches Skip', () => {
  const sz = medSize(null, 'beach');
  const score = hb => word(Math.round(100 * 0.75 * sizeFactor(hb, sz) * 1 * 1) / 10, sizeFactor(hb, sz));
  assert.equal(sizeFactor(0.19, sz), 0.05);
  assert.equal(score(0.19).word, 'Skip');
  assert.equal(score(0.1).id, 0);
});

test('class: quality 4+ 0.9, 3 0.8, 2 0.7, 1 0.6, missing 0.75', () => {
  assert.deepEqual([5, 4, 3, 2, 1].map(medClass), [0.9, 0.9, 0.8, 0.7, 0.6]);
  assert.equal(medClass(null), 0.75); assert.equal(medClass(undefined), 0.75); assert.equal(medClass(0), 0.75);
});

test('rate(): med path, tide = 1 and no tide factor, breakdown keeps the shape the UI reads', () => {
  const sp = spotOf('il_netanya_poleg');
  const h = { waveH: 1.0, swH: 0.9, swT: 8, swD: 285, wwH: 0.3, wwT: 5, wind: 3, windD: 90, gust: 5 };
  const a = rate(sp, h, 0.1, 'rising'), b = rate(sp, h, 0.9, 'falling');
  assert.equal(a.score, b.score);                                         // tide level and direction change nothing
  assert.equal(a.tide, 1); assert.equal(a.tideLevel, 1); assert.equal(a.tideDirF, 1); assert.equal(a.tideState, null);
  for (const k of ['score', 'hb', 'parts', 'size', 'wind', 'tide', 'tideLevel', 'tideDirF', 'tideN', 'calib', 'quality', 'chop']) assert.ok(k in a, k);
  assert.equal(a.chop, 1);
  near(a.hb, 1.0);                                                        // exposure 1, pf 1
  assert.equal(a.quality, 0.75);                                          // no research row: middle class
  assert.equal(a.score, Math.round(100 * 0.75 * a.size * a.wind.f * a.chop) / 10);
  // chop lowers it
  const c = rate(sp, { ...h, wwH: 0.6, wwT: 3, swH: 0.9 }, 0.5);
  assert.ok(c.chop < 1 && c.score < a.score);
  // a Backdoor-class research spot has its class and size
  const bd = spotOf('il_haifa_backdoor');
  assert.equal(bd.quality, 0.9); assert.deepEqual(bd.size, { min: 1, ideal: [1.45, 2.05], max: 2.5 });
});

test('explain: the why line names no tide for a med spot', () => {
  const sp = spotOf('il_netanya_poleg');
  const r = rate(sp, { waveH: 1.0, swH: 0.9, swT: 8, swD: 285, wwH: 0.3, wwT: 5, wind: 3, windD: 90, gust: 5 }, 0.2, 'rising');
  const hour = { r, hr: 8, wind: 3, gust: 5, light: true, rising: true };
  const why = { size: r.size, wind: r.wind.f, tide: r.tide, chop: r.chop, hb: r.hb, swT: 8, swD: 285, windKn: 3, windKind: r.wind.kind, tideWord: 'low',
    gust: 5, rising: true, glassy: r.wind.glassy, tidePref: sp.tide, tideDir: sp.tideDir ?? null, tideState: null, tideLevel: 1, ideal: sp.size.ideal, max: sp.size.max, min: sp.size.min };
  const e = explain({ why, hours: [hour], after: [] });
  assert.ok(!/tide/i.test(`${e.win} ${e.risk}`), `${e.win} | ${e.risk}`);
  const e2 = explain({ why: { ...why, chop: 0.55, wind: 0.95, size: 0.95 }, hours: [hour], after: [] });
  assert.match(e2.risk, /chop|choppy/);
});

test('Israeli rows: med profile, window facing +/- 60, tide all, ratable whatever the facing confidence, assumptions labelled', () => {
  const sp = spotOf('il_netanya_poleg'), r = rec('il_netanya_poleg');
  assert.equal(r.facing_confidence, 'low');
  assert.equal(sp.profile, 'med'); assert.equal(sp.tide, 'all'); assert.equal(sp.ratable, true); assert.equal(sp.sheltered, false);
  assert.deepEqual(sp.swell, [(r.facing - 60 + 360) % 360, (r.facing + 60) % 360]);
  for (const k of ['facing', 'swell', 'offshore', 'tide']) assert.equal(sp.conf[k], 'a', k);
  assert.equal(sp.approx, true);
  assert.equal(sp.region, 'Israel, Netanya');
  // Indonesian database rows are untouched
  const id = dbSpot({ id: 'id_x', name: 'X', lat: -8.7, lon: 115.1, island: 'Bali', type: 'reef', facing: 200, facing_confidence: 'high' });
  assert.equal(id.profile, undefined); assert.deepEqual(id.size, { min: 0.6, ideal: [1, 2], max: 3 }); assert.equal(id.swell[1] - id.swell[0], 90);
  assert.equal(isMed({ id: 'id_x' }), false);
});

test('harbour-adjacent rows (harbour, marina or port within 300 m) are rated with low confidence; no pin is inside a basin', () => {
  assert.equal(RECS.length, 46);
  assert.equal(RECS.filter(r => r.sheltered?.length).length, 0);
  for (const r of RECS) assert.equal(ratable(r), true, r.id);
  const hb = RECS.filter(r => r.harbour?.length).map(r => r.id).sort();
  assert.deepEqual(hb, ['il_ashdod_dromi', 'il_ashdod_hakshtot', 'il_ashdod_hshover', 'il_ashkelon_tayelet', 'il_herzliya_marina', 'il_telaviv_gordon', 'il_telaviv_hilton']);
  for (const id of hb) { const r = RECS.find(x => x.id === id), sp = dbSpot(r);
    assert.ok(r.harbour.every(x => /^(way|node|relation)\/\d+$/.test(x))); assert.equal(sp.ratable, true); assert.equal(sp.harbour, true); assert.equal(sp.facingConf, 'low'); }
  assert.equal(dbSpot(RECS.find(r => r.id === 'il_haifa_backdoor')).harbour, false);
  // a pin inside a basin (sheltered) still stays unrated
  const r0 = RECS.find(r => r.id === 'il_netanya_poleg');
  assert.equal(ratable({ ...r0, sheltered: ['way/1'] }), false); assert.equal(dbSpot({ ...r0, sheltered: ['way/1'] }).ratable, false);
  for (const r of RECS) assert.ok(r.med && 'min' in r.med && r.med_source, r.id);
});

test('bases: seven in all, the Indonesian ones as before, the Israeli ones on island "Israel"', () => {
  assert.equal(BASES.length, 7);
  assert.deepEqual(BASES.slice(0, 3).map(b => b.id), ['kuta-lombok', 'canggu', 'uluwatu']);
  assert.deepEqual(BASES.filter(b => b.island === 'Israel').map(b => b.name), ['Haifa (Bat Galim)', 'Sharon (Netanya to Herzliya)', 'Tel Aviv', 'South (Ashdod to Ashkelon)']);
});

test('driveMin: "Israel, Tel Aviv" is on the island "Israel"; Indonesian islands behave as before', () => {
  const ta = BASES.find(b => b.id === 'il-telaviv'), kuta = BASES[0], canggu = BASES[1];
  assert.equal(driveMin(ta, { region: 'Israel, Tel Aviv', lat: 32.1, lon: 34.77 }) != null, true);
  assert.equal(driveMin(ta, { region: 'Bali', lat: 32.1, lon: 34.77 }), null);
  assert.equal(driveMin(kuta, { region: 'Lombok', lat: -8.9, lon: 116.3 }) != null, true);
  assert.equal(driveMin(kuta, { region: 'Bali', lat: -8.9, lon: 116.3 }), null);
  assert.equal(driveMin(canggu, { region: 'Portugal, Ericeira', lat: -8.65, lon: 115.14 }), null);
  assert.equal(driveMin(kuta, { region: 'Israel, Tel Aviv', lat: -8.9, lon: 116.3 }), null);
  assert.equal(areaOf({ id: 'db-il_x', region: 'Israel, Tel Aviv' }), 'Tel Aviv'); assert.equal(areaOf({ id: 'uluwatu', region: 'Bali' }), 'Bukit');
});

test('Tel Aviv base: Hilton in reach, Haifa and Ashkelon spots out; Haifa base reaches Backdoor, not Tel Aviv', () => {
  const ta = BASES.find(b => b.id === 'il-telaviv'), haifa = BASES.find(b => b.id === 'il-haifa');
  const reach = b => buildDb(RECS, []).filter(r => reachable(b, { ...r, region: r.island })).map(r => r.id);
  const t = reach(ta);
  assert.ok(t.includes('il_telaviv_hilton') && t.includes('il_telaviv_maaravi') && t.includes('il_herzliya_apolonia'));
  assert.ok(!t.some(id => id.startsWith('il_haifa') || id.startsWith('il_ashkelon') || id.startsWith('il_nahariya')));
  const h = reach(haifa);
  assert.ok(h.includes('il_haifa_backdoor') && !h.includes('il_telaviv_hilton'));
});

test('exposure keeps its 60 degree rule for the +/- 60 window', () => {
  const sp = spotOf('il_netanya_poleg');
  assert.equal(exposure(sp.facing, sp.swell), 1); assert.equal(exposure((sp.facing + 60) % 360, sp.swell), 1); assert.ok(exposure((sp.facing + 90) % 360, sp.swell) < 1);
});
