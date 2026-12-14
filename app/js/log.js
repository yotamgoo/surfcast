// Personal calibration: one-tap session log, stored only on this device.
// Each log: { spotId, t (iso local hour), size: -1 smaller | 0 as forecast | +1 bigger, good: true|false, fc (forecast hb) }.
// After MIN_LOGS for a spot, its height estimate is multiplied by a correction: 1 + 0.2 × mean(size), clamped 0.7-1.3.
// Shown in the UI as "your correction", never mixed silently into the source numbers.

const KEY = 'surfcast.log.v1';
export const MIN_LOGS = 4;

export const readLogs = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
export function addLog(entry) {
  const all = readLogs();
  all.push({ ...entry, at: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full */ }
  return all;
}
export function removeLastLog(spotId) {
  const all = readLogs();
  for (let i = all.length - 1; i >= 0; i--) if (all[i].spotId === spotId) { all.splice(i, 1); break; }
  localStorage.setItem(KEY, JSON.stringify(all));
  return all;
}

// → { n, factor (1 when not enough logs), mean, good (share of good sessions), active }
export function calibration(logs, spotId) {
  const mine = logs.filter(l => l.spotId === spotId);
  const n = mine.length;
  if (!n) return { n: 0, factor: 1, mean: 0, good: null, active: false };
  const mean = mine.reduce((s, l) => s + l.size, 0) / n;
  const good = mine.filter(l => l.good).length / n;
  const active = n >= MIN_LOGS;
  const factor = active ? Math.max(0.7, Math.min(1.3, 1 + 0.2 * mean)) : 1;
  return { n, factor, mean, good, active };
}
