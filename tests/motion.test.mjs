// Icons and micro-animations: every icon the app uses comes from js/ui/icons.js with the tab bar's attributes; every animation
// class has a reduced-motion rule; the two new modules are precached; motion.js turns itself off for reduced motion and ?shot=1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { icon, ICON_NAMES, ICON_PATHS, titleIcon, STROKE } from '../app/js/ui/icons.js';

const src = f => readFileSync(new URL('../app/' + f, import.meta.url), 'utf8');
const css = src('css/app.css');

test('every icon is an svg with the shared attributes (24 grid, 1.75 stroke, round caps, currentColor)', () => {
  assert.equal(STROKE, 1.75);
  for (const n of ICON_NAMES) {
    const s = icon(n, 16);
    assert.match(s, /^<svg /, n); assert.match(s, /viewBox="0 0 24 24"/, n); assert.match(s, /fill="none"/, n);
    assert.match(s, /stroke="currentColor"/, n); assert.match(s, /stroke-width="1\.75"/, n);
    assert.match(s, /stroke-linecap="round"/, n); assert.match(s, /stroke-linejoin="round"/, n);
    assert.match(s, /width="16" height="16"/, n); assert.ok(ICON_PATHS[n].length > 10, n);
  }
  assert.throws(() => icon('nope'));
});
test('an icon beside text is hidden from screen readers; one that stands for a word is named', () => {
  assert.match(icon('wind'), /aria-hidden="true"/); assert.ok(!/role=/.test(icon('wind')));
  const s = icon('rain', 17, 'Rain'); assert.match(s, /role="img" aria-label="Rain"/); assert.ok(!/aria-hidden/.test(s));
});
test('every icon name used in the screens exists; the title icons map', () => {
  const used = new Set();
  for (const f of ['js/ui/spot.js', 'js/ui/board.js', 'js/ui/long.js', 'js/ui/kit.js']) for (const m of src(f).matchAll(/\bicon\(\s*(?:'([a-z]+)'|\{[^}]*\}\[k\])/g)) if (m[1]) used.add(m[1]);
  assert.ok(used.size >= 1, 'the screens use the module');
  for (const n of used) assert.ok(ICON_NAMES.includes(n), n);
  // names that come from lookups: the "now" card's three, the light line's four, the four chart titles
  for (const n of ['waves', 'air', 'rain', 'tide', 'firstlight', 'sunrise', 'sunset', 'lastlight', 'score', 'wind']) assert.ok(ICON_NAMES.includes(n), n);
  for (const t of ['Score', 'Waves', 'Swell', 'Wind', 'Tide']) assert.match(titleIcon(t), /<svg/, t);
});
test('the facts keep the word UV, the chart titles keep their words', () => {
  const spot = src('js/ui/spot.js');
  assert.match(spot, /\['UV', [^\]]*null\]/); assert.match(spot, /titleIcon\(k, 17\)\}\$\{n\}/);
  assert.match(src('js/ui/board.js'), /titleIcon\(n, 17\)\}\$\{n\}/);
});
test('every animation class has a reduced-motion rule (selector for selector)', () => {
  const reduce = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}|@media \(prefers-reduced-motion: reduce\) \{([^\n]*)\}/g)].map(m => m[1] || m[2]).join('\n');
  const classes = ['.rise', '.settle', '.thumb', '.thumb.slide', '.dr0', '.dr1', '.sheet', '.open .sheet', '.scrim', '.open .scrim', '.press:active', '.sk', '.tabbar'];
  for (const c of classes) assert.ok(reduce.includes(c), `${c} has no reduced-motion rule`);
  // every @keyframes the app defines is used by a class that is switched off
  for (const m of css.matchAll(/@keyframes (\w+)/g)) { const used = [...css.matchAll(new RegExp(`([.\\w-]+)\\s*\\{[^}]*animation:[^;}]*\\b${m[1]}\\b`, 'g'))].map(x => x[1]); assert.ok(used.length, m[1]); for (const u of used) assert.ok(reduce.includes(u), `${m[1]}: ${u}`); }
});
test('sheets close faster than they open; the open rule is more specific than the closed one', () => {
  const ms = re => +css.match(re)[1];
  assert.ok(ms(/\.sheet \{[^}]*transition: transform (\d+)ms/) < ms(/\.open \.sheet \{ transition: transform (\d+)ms/));
});
test('motion.js and icons.js are precached, and the motion honours reduced motion and ?shot=1', () => {
  const sw = src('sw.js'); assert.ok(sw.includes("'js/ui/icons.js'") && sw.includes("'js/ui/motion.js'"));
  const m = src('js/ui/motion.js'); assert.match(m, /prefers-reduced-motion: reduce/); assert.match(m, /dataset\.shot/);
  assert.match(src('js/app.js'), /initMotion\(app\)/); assert.match(src('js/app.js'), /enterScreen\(location\.hash\)/);
});
