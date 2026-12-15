// v39 (owner: "when I tap anything on the home screen it moves me to the spot's screen"): the board's four track cards are
// plain cards; the hero (with a chevron after the spot name) and one "Open <spot>" button under the last card are the ways in,
// both to the spot at the board's day and the window's peak hour. The board needs a DOM to render, so this reads its source;
// the browser sweep checks the rendered page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../app/js/ui/board.js', import.meta.url), 'utf8');
const fn = name => { const i = src.indexOf(`function ${name}(`); assert.ok(i >= 0, name); const j = src.indexOf('\n}\n', i); return src.slice(i, j); };
const SPOT_HREF = '#/spot/${s.spotId}?day=${ui.day}&hr=${s.peakHr}';

test('board: the track cards are not links; one Open button under them goes to the spot at the day and peak hour', () => {
  const t = fn('tracksCard');
  assert.ok(t.includes('<div class="card trkc">'), 'plain card');
  assert.ok(!/<a [^>]*trkc/.test(t) && !/trkc[^"]*press/.test(t), 'no anchor, no press state on a track card');
  assert.ok(t.includes(`href = \`${SPOT_HREF}\``), 'the href keeps day and peak hour');
  assert.match(t, /<a class="openbtn press" href="\$\{href\}" data-open><span>Open \$\{esc\(s\.name\)\}<\/span>\$\{ICON\.chev\}<\/a>/);
  assert.equal((t.match(/<a /g) || []).length, 1, 'the button is the only link in the tracks');
});
test('board: the hero stays the way in, with the chevron after the spot name, to the same href', () => {
  const h = fn('heroHtml');
  assert.ok(h.includes(`<a class="herolink press" href="${SPOT_HREF}"`));
  assert.ok(h.includes('<span class="spot">${esc(s.name)}${ICON.chev}</span>'));
});
