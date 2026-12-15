// Rating words and the displayed score. Pure functions, no DOM: tested in tests/rating.test.mjs.
//
// Five words cut on the 0-10 score at 2.5 / 4 / 6 / 7.5 (set from the real distribution, 17 spots x 7 days, 2026-12-14:
// daylight hours Skip 35.7% · Weak 17.0% · Surfable 31.0% · Fun 14.2% · Firing 2.0%).
// "Firing" also needs the estimated height near the spot's ideal range: size factor >= TOP_SIZE. A score of 7.5+ without it
// is "Fun", and its displayed number is capped to FUN_CAP so number, word, colour and list order always agree.
import { hRange as hRangeU } from './units.js';
export const RATING = [
  { id: 0, word: 'Skip', min: -Infinity },
  { id: 1, word: 'Weak', min: 2.5 },
  { id: 2, word: 'Surfable', min: 4 },
  { id: 3, word: 'Fun', min: 6 },
  { id: 4, word: 'Firing', min: 7.5 },
];
export const TOP_SIZE = 0.9;
export const FUN_CAP = 7.4;

// -> one RATING entry, or null when there is no score
export function rate(score, size) {
  if (score == null) return null;
  const r = RATING.reduce((a, x) => (score >= x.min ? x : a), RATING[0]);
  return r.id === 4 && !(size >= TOP_SIZE) ? RATING[3] : r;
}
// rating id 0..4, or 'n' for no score (used as a data attribute / colour token)
export const rid = (score, size) => (score == null ? 'n' : rate(score, size).id);
// the number shown to the user (and used for sorting)
export const disp = (score, size) => (score == null ? null : rate(score, size).id === 3 && score >= RATING[4].min ? FUN_CAP : score);
export const capped = (score, size) => score != null && disp(score, size) !== score;
// sort key: higher first, no score last
export const sortKey = (score, size) => (score == null ? -1 : disp(score, size));
// human range text per word, e.g. "2.5-4", "≥ 7.5", "< 2.5"
// The ONE range separator for every UI range (hours "06-08", heights "1.0-1.4 m", bands "2.5-4"). A plain hyphen: the owner
// approved it in every V16 mock-up. No em or en dashes anywhere in UI text.
export const RANGE_SEP = '-';
export const bandText = i => (i === 0 ? `< ${RATING[1].min}` : RATING[i + 1] ? `${RATING[i].min}${RANGE_SEP}${RATING[i + 1].min}` : `≥ ${RATING[i].min}`);

// Forecast horizon tiers by day index (0 = today): 0-2 firm, 3-9 fading confidence, 10-15 trend (GFS-Wave only: daily
// trend, wider height range, tide not scored). TREND_FROM is the first trend day index.
export const TREND_FROM = 10;
export const tier = i => (i < 3 ? 'firm' : i < TREND_FROM ? 'fade' : 'trend');
export const fadeOp = i => (i < 3 ? 1 : i < TREND_FROM ? +(1 - (i - 2) * 0.06).toFixed(2) : 0.55);
// Height range shown for an estimate hb: -20% .. +15% (trend days: -40% .. +40%, prefixed "~").
export const range = (hb, trend = false) => (hb == null ? null
  : trend ? [Math.max(0.1, Math.round(hb * 0.6 * 10) / 10), Math.round(hb * 1.4 * 10) / 10]
    : [Math.max(0.1, Math.round(hb * 0.8 * 10) / 10), Math.round(hb * 1.15 * 10) / 10]);
export const fmtRange = (hb, trend = false) => { const r = range(hb, trend); return r ? hRangeU(r[0], r[1], trend, RANGE_SEP) : '-'; };
// Body-scale words on hb (m): knee < 0.5 · waist < 0.8 · chest < 1.2 · head < 1.8 · overhead < 2.5 · double+.
export const BODY = [[0.5, 'knee'], [0.8, 'waist'], [1.2, 'chest'], [1.8, 'head'], [2.5, 'overhead'], [Infinity, 'double+']];
export const body = hb => (hb == null ? '' : BODY.find(([t]) => hb < t)[1]);
// Wind label: score.js applies no onshore penalty at <= 4 kn, so the UI calls it "glassy" (neutral arrow). The test uses the
// knots as shown (rounded), so a header never reads "4 kn onshore" (4.3 kn costs the score under 2%).
export const windCls = (kn, kind) => (kn != null && Math.round(kn) <= 4 ? 'glassy' : kind || 'cross');
// The word under it: onshore at 5-8 kn costs the score at most about a fifth, so it reads "light onshore" (wording only).
export const windText = (kn, kind) => { const c = windCls(kn, kind); return c === 'onshore' && Math.round(kn) <= 8 ? 'light onshore' : c; };
