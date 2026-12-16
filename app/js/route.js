// Routes and tabs, pure (no DOM), so tests can import them.
// #/map the swell and wind map (?box=indo|med) · #/ board (Home) · #/search (the spot search; same as the old #/?s=1) · #/spot/<id> · #/long (16 days) · #/settings.
// Old links still resolve: #/?s=1 and #/?q=.. are the search, #/pulses is 16 days, unknown paths are the board.
export const TABS = [
  { id: 'home', label: 'Home', href: '#/' },
  { id: 'search', label: 'Search', href: '#/search' },
  { id: 'long', label: '16 days', href: '#/long' },
  { id: 'settings', label: 'Settings', href: '#/settings' },
];

export function parseHash(hash) {
  const raw = (hash || '').replace(/^#/, '') || '/';
  const [path, q = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  const p = new URLSearchParams(q);
  if (parts[0] === 'spot' && parts[1]) return { name: 'spot', id: decodeURIComponent(parts[1]), p };
  if (parts[0] === 'long' || parts[0] === 'pulses') return { name: 'long', p };
  if (parts[0] === 'settings') return { name: 'settings', p };
  if (parts[0] === 'map') return { name: 'map', p };
  if (parts[0] === 'search') { p.set('s', '1'); return { name: 'board', p, search: true }; }
  return { name: 'board', p };
}

// The tab a route belongs to. The spot screen and the map have no tab of their own: they keep the tab they were opened from. With no
// tab behind it (a direct link) the spot screen shows Home and the map shows none (null: no tab selected, no lens).
export function activeTab(r, from) {
  if (r.name === 'spot') return from === undefined ? 'home' : from;
  if (r.name === 'map') return from ?? null;
  if (r.name === 'long') return 'long';
  if (r.name === 'settings') return 'settings';
  return r.search || r.p.get('s') || r.p.get('q') ? 'search' : 'home';
}

// The map box to open: ?box= when the data has it, else the one that holds the home base (an Israeli base opens med, any other indo).
export function mapBoxKey(p, isIsraelBase, keys = ['indo', 'med']) {
  const q = p && p.get && p.get('box');
  if (q && keys.includes(q)) return q;
  const d = isIsraelBase ? 'med' : 'indo';
  return keys.includes(d) ? d : keys[0];
}
