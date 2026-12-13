// Settings, add a spot by coordinates + facing, and "how it works" (the one place with sentences).
import { prefs, savePrefs, base, state, dataStatus } from '../store.js';
import { BASES, driveMin } from '../travel.js';
import { makeSpot, userSpots, saveUserSpots } from '../spots.js';
import { h, s, icon, drive, clamp, wrap } from './dom.js';

const head = (nav, ic, title) => h('header', { class: 'top' },
  h('button', { class: 'icon', 'aria-label': 'Back', onclick: () => nav.back(), html: icon('back') }),
  h('h1', {}, h('span', { class: 'h1ic', html: icon(ic) }), title));

const seg = (label, opts, cur, on) => h('div', { class: 'seg txt', role: 'radiogroup', 'aria-label': label },
  ...opts.map(([v, t]) => h('button', { role: 'radio', 'aria-checked': String(v === cur), onclick: e => {
    e.currentTarget.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); on(v); } }, t)));

export function renderSettings(root, params, nav) {
  const reachN = () => state.entries.filter(e => { const d = driveMin(base(), e.spot); return d != null && d <= prefs.maxDrive; }).length;
  const set = (k, v) => { prefs[k] = v; savePrefs(); if (k === 'theme') nav.applyTheme(); nav.refresh(); };
  const val = h('output', { class: 'mono big2' }, drive(prefs.maxDrive));
  const cnt = h('span', { class: 'mono dim' }, `${reachN()} spots`);
  const range = h('input', { type: 'range', min: 15, max: 180, step: 15, value: prefs.maxDrive, 'aria-label': 'Max drive, minutes',
    oninput: e => { prefs.maxDrive = +e.target.value; val.textContent = drive(prefs.maxDrive); cnt.textContent = `${reachN()} spots`; },
    onchange: () => savePrefs() });
  const st = dataStatus();
  root.append(head(nav, 'settings', ''),
    h('section', { class: 'sec form' },
      h('h2', { class: 'kick' }, 'Base'),
      h('div', { class: 'radios', role: 'radiogroup', 'aria-label': 'Base' }, ...BASES.map(b => h('button', { role: 'radio', 'aria-checked': String(b.id === prefs.base),
        onclick: () => set('base', b.id) }, h('span', { html: icon('pin') }), b.name))),
      h('h2', { class: 'kick' }, 'Max drive'),
      h('div', { class: 'rangew' }, h('span', { html: icon('car') }), val, cnt), range,
      h('h2', { class: 'kick' }, 'Units'), seg('Units', [['m', 'metres'], ['ft', 'feet']], prefs.units, v => set('units', v)),
      h('h2', { class: 'kick' }, 'Theme'), seg('Theme', [['auto', 'auto'], ['light', 'day'], ['dark', 'night']], prefs.theme, v => set('theme', v)),
      h('h2', { class: 'kick' }, 'Data'),
      h('div', { class: 'datarow' }, h('span', { html: icon(st.error === 'offline' ? 'offline' : 'clock') }),
        h('span', { class: 'mono' }, st.minutes == null ? '—' : ago(st.minutes)),
        h('button', { class: 'icon', 'aria-label': 'Refresh forecast', html: icon('refresh'), onclick: e => { e.currentTarget.classList.add('spin'); nav.reload(true); } })),
      h('nav', { class: 'links' },
        h('a', { href: '#/add', class: 'linkrow' }, h('span', { html: icon('add') }), 'Add a spot'),
        h('a', { href: '#/how', class: 'linkrow' }, h('span', { html: icon('info') }), 'How it works'))));
}
export const ago = m => (m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);

export function renderAdd(root, params, nav) {
  const f = { name: '', lat: '', lon: '', ns: 'S', ew: 'E', facing: 225, tide: 'all' };
  const save = h('button', { class: 'cta', disabled: true, onclick: () => {
    const lat = (f.ns === 'S' ? -1 : 1) * Math.abs(parseFloat(f.lat)), lon = (f.ew === 'W' ? -1 : 1) * Math.abs(parseFloat(f.lon));
    const sp = makeSpot({ name: f.name.trim(), lat, lon, facing: f.facing, tide: f.tide });
    saveUserSpots([...userSpots(), sp]); nav.reload(); nav(`#/spot/${sp.id}`, { replace: true });
  } }, 'Add spot');
  const ok = () => { const a = Math.abs(parseFloat(f.lat)), o = Math.abs(parseFloat(f.lon));
    save.disabled = !(a >= 0 && a <= 90 && o >= 0 && o <= 180 && f.lat !== '' && f.lon !== ''); };
  const hemi = (k, a, b) => h('div', { class: 'seg txt hemi', role: 'radiogroup' }, ...[a, b].map(v => h('button', { role: 'radio', 'aria-checked': String(f[k] === v),
    onclick: e => { f[k] = v; e.currentTarget.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === e.currentTarget))); } }, v)));
  const num = (k, ph, max) => h('input', { class: 'mono', inputmode: 'decimal', autocomplete: 'off', placeholder: ph, 'aria-label': k === 'lat' ? 'Latitude' : 'Longitude',
    oninput: e => { f[k] = e.target.value.replace(',', '.').replace(/[^0-9.]/g, ''); ok(); } });
  const facingOut = h('input', { class: 'mono deg', inputmode: 'numeric', value: f.facing, 'aria-label': 'Facing, degrees',
    oninput: e => { const v = parseInt(e.target.value, 10); if (v >= 0 && v < 360) { f.facing = v; dial.set(v, false); } } });
  const dial = facingDial(v => { f.facing = v; facingOut.value = v; }, f.facing);
  root.append(head(nav, 'add', ''),
    h('section', { class: 'sec form' },
      h('input', { class: 'name', placeholder: 'Name', autocomplete: 'off', 'aria-label': 'Name', oninput: e => { f.name = e.target.value; } }),
      h('div', { class: 'coord' }, hemi('ns', 'S', 'N'), num('lat', '8.9100', 90)),
      h('div', { class: 'coord' }, hemi('ew', 'E', 'W'), num('lon', '116.3200', 180)),
      h('div', { class: 'facing' }, dial.el, h('label', { class: 'degw' }, facingOut, h('span', { class: 'mono dim' }, '°'))),
      h('h2', { class: 'kick' }, 'Tide'),
      seg('Tide', [['all', 'any'], ['low', 'low'], ['mid', 'mid'], ['high', 'high']], f.tide, v => { f.tide = v; }),
      h('p', { class: 'note m' }, 'window ±45°, size and class are assumptions until you edit them'),
      save));
}

// Drag a needle round a compass; the shore is drawn as on the plate (perpendicular to the facing).
function facingDial(on, v0) {
  const S = 220, C = S / 2, Rr = 92;
  const svg = s('svg', { class: 'dial', viewBox: `0 0 ${S} ${S}`, role: 'slider', tabindex: 0, 'aria-label': 'Facing', 'aria-valuemin': 0, 'aria-valuemax': 359 });
  s('circle', { cx: C, cy: C, r: Rr, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 'var(--hair)' }, svg);
  for (let b = 0; b < 360; b += 10) { const a = b * Math.PI / 180, L = b % 90 === 0 ? 9 : b % 30 === 0 ? 6 : 3;
    s('line', { x1: C + Rr * Math.sin(a), y1: C - Rr * Math.cos(a), x2: C + (Rr - L) * Math.sin(a), y2: C - (Rr - L) * Math.cos(a), stroke: 'var(--ink)', 'stroke-width': 'var(--hair)' }, svg);
    if (b % 90 === 0) s('text', { x: C + (Rr + 11) * Math.sin(a), y: C - (Rr + 11) * Math.cos(a), 'text-anchor': 'middle', 'dominant-baseline': 'central' }, svg).textContent = 'NESW'[b / 90]; }
  const g = s('g', {}, svg);
  const land = s('path', { fill: 'var(--land)' }, g);
  const shore = s('line', { stroke: 'var(--ink)', 'stroke-width': 1 }, g);
  const ndl = s('line', { stroke: 'var(--go)', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
  const tip = s('circle', { r: 5, fill: 'var(--go)' }, g);
  s('circle', { cx: C, cy: C, r: 2.4, fill: 'var(--ink)' }, svg);
  let cur = v0;
  const set = (v, emit = true) => {
    cur = ((Math.round(v) % 360) + 360) % 360; const a = cur * Math.PI / 180;
    const px = Math.cos(a), py = Math.sin(a);                       // shore direction (perpendicular to facing)
    const L = Rr - 2;
    shore.setAttribute('x1', C - px * L); shore.setAttribute('y1', C - py * L); shore.setAttribute('x2', C + px * L); shore.setAttribute('y2', C + py * L);
    const bx = -Math.sin(a), by = Math.cos(a);                      // toward land
    land.setAttribute('d', `M${C - px * L} ${C - py * L} A${L} ${L} 0 0 ${1} ${C + px * L} ${C + py * L} Z`);
    // the arc must bulge toward land; flip sweep if needed
    const mid = [C + bx * L, C + by * L];
    land.setAttribute('d', `M${C - px * L} ${C - py * L} Q${mid[0] + bx * L * 0.33} ${mid[1] + by * L * 0.33} ${C + px * L} ${C + py * L} Z`);
    ndl.setAttribute('x1', C); ndl.setAttribute('y1', C); ndl.setAttribute('x2', C + Math.sin(a) * (Rr - 14)); ndl.setAttribute('y2', C - Math.cos(a) * (Rr - 14));
    tip.setAttribute('cx', C + Math.sin(a) * (Rr - 14)); tip.setAttribute('cy', C - Math.cos(a) * (Rr - 14));
    svg.setAttribute('aria-valuenow', cur);
    if (emit) on(cur);
  };
  const at = e => { const r = svg.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
    return Math.round(((Math.atan2(x, -y) * 180 / Math.PI) + 360) % 360 / 5) * 5; };
  let on2 = false;
  svg.addEventListener('pointerdown', e => { on2 = true; svg.setPointerCapture(e.pointerId); set(at(e)); });
  svg.addEventListener('pointermove', e => { if (on2) set(at(e)); });
  svg.addEventListener('pointerup', () => { on2 = false; });
  svg.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(cur + 5); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); set(cur - 5); } });
  set(v0, false);
  return { el: svg, set };
}

export function renderHow(root, params, nav) {
  const p = t => h('p', {}, t);
  root.append(head(nav, 'info', ''),
    h('article', { class: 'sec how' },
      h('h2', {}, 'Score'),
      h('p', { class: 'eq mono' }, 'score = 10 × class × size × wind × tide'),
      p('Each factor is 0–1. Class is the best this wave gets (a beginner beach caps lower than a world-class reef). Size compares our break-height estimate with the spot\'s working range. Wind is 1 when offshore or glassy (≤ 4 kn) and drops as it turns onshore and strengthens. Tide is 1 inside the spot\'s preferred stage.'),
      p('Windows: Dawn 6–9, Morning 9–12, Midday 12–15, Late 15–18; a window scores its best daylight hour. Night never scores.'),
      h('h2', {}, 'The plate'),
      p('The break faces up. The straight line is the shore through the break; below it is land. The heavy arc is the spot\'s swell window. Each swell train is a bar at the direction it comes from, sitting on its period ring (8, 12, 16 s outward); longer and heavier = more energy. The needle is the wind, pointing where it blows: blue offshore or glassy, grey cross-shore, rust onshore. The grey fan around the swell and the blur grow when forecast models disagree.'),
      h('h2', {}, 'Estimated, not measured'),
      p('Swell, wind and sea level come from Open-Meteo models. Break height is our estimate: open-ocean swell × how much of it the window lets in × a period factor. Facing, window, size range and class are judgements marked ○ on each spot; ● means a source backs it. Tide highs and lows are read off hourly model sea level, shifted to match harmonic predictions (Bali +33 min, Lombok +28 min); heights are relative to mean sea level, not chart datum.'),
      h('h2', {}, 'Confidence'),
      p('Two wave models and three weather models are compared hour by hour, and agreement decays with lead time. Disagreement widens the fan on the plate and shows as a dot on a low/medium/high track in the why-sheet.'),
      h('h2', {}, 'Your correction'),
      p('Log a session in two taps: size against the forecast, then good or bad. After four logs at a spot, its height estimate is multiplied by 1 + 0.2 × your mean size error (0.7–1.3). It stays on this phone and shows as "your correction".'),
      h('h2', {}, 'Reach'),
      p('Drive time = straight-line distance × 1.5 ÷ 35 km/h + 5 min; another island needs a boat. Board, week and pulses only show spots within your max drive from your base unless you open the rest.'),
      h('h2', {}, 'Data'),
      p('Open-Meteo Marine and Forecast APIs (free, open). Forecasts are cached for an hour and kept for offline use.')));
}
