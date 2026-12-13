// Board (home). One focal point: today's (or tomorrow's) best session score, huge and cut by the screen edge.
// Below: the week's best sessions, then every spot ranked for one chosen day × daylight window.
import { boardView, bestSessions, todayTomorrow, prefs, base, localNowIso, state } from '../store.js';
import { h, icon, winIcon, windIcon, tideIcon, stripe, fmtScore, height, unit, drive, wd, dnum, pad, GO, POOR, noData } from './dom.js';
import { openSheet } from './sheet.js';

const WINS = ['dawn', 'morning', 'midday', 'late'];
const WIN_LABEL = { dawn: 'Dawn 6–9', morning: 'Morning 9–12', midday: 'Midday 12–15', late: 'Late 15–18' };
const ui = { tt: 0, day: null, win: null, area: 'All', all: false };

// The next window still ahead (a dawn check at 08:00 still counts dawn).
function nextSlot() {
  const hr = +localNowIso().slice(11, 13);
  if (hr < 8) return [0, 'dawn']; if (hr < 11) return [0, 'morning']; if (hr < 14) return [0, 'midday']; if (hr < 17) return [0, 'late'];
  return [1, 'dawn'];
}
const reach = d => d != null && d <= prefs.maxDrive;
const spotHref = (id, q) => `#/spot/${id}?${new URLSearchParams(q)}`;

let lastQ = null;
export function renderBoard(root, params, nav) {
  // URL params seed the controls once per distinct URL; later taps (re-renders on the same URL) win
  const q = params.toString();
  if (q !== lastQ) {
    lastQ = q;
    if (params.has('tt')) ui.tt = +params.get('tt') ? 1 : 0;
    if (params.has('d')) ui.day = +params.get('d');
    if (params.has('w')) ui.win = params.get('w');
  }
  if (ui.day == null || !WINS.includes(ui.win)) [ui.day, ui.win] = nextSlot();

  const b = base();
  const top = h('header', { class: 'top' },
    h('button', { class: 'basechip', 'aria-label': `Base ${b.name}, max drive ${prefs.maxDrive} minutes. Settings`, onclick: () => nav('#/settings') },
      h('span', { html: icon('pin') }), h('span', {}, b.name.split(',')[0]), h('span', { class: 'mono dim' }, `≤${drive(prefs.maxDrive)}`)),
    h('span', { class: 'flex' }),
    nav.statusBadge(),
    h('button', { class: 'icon', 'aria-label': 'Swell pulses', onclick: () => nav('#/pulses'), html: icon('pulses') }),
    h('button', { class: 'icon', 'aria-label': 'Settings', onclick: () => nav('#/settings'), html: icon('settings') }));

  const loading = !state.entries.length;
  if (loading && state.error && !state.loading) { root.append(top, noData(nav.status(), () => nav.reload(true))); return; }
  root.append(top, hero(loading, nav), week(loading, nav), ranked(loading, nav));
  fitBig(root);
}

// ---------- the focal number ----------
function hero(loading, nav) {
  const tt = loading ? null : todayTomorrow();
  const pick = tt ? (ui.tt ? tt.tomorrow : tt.today) : null, se = pick?.session;
  const sc = se ? se.score : null;
  const tone = sc == null ? 'none' : sc >= GO ? 'go' : sc < POOR ? 'poor' : 'mid';
  const tabs = h('div', { class: 'tt', role: 'tablist', 'aria-label': 'Day' },
    ...['Today', 'Tomorrow'].map((t, i) => h('button', { role: 'tab', 'aria-selected': String(ui.tt === i),
      onclick: () => { ui.tt = i; nav.refresh(); } }, t)));
  const big = h('button', { class: `big ${tone}${loading ? ' wait' : ''}`, 'aria-label': se ? `Best ${ui.tt ? 'tomorrow' : 'today'}: ${se.name}, ${pad(se.from)} to ${pad(se.to)}, score ${fmtScore(sc)}. Why` : 'No score yet',
    onclick: () => se && openSheet(winRisk(pick, nav), 'Why this session') },
    h('span', { class: 'num' }, se ? fmtScore(sc) : '–'));
  const meta = se ? h('button', { class: 'hmeta', onclick: () => nav(spotHref(se.spotId, { date: se.day, h: se.peakHr ?? se.from })) },
    h('b', {}, se.name),
    h('span', { class: 'row' },
      h('span', { class: 'mono' }, `${pad(se.from)}–${pad(se.to)}`),
      h('span', { class: 'mi', html: windIcon(se.windKind, se.windKn) }),
      h('span', { class: 'mi', html: tideIcon(se.tideWord, null) }),
      h('span', { class: 'mono' }, `${height(se.hb)}${unit()}`),
      se.drive != null ? h('span', { class: 'mono dim', html: icon('car') + drive(se.drive) }) : null))
    : h('p', { class: 'hmeta empty mono dim' }, loading ? '' : 'no daylight session in reach');
  return h('section', { class: 'hero' }, tabs, big, meta);
}

function winRisk(pick, nav) {
  const se = pick.session;
  return h('div', { class: 'wr' },
    h('div', { class: 'sh-head' }, h('b', { class: se.score >= GO ? 'go' : '' }, fmtScore(se.score)),
      h('span', { class: 'mono dim' }, `${wd(se.day)} ${dnum(se.day)} · ${pad(se.from)}–${pad(se.to)}`)),
    h('p', { class: 'wr-name' }, se.name),
    h('p', { class: 'wr-line' }, h('span', { class: 'go', html: icon('plus') }), pick.win || '—'),
    h('p', { class: 'wr-line' }, h('span', { class: 'warn', html: icon('minus') }), pick.risk || '—'),
    h('button', { class: 'cta', onclick: () => nav(spotHref(se.spotId, { date: se.day, h: se.peakHr ?? se.from })) }, 'Open spot'));
}

// Size the focal number so it runs past the right edge by a fixed, small share (the digit stays unambiguous).
export function fitBig(root) {
  const b = root.querySelector('.big .num'); if (!b) return;
  const vw = Math.min(innerWidth, 480);
  b.style.fontSize = '100px';
  const w = b.getBoundingClientRect().width || 1;
  const chars = b.textContent.length;
  const over = chars >= 4 ? 1.075 : 1.1;                  // ~12–15% of the last digit sits past the edge (box includes side bearing)
  b.style.fontSize = Math.min(chars <= 1 ? 220 : 360, 100 * (vw - 18) * over / w) + 'px';
}

// ---------- best sessions this week (reachable) ----------
function week(loading, nav) {
  if (loading) return h('section', { class: 'sec' }, h('h2', { class: 'kick' }, 'Week'), ...[0, 1, 2].map(() => h('div', { class: 'srow skel' })));
  const list = bestSessions({ limit: 5 });
  if (!list.length) return h('section', { class: 'sec' });
  return h('section', { class: 'sec' }, h('h2', { class: 'kick' }, 'Week'),
    h('ol', { class: 'sessions' }, ...list.map(se => h('li', {},
      h('a', { class: 'srow', href: spotHref(se.spotId, { date: se.day, h: se.peakHr ?? se.from }) },
        h('span', { class: 'mono sd' }, h('b', {}, wd(se.day)), ` ${dnum(se.day)}`),
        h('span', { class: 'mono st' }, `${pad(se.from)}–${pad(se.to)}`),
        h('span', { class: 'sn' }, se.name),
        h('span', { class: 'mi', html: windIcon(se.windKind, se.windKn) }),
        h('span', { class: `ss ${se.score >= GO ? 'go' : ''}` }, fmtScore(se.score)))))));
}

// ---------- ranked for one day × window ----------
function ranked(loading, nav) {
  const sec = h('section', { class: 'sec rank' });
  const days = loading ? [] : state.entries[0].m.days.filter(d => d.date >= localNowIso().slice(0, 10)).slice(0, 7).map(d => d.date);
  const ctl = h('div', { class: 'ctl' },
    h('div', { class: 'days', role: 'radiogroup', 'aria-label': 'Day' }, ...days.map((d, i) => h('button', { role: 'radio', 'aria-checked': String(ui.day === i),
      'aria-label': `${wd(d)} ${dnum(d)}`, onclick: () => { ui.day = i; nav.refresh({ keep: true }); } },
      h('span', { class: 'mono' }, wd(d)), h('b', {}, String(dnum(d)))))),
    h('div', { class: 'wins' },
      h('div', { class: 'wi', role: 'radiogroup', 'aria-label': 'Window' }, ...WINS.map(w => h('button', { role: 'radio', 'aria-checked': String(ui.win === w),
        'aria-label': WIN_LABEL[w], title: WIN_LABEL[w], onclick: () => { ui.win = w; nav.refresh({ keep: true }); }, html: winIcon(w) }))),
      h('span', { class: 'mono dim wl' }, WIN_LABEL[ui.win].split(' ')[1]),
      areaSelect(nav)));
  sec.append(ctl);
  if (loading) { sec.append(...[0, 1, 2, 3, 4].map(() => h('div', { class: 'rrow skel' }))); return sec; }

  const rows = boardView({ dayIndex: ui.day, windowId: ui.win, area: ui.area });
  const inReach = rows.filter(r => reach(r.drive)), out = rows.filter(r => !reach(r.drive));
  const wi = WINS.indexOf(ui.win);
  const row = (r, far) => h('a', { class: 'rrow' + (far ? ' far' : ''), href: spotHref(r.spotId, { d: ui.day, h: r.hr ?? 7 }),
    'aria-label': `${r.name}, score ${fmtScore(r.score)}` },
    h('span', { class: `rs ${r.score != null && r.score >= GO ? 'go' : ''}` }, fmtScore(r.score)),
    h('span', { class: 'rn' }, h('b', {}, r.name),
      h('span', { class: 'row' },
        h('span', { class: 'mi', html: windIcon(r.windKind, r.windKn) }),
        h('span', { class: 'mono' }, r.hb == null ? '' : `${height(r.hb)}${unit()}`),
        h('span', { class: 'mono dim', html: r.drive == null ? icon('boat') : icon('car') + drive(r.drive) }))),
    stripe(r.ribbon, [ui.day, wi]));
  if (!inReach.length) sec.append(h('a', { class: 'more mono', href: '#/settings' }, h('span', { html: icon('car') }), `nothing within ${drive(prefs.maxDrive)}`));
  sec.append(h('div', { class: 'rlist' }, ...inReach.map(r => row(r, false))));
  if (out.length) {
    sec.append(h('button', { class: 'more mono', 'aria-expanded': String(ui.all), onclick: () => { ui.all = !ui.all; nav.refresh({ keep: true }); } },
      h('span', { html: icon(ui.all ? 'minus' : 'plus') }), `${out.length} beyond ${drive(prefs.maxDrive)}`));
    if (ui.all) sec.append(h('div', { class: 'rlist' }, ...out.map(r => row(r, true))));
  }
  return sec;
}

function areaSelect(nav) {
  const areas = ['All', ...new Set(state.entries.map(e => e.spot.area))];
  const sel = h('select', { class: 'area mono', 'aria-label': 'Area', onchange: e => { ui.area = e.target.value; nav.refresh({ keep: true }); } },
    ...areas.map(a => h('option', { value: a, selected: a === ui.area }, a === 'All' ? 'all areas' : a)));
  return h('label', { class: 'areaw mono' }, h('span', {}, ui.area === 'All' ? 'all areas' : ui.area), h('i', { class: 'chev' }), sel);
}
export const boardState = ui;
