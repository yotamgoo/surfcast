// Seed spots. Facts only (no guide prose). `conf` marks each judgement field:
// 's' = sourced (see sources), 'a' = assumption (inferred from map orientation or general knowledge; check on site).
// facing: bearing the break faces out to sea. swell: [from, to] clockwise window of swell directions (coming FROM).
// offshore: wind direction (coming FROM) that blows offshore. tide: low | low-mid | mid | mid-high | high | all.
// tideDir: 'rising' | 'falling' | null, only where the spot's tideNote / cited sources name a direction (desert-point: sources split).
// swell window width (±20-25° around the guides' direction) is our choice → always 'a'.
// quality: spot class 0.5-1, the best this wave gets on a perfect day (beginner beach 0.5 … world-class reef 1).
//   Assumption from type/level/reputation; it caps the score so a perfect small beach day doesn't outrank a good reef day.
// size: working range of the *estimated* break height in metres {min, ideal:[lo,hi], max}: assumption for all spots.
export const SEED = [
 {
  "id": "desert-point",
  "quality": 1.0,
  "name": "Desert Point",
  "region": "Lombok",
  "lat": -8.7347,
  "lon": 115.8363,
  "type": "reef",
  "dir": "left",
  "level": "expert",
  "facing": 300,
  "swell": [
   200,
   245
  ],
  "offshore": 125,
  "tide": "low",
  "size": {
   "min": 1.5,
   "ideal": [
    2,
    3.2
   ],
   "max": 4.5
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "a",
   "tide": "s"
  },
  "tideNote": "low (works around low; sources split on rising vs falling)",
  "tideDir": null,  // sources split on rising vs falling
  "notes": "Min swell: indonesiansurfguide 6 ft (6-15 ft range); other guides ~1.5 m / 5-6 ft. Wind: surf-forecast says ENE, indonesiansurfguide says SE; 125 (SE/ESE) is a compromise. surf-forecast coords (-8.77,115.83) are ~4 km off the OSM break point.",
  "sources": [
   "https://www.surf-forecast.com/breaks/Desert-Point-Bangko-Bangko",
   "https://indonesiansurfguide.com/surf-spot/desert-point/",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "gerupuk-inside",
  "quality": 0.75,
  "name": "Gerupuk Inside",
  "region": "Lombok",
  "lat": -8.9153,
  "lon": 116.3655,
  "type": "reef",
  "dir": "right",
  "level": "beginner",
  "facing": 180,
  "swell": [
   190,
   235
  ],
  "offshore": 45,
  "tide": "mid-high",
  "size": {
   "min": 0.5,
   "ideal": [
    0.8,
    1.6
   ],
   "max": 2.2
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid (rising, mid to high)",
  "tideDir": "rising",
  "notes": "Bay opens south; facing from coastline. surfindonesia wind NE (cross-offshore in dry-season trades).",
  "sources": [
   "https://www.surfindonesia.com/lombok-surf-spots/gerupuk/",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "gerupuk-outside-right",
  "quality": 0.85,
  "name": "Gerupuk Outside Right",
  "region": "Lombok",
  "lat": -8.9256,
  "lon": 116.352,
  "type": "reef",
  "dir": "right",
  "level": "intermediate",
  "facing": 185,
  "swell": [
   190,
   235
  ],
  "offshore": 0,
  "tide": "mid-high",
  "size": {
   "min": 0.8,
   "ideal": [
    1.2,
    2.2
   ],
   "max": 3
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "a",
   "tide": "s"
  },
  "tideNote": "high (rising, mid to high)",
  "tideDir": "rising",
  "notes": "surfindonesia lists wind NW; bay faces S so true offshore ~N; used 0. Needs bigger swell (thesurfatlas).",
  "sources": [
   "https://www.surfindonesia.com/lombok-surf-spots/gerupuk/",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "gerupuk-outside-left",
  "quality": 0.85,
  "name": "Gerupuk Outside Left",
  "region": "Lombok",
  "lat": -8.9269,
  "lon": 116.365,
  "type": "reef",
  "dir": "left",
  "level": "intermediate",
  "facing": 180,
  "swell": [
   180,
   225
  ],
  "offshore": 90,
  "tide": "mid",
  "size": {
   "min": 0.8,
   "ideal": [
    1.2,
    2
   ],
   "max": 3
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid",
  "tideDir": null,  // note names no direction
  "notes": "OSM has two 'Outside Left' points (-8.9269,116.3650 and -8.9505,116.3632); used the one at the bay mouth. surfindonesia wind E; swell SW (surfindonesia) vs S (thesurfatlas).",
  "sources": [
   "https://www.surfindonesia.com/lombok-surf-spots/gerupuk/",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "don-don",
  "quality": 0.65,
  "name": "Don-Don (Gerupuk)",
  "region": "Lombok",
  "lat": -8.9109,
  "lon": 116.3548,
  "type": "reef",
  "dir": "both",
  "level": "beginner",
  "facing": 180,
  "swell": [
   160,
   205
  ],
  "offshore": 45,
  "tide": "all",
  "size": {
   "min": 0.5,
   "ideal": [
    0.8,
    1.5
   ],
   "max": 2.2
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "all (falling best)",
  "tideDir": "falling",
  "notes": "surfindonesia: swell S, wind NE, all tides outgoing. Inside the bay, so needs decent swell to reach it (assumption).",
  "sources": [
   "https://www.surfindonesia.com/lombok-surf-spots/gerupuk/",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "ekas-inside",
  "quality": 0.7,
  "name": "Ekas Inside",
  "region": "Lombok",
  "lat": -8.875,
  "lon": 116.452,
  "type": "reef",
  "dir": "left",
  "level": "beginner",
  "facing": 200,
  "swell": [
   180,
   225
  ],
  "offshore": 110,
  "tide": "all",
  "size": {
   "min": 0.6,
   "ideal": [
    0.9,
    1.8
   ],
   "max": 2.5
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "all (falling best per surfindonesia; mid per surf-forecast)",
  "tideDir": "falling",  // one source only (surfindonesia); surf-forecast says mid, no direction
  "notes": "DIRECTION CONFLICT: surf-forecast says right, surfindonesia left+right, thesurfatlas left; recorded 'left' (majority/common usage). Coordinates approximate (surf-forecast gives -8.87,116.46 at 2 decimals; no OSM break point) - verify on imagery. Wind: E (surf-forecast) vs SE (surfindonesia).",
  "sources": [
   "https://www.surf-forecast.com/breaks/Ekas-Inside",
   "https://www.surfindonesia.com/lombok-surf-spots/ekas-bay/",
   "https://thesurfatlas.com/?p=4363",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "ekas-outside",
  "quality": 0.85,
  "name": "Ekas Outside",
  "region": "Lombok",
  "lat": -8.89,
  "lon": 116.45,
  "type": "reef",
  "dir": "right",
  "level": "intermediate",
  "facing": 200,
  "swell": [
   180,
   225
  ],
  "offshore": 110,
  "tide": "mid-high",
  "size": {
   "min": 0.9,
   "ideal": [
    1.3,
    2.4
   ],
   "max": 3.2
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid to high (rising)",
  "tideDir": "rising",
  "notes": "DIRECTION CONFLICT: surf-forecast says left, surfindonesia right, thesurfatlas A-frame (both); recorded 'right'. Swell: SSW (surf-forecast) vs SE (surfindonesia, likely an error for a S-facing reef). Coordinates approximate (surf-forecast -8.89,116.45) - verify on imagery.",
  "sources": [
   "https://www.surf-forecast.com/breaks/Ekas-Outside",
   "https://www.surfindonesia.com/lombok-surf-spots/ekas-bay/",
   "https://thesurfatlas.com/?p=4363"
  ]
 },
 {
  "id": "mawi",
  "quality": 0.85,
  "name": "Mawi",
  "region": "Lombok",
  "lat": -8.887,
  "lon": 116.1592,
  "type": "reef",
  "dir": "both",
  "level": "intermediate",
  "facing": 190,
  "swell": [
   200,
   245
  ],
  "offshore": 90,
  "tide": "mid",
  "size": {
   "min": 0.8,
   "ideal": [
    1.2,
    2.2
   ],
   "max": 3
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid (high mellower, low shallow)",
  "tideDir": null,
  "notes": "A-frame reef (surfindonesia, thesurfatlas); one search snippet called it a beach break - ignored. Level intermediate (surfindonesia) vs advanced (thesurfatlas). surf-forecast best swell SW, wind E.",
  "sources": [
   "https://www.surf-forecast.com/breaks/Mawi",
   "https://www.surfindonesia.com/lombok-surf-spots/mawi/",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "selong-belanak",
  "quality": 0.5,
  "name": "Selong Belanak",
  "region": "Lombok",
  "lat": -8.8715,
  "lon": 116.161,
  "type": "beach",
  "dir": "both",
  "level": "beginner",
  "facing": 185,
  "swell": [
   160,
   205
  ],
  "offshore": 70,
  "tide": "all",
  "size": {
   "min": 0.3,
   "ideal": [
    0.5,
    1.1
   ],
   "max": 1.6
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "high (rising), surfable all tides",
  "tideDir": "rising",
  "notes": "Lat/lon = OSM beach centroid nudged seaward. surfindonesia: swell S, wind ENE.",
  "sources": [
   "https://www.surfindonesia.com/lombok-surf-spots/selong-belanak/",
   "https://thesurfatlas.com/?p=4363",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "are-guling",
  "quality": 0.8,
  "name": "Are Guling",
  "region": "Lombok",
  "lat": -8.9084,
  "lon": 116.2463,
  "type": "reef",
  "dir": "right",
  "level": "intermediate",
  "facing": 180,
  "swell": [
   180,
   225
  ],
  "offshore": 0,
  "tide": "low-mid",
  "size": {
   "min": 0.8,
   "ideal": [
    1.2,
    2
   ],
   "max": 2.8
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "a"
  },
  "tideNote": "low to mid (RRI); another guide says high for the left",
  "tideDir": null,  // note names no direction
  "notes": "Bay has a right (west) and a left (east, -8.9060,116.2500, near Gili Nusa). Wind N offshore (RRI). Level not stated anywhere -> assumption. Tide conflicting between guides.",
  "sources": [
   "https://rri.co.id/voice-of-indonesia/tourism/2770593/air-guling-pairs-fast-barrels-with-long-right-hand-rides-for-surfers",
   "https://thesurfatlas.com/?p=4363",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "uluwatu",
  "quality": 1.0,
  "name": "Uluwatu",
  "region": "Bali",
  "lat": -8.815,
  "lon": 115.0865,
  "type": "reef",
  "dir": "left",
  "level": "expert",
  "facing": 250,
  "swell": [
   190,
   245
  ],
  "offshore": 135,
  "tide": "all",
  "size": {
   "min": 1,
   "ideal": [
    1.5,
    3
   ],
   "max": 5
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "all (sections differ: Racetracks/Outside Corner low, Bombie high)",
  "tideDir": null,
  "notes": "Point = main peak off Suluban (OSM beach -8.8152,115.0886, moved ~200 m seaward). surf-forecast: SW swell, SE wind, tide not a factor. surfindonesia spot-wide fields look like a template copy (labelled 'Balian').",
  "sources": [
   "https://www.surf-forecast.com/breaks/Uluwatu",
   "https://www.surfindonesia.com/bali-surf-spots/uluwatu/",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "padang-padang",
  "quality": 1.0,
  "name": "Padang Padang",
  "region": "Bali",
  "lat": -8.81,
  "lon": 115.103,
  "type": "reef",
  "dir": "left",
  "level": "expert",
  "facing": 305,
  "swell": [
   200,
   250
  ],
  "offshore": 135,
  "tide": "mid-high",
  "size": {
   "min": 1.6,
   "ideal": [
    2,
    3.5
   ],
   "max": 4.5
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid to high (rising)",
  "tideDir": "rising",
  "notes": "surf-forecast swell SW; surfindonesia says W. Known to need solid swell to break (not quantified by sources read).",
  "sources": [
   "https://www.surf-forecast.com/breaks/Padang-Padang",
   "https://www.surfindonesia.com/bali-surf-spots/padang-padang/",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "bingin",
  "quality": 0.9,
  "name": "Bingin",
  "region": "Bali",
  "lat": -8.8055,
  "lon": 115.113,
  "type": "reef",
  "dir": "left",
  "level": "intermediate",
  "facing": 300,
  "swell": [
   200,
   245
  ],
  "offshore": 110,
  "tide": "mid",
  "size": {
   "min": 0.9,
   "ideal": [
    1.2,
    2
   ],
   "max": 2.8
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid (falling)",
  "tideDir": "falling",
  "notes": "surfindonesia rates 'experienced'; recorded intermediate-to-expert -> 'intermediate' is an assumption. Wind E (surf-forecast) vs SE (surfindonesia).",
  "sources": [
   "https://www.surf-forecast.com/breaks/Bingin",
   "https://www.surfindonesia.com/bali-surf-spots/bingin-beach/",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "canggu-echo",
  "quality": 0.8,
  "name": "Canggu · Echo Beach",
  "region": "Bali",
  "lat": -8.6555,
  "lon": 115.124,
  "type": "reef",
  "dir": "both",
  "level": "intermediate",
  "facing": 225,
  "swell": [
   180,
   245
  ],
  "offshore": 20,
  "tide": "mid",
  "size": {
   "min": 0.7,
   "ideal": [
    1,
    2
   ],
   "max": 2.8
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid (rising)",
  "tideDir": "rising",
  "notes": "surfindonesia 'Echo Beach Left': left, swell S, wind N. surf-forecast 'Canggu' page (reef, L+R, SW swell, NE wind) used for the area. Peak also has a right -> 'both'.",
  "sources": [
   "https://www.surfindonesia.com/bali-surf-spots/canggu-surf/",
   "https://www.surf-forecast.com/breaks/Canggu",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "canggu-batu-bolong",
  "quality": 0.6,
  "name": "Canggu · Batu Bolong",
  "region": "Bali",
  "lat": -8.6607,
  "lon": 115.1303,
  "type": "reef",
  "dir": "both",
  "level": "beginner",
  "facing": 225,
  "swell": [
   200,
   245
  ],
  "offshore": 20,
  "tide": "low",
  "size": {
   "min": 0.4,
   "ideal": [
    0.6,
    1.4
   ],
   "max": 2
  },
  "conf": {
   "coords": "s",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "low (per surfindonesia)",
  "tideDir": null,
  "notes": "surfindonesia lists left only, low tide; bali.com and surf-forecast Canggu say lefts and rights. Low-tide claim is from one source only.",
  "sources": [
   "https://www.surfindonesia.com/bali-surf-spots/canggu-surf/",
   "https://www.surf-forecast.com/breaks/Canggu",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "keramas",
  "quality": 0.95,
  "name": "Keramas",
  "region": "Bali",
  "lat": -8.6015,
  "lon": 115.334,
  "type": "reef",
  "dir": "right",
  "level": "expert",
  "facing": 160,
  "swell": [
   150,
   200
  ],
  "offshore": 320,
  "tide": "high",
  "size": {
   "min": 0.8,
   "ideal": [
    1.2,
    2.2
   ],
   "max": 3
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "high (rising)",
  "tideDir": "rising",
  "notes": "Lat/lon = OSM Komaneka hotel moved seaward; verify. surfindonesia: right, S swell, NW wind, high incoming. Wannasurf (search snippet only, page timed out) says rights and lefts. Offshore NW = wet-season wind; dry-season SE trades blow onshore (assumption from facing).",
  "sources": [
   "https://www.surfindonesia.com/bali-surf-spots/keramas/",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 },
 {
  "id": "medewi",
  "quality": 0.85,
  "name": "Medewi",
  "region": "Bali",
  "lat": -8.421,
  "lon": 114.805,
  "type": "point",
  "dir": "left",
  "level": "intermediate",
  "facing": 200,
  "swell": [
   180,
   225
  ],
  "offshore": 22,
  "tide": "mid",
  "size": {
   "min": 0.9,
   "ideal": [
    1.2,
    2.5
   ],
   "max": 3.5
  },
  "conf": {
   "coords": "a",
   "facing": "a",
   "swell": "a",
   "offshore": "s",
   "tide": "s"
  },
  "tideNote": "mid (surf-forecast); 'any' per surfindonesia (template field, doubtful)",
  "tideDir": null,
  "notes": "Cobblestone/rivermouth left point. surf-forecast: SSW swell, NNE wind, mid tide. surfindonesia level beginner-intermediate.",
  "sources": [
   "https://www.surf-forecast.com/breaks/Medewi",
   "https://www.surfindonesia.com/bali-surf-spots/medewi/",
   "https://nominatim.openstreetmap.org",
   "https://www.openstreetmap.org (surf-break points)"
  ]
 }
];

const USER_KEY = 'surfcast.userSpots.v1';
export const userSpots = () => { try { return JSON.parse(localStorage.getItem(USER_KEY)) || []; } catch { return []; } };
export const saveUserSpots = list => localStorage.setItem(USER_KEY, JSON.stringify(list));
// V10: users can no longer add spots (owner decision). Spots saved by the old add-spot form stay in localStorage untouched
// but are not loaded. Searched database spots are fetched one at a time on demand (store.js loadDbSpot).
export const allSpots = () => [...SEED];

// Build a user spot from coordinates + facing; the rest is derived and labelled as assumption.
export function makeSpot({ name, lat, lon, facing, tide = 'all', offshore, swellHalf = 45 }) {
  facing = ((+facing % 360) + 360) % 360;
  return {
    id: 'u-' + Math.random().toString(36).slice(2, 8), name: name || `Spot ${(+lat).toFixed(2)}, ${(+lon).toFixed(2)}`,
    region: 'Mine', lat: +lat, lon: +lon, type: 'unknown', dir: '', level: '', user: true,
    facing, swell: [(facing - swellHalf + 360) % 360, (facing + swellHalf) % 360],
    offshore: offshore != null && offshore !== '' ? +offshore : (facing + 180) % 360, tide,
    size: { min: 0.6, ideal: [1, 2], max: 3 }, quality: 0.8,
    conf: { coords: 's', facing: 's', swell: 'a', offshore: offshore ? 's' : 'a', tide: 's' }, sources: [],
  };
}
