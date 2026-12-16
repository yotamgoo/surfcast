// Spot pins: the public spots (data/spot-db.json records plus the seed spots, merged by js/spotdb.js) inside a box. A pin opens
// #/spot/<id> (a database spot is db-<id>, as everywhere in the app). Pure layout: dots keep a minimum distance, labels take the first
// free slot (right, left, above, below, then the corners) and never cover a dot or another label; a spot with no free label shows its dot only.
// Order: the spots the app can rate, nearest the home base first (pinsInBox), so the base's area gets the dots and the labels first.
export const inBox = (r, b) => r.lat <= b.north + 1e-9 && r.lat >= b.north - (b.ny - 1) * b.step - 1e-9 && r.lon >= b.west - 1e-9 && r.lon <= b.west + (b.nx - 1) * b.step + 1e-9;
export const spotHref = r => '#/spot/' + (r.seed ? r.id : 'db-' + encodeURIComponent(r.id));
// -> [{ id, href, name, lat, lon }] in priority order, which is also the order the layout keeps them when they crowd: spots the app can
// rate (built-in or rateable database spots) before the rest, each group nearest `near` first (the home base; without it, by name)
const km = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat + b.lat) / 2 * Math.PI / 180), a.lat - b.lat) * 111.2;
export function pinsInBox(list, box, ratable = () => false, near = null) {
  const has = near && near.lat != null && near.lon != null;
  return (list || []).filter(r => r && r.lat != null && r.lon != null && r.name && inBox(r, box))
    .map(r => ({ id: r.id, href: spotHref(r), name: r.name, lat: r.lat, lon: r.lon, rank: r.seed || ratable(r) ? 0 : 1, d: has ? km(r, near) : 0 }))
    .sort((a, b) => a.rank - b.rank || a.d - b.d || a.name.localeCompare(b.name));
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
// Two passes, both in priority order: first the dots (each keeps minGap from the dots already down), then the labels. A label takes the
// first slot that covers no dot and no other label. Only the first `lead` spots (nearest the base), when every slot would cover something,
// take the slot that covers the fewest dots further down the order, and those dots leave the map. A label never hides a dot, and the
// base's own spots get their labels even where the dots are dense.
export function layoutPins(pins, project, rect, { minGap = 30, measure = estWidth, margin = 8, lead = 3 } = {}) {
  let placed = [];
  for (const p of pins) {
    const [x, y] = project(p.lon, p.lat);
    const m = DOT + 10;   // the whole dot and its ring keep clear of the screen's edge
    if (x < rect.x0 + m || x > rect.x1 - m || y < rect.y0 + m || y > rect.y1 - m) continue;
    if (placed.some(q => Math.hypot(q.x - x, q.y - y) < minGap)) continue;
    placed.push({ pin: p, x, y, label: null });
  }
  const dotBox = q => ({ x: q.x - DOT - 2, y: q.y - DOT - 2, w: 2 * DOT + 4, h: 2 * DOT + 4 }), labels = [];
  for (let n = 0; n < placed.length; n++) {
    const q = placed[n], w = measure(q.pin.name);
    let best = null;
    for (const s of slots(w)) {
      const r = { x: q.x + s.x, y: q.y + s.y, w, h: LH };
      if (r.x < rect.x0 + margin || r.x + w > rect.x1 - margin || r.y < rect.y0 || r.y + LH > rect.y1) continue;
      if (labels.some(b => hit(r, b))) continue;
      const under = placed.filter((o, k) => k !== n && !o.gone && hit(r, dotBox(o)));
      if (under.length && (n >= lead || under.some(o => placed.indexOf(o) < n))) continue;   // only a lead spot moves dots, and only later ones
      if (!best || under.length < best.under.length) best = { s, r, under };
      if (!under.length) break;
    }
    if (!best) continue;
    best.under.forEach(o => { o.gone = true; });
    q.label = { side: best.s.side, x: best.s.x, y: best.s.y, w }; labels.push(best.r);
  }
  return placed.filter(q => !q.gone).map(({ pin, x, y, label }) => ({ pin, x, y, label }));
}
export const pinHtml = (pl, esc) => pl.map(q => `<a class="pin${q.label ? '' : ' bare'}" href="${q.pin.href}" aria-label="${esc(q.pin.name)}" style="left:${q.x.toFixed(1)}px;top:${q.y.toFixed(1)}px"><i></i>${q.label ? `<b style="left:${q.label.x.toFixed(1)}px;top:${q.label.y.toFixed(1)}px">${esc(q.pin.name)}</b>` : ''}</a>`).join('');
