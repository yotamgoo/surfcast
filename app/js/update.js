// Getting a new release on screen (owner: the cache-first shell kept showing an old version for hours).
// The service worker serves the shell network-first (sw.js); this side keeps sw.js itself fresh and, when a new worker takes
// over a page that was already open (a tab resumed from memory), reloads that page once, at a safe moment.
// BUILD is the release shown in the footer; it must equal the number in sw.js CACHE (tests/sw.test.mjs checks).
export const BUILD = 'v31';

// Pure: may the page reload now for a new worker? Only when a worker controlled the page before (not the first install), at
// most once per 30 s (no loop if something keeps swapping workers), never while a sheet is open or the user is dragging.
export const RELOAD_GAP_MS = 30e3;
export function reloadOk({ hadController, lastReload = 0, now = Date.now(), sheetOpen = false, dragging = false }) {
  if (!hadController) return false;
  if (now - lastReload < RELOAD_GAP_MS) return false;
  return !sheetOpen && !dragging;
}

// Pure: does the page need the new worker's release? The worker answers 'version' with its cache name.
export const stale = (build, cacheName) => !!cacheName && cacheName !== 'surfcast-shell-' + build;

const KEY = 'surfcast.swreload';
export function watchUpdates() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const sw = navigator.serviceWorker, hadController = !!sw.controller;
  let pending = false, dragging = false;
  addEventListener('pointerdown', () => { dragging = true; }, true);
  addEventListener('pointerup', () => { dragging = false; tryReload(); }, true);
  addEventListener('pointercancel', () => { dragging = false; }, true);
  function tryReload() {
    if (!pending) return;
    let last = 0; try { last = +sessionStorage.getItem(KEY) || 0; } catch { /* private mode */ }
    const sheetOpen = !!document.querySelector('#sheet-root.open');
    if (!reloadOk({ hadController, lastReload: last, sheetOpen, dragging })) {
      if (!hadController || (!sheetOpen && !dragging)) pending = false;   // first install, or reloaded moments ago: drop it; else wait
      return;
    }
    pending = false;
    try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* reload anyway */ }
    location.reload();
  }
  // a new worker took over: reload only if it carries a different release than this page (a page that loaded through the
  // network-first shell is usually current already)
  sw.addEventListener('message', e => { if (e.data && e.data.version && stale(BUILD, e.data.version)) { pending = true; tryReload(); } });
  sw.addEventListener('controllerchange', () => { sw.controller?.postMessage('version'); });
  setInterval(tryReload, 2000);   // a reload held back by an open sheet or a drag happens once that ends
  const check = reg => reg && reg.update().catch(() => {});
  addEventListener('load', () => {
    sw.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      check(reg);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(reg); });
    }).catch(() => {});
  });
}
