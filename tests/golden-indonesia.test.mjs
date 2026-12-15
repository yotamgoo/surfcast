// Golden test: every one of the 17 seed spots, every hour of the saved forecast fixture (tests/fixtures/marine.json +
// weather.json, spot i takes fixture entry i % 5, like the store tests), pinned to the score, rating word and size factor
// it had BEFORE the Israel (med) profile was added. Expected values: tests/fixtures/golden-indonesia.json, generated once
// from the v55 code (7af6ff6) by running this file with GOLDEN_WRITE=1 (`GOLDEN_WRITE=1 node tests/golden-indonesia.test.mjs`).
// The Indonesian path must stay byte-identical: any change there fails this test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { SEED } from '../app/js/spots.js';
import { pack, mergeMarine, model } from '../app/js/data.js';
import { rate } from '../app/js/rating.js';

const fx = f => JSON.parse(readFileSync(new URL(`./fixtures/${f}.json`, import.meta.url)));
const M = fx('marine'), W = fx('weather');
const GOLD = new URL('./fixtures/golden-indonesia.json', import.meta.url);

function compute() {
  const out = {};
  SEED.forEach((s, i) => {
    const d = pack(mergeMarine(structuredClone(M[i % M.length]), null).m, structuredClone(W[i % W.length]));
    const m = model(s, d);
    out[s.id] = m.hours.map(h => (h.r ? `${h.r.score}|${rate(h.r.score, h.r.size).word}|${h.r.size.toFixed(6)}|${h.r.tide.toFixed(6)}` : 'x'));
  });
  return out;
}

if (process.env.GOLDEN_WRITE) { writeFileSync(GOLD, JSON.stringify(compute())); console.log('golden written'); }
else {
  test('Indonesian seeds: every hour score, word, size and tide factor unchanged', () => {
    const exp = JSON.parse(readFileSync(GOLD)), got = compute();
    assert.equal(Object.keys(got).length, 17);
    for (const id of Object.keys(exp)) assert.deepEqual(got[id], exp[id], id);
    assert.ok(Object.values(got).flat().filter(x => x !== 'x').length > 17 * 100);
  });
}
