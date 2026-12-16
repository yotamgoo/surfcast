// Wind particles on a 2D canvas: short strokes carried by the u/v plane at the slider's hour, fading trails. fps cap 30; paused while the
// tab is hidden or the page is left (destroy); OFF under prefers-reduced-motion and when <html> has data-shot: static arrowed streamlines
// are drawn instead. Stroke colour follows the pixels under it (lum(x, y) = luminance of the base layer there): ink on pale, white on deep.
import { bilOf } from './grid.js';
import { strokeOn } from './swell.js';
export const HALO = { w: 3.4, onInk: .5, onWhite: .32 }, STROKE = { ink: .88, white: .95 };
export const FPS = 30, STEP_MS = 1000 / FPS - 2;
export const stillMode = (win = typeof window !== 'undefined' ? window : null) => !!win && (!!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !!win.document?.documentElement.dataset.shot);
export const countFor = (W, H) => Math.min(2000, Math.round(W * H / 205));

export function makeParticles(cv, { box, view, field, lum, rect }) {
  // view(): current view; field(): { u, v } planes at the slider's hour; lum(x, y) -> relative luminance; rect(): clear area { x0, y0, x1, y1 }
  let ctx = null, W = 0, H = 0, dpr = 1, NP = 0, P = new Float32Array(0), raf = 0, last = 0, running = false;
  const ft = [], hid = () => typeof document !== 'undefined' && document.hidden;
  const sample = (x, y, v, f) => { const lon = v.lonC + (x - v.W / 2) / (v.kx * v.s), lat = v.latC - (y - v.H / 2) / v.s; return [bilOf(box, f.u, lon, lat), bilOf(box, f.v, lon, lat)]; };
  const spawn = (i, v, f) => {
    const r = rect(); let x, y, k = 0, u;
    do { x = r.x0 + Math.random() * (r.x1 - r.x0); y = r.y0 + Math.random() * (r.y1 - r.y0); u = sample(x, y, v, f)[0]; k++; } while (k < 6 && u !== u);
    P[i * 4] = x; P[i * 4 + 1] = y; P[i * 4 + 2] = 0; P[i * 4 + 3] = 50 + Math.random() * 60;
  };
  const size = (w, h, d) => { W = w; H = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); ctx = cv.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); NP = countFor(w, h); P = new Float32Array(NP * 4); };
  const clear = () => ctx && (ctx.setTransform(1, 0, 0, 1, 0, 0), ctx.clearRect(0, 0, cv.width, cv.height), ctx.setTransform(dpr, 0, 0, dpr, 0, 0));
  function step() {
    const t0 = performance.now(), v = view(), f = field(), r = rect(), kpx = .52 * Math.min(2, Math.max(.6, v.s / 70));
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.07)'; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
    const ink = new Path2D(), white = new Path2D();
    for (let i = 0; i < NP; i++) {
      const x = P[i * 4], y = P[i * 4 + 1], [u, vv] = sample(x, y, v, f);
      if (u !== u || ++P[i * 4 + 2] > P[i * 4 + 3] || y < r.y0 || y > r.y1 || x < r.x0 || x > r.x1) { spawn(i, v, f); continue; }
      const nx = x + u * kpx, ny = y - vv * kpx;
      const pth = strokeOn(lum(x, y)) === 'ink' ? ink : white; pth.moveTo(x, y); pth.lineTo(nx, ny);
      P[i * 4] = nx; P[i * 4 + 1] = ny;
    }
    // each stroke sits on a soft halo of the opposite tone, so it reads even where the field is mid-blue (see HALO in the tests' contrast check)
    ctx.lineWidth = HALO.w; ctx.strokeStyle = `rgba(255,255,255,${HALO.onInk})`; ctx.stroke(ink); ctx.strokeStyle = `rgba(14,23,48,${HALO.onWhite})`; ctx.stroke(white);
    ctx.lineWidth = 1.4; ctx.strokeStyle = `rgba(14,23,48,${STROKE.ink})`; ctx.stroke(ink); ctx.strokeStyle = `rgba(255,255,255,${STROKE.white})`; ctx.stroke(white);
    ft.push(performance.now() - t0);
  }
  const loop = t => { raf = requestAnimationFrame(loop); if (t - last < STEP_MS) return; last = t; step(); };
  const onVis = () => (hid() ? halt() : run());
  function run() { if (running || stillMode() || hid() || !ctx) return; running = true; raf = requestAnimationFrame(loop); }
  function halt() { running = false; cancelAnimationFrame(raf); }
  // static arrowed streamlines for reduced motion and screenshots
  function drawStill() {
    clear(); const v = view(), f = field(), r = rect();
    ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (let y = r.y0 + 8, row = 0; y < r.y1; y += 28, row++) for (let x = r.x0 + 12 + (row % 2) * 14; x < r.x1 - 8; x += 28) {
      let px = x, py = y; if (sample(px, py, v, f)[0] !== sample(px, py, v, f)[0]) continue;
      const white = strokeOn(lum(x, y)) === 'white', col = white ? 'rgba(255,255,255,.92)' : 'rgba(14,23,48,.72)';
      ctx.strokeStyle = ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(px, py); let lx = px, ly = py;
      for (let s = 0; s < 7; s++) { const [u, vv] = sample(px, py, v, f); if (u !== u) break; const m = Math.hypot(u, vv) || 1; lx = px; ly = py; px += u / m * 3.4; py -= vv / m * 3.4; ctx.lineTo(px, py); }
      const halo = white ? `rgba(14,23,48,${HALO.onWhite})` : `rgba(255,255,255,${HALO.onInk})`;   // the same halo as the live strokes
      ctx.strokeStyle = halo; ctx.lineWidth = HALO.w; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.stroke(); const a = Math.atan2(py - ly, px - lx);
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 5 * Math.cos(a - .5), py - 5 * Math.sin(a - .5)); ctx.lineTo(px - 5 * Math.cos(a + .5), py - 5 * Math.sin(a + .5)); ctx.closePath();
      ctx.strokeStyle = halo; ctx.lineWidth = HALO.w; ctx.stroke(); ctx.fillStyle = col; ctx.fill();
    }
  }
  document.addEventListener('visibilitychange', onVis);
  return {
    stats: ft, resize: size,
    // (re)start for the current view: scatter the particles, warm the trails, run
    reset() {
      halt(); clear(); if (!ctx) return;
      if (stillMode()) { drawStill(); return; }
      const v = view(), f = field(); for (let i = 0; i < NP; i++) { spawn(i, v, f); P[i * 4 + 2] = Math.random() * P[i * 4 + 3]; }
      for (let k = 0; k < 70; k++) step(); ft.length = 0; run();
    },
    stop() { halt(); clear(); },
    pause: halt, resume: run,
    destroy() { halt(); document.removeEventListener('visibilitychange', onVis); },
  };
}
