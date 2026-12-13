# SurfCast — handoff (keep current)

Updated: 2026-12-13 evening IST. Repo: SurfCast (git). Live: https://yotamgoo.github.io/surfcast/ (see "Publishing" below).

## What it is
A personal surf-forecast PWA for the owner's December 2026 trip to Lombok (via Bali). Free open data only
(Open-Meteo Marine + Forecast). Vanilla JS, ES modules, no build. Run: `./run` → http://localhost:8787.
The docs folder is served for design mocks on :8788 (`cd docs && python3 -m http.server 8788`).

## Owner's rules
- Talk Hebrew, short and direct, honest. Personal tool. Nothing paid, no sign-ins, no Firecrawl, no deploy without asking.
- Don't copy Surfline (branding, layout, text, data, cams).
- Design rules (binding):
  1. Cut text to the bone: the screen reads without reading. Explanations live one tap away.
  2. Show, don't tell: shapes, angles, fills and motion carry the info. Few large exact numbers.
  3. Calm but cool: one focal point, one icon family, purposeful motion only.
  4. No AI slop: no generic dark dashboard, nested cards, gradient blobs, glass, emoji icons, stock tab bars or stat-tile rows. All states designed.
- Target identity: a precise measuring instrument for the sea (see docs/references/BOARD.md).
- Working mode: the manager session plans and reviews only. New work goes to sub-sessions (start_session, fresh,
  cwd SurfCast): Sonnet for routine work, Opus for design, Haiku for mechanical. One writer per set of files.

## State
- **Backend: done, tested (39/39, `node --test tests/`).** API documented in docs/DATA_API.md.
  - Modules:
    - app/js/score.js: score = 10 × class × size × wind × tide. Offshore = facing + 180.
    - data.js: fetch, cache, model; per-region tide shift Bali +33 / Lombok +28 min, see docs/TIDE.md.
    - spots.js: 17 seed spots with sources, assumption flags and spot class.
    - ensemble.js: 2 wave + 3 weather models give confidence.
    - sessions.js: best sessions, explain win/risk, day sentence, swell pulses, crowd hint.
    - travel.js: drive-time rule, base Kuta Lombok.
    - log.js: one-tap session log; calibration after 4 logs.
    - store.js: selectors boardView / spotView / bestSessions / todayTomorrow / pulsesView / dataStatus.
  - Offline: the service worker was verified in the owner's Chrome. It installs, and the app renders from cache with the server down.
    The in-app browser pane cannot run service workers. Not yet seen in a browser: the age display with the internet itself off.
- **UI: OLD and rejected.** app/js/app.js + css/app.css is the first generic version and does not use store.js. It will be
  rebuilt in the chosen direction.
- **Design history:**
  - Rejected: docs/shots/01-02 (first screen), docs/directions/a-corduroy, b-almanac, c-instrument.
    Reasons: decorative illustration, newspaper nostalgia and wordiness, a crude dial.
  - References: docs/references/BOARD.md (traits and the identity in five lines). The 26 third-party capture images and their lists are kept private, not in the public repo.
- **Sent to owner, awaiting pick (docs/directions/board-d1-d2.jpg):** D1 "Plate" (polar instrument of the break, light chart paper) and
  D2 "Backlit" (shared-time stack with tapes, dark backlit instrument), output docs/directions/d1-plate.html and d2-backlit.html
  plus d1.jpg / d2.jpg.

## Next
1. DONE: D1/D2 reviewed and sent. Wait for the pick. Known nits: D1 has a small swell mark and an approximate coastline; D2 has tiny tapes and two different scores at once (window 7.7 vs hour 7.8).
2. After the pick, start an Opus design sub-session to rebuild the UI (board, spot, best sessions, pulses, log, add spot, states)
   on store.js in the chosen direction, with self-hosted fonts (OFL subset; ask before downloading fonts if not cleared).
3. Sonnet sub-session: README.md (run, data sources, estimated vs measured, free deploy steps e.g. Netlify; do NOT deploy).
4. Ask the owner about a free deploy: a phone install and offline use need HTTPS, and a LAN IP is not a secure context.

## Known caveats
- Spot "facing" is an estimate for every spot. The wind kind depends on it (Uluwatu SE = cross).
- Wave models disagree on period definition (spread ~4.6 s), which pulls confidence down systematically.
- Tide height is relative to mean sea level, not chart datum.

## Deploy approval (2026-12-13)
Owner approved (via manager): public repo `surfcast` on `yotamgoo` + GitHub Pages, ONLY after the D1 UI build is finished, reviewed, tests pass. Nothing else (no other hosting, paid features, custom domain).
Before first push: (1) author emails -> GitHub noreply, keep original history as local backup branch/bundle; (2) keep `docs/references/` and third-party captures out of the public history (URLs stay in BOARD.md); (3) no secrets/home paths/log data; (4) PWA must work under `/surfcast/` (relative start_url/scope/SW paths). Verify live: loads, SW active, spot screen after offline reload. Deploy mechanics via a Sonnet sub-session. iPhone install + airplane test = owner's step.

## Publishing (2026-12-13)
Live: https://yotamgoo.github.io/surfcast/ . Repo: https://github.com/yotamgoo/surfcast (public). Deployed by `.github/workflows/pages.yml`
(uploads `app/` on every push to `main`; Pages source = GitHub Actions). Paths in the app are relative, so the `/surfcast/` sub-path works.
Checked live: data loads, service worker active, all 23 shell files in the cache `surfcast-shell-v5`. Not checked: true offline (network off) reload,
iPhone Add to Home Screen.

Branches and history (local):
- `public` = the published line. It tracks `origin/main` (single orphan root commit, author and committer `yotamgoo` with the GitHub noreply address).
  Continue work here and push with `git push` (that updates `origin/main`). Local `main` is an archive of the full private history. Do not push it.
- `main` (local) = original history incl. `docs/references/` (third-party captures) and the old author email. Never push it.
- `backup/original-history` and `~/SurfCast-backup-2026-12-13.bundle` = backups of the original history. Never delete.
- Repo-local git identity is the noreply one. On `public`, `docs/references/*` (except BOARD.md) and `docs/directions/board-d1-d2.jpg` exist only as untracked
  local files. Never `git add` them (add them to `.git/info/exclude`).
- Bump `CACHE` in `app/sw.js` whenever a shell file changes.
