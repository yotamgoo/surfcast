// Tab bar and Settings: the active tab per route, the buttons the bar replaces are gone, Settings writes the preference the old
// sheet wrote, and the new files are precached.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHash, activeTab, TABS } from '../app/js/route.js';

const src = f => readFileSync(new URL('../app/' + f, import.meta.url), 'utf8');
const tab = (h, from) => activeTab(parseHash(h), from);

test('four tabs, in order', () => assert.deepEqual(TABS.map(t => t.label), ['Home', 'Search', '16 days', 'Settings']));
test('active tab per route', () => {
  assert.equal(tab('#/'), 'home'); assert.equal(tab(''), 'home'); assert.equal(tab('#/?day=2&win=am'), 'home');
  assert.equal(tab('#/search'), 'search'); assert.equal(tab('#/search?q=ker'), 'search');
  assert.equal(tab('#/?s=1'), 'search', 'old search link'); assert.equal(tab('#/?q=ker'), 'search', 'old query link');
  assert.equal(tab('#/long'), 'long'); assert.equal(tab('#/pulses'), 'long', 'old route'); assert.equal(tab('#/long?spot=x'), 'long');
  assert.equal(tab('#/settings'), 'settings');
  assert.equal(tab('#/add'), 'home', 'unknown routes land on the board');
});
test('the spot screen keeps the tab he came from (Home by default)', () => {
  assert.equal(tab('#/spot/uluwatu'), 'home');
  for (const from of ['home', 'search', 'long', 'settings']) assert.equal(tab('#/spot/uluwatu?day=1', from), from);
});
test('search is the board screen in its search state; the field is not auto-focused by the route', () => {
  const r = parseHash('#/search'); assert.equal(r.name, 'board'); assert.equal(r.p.get('s'), '1');
  assert.ok(!/autofocus/.test(src('js/ui/board.js')));
});
test('the Appearance buttons and the calendar button are gone; the sheet path is gone', () => {
  for (const f of ['js/ui/board.js', 'js/ui/spot.js', 'js/ui/kit.js']) { const s = src(f); assert.ok(!/data-look\b/.test(s) && !/lookSheet/.test(s), f); assert.ok(!/>Appearance</.test(s), f); }
  assert.ok(!/class="ib press"/.test(src('js/ui/board.js')), 'no calendar icon beside the field');
  assert.ok(!/look:/.test(src('js/app.js')), '?sheet=look removed');
  assert.ok(src('js/ui/spot.js').includes('data-est') && src('js/ui/spot.js').includes('Rating words'));
  assert.ok(!src('js/ui/board.js').includes('Rating words'), 'v66: Home has no Rating words link; the spot screen footer is its one place');
});
test('Settings sets and reads the same preference the sheet did', async () => {
  const S = await import('../app/js/store.js'), { chooseLook, lookSection, LOOKS } = await import('../app/js/ui/settings.js'), { lookOf, currentLook } = await import('../app/js/sky.js');
  assert.deepEqual(LOOKS.map(l => l.name), ['Light', 'Follow time of day']);
  chooseLook('sky'); assert.equal(S.prefs.look, 'sky'); assert.equal(lookOf(S.prefs), 'sky'); assert.equal(currentLook(), 'sky');
  assert.match(lookSection(currentLook()), /data-lookpick="sky"[^>]*>|aria-checked="true"[^>]*data-lookpick="sky"/);
  chooseLook('light'); assert.equal(S.prefs.look, 'light'); assert.equal(currentLook(), 'light');
  assert.match(lookSection('light'), /<h2>Appearance<\/h2>/);
});
test('new files are precached', () => {
  const sw = src('sw.js');
  for (const f of ['js/route.js', 'js/ui/tabs.js', 'js/ui/settings.js']) assert.ok(sw.includes(`'${f}'`), f);
});
test('the bar is in the page and the keyboard hides it', () => {
  const css = src('css/app.css'); assert.match(css, /\[data-kb\] \.tabbar/); assert.match(css, /-webkit-backdrop-filter: var\(--sheet-filter\)/);
  assert.match(css, /font-size: var\(--fs-11\)/);
});
test('what the bar already says is not repeated: no Settings title, no 16 days title, no Board pill, Cancel only with the keyboard', () => {
  assert.ok(!/<h1>/.test(src('js/ui/settings.js')) && !/band\(/.test(src('js/ui/settings.js')), 'Settings: no heading, no band');
  const long = src('js/ui/long.js');
  assert.ok(!/<h1>16 days<\/h1>/.test(long), '16 days: no heading');
  assert.ok(!/\$\{ICON\.back\}\$\{me \? 'Spot' : 'Board'\}/.test(long) && !/>Board</.test(long), 'no Board pill');
  assert.ok(long.includes('data-info'), 'the info button stays');
  assert.ok(!/Type a spot or another name/.test(src('js/ui/board.js')), 'no helper line under the field');
  assert.match(src('css/app.css'), /html:not\(\[data-kb\]\) \.cancel \{ display: none; \}/);
});
