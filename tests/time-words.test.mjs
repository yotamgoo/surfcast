// Task 6 (owner: "What does this 06-08 symbolise? I don't understand." and "Drop the distance, no need for it."): every hour range
// he sees reads as clock time or sits under a word naming the window, the hero's label names the time, and no drive time or
// "boat" is shown anywhere (the near-base logic itself is tested in store.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { clock, hrsT, heroTime, boardHeroPx } = await import('../app/js/ui/kit.js');
const src = f => fs.readFileSync(new URL(`../app/js/ui/${f}`, import.meta.url), 'utf8');

test('clock time: "06:00-08:00" with a plain hyphen', () => {
  assert.equal(clock(6), '06:00'); assert.equal(clock(17), '17:00');
  assert.equal(hrsT(6, 8), '06:00-08:00'); assert.ok(!/[–—]/.test(hrsT(10, 13)));
});
test('the hero time: raised ":00" by default, sized to fit beside the score, never over the cap', () => {
  const r = heroTime(6, 8, 202, 72);
  assert.equal(r.html, '06<sup>:00</sup>-08<sup>:00</sup>'); assert.equal(r.aria, '06:00 to 08:00');
  const f = heroTime(6, 8, 202, 72, 'full'); assert.equal(f.html, '06:00-08:00');
  assert.ok(r.size > f.size, 'the raised form keeps the larger scale');
  assert.equal(heroTime(6, 8, 2000, 72).size, 72); assert.equal(heroTime(6, 8, 2000, 58).size, 58); assert.equal(heroTime(6, 8, 10, 72).size, 28);
  for (const avail of [150, 202, 232, 270]) { const a = heroTime(10, 13, avail, 72), b = heroTime(10, 13, avail, 72, 'full'); assert.ok(a.size <= 72 && b.size <= 72 && a.size >= 28); }
});
test('the board hero time: no colon, hours 44-48 px by width, small raised minutes, still fits beside the score', async () => {
  assert.equal(boardHeroPx(390), 48); assert.equal(boardHeroPx(360), 44); assert.equal(boardHeroPx(480), 48);
  assert.ok(boardHeroPx(375) > 44 && boardHeroPx(375) < 48);
  for (const [vw, avail] of [[390, 390 - 32 - 90 - 12], [360, 360 - 32 - 90 - 12]]) {
    const r = heroTime(6, 8, avail, boardHeroPx(vw), 'board');
    assert.equal(r.size, Math.round(boardHeroPx(vw)) === 48 ? 48 : r.size); assert.ok(r.size >= 44 && r.size <= 48, `${vw}: ${r.size}`);
    assert.ok(r.min >= 12.5 && Math.abs(r.min - 15) < 1.6, `minutes ${r.min}`);
    assert.ok(!r.html.replace(/<[^>]*>/g, '').includes(':'), 'no colon in the text'); assert.equal(r.aria, '06:00 to 08:00');
    assert.match(r.html, /^06<sup style="font-size:[\d.]+px;vertical-align:[\d.]+px">00<\/sup>-08<sup [^>]+>00<\/sup>$/);
    assert.ok(r.raise > 0 && Math.abs(r.raise - .72 * (r.size - r.min)) < .06, 'the top of 00 level with the hours');
  }
  assert.equal(heroTime(6, 8, 2000, boardHeroPx(390), 'board').size, 48); assert.equal(heroTime(6, 8, 2000, boardHeroPx(360), 'board').size, 44);
  const tight = heroTime(10, 13, 120, 48, 'board'); assert.ok(tight.size < 48 && tight.size >= 28 && tight.min >= 12.5, 'shrinks when it will not fit');
  // the plain 'raised' form (colons) is still there for callers that ask for it
  assert.equal(heroTime(6, 8, 202, 58).html, '06<sup>:00</sup>-08<sup>:00</sup>');
  const b = src('board.js'), s = src('spot.js');
  assert.match(b, /heroTime\(s\.from, s\.to, bandW\(\) - scoreW\(p\) - 12, 36, 'board'\)/);   // v60: the CSS shows .win at 36 px, so the minutes are sized and raised for 36
  // v60: the spot hero is Home's style (no colon, small raised minutes) at Home's 36 px
  assert.match(s, /const HERO_PX = 36;/); assert.match(s, /heroTime\(s\.from, s\.to, bandW\(\) - scoreW\(p\) - 12, HERO_PX, 'board'\)/);
  assert.equal(heroTime(6, 8, 2000, 36, 'board').size, 36); assert.ok(!heroTime(6, 8, 2000, 36, 'board').html.replace(/<[^>]*>/g, '').includes(':'));
});
test('labels sit on what they name: "Best time <day>" over the time, the base on its own line', () => {
  const b = src('board.js'), s = src('spot.js');
  assert.match(b, /<div class="lab when">Best time \$\{esc\(dayLong\(H\.date, eff\)\)\}<\/div>/);
  assert.match(b, />Near \$\{esc\(baseShort\(S\.base\(\)\)\)\}\$\{ICON\.chev\}<\/button><\/div>/);
  assert.match(s, /<small>Best time \$\{esc\(when\)\}<\/small>/);
  assert.ok(!/Best hours|'Best'\} near/.test(b + s), 'no "Best hours" / "Best near" label left');
});
test('hour ranges he sees are clock time, or short only under a word naming the window', () => {
  const b = src('board.js'), s = src('spot.js'), l = src('long.js');
  assert.ok(!/\bhrs\(/.test(b) && !/\bhrs\(/.test(l), 'board and 16 days: clock form only');
  assert.match(b, /When', `\$\{pill\.kind === 'tomorrow' \? 'Tomorrow' : 'Today'\} \$\{hrsT\(w\.from, w\.to\)\}`/, 'the sheet gives the window as clock time');
  assert.match(b, /const tabText = W => \(W\.w \? W\.word : W\.label\)/, 'the capsules show the window word');
  assert.match(s, /<div class="n">\$\{hrsT\(r\.from, r\.to\)\}<\/div>/, 'the day rows');
  // the table keeps "06-09" only under its window word (Dawn, Morn, Mid, Late)
  for (const m of s.matchAll(/\bhrs\(/g)) assert.match(s.slice(m.index - 70, m.index), /<b>\$\{W4\[w\.id\] \?\? w\.label\.slice\(0, 4\)\}<\/b><span>\$\{$/);
});
test('no drive time, boat or drive rule shown anywhere', () => {
  for (const f of ['board.js', 'spot.js', 'long.js', 'kit.js', 'settings.js', 'tabs.js']) {
    const t = src(f).split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!/min drive|\bboat\b|maxDrive\} min|straight line|\$\{s\.drive\}|sp\.drive/.test(t), f);
  }
});
test('the board caption fits its 360 px row beside "Rating words" (owner: the trend days reached 376 px)', async () => {
  const { capText } = await import('../app/js/ui/kit.js'), { textW } = await import('../app/js/ui/draw.js');
  assert.equal(capText(17, null, true), '17 spots at their best · trend');
  assert.equal(capText(17, [6, 9], false), '17 spots · 06:00-09:00');
  assert.ok(!/spots.*spot\b/.test(capText(17, null, true)), 'nothing said twice');
  // the widest captions, measured: "17 spots · 15:00-18:00 · trend" fits at 360 (sweep v53, 0 findings on the window days);
  // "17 spots · best time at each spot · trend" (308 here) overflowed. Every caption must stay within the one that fits.
  const W = t => textW(t, 12.5, 600), fits = W(capText(17, [15, 18], true));
  for (const n of [17, 99]) for (const w of [null, [6, 9], [15, 18]]) for (const tr of [false, true])
    assert.ok(W(capText(n, w, tr)) <= fits + 1, capText(n, w, tr));
  assert.ok(W('17 spots · best time at each spot · trend') > fits + 40, 'the old wording is the one that overflowed');
});
