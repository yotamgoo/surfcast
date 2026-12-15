// Settings (#/settings): a plain screen. One section for now, Appearance: the two choices the old sheet offered, same wording,
// same preference (prefs.look), applied at once.
import * as S from '../store.js';
import { setLook, currentLook, applySky } from '../sky.js';
import { ICON } from './kit.js';

export const LOOKS = [{ id: 'light', name: 'Light', note: 'The day colours at every hour' },
  { id: 'sky', name: 'Follow time of day', note: 'A darker band at night, dawn and dusk' }];
// the one place the preference is written: used by the Settings screen and by tests
export function chooseLook(id) { S.prefs.look = id === 'sky' ? 'sky' : 'light'; S.savePrefs(); setLook(S.prefs.look); }

export const lookSection = cur => `<section class="card setc"><h2>Appearance</h2><div class="bases" role="radiogroup" aria-label="Appearance">${LOOKS.map(l =>
  `<button class="press" type="button" role="radio" aria-checked="${l.id === cur}" data-lookpick="${l.id}"><span><b>${l.name}</b><small>${l.note}</small></span>${l.id === cur ? ICON.check : ''}</button>`).join('')}</div></section>`;

let app = null;
function render() {
  app.innerHTML = `<main class="page plain">
    ${lookSection(currentLook())}
    <!-- Units: a second section (<section class="card setc"><h2>Units</h2>...) goes here, below Appearance. -->
  </main>`;
  app.querySelectorAll('[data-lookpick]').forEach(b => b.onclick = () => { chooseLook(b.dataset.lookpick); render(); });
}
export const settings = {
  mount(el) { app = el; applySky(null); document.body.classList.add('scrolled'); document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#FFFFFF'); render(); },   // no title, no band: the page colour all the way up
  update() { /* nothing here depends on the forecast */ },
  resize() { },
};
