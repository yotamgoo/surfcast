// Settings (#/settings): a plain screen. Two sections, Appearance and Units. Appearance: the two choices the old sheet offered, same wording,
// same preference (prefs.look), applied at once.
import * as S from '../store.js';
import { setLook, currentLook, applySky } from '../sky.js';
import { ICON } from './kit.js';
import * as U from '../units.js';

export const LOOKS = [{ id: 'light', name: 'Light', note: 'The day colours at every hour' },
  { id: 'sky', name: 'Follow time of day', note: 'A darker band at night, dawn and dusk' }];
// the one place the preference is written: used by the Settings screen and by tests
export function chooseLook(id) { S.prefs.look = id === 'sky' ? 'sky' : 'light'; S.savePrefs(); setLook(S.prefs.look); }

export const lookSection = cur => `<section class="card setc"><h2>Appearance</h2><div class="bases" role="radiogroup" aria-label="Appearance">${LOOKS.map(l =>
  `<button class="press" type="button" role="radio" aria-checked="${l.id === cur}" data-lookpick="${l.id}"><span><b>${l.name}</b><small>${l.note}</small></span>${l.id === cur ? ICON.check : ''}</button>`).join('')}</div></section>`;

// Units: three rows, each a label and a small segmented control, applied at once (prefs.height / wind / temp, see units.js)
export const UNIT_ROWS = [{ key: 'height', label: 'Height', opts: [['m', 'm'], ['ft', 'ft']] },
  { key: 'wind', label: 'Wind', opts: [['kn', 'kn'], ['km/h', 'km/h'], ['mph', 'mph']] },
  { key: 'temp', label: 'Temperature', opts: [['C', '°C'], ['F', '°F']] }];
// the one place a unit is written: used by the Settings screen and by tests
export function chooseUnit(key, val) {
  const next = U.fromPrefs({ ...S.prefs, [key]: val });
  S.prefs.height = next.height; S.prefs.wind = next.wind; S.prefs.temp = next.temp; S.savePrefs(); U.setUnits(next);
  if (S.state.data) S.rebuild();   // texts built from the forecast (why lines) carry units
}
export const unitsSection = cur => `<section class="card setc"><h2>Units</h2>${UNIT_ROWS.map(r => `<div class="urow"><span id="u-${r.key}">${r.label}</span><div class="seg" role="group" aria-labelledby="u-${r.key}">${r.opts.map(([v, t]) =>
  `<button class="press" type="button" aria-pressed="${cur[r.key] === v}" data-unit="${r.key}" data-val="${v}">${t}</button>`).join('')}</div></div>`).join('')}</section>`;

// the map is reached from here and from its row on Home (v66): two views, each says it once
export const mapSection = () => `<section class="card setc"><div class="bases"><a class="mapro press" href="#/map"><span><b>Map</b></span>${ICON.chev}</a></div></section>`;

let app = null;
function render() {
  app.innerHTML = `<main class="page plain">
    ${lookSection(currentLook())}
    ${unitsSection(U.getUnits())}
    ${mapSection()}
  </main>`;
  app.querySelectorAll('[data-lookpick]').forEach(b => b.onclick = () => { chooseLook(b.dataset.lookpick); render(); });
  app.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => { chooseUnit(b.dataset.unit, b.dataset.val); render(); });
}
export const settings = {
  mount(el) { app = el; applySky(null); document.body.classList.add('scrolled'); document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#FFFFFF'); render(); },   // no title, no band: the page colour all the way up
  update() { /* nothing here depends on the forecast */ },
  resize() { },
};
