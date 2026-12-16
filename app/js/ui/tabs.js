// The bottom tab bar: a floating frosted capsule, icon over label. Present on every screen; the active tab comes from the
// route (js/route.js). It hides while the on-screen keyboard is up (a text field has focus).
import { TABS } from '../route.js';

const svg = d => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const TAB_ICON = {
  home: svg('<path d="M3.5 10.8 12 3.8l8.5 7v8.2a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5.8H9.2v5.8H5A1.5 1.5 0 0 1 3.5 19z"/>'),
  search: svg('<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.6 4.6"/>'),
  long: svg('<rect x="3.5" y="4.8" width="17" height="15.7" rx="3.5"/><path d="M3.5 10h17M8 2.8v3.8M16 2.8v3.8"/>'),
  settings: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>'),
};

export const barHtml = active => `<nav class="tabbar" aria-label="Main" style="--i:${Math.max(0, TABS.findIndex(t => t.id === active))}"><i class="lens" aria-hidden="true"></i>${TABS.map(t =>
  `<a class="tab press" href="${t.href}" data-tab="${t.id}"${t.id === active ? ' aria-current="page"' : ''}>${TAB_ICON[t.id]}<span>${t.label}</span></a>`).join('')}</nav>`;

let bar = null;
export function mountTabs() {
  if (bar) return;
  document.body.insertAdjacentHTML('beforeend', barHtml('home'));
  bar = document.querySelector('.tabbar');
  requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add('go')));   // the lens slides from now on, never on the first paint
  // the keyboard is up while a text field has focus: the bar steps aside (a tap on Cancel or outside brings it back)
  const typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(button|checkbox|radio|submit|reset)$/.test(a.type))); };
  const sync = () => document.documentElement.toggleAttribute('data-kb', typing());
  document.addEventListener('focusin', sync);
  document.addEventListener('focusout', () => setTimeout(sync, 60));   // a re-render that refocuses the field must not flash the bar
}
export function setActiveTab(id) {
  bar?.toggleAttribute('data-none', id == null);   // no tab selected (a map opened by a direct link): the lens is hidden
  bar?.style.setProperty('--i', Math.max(0, TABS.findIndex(t => t.id === id)));
  bar?.querySelectorAll('[data-tab]').forEach(a => { if (a.dataset.tab === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
