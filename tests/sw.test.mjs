// The service worker precache list must match the app's file set: every listed file exists, every JS/CSS file is listed,
// and the optional spot database is not listed (absent on the public site; one 404 fails the whole install).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const APP = new URL('../app/', import.meta.url).pathname;
const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
const SHELL = eval(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1]);
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

test('every precached file exists', () => {
  for (const f of SHELL) if (f !== './') assert.ok(existsSync(join(APP, f)), f);
});
test('every app JS and CSS file is precached', () => {
  const files = walk(APP).map(p => p.slice(APP.length)).filter(f => /\.(js|css)$/.test(f) && f !== 'sw.js');
  for (const f of files) assert.ok(SHELL.includes(f), `${f} missing from sw.js SHELL`);
});
test('spot database is precached once published; cache version is v12+', () => {
  assert.ok(SHELL.includes('data/spot-db.json'));
  assert.ok(+sw.match(/surfcast-shell-v(\d+)/)[1] >= 12);
});
