// A fixed sample of every kind of displayed value, rendered through the app code under `root` (a path to an app/ folder).
// tests/fixtures/units-default.json was produced from the code before units.js existed; with the default units the current
// code must give the same strings, byte for byte.
export async function sample(root) {
  globalThis.document ??= { documentElement: { clientWidth: 390 } };   // kit.js measures the page for the sheet scales
  const imp = f => import(new URL(f, root).href);
  const R = await imp('js/rating.js'), D = await imp('js/ui/draw.js'), K = await imp('js/ui/kit.js');
  const out = { range: [], kn: [], degC: [], sgn: [], ticks: [], rain: [] };
  for (const hb of [null, 0.3, 0.9, 1.2, 2.47, 3.3, 5]) for (const tr of [false, true]) out.range.push([hb, tr, R.fmtRange(hb, tr), K.rangeFor(hb, tr ? 12 : 1)]);
  for (const v of [null, 0, 3.4, 12.5, 27.6]) out.kn.push(K.kn(v));
  for (const v of [null, 24.4, 29.5, -1.2]) out.degC.push(K.degC(v));
  for (const v of [-1.26, 0, 0.04, 0.35, 1.5]) out.sgn.push(D.sgn1(v));
  for (const m of [.5, 1, 1.5, 2, 3, 4, 6, 8, 10, 15, 20, 5, 10, 20, 30, 40, 60, 80]) out.ticks.push(D.ticksTo(m));
  for (const [p, mm] of [[null, null], [40, 0], [80, 0.6], [60, 4.2]]) out.rain.push(K.rainTxt(p, mm));
  const hours = Array.from({ length: 24 }, (_, hr) => ({ hr, light: hr >= 6 && hr <= 18, score: hr >= 6 && hr <= 18 ? 3 + (hr % 5) : null, hb: 0.6 + (hr % 7) * 0.22,
    swH: 1 + (hr % 4) * 0.3, swT: 12, wind: 4 + (hr % 9) * 2.3, windD: 60 + hr * 7, windKind: 'cross', sea: Math.sin(hr / 3.8) * 1.3, sst: 28.4, temp: 30.2, factors: { size: 1 } }));
  const hi = [{ hr: 7.4, sea: 1.2, k: 'High' }], lo = [{ hr: 13.6, sea: -1.1, k: 'Low' }];
  const views = [{ hours, rated: true }, { hours: hours.map(h => ({ ...h, hb: h.hb * 1.8, wind: h.wind * 1.7 })), rated: true }];
  out.scale = D.trackScale(views, 99, {});
  out.scaleLight = D.trackScale(views, 1, { light: true });
  for (const scroll of [null, { pxh: 40, padL: 100, padR: 150 }]) {
    const t = D.boardTracks({ w: 318, hours, h0: 4, h1: 20, rated: true, off: 0, win: { from: 9, to: 11 }, tide: { highs: hi, lows: lo }, scale: out.scale, marks: [6, 18], scroll });
    out['tracks' + (scroll ? 'S' : 'F')] = [t.score, t.waves, t.wind, t.tide, t.axis, ...Object.values(t.gutters)];
  }
  out.estimate = [K.estimateHtml(1.3, false, 'Now'), K.estimateHtml(2, true, 'Fri 16'), K.estimateHtml(null)];
  out.dayWx = K.dayWx(hours, 9);
  return out;
}
