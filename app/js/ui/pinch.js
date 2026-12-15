// Pinch (owner, v54: "let it also be by pinch"): two fingers pinching together on a chart card = Whole day, spreading apart =
// Detail; the same two states as the Zoom switch, no continuous zoom. One switch per gesture, the moment a threshold is crossed.
export const PINCH_IN = 0.8, PINCH_OUT = 1.25;
// Pure: startDist and curDist are the finger distances (or any two values with the same ratio). Returns the zoom to go to, or
// null when nothing changes (inside the thresholds, or already in that state).
export function pinchStep(startDist, curDist, zoom) {
  if (!(startDist > 0) || !(curDist >= 0)) return null;
  const r = curDist / startDist;
  if (r <= PINCH_IN) return zoom === 'day' ? null : 'day';
  if (r >= PINCH_OUT) return zoom === 'detail' ? null : 'detail';
  return null;
}
const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
// Wires el (a chart card) for a two-finger pinch. opts: get() the current zoom; set(z) switches it (called at most once per
// gesture); start() when the second finger lands (the caller keeps what a pinch must not disturb, e.g. a card's scroll
// position); end() when the pinch is over (fingers up, or the switch redrew the card).
// Paths: Touch Events carry the measure (two touches inside el; touchmove is non-passive so a pinch is not also a page zoom or
// scroll); WebKit gesturestart / gesturechange (e.scale) does the same for iOS Safari, where touch-action alone cannot stop the
// page zoom. Both share one "done" flag, so a gesture switches once whichever path sees the threshold first.
export function bindPinch(el, { get, set, start = () => {}, end = () => {} }) {
  let d0 = 0, done = false, live = false;
  const inEl = t => el.contains(t.target);
  const begin = () => { if (!live) { live = true; done = false; start(); } };
  const finish = () => { if (live) { live = false; end(); } d0 = 0; };
  const fire = z => { if (done || !z) return; done = true; set(z); };
  const pair = e => { const ts = [...e.touches].filter(inEl); return ts.length >= 2 ? [ts[0], ts[1]] : null; };
  el.addEventListener('touchstart', e => {
    const p = pair(e); if (!p) return;
    d0 = dist(p[0], p[1]); begin();
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    const p = pair(e); if (!p) return;
    if (e.cancelable) e.preventDefault();   // two fingers are a pinch, never a scroll or the browser's page zoom
    if (!d0) { d0 = dist(p[0], p[1]); begin(); return; }
    if (!done) fire(pinchStep(d0, dist(p[0], p[1]), get()));
  }, { passive: false });
  const up = e => { if (e.touches.length < 2) finish(); };
  el.addEventListener('touchend', up, { passive: true });
  el.addEventListener('touchcancel', up, { passive: true });
  el.addEventListener('gesturestart', e => { e.preventDefault(); begin(); }, { passive: false });
  el.addEventListener('gesturechange', e => { e.preventDefault(); if (!done) fire(pinchStep(1, e.scale, get())); }, { passive: false });
  el.addEventListener('gestureend', e => { e.preventDefault(); finish(); }, { passive: false });
}
