// No em or en dashes in UI copy (owner, 2026-12-14; V16: ranges use a plain hyphen); every UI range separator comes from RANGE_SEP.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RANGE_SEP, fmtRange, bandText } from '../app/js/rating.js';

const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'data' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));

test('no em dash anywhere in app/ or README.md', () => {
  const files = [...walk('app').filter(f => /\.(js|css|html|webmanifest)$/.test(f)), 'README.md'];
  for (const f of files) { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/—|&mdash;|&#8212;/.test(s), `em dash in ${f}`); }
});
test('no en dash anywhere in app/', () => {
  for (const f of walk('app').filter(f => /\.(js|css|html|webmanifest)$/.test(f))) { const s = fs.readFileSync(f, 'utf8'); assert.ok(!/–|&ndash;|&#8211;/.test(s), `en dash in ${f}`); }
});
test('RANGE_SEP is the separator of height and band ranges', () => {
  assert.equal(RANGE_SEP, '-');
  assert.ok(fmtRange(1.2).includes(RANGE_SEP));
  assert.ok(bandText(2).includes(RANGE_SEP));
});
