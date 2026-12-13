// Spot screen: readout, the oversized plate, the day strip with one cursor, the week stripe, then the session log
// and the spot's facts. Scrubbing only touches the dynamic layer; nothing else re-renders while a finger is down.
import { spotView, localNowIso, rebuild, state } from '../store.js';
import { addLog, removeLastLog, readLogs, MIN_LOGS } from '../log.js';
import { userSpots, saveUserSpots } from '../spots.js';
import { h, s, icon, ramp, fmtScore, height, unit, drive, wd, dnum, pad, clamp, GO, noData } from './dom.js';
import { buildPlate, buildStrip, buildTape, sample, SW, SH } from './plate.js';
import { openSheet } from './sheet.js';

const DN = d => `${wd(d)} ${dnum(d)}`;
let live = null;                       // { stop } of the mounted instrument
let savedAt = 0;
export const spotBusy = () => !!(live && live.dragging());
export function unmountSpot() { if (live) live.stop(); live = null; }

export function renderSpot(root, id, params, nav, keep = false) {
  unmountSpot();
  let probe = spotView(id);
  if (!probe && !state.entries.length && state.error && !state.loading) {
    root.append(h('header', { class: 'top' }, backBtn(nav), h('h1', {}, '')), noData(nav.status(), () => nav.reload(true)));
    return;
  }
  if (!probe) {
    root.append(h('header', { class: 'top' }, backBtn(nav), h('h1', {}, '')),
      h('div', { class: 'state' }, h('span', { html: icon(state.entries.length ? 'pin' : 'clock') }),
        h('p', { class: 'mono dim' }, state.entries.length ? 'spot not found' : 'reading the sea…')));
    return;
  }
  let dayIdx = params.has('d') ? clamp(+params.get('d'), 0, 6)
    : params.has('date') ? Math.max(0, probe.days.findIndex(d => d.date === params.get('date')))
      : Math.max(0, probe.days.findIndex(d => d.date === probe.date));
  let v = spotView(id, dayIdx);
  const sp = v.spot;
  const nowIso = localNowIso();

  // ---------- skeleton ----------
  const sc = h('b', {}, '–'), tm = h('i', { class: 'mono' }, '--:--');
  const scoreBtn = h('button', { class: 'score', 'aria-label': 'Score, why', onclick: () => openSheet(why(), 'Why this score') }, sc, tm);
  const hbV = h('span', {}, '–');
  const tapeSvg = s('svg', { class: 'tape', width: 84, height: 10, 'aria-hidden': 'true' });
  const read = h('section', { class: 'read' }, scoreBtn,
    h('div', { class: 'ht', 'aria-label': 'Estimated break height' }, h('div', { class: 'v' }, hbV, h('small', { class: 'mono' }, unit())), tapeSvg));
  const plateSvg = s('svg', { class: 'plate', role: 'img', 'aria-label': `Swell and wind against ${sp.name}, facing ${sp.facing}°` });
  const stripSvg = s('svg', { class: 'strip', width: SW, height: SH, tabindex: 0, role: 'slider', 'aria-label': 'Hour', 'aria-valuemin': 0, 'aria-valuemax': 23 });
  const weekNav = h('nav', { class: 'week', 'aria-label': 'Day' });
  const top = h('header', { class: 'top' }, backBtn(nav), h('h1', {}, sp.name), nav.statusBadge(),
    h('button', { class: 'icon', 'aria-label': 'Why this score', 'aria-haspopup': 'dialog', onclick: () => openSheet(why(), 'Why this score'), html: icon('info') }));
  root.append(top, read, h('div', { class: 'platew' }, plateSvg), stripSvg, weekNav, logBlock(), facts());

  const plate = buildPlate(plateSvg, sp);
  const tape = buildTape(tapeSvg, sp.size);
  let strip = null, hour = 7, dragging = false;

  const readout = () => {
    const hh = v.hours[Math.round(hour)];
    if (!hh) { sc.textContent = '–'; hbV.textContent = '–'; tape.set(null); return; }
    sc.textContent = fmtScore(hh.light ? hh.score : null);
    scoreBtn.classList.toggle('go', hh.light && hh.score >= GO && nav.status().kind !== 'old');
    tm.textContent = `${pad(hh.hr)}:00`;
    hbV.textContent = height(hh.hb); tape.set(hh.hb);
    stripSvg.setAttribute('aria-valuenow', hh.hr);
    stripSvg.setAttribute('aria-valuetext', `${pad(hh.hr)}:00, score ${fmtScore(hh.score)}`);
  };
  const update = (x, opts = {}) => {
    hour = clamp(x, 0, 23);
    const smp = sample(v.hours, hour);
    if (strip) strip.place(hour, smp?.sea);
    plate.set(smp, opts); readout();
  };
  const paintWeek = () => {
    weekNav.textContent = '';
    v.days.forEach((d, i) => {
      const bi = d.windows.reduce((b, w, k) => (w.score ?? -1) > (d.windows[b]?.score ?? -1) ? k : b, 0);
      const cells = h('span', { class: 'cells' }, ...d.windows.map((w, k) => { const c = h('span', { class: k === bi && (w.score ?? 0) >= 4 ? 'best' : '' });
        c.style.background = ramp(w.score); c.style.height = `${Math.round(4 + 24 * clamp((w.score ?? 0) / 10, 0, 1))}px`; return c; }));
      weekNav.append(h('button', { class: 'day', 'aria-pressed': String(i === dayIdx), 'aria-label': `${DN(d.date)}, best ${fmtScore(d.best)}`,
        onclick: () => selectDay(i) }, cells, h('em', { class: 'mono' }, wd(d.date))));
    });
  };
  const bestHour = () => { const ws = v.days[dayIdx]?.windows || []; const w = ws.reduce((a, b) => (b.score ?? -1) > (a?.score ?? -1) ? b : a, null); return w?.hr ?? 7; };
  const firstHour = () => {
    if (v.date !== nowIso.slice(0, 10)) return bestHour();
    const nh = +nowIso.slice(11, 13), hh = v.hours.find(x => x.hr >= nh && x.light);
    return hh ? hh.hr : bestHour();
  };
  function selectDay(i, hr, arrive = true) {
    dayIdx = i; v = spotView(id, i);
    paintWeek(); strip = buildStrip(stripSvg, v, nowIso);
    update(hr ?? (i === 0 ? firstHour() : bestHour()), { arrive });
    keepUrl();
  }
  // the URL carries day and hour, so a re-render (fresh data arriving) lands on the same reading
  function keepUrl() { history.replaceState(null, '', `${location.pathname}${location.search}#/spot/${id}?d=${dayIdx}&h=${Math.round(hour)}`); }

  // scrubbing: 1:1 under the finger, horizontal intent claims the gesture, release snaps to the hour
  let drag = null;
  stripSvg.addEventListener('pointerdown', e => {
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: e.pointerType === 'mouse' };
    if (drag.on) { stripSvg.setPointerCapture(e.pointerId); dragging = true; update(strip.toHour(e.clientX)); }
  });
  stripSvg.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.on) { const dx = Math.abs(e.clientX - drag.x0), dy = Math.abs(e.clientY - drag.y0);
      if (dx > 6 && dx > dy) { drag.on = true; dragging = true; stripSvg.setPointerCapture(e.pointerId); } else if (dy > 8) { drag = null; return; } else return; }
    update(strip.toHour(e.clientX));
  });
  const endDrag = e => { if (!drag) return; const on = drag.on; drag = null; dragging = false; update(Math.round(on ? hour : strip.toHour(e.clientX))); keepUrl(); };
  stripSvg.addEventListener('pointerup', endDrag);
  stripSvg.addEventListener('pointercancel', () => { drag = null; dragging = false; update(Math.round(hour)); });
  stripSvg.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); update(Math.round(hour) + (e.key === 'ArrowRight' ? 1 : -1)); keepUrl(); } });

  live = { stop: () => plate.stop(), dragging: () => dragging };
  selectDay(dayIdx, params.has('h') ? clamp(+params.get('h'), 0, 23) : null, !keep);   // data re-render: no fly-in
  if (params.get('sheet') === 'why') openSheet(why(), 'Why this score');
  if (params.get('sheet') === 'src') openSheet(sources(), 'Sources');

  // ---------- why: the formula, the four factors, confidence, then what is estimated ----------
  function why() {
    const hh = v.hours[Math.round(hour)], f = hh?.factors;
    const wrap = h('div', { class: 'why' });
    wrap.append(h('div', { class: 'sh-head' }, h('b', { class: hh?.light && hh.score >= GO ? 'go' : '' }, fmtScore(hh?.light ? hh.score : null)),
      h('span', { class: 'mono dim' }, `${DN(v.date)} · ${pad(hh?.hr ?? 0)}:00`)));
    wrap.append(h('p', { class: 'eq mono' }, 'score = 10 × class × size × wind × tide'));
    if (f) for (const [n, val] of [['class', f.quality], ['size', f.size], ['wind', f.wind], ['tide', f.tide]]) {
      const tr = h('span', { class: 'tr' }, h('i', { class: val < 0.85 ? 'lo' : '' })); tr.firstChild.style.transform = `scaleX(${val})`;
      wrap.append(h('div', { class: 'f' }, h('span', {}, n), tr, h('span', { class: 'n mono' }, val.toFixed(2))));
    }
    // confidence as a track: low / medium / high bands, the dot where model agreement sits
    const c = hh?.conf;
    const ct = h('span', { class: 'conft' }, h('i'), h('i'), h('i'), c ? h('b') : null);
    if (c) ct.lastChild.style.left = `${clamp(c.c, 0, 1) * 100}%`;
    wrap.append(h('div', { class: 'f' }, h('span', {}, 'agree'), ct, h('span', { class: 'n mono' }, c ? c.label : '—')));
    if (!c) wrap.append(h('p', { class: 'note m' }, 'model agreement not loaded yet'));
    if (hh) wrap.append(h('p', { class: 'note' },
      `${height(hh.hb)} ${unit()} at the break is our estimate from open-ocean swell (${height(hh.swH)} ${unit()} · ${Math.round(hh.swT)} s from ${hh.swD}°), not a reef measurement.`
      + (v.cal.active ? ` Your correction ×${v.cal.factor.toFixed(2)} is inside it.` : '')));
    if (c) wrap.append(h('p', { class: 'note m' }, c.why));
    wrap.append(keyRows());
    wrap.append(h('a', { class: 'link mono', href: '#/how' }, 'how it works →'));
    return wrap;
  }
  function keyRows() {
    const k = (svg, txt) => h('div', { class: 'k' }, h('span', { html: `<svg viewBox="0 0 28 18">${svg}</svg>` }), h('span', {}, txt));
    return h('div', { class: 'key' },
      k('<path d="M2 15A16 16 0 0 1 26 15" fill="none" stroke="var(--ink3)" stroke-width=".75"/><path d="M8 15A8 8 0 0 1 20 15" fill="none" stroke="var(--ink3)" stroke-width=".75"/>', 'rings: period 8 · 12 · 16 s'),
      k('<path d="M5 15L23 4V15Z" fill="var(--ink)" fill-opacity=".09"/><path d="M9 12L19 6" stroke="var(--ink)" stroke-width="4.5" stroke-linecap="round"/>', 'mark: swell direction; length = energy; grey fan = models disagree'),
      k('<path d="M3 9h21" stroke="var(--go)" stroke-width="1.5"/><path d="M20 5.5l4 3.5-4 3.5" fill="none" stroke="var(--go)" stroke-width="1.5"/>', 'needle: wind · blue offshore/glassy · grey cross · rust onshore'),
      k('<path d="M14 16L4 3A16 16 0 0 1 24 3Z" fill="var(--win)"/><path d="M4 3A16 16 0 0 1 24 3" fill="none" stroke="var(--ink)" stroke-width="3"/>', `sector: swell window ${sp.swell[0]}–${sp.swell[1]}°`));
  }

  // ---------- one-tap log: size vs forecast, then good/bad ----------
  function logBlock() {
    const sec = h('section', { class: 'sec log' });
    const paint = () => {
      sec.textContent = '';
      const logs = readLogs().filter(l => l.spotId === id), n = logs.length;
      const ticks = h('span', { class: 'ticks', 'aria-label': `${Math.min(n, MIN_LOGS)} of ${MIN_LOGS} logs to calibrate` },
        ...Array.from({ length: MIN_LOGS }, (_, i) => h('i', { class: i < n ? 'on' : '' })));
      const cal = v.cal;
      sec.append(h('div', { class: 'loghead' }, h('span', { html: icon('log') }), ticks,
        cal.active ? h('span', { class: 'mono corr' }, `your correction ×${cal.factor.toFixed(2)}`) : null,
        n ? h('button', { class: 'icon sm', 'aria-label': 'Undo last log', html: icon('undo'), onclick: () => { removeLastLog(id); rebuild(); paint(); } }) : null));
      let size = null;
      const sizes = h('div', { class: 'seg', role: 'group', 'aria-label': 'Size against the forecast' },
        ...[[-1, 'smaller', 'Smaller'], [0, 'same', 'As forecast'], [1, 'bigger', 'Bigger']].map(([val, ic, lab]) =>
          h('button', { 'aria-label': lab, 'aria-pressed': 'false', html: icon(ic), onclick: e => {
            size = val; sizes.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); moods.classList.add('ready'); } })));
      const moods = h('div', { class: 'seg mood', role: 'group', 'aria-label': 'Session' },
        ...[[true, 'good', 'Good'], [false, 'bad', 'Bad']].map(([good, ic, lab]) => h('button', { 'aria-label': lab, html: icon(ic), onclick: () => {
          if (size == null) return;
          const hh = v.hours[Math.round(hour)];
          addLog({ spotId: id, t: hh?.t || localNowIso().slice(0, 13) + ':00', size, good, fc: hh?.hb ?? null });
          savedAt = Date.now(); rebuild();   // rebuild re-renders the screen; the new log block shows the tick
        } })));
      sec.append(h('div', { class: 'logrow' }, sizes, moods));
    };
    paint();
    const since = Date.now() - savedAt;
    if (since < 900) { sec.classList.add('saved'); setTimeout(() => sec.classList.remove('saved'), 900 - since); }
    return sec;
  }

  // ---------- facts: sourced ● / assumption ○, sources one tap away ----------
  function facts() {
    const mk = k => h('i', { class: 'cf ' + (sp.conf[k] === 's' ? 's' : 'a'), title: sp.conf[k] === 's' ? 'sourced' : 'assumption' });
    const line = (label, value, k) => h('div', { class: 'fl' }, h('span', { class: 'dim' }, label), h('span', { class: 'mono' }, value), k ? mk(k) : h('i'));
    const sec = h('section', { class: 'sec facts' },
      h('p', { class: 'ftype' }, [sp.type, sp.dir, sp.level].filter(Boolean).join(' · ') || 'your spot'),
      line('faces', `${sp.facing}°`, 'facing'),
      line('window', `${sp.swell[0]}–${sp.swell[1]}°`, 'swell'),
      line('offshore', `${sp.offshore}°${sp.guideWind != null && sp.guideWind !== sp.offshore ? ` (guides ${sp.guideWind}°)` : ''}`, 'offshore'),
      line('tide', sp.tide, 'tide'),
      line('size', `${height(sp.size.ideal[0])}–${height(sp.size.ideal[1])} ${unit()}`, null),
      line('class', sp.quality.toFixed(2), null),
      line('drive', sp.drive == null ? 'boat' : drive(sp.drive), null),
      h('button', { class: 'link mono', onclick: () => openSheet(sources(), 'Sources') }, h('span', { html: icon('source') }), 'sources · notes'));
    if (sp.user) sec.append(h('button', { class: 'link mono warn', onclick: () => {
      saveUserSpots(userSpots().filter(u => u.id !== id)); nav.reload(); nav('#/'); } }, h('span', { html: icon('trash') }), 'remove this spot'));
    return sec;
  }
  function sources() {
    return h('div', { class: 'src' },
      h('div', { class: 'sh-head' }, h('b', { class: 'small' }, sp.name)),
      h('p', { class: 'legend mono dim' }, h('i', { class: 'cf s' }), ' sourced   ', h('i', { class: 'cf a' }), ' assumption, check on site'),
      sp.tideNote ? h('p', { class: 'note' }, `tide: ${sp.tideNote}`) : null,
      sp.notes ? h('p', { class: 'note' }, sp.notes) : null,
      h('ul', { class: 'srcs' }, ...(sp.sources.length ? sp.sources : ['your input']).map(u => {
        const url = u.split(' ')[0];
        return h('li', {}, /^https?:/.test(url) ? h('a', { href: url, target: '_blank', rel: 'noopener' }, u.replace(/^https?:\/\/(www\.)?/, '')) : u);
      })),
      h('p', { class: 'note m' }, `${sp.lat.toFixed(4)}, ${sp.lon.toFixed(4)} · size range, class, window and wind are our estimates`));
  }
}

function backBtn(nav) {
  return h('button', { class: 'icon', 'aria-label': 'Back', onclick: () => nav.back(), html: icon('back') });
}
