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

test('update path: network-first shell, fresh precache, the footer build equals the cache version', async () => {
  assert.match(sw, /fetch\(e\.request, \{ cache: 'no-cache' \}\)/, 'shell requests revalidate past the HTTP cache');
  assert.match(sw, /Promise\.race\(\[net, timeout\]\)/, 'network first, with a timeout');
  assert.match(sw, /cache: 'reload'/, 'install precaches fresh copies');
  assert.ok(SHELL.includes('js/update.js'));
  const { BUILD, reloadOk, stale, RELOAD_GAP_MS } = await import('../app/js/update.js');
  assert.equal('surfcast-shell-' + BUILD, sw.match(/const CACHE = '([^']+)'/)[1], 'footer build = sw.js CACHE');
  assert.equal(stale(BUILD, 'surfcast-shell-' + BUILD), false); assert.equal(stale('v18', 'surfcast-shell-v19'), true); assert.equal(stale('v18', undefined), false);
  const now = 1e9;
  assert.equal(reloadOk({ hadController: false, now }), false, 'first install: never');
  assert.equal(reloadOk({ hadController: true, now }), true);
  assert.equal(reloadOk({ hadController: true, now, lastReload: now - 5e3 }), false, 'no loop');
  assert.equal(reloadOk({ hadController: true, now, lastReload: now - RELOAD_GAP_MS - 1 }), true);
  assert.equal(reloadOk({ hadController: true, now, sheetOpen: true }), false, 'not under an open sheet');
  assert.equal(reloadOk({ hadController: true, now, dragging: true }), false, 'not mid-drag');
});

test('one glass look: no ?glass flag left; Safari edges follow the scroll state', () => {
  const css = readFileSync(join(APP, 'css/app.css'), 'utf8') + readFileSync(join(APP, 'css/tokens.css'), 'utf8');
  assert.ok(!/data-glass/.test(css), 'no glass variant rules');
  assert.ok(!/glass/.test(readFileSync(join(APP, 'index.html'), 'utf8')), 'no glass script in index.html');
  assert.match(readFileSync(join(APP, 'js/app.js'), 'utf8'), /removeItem\('surfcast\.glass'\)/, 'a remembered choice is dropped');
  assert.match(css, /body\.scrolled \{ background: var\(--bg\); \}/, 'scrolled: Safari paints the page colour above the title bar and below the page');
});
