// Micro-animations, kept apart from the screens: one MutationObserver on #app notices what a render put on screen and adds the
// motion from outside, so board.js, spot.js and long.js are not touched. All of it is off under prefers-reduced-motion, and the
// entry motion (rise, settle, draw-in) also under ?shot=1 so screenshots never catch a card half way.
//   rise    cards rise and fade in with a small stagger when a screen first renders (CSS .rise)
//   settle  the hero's score and hours settle in once (CSS .settle)
//   draw    a chart card's lines draw in once, when the card first scrolls into view (CSS .dr0 / .dr1; a stroke-dash, the one
//           property here that is not transform or opacity)
//   thumb   the selected segment's thumb slides to the new choice, also across a full re-render (CSS .thumb)
//   disc    the satellite card's two ring markers turn the short way to their new bearings
//   pill    a value pill cross-fades when the marker reads another hour (not while scrolling fast)
// "Once" is kept outside the DOM, per screen (route name + id), so a re-render (data arriving, the hourly refresh, a tapped day)
// never replays it; a render inside the entry window carries on from where the animation is (negative delay).
const html = document.documentElement;
export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const RISE_MS = 340, STAGGER = 45, STAGGER_MAX = 5, WINDOW = 700;
const RISE = '.page > .card, .page > .trk2 > .card, .page > .strip, .page > .ctl, .page > .views, .page > .cap, .page > .openbtn';
const SETTLE = '.band .hero .win, .band .hero .score > b, .band .hero .bw > b:not(.msg)';
export const LINES = 'svg.tracks:not(.gut) path[fill="none"][stroke-linecap="round"]', AREAS = 'svg.tracks:not(.gut) path[fill^="url("], svg.tracks:not(.gut) path[fill-opacity]';   // filled shapes fade in beside the line; they are never dashed

let app = null, st = null;
const fresh = key => ({ key, rise: { t0: null }, segs: new Map(), drawn: new Set(), disc: st?.disc || null });
// called by the router before a screen mounts; the same screen again (boot renders it twice) keeps its state
export function enterScreen(hash) {
  const key = String(hash || '').replace(/^#/, '').split('?')[0] || '/';
  if (!st || st.key !== key) st = fresh(key);
}

function rise() {
  if (!st.rise || reduced() || html.dataset.shot) return;
  if (app.querySelector('[aria-busy="true"]')) return;   // a skeleton: the content rises when it arrives
  const now = performance.now(); if (st.rise.t0 == null) st.rise.t0 = now;
  const el = now - st.rise.t0;
  if (el > WINDOW) { st.rise = null; return; }
  const put = (e, delay) => { if (e.classList.contains('rise') || e.classList.contains('settle')) return; e.style.setProperty('--rd', `${delay - el}ms`); };
  app.querySelectorAll(RISE).forEach((e, i) => { if (!e.classList.contains('rise')) { put(e, Math.min(i, STAGGER_MAX) * STAGGER); e.classList.add('rise'); } });
  app.querySelectorAll(SETTLE).forEach(e => { if (!e.classList.contains('settle')) { put(e, 120); e.classList.add('settle'); } });
}

// ---------- segments: one thumb that slides ----------
const rect = b => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight });
const setThumb = (th, r) => { th.style.width = r.w + 'px'; th.style.height = r.h + 'px'; th.style.transform = `translate(${r.x}px, ${r.y}px)`; };
const segKey = seg => seg.getAttribute('aria-label') || '';
function moveThumb(seg) {
  const th = seg.querySelector(':scope > .thumb'), on = seg.querySelector('button[aria-pressed="true"]'); if (!th) return;
  th.hidden = !on; if (!on) return;
  const r = rect(on); setThumb(th, r); st?.segs.set(segKey(seg), r);
}
function segs() {
  app.querySelectorAll('.seg:not(.has-thumb)').forEach(seg => {
    const on = seg.querySelector('button[aria-pressed="true"]'); if (!on) return;
    const th = document.createElement('i'); th.className = 'thumb'; th.setAttribute('aria-hidden', 'true');
    seg.classList.add('has-thumb'); seg.prepend(th);
    const prev = st.segs.get(segKey(seg)), r = rect(on);
    setThumb(th, prev && !reduced() ? prev : r); st.segs.set(segKey(seg), r);
    if (prev && !reduced() && (prev.x !== r.x || prev.w !== r.w)) { th.getBoundingClientRect(); th.classList.add('slide'); setThumb(th, r); }   // a re-rendered segment: from the old choice to the new
    else requestAnimationFrame(() => th.classList.add('slide'));   // from now on a change slides
  });
}

// ---------- chart lines draw in once, when the card first appears ----------
let io = null;
function draws() {
  if (reduced() || html.dataset.shot || !('IntersectionObserver' in window)) return;
  io ||= new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const c = e.target; io.unobserve(c); c._k && c._st?.drawn.add(c._k);
    c.classList.remove('dr0'); c.classList.add('dr1');
    setTimeout(() => { c.classList.remove('dr1'); c.querySelectorAll('[data-ln],[data-ar]').forEach(p => { p.removeAttribute('data-ln'); p.removeAttribute('data-ar'); p.removeAttribute('pathLength'); }); }, 1100);
  }), { threshold: 0.3 });
  app.querySelectorAll('.trkc').forEach((c, i) => {
    if (c._dr) return; c._dr = 1;
    const lines = c.querySelectorAll(LINES); if (!lines.length) return;
    const k = `${st.key}|${c.dataset.k || i}`; if (st.drawn.has(k)) return;
    lines.forEach(p => { p.setAttribute('pathLength', '1'); p.setAttribute('data-ln', ''); });
    c.querySelectorAll(AREAS).forEach(p => p.setAttribute('data-ar', ''));
    c._k = k; c._st = st; c.classList.add('dr0'); io.observe(c);
  });
}

// ---------- the satellite card's markers turn to their new bearings ----------
const ang = g => (g ? parseFloat(g.getAttribute('transform').slice(7)) : null);   // "rotate(123.4)"
function spin(g, from, to, final) {
  const t0 = performance.now(), D = 420, d = to - from, ease = p => 1 - Math.pow(1 - p, 3);
  const step = t => { const p = Math.min(1, (t - t0) / D); g.setAttribute('transform', p < 1 ? `rotate(${(from + d * ease(p)).toFixed(2)})` : final); if (p < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function disc() {
  const d = app.querySelector('#sat .satd'); if (!d || d._rot) return; d._rot = 1;
  const gs = [...d.querySelectorAll('svg > g[transform^="rotate("]')], sw = gs.find(g => g.hasAttribute('fill')), wd = gs.find(g => !g.hasAttribute('fill'));
  const cur = { key: st.key, sw: ang(sw), wd: ang(wd) }, prev = st.disc; st.disc = cur;
  if (!prev || prev.key !== cur.key || reduced()) return;
  for (const [k, g] of [['sw', sw], ['wd', wd]]) {
    if (!g || prev[k] == null || cur[k] == null) continue;
    const delta = ((cur[k] - prev[k] + 540) % 360) - 180;   // the short way round
    if (Math.abs(delta) > 0.5) spin(g, cur[k] - delta, cur[k], g.getAttribute('transform'));
  }
}

// ---------- value pills cross-fade ----------
function pill(p, r) {
  if (!r.removedNodes.length || reduced() || p.hidden) return;   // the first text of a card is not a change
  const now = performance.now(), gap = now - (p._t || 0); p._t = now;
  if (gap > 250 && p.animate) p.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.23, 1, .32, 1)' });   // a fast scroll changes it every frame: no blinking
}

function flush() { if (!st) return; rise(); segs(); draws(); disc(); }
export function initMotion(el) {
  app = el; st ||= fresh('/');
  new MutationObserver(recs => {
    let structural = false;
    for (const r of recs) {
      if (r.type === 'attributes') { const s = r.target.closest?.('.seg'); if (s) moveThumb(s); continue; }
      if (r.target.classList?.contains('vpill')) { pill(r.target, r); continue; }
      for (const n of r.addedNodes) if (n.nodeType === 1) { structural = true; break; }
    }
    if (structural) flush();
  }).observe(app, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
}
