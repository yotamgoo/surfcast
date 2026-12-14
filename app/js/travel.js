// Travel-aware filtering: rough drive time from a home base, no routing API.
// Rule (stated in the UI): straight-line distance × 1.5 road detour ÷ 35 km/h average (Lombok/Bali back roads),
// plus a flat 5 min to park. Different island = needs a boat, not drivable for a dawn session.
// Checked against two known trips (Kuta Lombok → Gerupuk ≈ 20-25 min, → Desert Point ≈ 2.5-3 h): close enough to rank.

export const BASES = [
  { id: 'kuta-lombok', name: 'Kuta, Lombok', island: 'Lombok', lat: -8.8955, lon: 116.2830 },
  { id: 'canggu', name: 'Canggu, Bali', island: 'Bali', lat: -8.6478, lon: 115.1385 },
  { id: 'uluwatu', name: 'Bukit (Uluwatu), Bali', island: 'Bali', lat: -8.8091, lon: 115.1186 },
];

// Areas for grouping on the board.
export const AREA = {
  'desert-point': 'Lombok southwest', 'gerupuk-inside': 'Kuta Lombok', 'gerupuk-outside-right': 'Kuta Lombok',
  'gerupuk-outside-left': 'Kuta Lombok', 'don-don': 'Kuta Lombok', 'mawi': 'Kuta Lombok', 'selong-belanak': 'Kuta Lombok',
  'are-guling': 'Kuta Lombok', 'ekas-inside': 'Ekas (Lombok east)', 'ekas-outside': 'Ekas (Lombok east)',
  'uluwatu': 'Bukit', 'padang-padang': 'Bukit', 'bingin': 'Bukit', 'canggu-echo': 'Canggu', 'canggu-batu-bolong': 'Canggu',
  'keramas': 'Bali east', 'medewi': 'Bali west',
};
export const areaOf = s => AREA[s.id] || s.region;

const R = 6371;
export function km(a, b) {
  const t = x => (x * Math.PI) / 180;
  const dLat = t(b.lat - a.lat), dLon = t(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Further than this from the base is not a drive (another island, country or ocean): no drive time is shown at all.
export const FAR_KM = 250;
export const isFar = (base, spot) => km(base, spot) > FAR_KM;
// Minutes, or null when the spot is on another island than the base or far away.
export function driveMin(base, spot) {
  // any other place label (Nusa Lembongan, Sumbawa, Java, "Portugal, Ericeira") is not a drive from the base's island
  if (spot.region && base.island && spot.region !== base.island) return null;
  if (isFar(base, spot)) return null;
  return Math.round((km(base, spot) * 1.5 / 35) * 60 + 5);
}
export const fmtDrive = m => (m == null ? 'boat crossing' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`);

// Reachable for a dawn session = drivable within maxMin (default 75).
export const reachable = (base, spot, maxMin = 75) => { const m = driveMin(base, spot); return m != null && m <= maxMin; };
