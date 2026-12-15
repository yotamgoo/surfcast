# SurfCast

A personal surf-forecast PWA for a December 2026 trip to Lombok (via Bali). It rates a set of seed reef and beach spots hour by hour from free Open-Meteo data, and shows how much the forecast models agree. Vanilla JS (ES modules), no build step, no API key, no backend. Personal tool, not a navigation or safety product.

## Run locally

```bash
./run
```

Then open http://localhost:8787. It serves `app/` with `python3 -m http.server`; `PORT=9000 ./run` changes the port.

Tests (Node's built-in runner, no `npm install`):

```bash
node --test tests/
```

**Install and offline need a secure context** (HTTPS or localhost). On the Mac, `http://localhost:8787` qualifies. `./run` also listens on the local network, but a phone opening `http://<LAN IP>:8787` is *not* in a secure context, so no service worker and no offline there. Installing on a phone needs HTTPS hosting (see [Deploy](#deploy-free-not-done)).

Offline, the service worker serves the app files and the last fetched forecast comes from `localStorage`.

## Data sources

| What | Source |
|---|---|
| Swell (primary and secondary height, period, direction), wave height, `sea_level_height_msl` (tide) | Open-Meteo Marine API, `https://marine-api.open-meteo.com/v1/marine` ([docs](https://open-meteo.com/en/docs/marine-weather-api)) |
| Wind, gusts, weather code, temperature, sunrise/sunset | Open-Meteo Forecast API, `https://api.open-meteo.com/v1/forecast` |
| Model agreement, waves | `meteofrance_wave`, `ncep_gfswave025` ([ensemble.js](app/js/ensemble.js)) |
| Model agreement, wind | `ecmwf_ifs025`, `gfs_seamless`, `icon_seamless` ([ensemble.js](app/js/ensemble.js)) |
| Spot facts | Listed per spot in the `sources` field of [spots.js](app/js/spots.js): surf-forecast.com, surfindonesia.com, thesurfatlas.com, OpenStreetMap / Nominatim, indonesiansurfguide.com, rri.co.id |
| Spot database (search) | [spot-db.json](app/data/spot-db.json): 599 documented spots, most in Indonesia, the rest in about 20 other countries and Sri Lanka (name, place, position, type, direction, estimated facing), each with its source URLs. Pins and facings are approximate and marked so in the app; a spot with an unknown facing gets no rating |
| Satellite pictures (spot screen) | Copernicus Sentinel-2 L2A, true colour (bands B04/B03/B02, 10 m), read from Earth Search (Element 84) on AWS Open Data; north up, about 3 x 2 km, in [app/img/sat](app/img/sat) with the scene dates in [sat.json](app/data/sat.json). The full-size picture says "Contains modified Copernicus Sentinel data" and the scene year, and the spot screen's sources line says the satellite pictures contain modified Copernicus Sentinel data |

## Measured, modelled, estimated

**Nothing is measured at the break.** There are no buoys, tide gauges or cameras in the loop.

| Value | What it really is |
|---|---|
| Swell, wind | Gridded model forecast |
| Break height | Our estimate: each swell train × window exposure × period factor, the two combined by root sum of squares. Not a calibrated spot forecast |
| Facing, swell window, size range, spot class | Assumptions for every spot. Wind "offshore / cross / onshore" is geometry from the assumed facing |
| Coordinates, best tide, guides' wind | Sourced or assumed per spot (the `conf` field in `spots.js`) |
| Tide | ~8 km modelled sea level relative to mean sea level (not chart datum, not depth). Shifted later by 33 min (Bali) / 28 min (Lombok) after comparison with published tide predictions, not gauges ([TIDE.md](docs/TIDE.md)) |
| Confidence | Model agreement × lead time |
| Near the home base | Which spots count as near the chosen base (estimated travel within 75 min: straight line × 1.5 ÷ 35 km/h, plus 5 min; another island is never near). Used only to rank the board; no travel time is shown |
| Personal calibration | Your own session logs (4 or more per spot), stored only on that device |

## Score

`score = 10 × spot class × size × wind × tide`, with every factor kept so it can be shown. Israeli spots use a variant for a short-period wind-swell coast (`10 × class × size × wind × chop`, no tide; rules in [HANDOFF.md](docs/HANDOFF.md)). Details and the data API: [DATA_API.md](docs/DATA_API.md).

## Deploy

Live at https://yotamgoo.github.io/surfcast/ (GitHub Pages, free, HTTPS). A workflow (`.github/workflows/pages.yml`) publishes the `app/` folder on every push to `main`. All paths in the app, manifest and service worker are relative, so it works under the `/surfcast/` sub-path as well as at the root.

On a phone, open the address and choose **Add to Home Screen**.

Other static hosts work too: publish the `app/` folder (not the repo root).

## Repo layout

| Path | Contents |
|---|---|
| `app/` | The PWA: `index.html`, manifest, service worker |
| `app/js/` | Data fetch, scoring, spots, store, UI code |
| `app/css/`, `app/icons/` | Styles; app icons |
| `tests/` | Node tests and fixtures |
| `docs/` | [Handoff](docs/HANDOFF.md), data API, tide check |
| `docs/directions/`, `docs/shots/` | Design mocks, screenshots of the app |
| `docs/references/` | Only `BOARD.md` (design traits) is published; third-party reference captures stay private |
| `research/` | Raw spot research (JSON) |
| `.claude/` | Preview server config |
| `.github/workflows/` | GitHub Pages deploy |

[DESIGN.md](DESIGN.md) is the first design brief, since superseded (current state: [HANDOFF.md](docs/HANDOFF.md)); `run` is the local server script.
