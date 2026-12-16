// The Map page (#/map, ?box=indo|med, ?layer=wind|swell, ?hr=<forecast hour>): swell and wind over one box of the forecast grid, the coast,
// the public spots as pins, a forecast-time slider and a tap readout. Reads data/map/* only: no tiles, no keys, nothing but our own files.
// Modules: grid (data) · view (projection, pan, zoom) · coast · swell (colour fields, marks) · particles (wind) · slider (time) · pins · readout.
import * as S from '../store.js';
import * as U from '../units.js';
import { dbList, ratable } from '../spotdb.js';
import { mapBoxKey } from '../route.js';
import * as G from './grid.js';
import * as V from './view.js';
import { loadCoast, drawLand, extendPastBox, onLand } from './coast.js';
import { paintField, swellMarks, drawMarks, gradientCss, isGround, groundS, SWELL_MAX, WIND_MAX, KN } from './swell.js';
import { makeParticles, stillMode } from './particles.js';
import { mountSlider, fmtLocal, fmtRun, hourNow, isStale, staleText, validMs } from './slider.js';
import { inBox, pinsInBox, layoutPins, pinHtml, estWidth } from './pins.js';
import { readoutText } from './readout.js';

// per box: the switch label, the IANA zone and the name the time is shown with (a box in meta.json may carry its own label, tz, zone)
// focus: where the home base sits in the opening view (fraction across, fraction down), the sea the swell comes from filling the rest:
// indo south of the islands (the base a third from the top), med west of the coast (the base two thirds across)
export const BOX_UI = { indo: { label: 'Indonesia', tz: 'Asia/Makassar', zone: 'WITA', focus: { fx: 1 / 2, fy: 1 / 3 } }, med: { label: 'East Med', tz: 'Asia/Jerusalem', zone: 'Israel time', focus: { fx: 2 / 3, fy: 1 / 2 } } };
export const FOCUS_DEG = 4;   // the opening view on the home base is about this many degrees of longitude wide
const lastView = new Map();   // box -> viewState of the view the user left (this run of the app only)
export function zoneOf(boxKey, box) {
  const u = BOX_UI[boxKey] || {}, off = Math.round((box.west + (box.nx - 1) * box.step / 2) / 15);
  return { label: box.label || u.label || box.name, tz: box.tz || u.tz || off, zone: box.zone || u.zone || `UTC${off >= 0 ? '+' : '-'}${Math.abs(off)}` };
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CAP = { wind: 'Strokes follow the 10 m wind. Over land the wind is filled in from the sea.', swell: g => `Colour and marks show ground swell, ${g} s and longer; a longer mark is a longer period. Shorter waves are local wind sea: tap to read them.` };
const CAP_KEY = 'surfcast.map.cap', SEA = '#EDF3FB';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const LUMLUT = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

// one fetch per box per 10 minutes: the router mounts the page twice on a cold start, and a return from a spot should not refetch
const memo = new Map();
function cached(boxKey) {
  const m = memo.get(boxKey);
  if (m && Date.now() - m.at < 600e3) return m.p;
  const p = G.load(boxKey).then(async g => ({ g, r: await loadCoast(g.meta.boxes[boxKey].coast) }));
  memo.set(boxKey, { at: Date.now(), p }); p.catch(() => memo.delete(boxKey)); return p;
}
let page = null;
function teardown() { if (page) { page.destroy(); page = null; } }

function createPage(app, p) {
  const root = document.createElement('div'); root.className = 'mp'; root.setAttribute('role', 'region'); root.setAttribute('aria-label', 'Map');
  app.innerHTML = ''; app.appendChild(root);
  const me = { layer: p.get('layer') === 'swell' ? 'swell' : 'wind', boxKey: null, grid: null, rings: null, view: null, hr: 0, zone: null, parts: null, slider: null, pins: [], at: null };
  let alive = true, raf = 0, settleT = 0, capOpen = false, lum = null, lumW = 0, lumH = 0, ro = null, W = 0, H = 0, dpr = 1;
  const cleanups = [];
  const $ = s => root.querySelector(s);
  const mctx = document.createElement('canvas').getContext('2d'); mctx.font = '650 13px system-ui, sans-serif';
  const measure = name => Math.ceil(mctx.measureText(name).width) + 20;
  let capSeen = false; try { capSeen = localStorage.getItem(CAP_KEY) === '1'; } catch { /* private mode */ }
  capOpen = !capSeen;
  const seenT = setTimeout(() => { try { localStorage.setItem(CAP_KEY, '1'); } catch { /* private mode */ } }, 2500);   // seen once the page has stayed open

  async function load(boxKey) {
    keepView();
    me.boxKey = boxKey; me.grid = null; me.parts?.destroy(); me.parts = null; me.slider?.destroy(); me.slider = null; me.at = null;
    root.innerHTML = '<div class="mp-sea"></div>';
    try { const { g, r } = await cached(boxKey); if (!alive) return; me.grid = g; me.rings = r; }
    catch { if (alive) empty(); return; }
    me.zone = zoneOf(boxKey, me.grid.box);
    const hr = new URLSearchParams(location.hash.split('?')[1] || '').get('hr');
    me.hr = hr != null && hr !== '' ? clamp(+hr, me.grid.hours[0], me.grid.hours[me.grid.hours.length - 1]) : hourNow(me.grid.meta, Date.now());
    build();
  }
  function empty() {
    root.innerHTML = '<div class="mp-sea"></div><div class="mp-empty glass" role="status"><b>The map could not load</b><button class="press" type="button">Try again</button></div>';
    $('.mp-empty button').onclick = () => load(me.boxKey);
  }

  function build() {
    const { grid } = me, keys = Object.keys(grid.meta.boxes);
    root.innerHTML = `<div class="mp-sea"></div><canvas class="mp-base"></canvas><canvas class="mp-fx"></canvas><div class="mp-pins"></div><i class="mp-mark" hidden></i>
      <div class="mp-read glass" hidden role="status"></div>
      <div class="mp-top mp-ui"><div class="mp-seg glass" role="group" aria-label="Region">${keys.map(k => `<button class="press" type="button" data-box="${k}" aria-pressed="${k === me.boxKey}">${esc(zoneOf(k, grid.meta.boxes[k]).label)}</button>`).join('')}</div>
        <div class="mp-seg mp-lay glass" role="group" aria-label="Layer"><button class="press" type="button" data-layer="wind">Wind</button><button class="press" type="button" data-layer="swell">Swell</button></div></div>
      <div class="mp-stale glass mp-ui" hidden role="status"></div>
      <div class="mp-cap glass mp-ui" hidden></div>
      <div class="mp-bot glass mp-ui">
        <div class="mp-row"><span class="mp-when"></span></div>
        <div class="mp-slider"></div>
        <div class="mp-leg"><span class="l0"></span><i class="bar"></i><span class="l1"></span><button class="mp-info press" type="button" aria-label="About this layer" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M9 8v4.6M9 5.4v.1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></div>
      <div class="mp-run">${esc(fmtRun(grid.meta.run))}</div>
      </div>`;
    me.base = $('.mp-base'); me.fx = $('.mp-fx'); me.fieldCv = document.createElement('canvas'); me.smallCv = document.createElement('canvas');
    if (isStale(grid.meta.run, Date.now())) { const s = $('.mp-stale'); s.hidden = false; s.textContent = staleText(grid.meta.run, Date.now()); }
    // pins nearest the home base first (the middle of the box's spots when the base is elsewhere); a pin's spot screen goes back to this map
    const b = S.base(), all = pinsInBox(dbList(), grid.box, ratable), c = all.length ? { lon: all.reduce((a, q) => a + q.lon, 0) / all.length, lat: all.reduce((a, q) => a + q.lat, 0) / all.length } : {};
    me.pins = pinsInBox(dbList(), grid.box, ratable, b && inBox(b, grid.box) ? b : c).map(q => ({ ...q, href: q.href + '?from=map&box=' + me.boxKey }));
    measureStage();
    // the view the user left on this box; else zoomed on the home base when it lies in the box; else the whole box
    const cr = clearRect(), tb = { top: cr.y0 - 8, bot: H - cr.y1 - 8 }, kept = lastView.get(me.boxKey);
    me.view = kept ? V.makeView(grid.box, W, H, { ...kept, ...tb })
      : b && inBox(b, grid.box) ? V.focusView(grid.box, W, H, { lon: b.lon, lat: b.lat, deg: FOCUS_DEG, ...(BOX_UI[me.boxKey]?.focus || {}), ...tb })
      : V.makeView(grid.box, W, H, { ...c, ...tb });
    me.slider = mountSlider($('.mp-slider'), grid.meta, me.zone.tz, { hour: me.hr, onInput: h => { me.hr = h; onTime(); } });
    me.parts = makeParticles(me.fx, { box: grid.box, view: () => me.view, field: () => grid.at(me.hr), lum: (x, y) => lumAt(x, y), rect: () => ({ x0: 0, y0: 0, x1: W, y1: H }) });
    me.parts.resize(W, H, dpr);
    root.querySelectorAll('[data-box]').forEach(btn => btn.onclick = () => { if (btn.dataset.box !== me.boxKey) { history.replaceState(history.state, '', location.pathname + location.search + '#/map?box=' + btn.dataset.box + (me.layer === 'swell' ? '&layer=swell' : '')); load(btn.dataset.box); } });
    root.querySelectorAll('[data-layer]').forEach(btn => btn.onclick = () => setLayer(btn.dataset.layer));
    $('.mp-info').onclick = () => { capOpen = !capOpen; syncCap(); };
    wire();
    ro = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (w && h && (w !== W || h !== H)) { measureStage(); const cr = clearRect(); me.view = V.resizeView(me.view, W, H, cr.y0 - 8, H - cr.y1 - 8); draw(); settle(0); } });
    ro.observe(root);
    setLayer(me.layer, true);
  }

  function measureStage() {
    W = root.clientWidth; H = root.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
    me.base.width = Math.round(W * dpr); me.base.height = Math.round(H * dpr);
    me.parts?.resize(W, H, dpr);
  }
  // the part of the screen not under the bars: pins, marks and the readout live here
  function clearRect() {
    const r0 = root.getBoundingClientRect(), top = $('.mp-top').getBoundingClientRect(), bot = $('.mp-bot').getBoundingClientRect(), st = $('.mp-stale');
    return { x0: 0, y0: Math.max(top.bottom - r0.top + 8, st.hidden ? 0 : st.getBoundingClientRect().bottom - r0.top + 6), x1: W, y1: bot.top - r0.top - 8 };
  }
  const project = (lon, lat) => V.project(me.view, lon, lat);
  function lumAt(x, y) { if (!lum) return 1; const i = clamp((y / H * lumH) | 0, 0, lumH - 1) * lumW + clamp((x / W * lumW) | 0, 0, lumW - 1); return lum[i]; }

  // ---- drawing ----
  const planes = { key: '', arr: null };
  function fieldPlane() {
    const key = me.layer + ':' + me.hr + ':' + me.boxKey; if (planes.key === key) return planes.arr;
    const fr = me.grid.at(me.hr), n = me.grid.nx * me.grid.ny;
    let arr; if (me.layer === 'wind') { arr = new Float32Array(n); for (let i = 0; i < n; i++) arr[i] = Math.hypot(fr.u[i], fr.v[i]) * KN; } else arr = fr.swh.map((v, i) => (isGround(v, fr.swp[i], groundS(me.boxKey)) ? v : 0));   // wind sea (under GROUND_S) colours as no ground swell;   // a sea cell with no swell partition is the lowest step (no swell); land is the coastline's
    planes.key = key; planes.arr = arr; return arr;
  }
  function paintBase(withLum) {
    const c = me.base.getContext('2d'), box = me.grid.box, wind = me.layer === 'wind';
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = SEA; c.fillRect(0, 0, me.base.width, me.base.height);
    paintField(me.fieldCv, me.view, box, fieldPlane(), v => v / (wind ? WIND_MAX : SWELL_MAX));
    c.imageSmoothingEnabled = true; c.drawImage(me.fieldCv, 0, 0, me.base.width, me.base.height);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); extendPastBox(c, me.rings, me.view, project, (x, y) => V.unproject(me.view, x, y)); drawLand(c, me.rings, project);
    if (!wind) drawMarks(c, swellMarks(me.grid.at(me.hr), box, me.view, project, (r => ({ x0: r.x0 + 14, x1: r.x1 - 14, y0: r.y0, y1: r.y1 }))(clearRect()), 46, pinRects(layoutNow()), (lo, la) => onLand(me.rings, lo, la), groundS(me.boxKey)));
    if (withLum && wind) {   // luminance under every stroke, at a quarter of the resolution
      lumW = Math.ceil(W / 4); lumH = Math.ceil(H / 4); me.smallCv.width = lumW; me.smallCv.height = lumH;
      const sc = me.smallCv.getContext('2d', { willReadFrequently: true }); sc.drawImage(me.base, 0, 0, lumW, lumH);
      const d = sc.getImageData(0, 0, lumW, lumH).data; lum = new Float32Array(lumW * lumH);
      for (let i = 0; i < lum.length; i++) lum[i] = .2126 * LUMLUT[d[i * 4]] + .7152 * LUMLUT[d[i * 4 + 1]] + .0722 * LUMLUT[d[i * 4 + 2]];
    }
  }
  const layoutNow = () => layoutPins(me.pins, project, clearRect(), { measure });
  const pinRects = pl => pl.flatMap(q => [{ x: q.x - 10, y: q.y - 10, w: 20, h: 20 }, ...(q.label ? [{ x: q.x + q.label.x, y: q.y + q.label.y, w: q.label.w, h: 22 }] : [])]);
  function drawPins() {
    $('.mp-pins').innerHTML = pinHtml(layoutNow(), esc);
    if (me.at) placeReadout();
  }
  function draw(withLum = false) { paintBase(withLum); drawPins(); }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (alive && me.grid) draw(false); }); };
  // after a gesture or a resize: the luminance map, then the wind restarts for the new view
  function settle(ms = 160) { clearTimeout(settleT); settleT = setTimeout(() => { if (!alive || !me.grid) return; paintBase(true); if (me.layer === 'wind') me.parts.reset(); }, ms); }

  // ---- state ----
  function whenText() { const ms = validMs(me.grid.meta.run, me.hr); $('.mp-when').innerHTML = `${esc(fmtLocal(ms, me.zone.tz))} <small>${esc(me.zone.zone)}</small>`; }
  function legend() {
    const wind = me.layer === 'wind'; $('.mp-leg .bar').style.background = gradientCss(9);
    $('.mp-leg .l0').textContent = '0'; $('.mp-leg .l1').textContent = wind ? U.speedTxt(WIND_MAX) : U.hu(SWELL_MAX);
    root.querySelectorAll('[data-layer]').forEach(b => b.setAttribute('aria-pressed', b.dataset.layer === me.layer));
  }
  function syncCap() { const c = $('.mp-cap'); c.hidden = !capOpen; c.textContent = typeof CAP[me.layer] === 'function' ? CAP[me.layer](groundS(me.boxKey)) : CAP[me.layer]; c.style.bottom = (root.clientHeight - $('.mp-bot').offsetTop + 8) + 'px'; $('.mp-info').setAttribute('aria-expanded', capOpen); }
  function setLayer(l, first) {
    me.layer = l; hideReadout(); whenText(); legend(); syncCap(); planes.key = '';
    paintBase(true); drawPins();
    if (l === 'wind') me.parts.reset(); else me.parts.stop();
    if (!first) { const q = location.hash.split('?')[1] || '', pp = new URLSearchParams(q); pp.set('layer', l); history.replaceState(history.state, '', location.pathname + location.search + '#/map?' + pp); }
  }
  function onTime() {
    whenText(); planes.key = ''; paintBase(true); if (me.at) refreshReadout();
    if (me.layer === 'wind' && stillMode()) me.parts.reset();   // static streamlines follow the hour; the live strokes pick the new field up by themselves
  }

  // ---- readout ----
  const readEl = () => $('.mp-read'), markEl = () => $('.mp-mark');
  function refreshReadout() { const s = me.grid.sampleAt(me.hr, me.at.lon, me.at.lat), t = readoutText(me.layer, s, groundS(me.boxKey)); if (t == null) return hideReadout(); readEl().textContent = t; placeReadout(); }
  function placeReadout() {
    const [x, y] = project(me.at.lon, me.at.lat), el = readEl(), mk = markEl(), r = clearRect();
    el.hidden = false; mk.hidden = false; mk.style.left = x + 'px'; mk.style.top = y + 'px';
    const w = el.offsetWidth, h = el.offsetHeight; el.style.left = clamp(x - w / 2, 10, W - 10 - w) + 'px';
    el.style.top = clamp(y - h - 22, r.y0, r.y1 - h) + 'px';
  }
  function hideReadout() { me.at = null; if (readEl()) { readEl().hidden = true; markEl().hidden = true; } }
  function tap(x, y) {
    if (capOpen) { capOpen = false; syncCap(); }
    const [lon, lat] = V.unproject(me.view, x, y); if (onLand(me.rings, lon, lat)) return hideReadout(); me.at = { lon, lat }; refreshReadout();
  }

  // ---- gestures: one finger pans, two pinch, wheel zooms, a short still touch reads the point ----
  function wire() {
    const ptrs = new Map(); let pinch = null;
    const pos = e => { const r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = e => {
      if (e.target.closest('.mp-ui, .mp-read')) return;
      const q = pos(e); ptrs.set(e.pointerId, { ...q, x0: q.x, y0: q.y, t: performance.now(), moved: false, pin: !!e.target.closest('.pin') });
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; for (const v of ptrs.values()) v.moved = true; }
    };
    const move = e => {
      const pt = ptrs.get(e.pointerId); if (!pt) return; const q = pos(e);
      if (ptrs.size === 2 && pinch) {
        pt.x = q.x; pt.y = q.y; const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        me.view = V.panBy(V.zoomAt(me.view, d / pinch.d, mx, my), mx - pinch.mx, my - pinch.my); pinch = { d, mx, my }; hideReadout(); schedule(); settle(); return;
      }
      if (!pt.moved && Math.hypot(q.x - pt.x0, q.y - pt.y0) < 8) return;
      if (!pt.moved) { pt.moved = true; pt.x = pt.x0; pt.y = pt.y0; try { root.setPointerCapture(e.pointerId); } catch { /* gone */ } }
      me.view = V.panBy(me.view, q.x - pt.x, q.y - pt.y); pt.x = q.x; pt.y = q.y; hideReadout(); schedule(); settle();
    };
    const up = e => {
      const pt = ptrs.get(e.pointerId); if (!pt) return; ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
      if (!pt.moved && !pt.pin && e.type === 'pointerup' && performance.now() - pt.t < 600) tap(pt.x0, pt.y0);
    };
    const wheel = e => { if (e.target.closest('.mp-ui')) return; e.preventDefault(); const q = pos(e); me.view = V.zoomAt(me.view, Math.exp(-e.deltaY * .0015), q.x, q.y); hideReadout(); schedule(); settle(); };
    root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    root.addEventListener('wheel', wheel, { passive: false });
    root.addEventListener('dblclick', e => { if (e.target.closest('.mp-ui, .pin')) return; const q = pos(e); me.view = V.zoomAt(me.view, 2, q.x, q.y); hideReadout(); schedule(); settle(); });
  }
  function keepView() { if (me.view && me.boxKey) lastView.set(me.boxKey, V.viewState(me.view)); }
  // test and measurement handle
  root.__map = { me, stats: () => me.parts?.stats || [] };
  load(mapBoxKey(p, S.isIsraelBase()));
  return { destroy() { keepView(); alive = false; cancelAnimationFrame(raf); clearTimeout(settleT); clearTimeout(seenT); me.parts?.destroy(); me.slider?.destroy(); ro?.disconnect(); cleanups.forEach(f => f()); root.remove(); } };
}

export const map = {
  mount(app, p) { teardown(); document.querySelector('meta[name="theme-color"]')?.setAttribute('content', SEA); document.body.classList.add('scrolled'); page = createPage(app, p); },
  unmount: teardown,
  update() { /* nothing here follows the forecast store */ },
  resize() { /* the page watches its own size */ },
};
