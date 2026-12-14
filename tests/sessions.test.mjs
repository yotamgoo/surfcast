import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findSessions, explain, daySentence, swellPulses, crowdHint } from '../app/js/sessions.js';
import { model, pack } from '../app/js/data.js';
import { SEED } from '../app/js/spots.js';

// ---- synthetic fixtures: build the model output shape directly ----
const spotOf = (o = {}) => ({ id: 'a', name: 'Alpha', region: 'R', tide: 'mid', size: { min: 0.5, ideal: [1, 2], max: 3 }, ...o });
function hour(day, hr, o = {}) {
  const score = o.score ?? 5;
  return {
    t: `${day}T${String(hr).padStart(2, '0')}:00`, day, hr, light: hr >= 6 && hr <= 18, rising: false,
    swH: 1.5, swT: 12, swD: 220, wind: 5, windD: 90, gust: 7,
    r: { score, hb: 1.5, parts: [{ H: 1.5, T: 12, D: 220, hb: 1.5 }], size: 1, wind: { f: 1, kind: 'offshore', glassy: false }, tide: 1, tideN: 0.5 },
    ...o.h, ...(o.r ? { r: { score, hb: 1.5, parts: [{ H: 1.5, T: 12, D: 220, hb: 1.5 }], size: 1, wind: { f: 1, kind: 'offshore', glassy: false }, tide: 1, tideN: 0.5, ...o.r, wind: { f: 1, kind: 'offshore', glassy: false, ...(o.r.wind || {}) } } } : {}),
  };
}
// scoreFn(day, hr) -> score; 24 h x nDays
function mk(spot, scoreFn, nDays = 3, day0 = 20) {
  const days = [];
  for (let d = 0; d < nDays; d++) {
    const date = `2026-03-${day0 + d}`;
    days.push({ date, hours: Array.from({ length: 24 }, (_, hr) => hour(date, hr, { score: scoreFn(d, hr) })) });
  }
  return { spot, m: { days, hours: days.flatMap(d => d.hours) } };
}

test('sessions: no overlap, <=1 per spot per day, ranked, night excluded', () => {
  // peaks at 10-12 every day; the darkness 0-5 and 19-23 scores are "great" but must be ignored
  const f = (d, hr) => (hr < 6 || hr > 18 ? 9.9 : hr >= 10 && hr <= 12 ? 8 - d : 3);
  const entries = [mk(spotOf(), f), mk(spotOf({ id: 'b', name: 'Beta' }), (d, hr) => (hr >= 7 && hr <= 8 ? 5.5 : 2))];
  const ss = findSessions(entries, { days: 3 });
  assert.equal(ss.length, 6);
  const keys = ss.map(s => s.spotId + s.day); assert.equal(new Set(keys).size, keys.length);
  for (let i = 1; i < ss.length; i++) assert.ok(ss[i - 1].score >= ss[i].score);
  for (const s of ss) {
    assert.ok(s.from >= 6 && s.to <= 19, 'daylight only');
    assert.ok(s.hours.length >= 2 && s.hours.length <= 3);
    assert.ok(s.hours.every(h => h.light));
    // non-overlap per spot
  }
  assert.deepEqual([ss[0].spotId, ss[0].from, ss[0].to, ss[0].score], ['a', 10, 13, 8]);
  assert.deepEqual([ss.at(-1).spotId, ss.at(-1).from, ss.at(-1).to], ['b', 7, 9]);
});

test('sessions: startIso skips earlier hours, minScore filters', () => {
  const e = [mk(spotOf(), (d, hr) => (hr === 7 || hr === 8 ? 9 : hr === 14 || hr === 15 ? 5 : 1), 1)];
  assert.equal(findSessions(e, { startIso: '2026-03-20T09:00' })[0].from, 14);
  assert.equal(findSessions(e, { minScore: 6 })[0].from, 7);
  assert.equal(findSessions(e, { minScore: 9.5 }).length, 0);
});

test('explain picks the weakest factor as risk and strongest as win', () => {
  const base = { spotId: 'a', name: 'A', region: 'R', day: '2026-03-20', from: 7, to: 9, score: 6, after: [], hours: [hour('2026-03-20', 7), hour('2026-03-20', 8)] };
  const why = { size: 1, wind: 1, tide: 1, hb: 1.6, swT: 14, swD: 220, windKn: 6, windKind: 'offshore', tideWord: 'mid-high', glassy: false, gust: 8, tidePref: 'mid-high', ideal: [1, 2], max: 3, min: 0.5 };
  let e = explain({ ...base, why });
  assert.match(e.win, /offshore 6 kn all session/); assert.equal(e.risk, 'nothing obvious');
  e = explain({ ...base, why: { ...why, wind: 0.95, size: 1, tide: 0.4, tideWord: 'low', hb: 1.6 } });
  assert.match(e.risk, /tide low, it wants mid-high/);
  e = explain({ ...base, why: { ...why, size: 0.3, hb: 0.5, wind: 0.9 } });
  assert.match(e.risk, /small, 0\.5 m/);
  e = explain({ ...base, why: { ...why, wind: 0.3, windKind: 'onshore', windKn: 15, size: 0.8 } });
  assert.match(e.risk, /onshore 15 kn/);
  assert.match(explain({ ...base, why: { ...why, wind: 0.5, size: 1, tide: 0.9 } }).win, /1\.6 m at 14 s, the spot's sweet spot/);
  // tide strongest: wind and size mediocre
  assert.match(explain({ ...base, why: { ...why, wind: 0.8, size: 0.8, tide: 1 } }).win, /tide mid-high as it likes/);
  // warnings
  assert.match(explain({ ...base, why: { ...why, hb: 3.4 } }).risk, /above its 3\.0 m limit/);
  assert.match(explain({ ...base, why: { ...why, hb: 1.2, gust: 22, windKn: 8 }, hours: [hour('2026-03-20', 7, { h: { wind: 8, gust: 22 } })] }).risk, /gusts to 22 kn/);
  const on = hour('2026-03-20', 11, { r: { wind: { kind: 'onshore', f: 0.4 } }, h: { wind: 14 } });
  assert.match(explain({ ...base, why, after: [on] }).risk, /onshore 14 kn from 11:00/);
  const out = hour('2026-03-20', 10, { r: { tide: 0.5 }, h: { rising: false } });
  assert.match(explain({ ...base, why, after: [hour('2026-03-20', 9), out] }).risk, /tide drops below its range by 10:00/);
});

test('daySentence: good day wording and poor day wording', () => {
  const good = [mk(spotOf({ name: 'Gerupuk Inside' }), (d, hr) => (hr === 7 || hr === 8 ? 6.8 : 1), 2)];
  const g = daySentence(good, 1);
  assert.match(g.text, /^Tomorrow: Gerupuk Inside, 07-09, 6\.8\. Wins on .+; risk: .+\.$/);
  const poor = [mk(spotOf({ name: 'Medewi' }), (d, hr) => (hr === 7 || hr === 8 ? 3.1 : 1), 2)];
  const p = daySentence(poor, 0);
  assert.match(p.text, /^Today is a poor day\. Least bad: Medewi, 07-09, 3\.1/);
  assert.equal(p.session.name, 'Medewi');
  assert.equal(daySentence(poor, 5).session, null);
});

test('swellPulses: two bumps give two ordered pulses; lights ranked', () => {
  // swH profile over 72 h: low 0.6 m, bump 1 peak ~2.0 at h18, bump 2 peak ~2.6 at h50
  const bump = (h, c, a, w) => a * Math.exp(-((h - c) ** 2) / (2 * w * w));
  const swH = h => 0.6 + bump(h, 18, 1.4, 5) + bump(h, 50, 2.0, 6);
  const mkE = (spot, k) => {
    const e = mk(spot, (d, hr) => (hr >= 9 && hr <= 14 ? 4 + k * (d + 1) : 1), 3);
    e.m.hours.forEach((h, i) => { h.swH = swH(i); h.swT = 12; h.swD = 215; });
    return e;
  };
  const entries = [mkE(spotOf({ id: 'a', name: 'Alpha' }), 1), mkE(spotOf({ id: 'b', name: 'Beta' }), 2), mkE(spotOf({ id: 'c', name: 'Far', region: 'Other' }), 0)];
  const out = swellPulses(entries);
  const R = out.find(r => r.region === 'R');
  assert.equal(R.pulses.length, 2);
  const [p1, p2] = R.pulses;
  for (const p of R.pulses) assert.ok(p.arrival < p.peak && p.peak < p.fade, 'arrival < peak < fade');
  assert.ok(p1.fade <= p2.arrival || p1.fade < p2.peak);
  assert.ok(p1.peak < p2.peak);
  assert.equal(p1.peak, '2026-03-20T18:00'); assert.equal(p2.peak, '2026-03-22T02:00');
  assert.ok(p2.peakH > p1.peakH); assert.equal(p1.peakT, 12); assert.equal(p1.peakDir, 215);
  assert.deepEqual(p1.lights.map(l => l.spotId), ['b', 'a']);
  assert.ok(p1.lights[0].score >= p1.lights[1].score);
  assert.ok(p1.lights.every(l => l.at >= p1.arrival && l.at <= p1.fade));
  assert.equal(R.trend, 'building');
  assert.equal(out.find(r => r.region === 'Other').pulses.length, 2);   // first entry of each region is the reference
  // a flat series has no pulse
  const flat = mk(spotOf(), () => 3); flat.m.hours.forEach(h => { h.swH = 1; h.swT = 10; h.swD = 200; });
  assert.equal(swellPulses([flat])[0].pulses.length, 0);
});

test('crowdHint is a guess by weekday/time', () => {
  assert.equal(crowdHint('2026-03-21', 8), 'likely busier'); // Saturday
  assert.equal(crowdHint('2026-03-23', 6), 'quieter');       // Monday dawn
  assert.equal(crowdHint('2026-03-23', 16), 'quieter');
  assert.equal(crowdHint('2026-03-23', 11), 'normal');
});

test('real fixture (Open-Meteo, Bali/Lombok): invariants hold', () => {
  const M = JSON.parse(readFileSync(new URL('./fixtures/marine.json', import.meta.url)));
  const W = JSON.parse(readFileSync(new URL('./fixtures/weather.json', import.meta.url)));
  const ids = ['desert-point', 'gerupuk-inside', 'uluwatu', 'bingin', 'canggu-echo'];
  const entries = ids.map((id, i) => { const spot = SEED.find(s => s.id === id); return { spot, m: model(spot, pack(M[i], W[i])) }; });
  const ss = findSessions(entries);
  assert.ok(ss.length > 5);
  for (const s of ss) { assert.ok(s.hours.every(h => h.light && h.r)); const e = explain(s); assert.ok(e.win && e.risk); }
  const perDay = new Set(ss.map(s => s.spotId + s.day)); assert.equal(perDay.size, ss.length);
  const t = daySentence(entries, 1); assert.ok(t.text.startsWith('Tomorrow'));
  const pl = swellPulses(entries); assert.deepEqual(pl.map(r => r.region).sort(), ['Bali', 'Lombok']);
  for (const r of pl) for (const p of r.pulses) assert.ok(p.arrival <= p.peak && p.peak <= p.fade);
  if (process.env.SHOW) { console.log(t.text, '\n', daySentence(entries, 0).text, '\n', JSON.stringify(pl.map(r => ({ ...r, pulses: r.pulses.map(p => ({ ...p, lights: p.lights.slice(0, 2) })) })), null, 1)); }
});
