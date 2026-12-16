// Spot pins: the public spots (data/spot-db.json records plus the seed spots, merged by js/spotdb.js) inside a box. A pin opens
// #/spot/<id> (a database spot is db-<id>, as everywhere in the app). Pure layout: dots keep a minimum distance, labels take the first
// free slot (right, left, above, below, then the corners) and never cover a dot or another label; a spot with no free label shows its dot only.
export const inBox = (r, b) => r.lat <= b.north + 1e-9 && r.lat >= b.north - (b.ny - 1) * b.step - 1e-9 && r.lon >= b.west - 1e-9 && r.lon <= b.west + (b.nx - 1) * b.step + 1e-9;
export const spotHref = r => '#/spot/' + (r.seed ? r.id : 'db-' + encodeURIComponent(r.id));
// -> [{ id, href, name, lat, lon }] in priority order: built-in (curated) spots first, then rateable database spots, then the rest by name
export function pinsInBox(list, box, ratable = () => false) {
  return (list || []).filter(r => r && r.lat != null && r.lon != null && r.name && inBox(r, box))
    .map(r => ({ id: r.id, href: spotHref(r), name: r.name, lat: r.lat, lon: r.lon, rank: r.seed ? 0 : ratable(r) ? 1 : 2 }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}
export const estWidth = name => Math.round(String(name).length * 7.4 + 18);   // 13 px / 650 label, 8 px padding each side
const LH = 22, DOT = 8, GAP = 5;
// label slots as rectangles relative to the dot centre
const slots = w => [
  { side: 'r', x: DOT + GAP, y: -LH / 2 }, { side: 'l', x: -DOT - GAP - w, y: -LH / 2 },
  { side: 'u', x: -w / 2, y: -DOT - GAP - LH }, { side: 'd', x: -w / 2, y: DOT + GAP },
  { side: 'ru', x: DOT, y: -DOT - LH + 4 }, { side: 'rd', x: DOT, y: DOT - 4 }, { side: 'lu', x: -DOT - w, y: -DOT - LH + 4 }, { side: 'ld', x: -DOT - w, y: DOT - 4 },
];
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// project(lon, lat) -> [x, y]; rect: the clear area { x0, y0, x1, y1 }; -> [{ pin, x, y, label: { side, x, y, w } | null }]
export function layoutPins(pins, project, rect, { minGap = 30, measure = estWidth, margin = 8 } = {}) {
  const placed = [], boxes = [];   // boxes: every dot (as a square) and every label already down
  for (const p of pins) {
    const [x, y] = project(p.lon, p.lat);
    if (x < rect.x0 + 12 || x > rect.x1 - 12 || y < rect.y0 + 12 || y > rect.y1 - 12) continue;
    if (placed.some(q => Math.hypot(q.x - x, q.y - y) < minGap)) continue;
    const dot = { x: x - DOT - 2, y: y - DOT - 2, w: 2 * DOT + 4, h: 2 * DOT + 4 };
    if (boxes.some(b => hit(dot, b))) continue;   // a dot under an earlier label
    let label = null; const w = measure(p.name);
    for (const s of slots(w)) {
      const r = { x: x + s.x, y: y + s.y, w, h: LH };
      if (r.x < rect.x0 + margin || r.x + w > rect.x1 - margin || r.y < rect.y0 || r.y + LH > rect.y1) continue;
      if (boxes.some(b => hit(r, b)) || placed.some(q => hit(r, { x: q.x - DOT - 2, y: q.y - DOT - 2, w: 2 * DOT + 4, h: 2 * DOT + 4 }))) continue;
      label = { side: s.side, x: s.x, y: s.y, w }; boxes.push(r); break;
    }
    boxes.push(dot); placed.push({ pin: p, x, y, label });
  }
  return placed;
}
export const pinHtml = (pl, esc) => pl.map(q => `<a class="pin${q.label ? '' : ' bare'}" href="${q.pin.href}" aria-label="${esc(q.pin.name)}" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px"><i></i>${q.label ? `<b style="left:${q.label.x.toFixed(1)}px;top:${q.label.y.toFixed(1)}px">${esc(q.pin.name)}</b>` : ''}</a>`).join('');
