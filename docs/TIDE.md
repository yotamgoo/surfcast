# Tide source check (2026-12-13)

## What the app uses
`sea_level_height_msl` from the Open-Meteo Marine API (`js/data.js`, hourly, `cell_selection=sea`). Per hour it is
normalised to 0..1 inside a +-12 h window (`normaliseTide` in `score.js`), so only the *shape and timing* of the
curve matter to the score, not the absolute level.

## What Open-Meteo says (https://open-meteo.com/en/docs/marine-weather-api, read 2026-12-13)
- Source: "MeteoFrance SMOC Currents, Tides", global, 0.08 deg (~8 km), hourly, 10 days, updated every 24 h.
  Credited as generated using E.U. Copernicus Marine Service information.
- "Tides and ocean currents are computed at 0.08 deg (~8 km) resolution using numerical models. Accuracy at
  coastal areas is limited. This is not suitable for coastal navigation and does not replace your nautical almanac."
- Variable note: the height "accounts for ocean tides, the inverted barometer effect, sea surface height, global
  mean steric variation, and global mean mass volume variation. The reference (datum) height is the global mean sea
  level, not the lowest astronomical tide. Accuracy is limited in coastal areas ... it may be completely unreliable
  further inland."

So: a numerical ocean model (tide + weather-driven sea level), mean-sea-level datum, ~8 km grid, no harmonic
station fit.

## Method
- Open-Meteo: lat -8.75, lon 115.22 (snapped to marine cell -8.708, 115.208, ~5 km north of Benoa harbour),
  `forecast_days=5`, `timezone=auto` (WITA). High/low times = local extrema of the hourly series with a
  3-point parabola for sub-hour timing (same code idea as `tideExtrema` in `store.js`).
- Reference: tide-forecast.com "Denpasar" page (station -8.65, 115.22, times in WITA), which is the Benoa/Denpasar
  harbour prediction. One page view; no Benoa-named page exists on that site. Taken 2026-12-13.
- Each of the 19 reference highs/lows for 14-18 Dec 2026 was matched to the nearest Open-Meteo extremum of the same
  type. (One more early-14-Dec high was dropped: the Open-Meteo series starts at 00:00, so its extremum is missing.)

## Result
| | n | mean | range | sd |
|---|---|---|---|---|
| Open-Meteo minus reference, time of each high/low | 19 | **-33 min** (Open-Meteo is earlier) | -36 to -28 min | 2.5 min |

Highs and lows behave the same. Example 14 Dec: reference L 06:57, H 13:16, L 18:45; Open-Meteo L 06:22, H 12:44, L 18:13.

Height: the daily range matches closely (14 Dec: 2.01 m Open-Meteo vs 2.03 m reference; 15 Dec 1.82 vs 1.81;
16 Dec 1.53 vs 1.54). Per extremum, reference minus Open-Meteo is a near-constant 0.88-0.89 m: that is the datum
difference (mean sea level vs chart datum), not an error. The spring/neap trend in 14-18 Dec (range 2.0 -> 1.5 m
falling) is reproduced.

## Verdict
**Good for timing, with a small systematic lead.** Over five days the model tide runs a steady ~33 min (+-3) early
against the harbour prediction; the pattern is stable, so it is far inside the 3 h score windows and the 1 h tide
look-ahead in `explain()`. **Amplitude (range) agrees at this port within ~0.02 m on the days checked, but treat that as
lucky for one open-coast-ish harbour:** Open-Meteo itself warns coastal accuracy is limited, and absolute levels are
MSL, not chart datum (never show them as "depth"). Normalised 0..1 use is appropriate; absolute metres are fine only as
"relative to mean sea level".

## Caveats (be honest)
- One site, one reference page, one location, 5 days. The reference is also a model/harmonic product, not a gauge.
- The 33 min lead may belong to either side (cell is ~5 km from the station; reef passes and Lombok Strait spots
  can have different phase). Not checked at Lombok (Desert Point, Gerupuk), Ekas or the Bukit reefs, where timing
  can differ by more. Lombok was checked afterwards (section below).
- Reef-break spots depend on local water depth over the reef, which no 8 km model sees.
- Suggested follow-up: compare one Lombok bay against a second source, and log "tide matched / didn't" with
  session logs.

## Lombok check (2026-12-13) and decision
Same method as Benoa (hourly series, 3-point parabola for sub-hour extremum, nearest same-type match, 14-18 Dec 2026).
`minutely_15` is accepted by the API but is only an interpolation of the hourly data, so the hourly+parabola method was kept.
Benoa was re-run with the same script: n=19, mean -32.7, sd 2.5 (unchanged).

References (tide-forecast.com family, harmonic, WITA): no Lembar page exists there (404). Used
surf-forecast.com "Kuta Bay-Lombok" tides, which takes the station **Aan** (3 km from Kuta), and tide-forecast.com **Mataram**.

| Open-Meteo cell | reference | n | mean offset | range | sd |
|---|---|---|---|---|---|
| Benoa -8.75,115.22 | Denpasar | 19 | -32.7 min | -36 to -28 | 2.5 |
| Gerupuk -8.9256,116.352 (cell -8.958,116.375) | Aan | 19 | **-27.9 min** | -35 to -21 | 3.6 |
| Kuta -8.91,116.29 | Aan | 19 | -28.8 min | -35 to -22 | 3.2 |
| Lembar -8.75,116.07 | Mataram | 18 | -24.5 min | -52 to -14 | 8.4 |
| Mataram -8.58,116.07 | Mataram | 18 | -20.7 min | -52 to -3 | 11.0 |

Highs and lows agree within ~1 min in every row. Range: Gerupuk model vs Aan within ~0.01-0.05 m per extremum (ref minus model
level is a near-constant 0.94 m = datum difference). Mataram's range is much lower (about 0.6 to 1.6 m) and its mixed-tide
pattern fits worse (sd 8-11 min), so the west coast is the weakest fit.

Decision: both regions are consistent (sd <= 10 min at the surf area, same early sign, 28 vs 33 min). Applied in
`app/js/data.js`: `TIDE_SHIFT_MIN = { Bali: 33, Lombok: 28 }`; `model()` delays the sea-level series by that many minutes
(linear interpolation between hours, first hour becomes null) before normalising, so the score tide factor and
`rising` use the shifted curve. Test: `tests/tide_shift.test.mjs`.

Why it is still modest: the references are themselves predictions (harmonic, not gauges), one 5-day window, and the Lombok
reference is a single station (Aan) near Kuta. Lombok west/south-west spots (Desert Point, Lembar side) drifted -25 min with
higher scatter; 28 min is within ~5 min of that, well inside the 3 h windows. Linear interpolation of a semidiurnal curve
adds <= 0.04 normalised-height error. Not verified at Ekas, Bukit reefs or Desert Point against a gauge; log "tide
matched / didn't" in sessions to check.
