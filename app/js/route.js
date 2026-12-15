// Routes and tabs, pure (no DOM), so tests can import them.
// #/ board (Home) · #/search (the spot search; same as the old #/?s=1) · #/spot/<id> · #/long (16 days) · #/settings.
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
  if (parts[0] === 'search') { p.set('s', '1'); return { name: 'board', p, search: true }; }
  return { name: 'board', p };
}

// The tab a route belongs to. The spot screen has no tab of its own: it keeps the tab he came from (Home by default).
export function activeTab(r, from = 'home') {
  if (r.name === 'spot') return from;
  if (r.name === 'long') return 'long';
  if (r.name === 'settings') return 'settings';
  return r.search || r.p.get('s') || r.p.get('q') ? 'search' : 'home';
}
