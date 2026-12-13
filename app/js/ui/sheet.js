// One bottom sheet for everything that lives "one tap away" (why, sources, win/risk, how it works).
import { $, icon } from './dom.js';

let onClose = null, lastFocus = null;
const wrap = () => $('#sheetWrap');

export const isOpen = () => document.body.classList.contains('open');

export function openSheet(content, label = 'Details', cb = null) {
  const body = $('#sheetBody');
  body.textContent = ''; body.append(content);
  $('#sheet').setAttribute('aria-label', label);
  lastFocus = document.activeElement;
  onClose = cb;
  $('#sheet').scrollTop = 0;
  document.body.classList.add('open');
  wrap().setAttribute('aria-hidden', 'false');
  setTimeout(() => $('#sheetClose').focus({ preventScroll: true }), 60);
}
export function closeSheet() {
  if (!isOpen()) return;
  const sh = $('#sheet'); sh.style.transform = '';
  document.body.classList.remove('open');
  wrap().setAttribute('aria-hidden', 'true');
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  const cb = onClose; onClose = null; if (cb) cb();
}

export function initSheet() {
  $('#sheetClose').innerHTML = icon('close');
  $('#scrim').addEventListener('click', closeSheet);
  $('#sheetClose').addEventListener('click', closeSheet);
  addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  // drag to dismiss from the grabber: follows the finger, a flick or 90 px closes it, upward drag resists
  const g = $('#grab'), sh = $('#sheet'); let y0 = 0, t0 = 0, dy = 0, on = false;
  g.addEventListener('pointerdown', e => { on = true; y0 = e.clientY; t0 = performance.now(); dy = 0; g.setPointerCapture(e.pointerId); sh.style.transition = 'none'; });
  g.addEventListener('pointermove', e => { if (!on) return; dy = e.clientY - y0; sh.style.transform = `translateY(${dy > 0 ? dy : dy * 0.15}px)`; });
  const end = () => { if (!on) return; on = false; sh.style.transition = '';
    const v = dy / Math.max(1, performance.now() - t0); if (dy > 90 || v > 0.45) closeSheet(); else sh.style.transform = ''; };
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
}
