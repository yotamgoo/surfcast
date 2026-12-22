# SurfCast — handoff (keep current)

Updated: 2026-12-14 (V16 live; follow-ups on v16-ui). Repo: SurfCast (git). Live: https://yotamgoo.github.io/surfcast/ (see "Publishing" below).

## Tide direction in the score (rule fixed before the comparison; owner: "put rising and falling into the score")
- score = 10 x class x size x wind x tide, now tide = level factor x direction factor.
- Spot field `tideDir`: 'rising' | 'falling' | null, taken only from the spot's own `tideNote` and cited sources in spots.js.
- State at an hour, from the same shifted sea-level series: slope = (level one hour later - level one hour earlier) / 2, divided by
  that day's range (the +-12 h min/max window `normaliseTide` uses). rising if slope > +0.04 of the range per hour, falling if < -0.04,
  else slack. At the ends of the series the one available neighbour is used; a null level gives state null and factor 1.
- Direction factor: 1.00 match, 0.93 slack, 0.85 opposite, 1.00 when `tideDir` is null; also for spots whose level preference is "all".
- Trend days (11-16) have no sea level, so tide stays unscored there, exactly as before.
- Why text (sessions.js explain): level and direction, e.g. "mid, rising: suits this spot". Numbers are not tuned after the comparison.

## The look (v58: glass A made the default, compacted)
From the glass-variants trial (67c354f), the owner picked variant A. B, C, the `?look=` switch and the body classes are gone; the rules are plain selectors at the end of `css/app.css`, card values are the `--card-*` tokens in `css/tokens.css`.
- Cards: 1 px stroke (`--card-stroke`, blue .16), fill white .76 (js/sky.js raises it to .92 over a dark band), `blur(10px) saturate(130%)`, no sheen. The page tint is the two pale fields that were already under the page; below the band the cards differ from flat white by a few RGB levels at most.
- Small text on the first card keeps 4.5:1 over the band (measured worst 4.68 spot, 4.91 Home; the fill alpha is what holds it, do not go below .75).
- No blur inside blur: the value pills have none, and the satellite card (it holds the blurred disc) is the one card that does not blur. Blurred layers on Home: 6 in the first screen (search, 4 charts, tab bar), 8 in the page.
- Compact plots: `TRK_H` in js/ui/draw.js (76/56/88/76, `scoreTop`, `windTop`); the board's card headers drop what the hero says. Home at 390x844 shows hero and all four charts above the tab bar. Fallbacks (`@supports not`, `prefers-reduced-transparency`) cover every rule.

## Israel (v57: one rating system)
- Israel is rated by the same code as every other spot. A database record whose id starts `il_` goes through `dbSpot()` and `rate()` exactly like any
  other database record; there is no Israel-only profile or formula. If the rating is bad in Israel, it is bad. tests/one-rating.test.mjs
  pins this (an `il_` record and an identical non-`il_` record give identical spot parameters and ratings); tests/golden-indonesia.test.mjs pins the seeds.
- `ratable(rec)` is one rule for every record: a seed, or a facing of medium or high confidence, and not `sheltered` (the pin is inside a harbour or marina basin).
- Facing of the 46 `il_` rows (stored value never changed): checked against the OSM coastline (`natural=coastline`, land on the left of each way, so the seaward
  normal is the segment bearing plus 90 degrees). Take the nearest coastline point to the pin and every segment within 300 m of it; the normal N is the
  length-weighted circular mean of their seaward normals, the spread the largest angle between any of them and N. A row is "OSM coastline normal, open
  stretch" (confidence medium) when the stored facing is within 20 degrees of N, the spread is at most 30 degrees and the pin is not sheltered. Any other
  row keeps its confidence and `facing_method` names the failed condition. The six rows that were medium before v55 and fail the test (Dolphinarium, Hilton,
  Topsy, Tel Baruch, The Peak, Kadarim) stay medium, as they were.
- `harbour` (pin within 300 m of a harbour, marina, port or a breakwater belonging to one) is a display flag only: the facts sheet adds "harbour wall nearby"
  to the swell window, and nothing in the score or in `ratable` reads it.
- Bases: Haifa, Sharon, Tel Aviv, South (island "Israel", same reach rule). An Israeli base makes the board the ratable Israeli spots (one batch, own cache key
  `surfcast.data.il.v2`, own ensemble key `surfcast.ensemble.il.v1`, Israeli clock); an Indonesian base keeps the built-in spots. `setBase()` in store.js switches.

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
  4. No AI slop: no generic dark dashboard, nested cards, gradient blobs, emoji icons, stock tab bars or stat-tile rows. All states designed.
     (V16 supersedes the old "no gradient, no glass" rule: the owner approved one blue sea band and white glass cards, see "V16 design rules".)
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
- **UI: V16 baseline live 2026-12-14 19:53 IST at 6452392; Gate A for V16 passed. a138a81 live 2026-12-14 20:35 IST,
  Gate B passed (spot database public), shell cache v12.** The manager publishes each verified update from branch `v16-ui`. Since the baseline:
  board list shows the top 5 with "All N spots"; day card as four separate track cards with numbers (owner's pick; the ?tracks flag is gone);
  time-of-day tabs show their hours; hourly quiet refresh; home base switch; database honesty fixes.
  Board, spot (graph + table), search, four sheets (height estimate, rating words, spot facts, home base) and the 16-day page on store.js.
  Data runs to 16 days (best-match marine + NCEP GFS-Wave for days 11-16, wind to 16 days). Tests: 78/78.
  Search reads the spot database app/data/spot-db.json (T9 export shape; tracked and precached since the Gate B commit).
  Snapshot 2026-12-15: 565 worldwide records (Indonesia plus about 20 countries and Sri Lanka; `island` holds a short place
  label such as "Portugal, Ericeira"), 171 with a medium/high facing (rated, marked approximate), the rest unrated, 19 with
  facing null (reef passes). Each new snapshot is one command from the repo root, then a CACHE bump and the counts here and in
  README: `cp ../Waves/registry/export/surfcast_public.json app/data/spot-db.json` (the public export only; never the "all" one).
  The board shows the 17 seed spots; database spots appear in search and when opened. Add-spot stays removed.
  Satellite card (S, v28-v34): a small card (the picture about 150 px tall at 390), a Sentinel-2 picture of the coast (true colour, sea brightened, north up, about 3 km wide) in a glass
  card after the "now" card, for spots that have one; tap opens the whole 3:2 frame in a sheet. No marker on the picture (most
  pins are approximate). The card is the picture alone: one round smoked-glass HUD (hairline ring, 12 ticks; a marker on the ring at the bearing swell comes from, light blue, and wind comes from, white and smaller, both pointing inward; the two figures in the middle; about 80 px at 390), no compass letters on the frame; the caption and the licence credit "Contains modified Copernicus Sentinel data <scene
  year>" are in the full-size sheet, and the spot footer says the pictures contain modified Copernicus data (tools: tests/sat.test.mjs). js/sat.js looks pictures up in app/data/sat.json ({ <database id>: { date, c, v } }, c the frame's centre [lat, lon], v the first 8 hex of the file's SHA-1); a database spot uses its own id, a
  built-in spot the database records folded into it within 3 km (spotdb.js buildDb dbIds; alt names fold far records too, such
  as "The Peak" in Haifa into Uluwatu). No entry: no card. The pictures (app/img/sat/<id>.jpg, 780 x 520, 35-65 kB) are not
  precached: the service worker keeps each after its first view in its own cache (surfcast-sat-v1, at most 150, kept across
  releases, one per spot: the address carries the scene date and the file hash, img/sat/<id>.jpg?d=<date>&v=<hash>, so a newer scene, or
  the same scene re-centred or re-toned, replaces the old one);
  a picture that fails to load removes its card.
  Wind and swell on the picture (v34): at the "now" card's hour, two small glass chips, each an arrow and its figure ("Swell 1.4 m
  10 s", "Wind 6 kn"; the swell arrow heavier and deep blue, grey (ink3) when the spot's window blocks it). True bearings on the north-up
  picture, pointing the way each travels (from + 180; js/sat.js travelDeg). The chips go where the picture is water (a 78 x 52
  sample of the loaded picture on a canvas, js/sat.js pxKind: less blue than red, or plainly green, is land), on the facing side
  of the pin when the facing is rated, never within 250 m of the pin, 8 px clear of the edge and of each other (placeArrows). Once
  they are placed the now card drops its two dials and keeps the figures and words; the facts row keeps its height, so nothing
  moves. Until then (loading, a failed picture, no room) the dials stay, and spots without a picture never change. Under the
  picture two lines (v36): "North up", which becomes "Wind and swell now, 14:53 · north up" (another day: "Thu 17, 11:00") once
  the arrows are on, then the credit alone (the scene date and credit need 347 px at 11 px, more than a 360 screen gives).
  The sheet keeps the full wording and carries the arrows too (whole frame); the chips never take the tap. Arrow glyphs about
  29 px long (v36). The now card's wind column names its subject once the dial goes ("Wind offshore", "Wind from S", "Glassy"); beside a dial it keeps the short word.
  The producer drops scenes that fail its cloud rules and pins that sit inland
  (bad_pins.json); a new snapshot follows those rejections. Each new snapshot is one command from the repo root, then a CACHE
  bump: `node -e "const fs=require('fs'),d='../Waves/sat_cards',o='app/img/sat/';fs.mkdirSync(o,{recursive:true});for(const f of fs.readdirSync(o))if(f.endsWith('.jpg'))fs.unlinkSync(o+f);const db={};for(const p of JSON.parse(fs.readFileSync('app/data/spot-db.json','utf8')).spots)db[p.id]=p;const out=(r,p)=>!p||Math.abs((p.lon-r.center_lon)*111.32*Math.cos(r.center_lat*Math.PI/180))>1.5||Math.abs((p.lat-r.center_lat)*110.57)>1;const m={};for(const r of JSON.parse(fs.readFileSync(d+'/index.json','utf8')).made||[]){const f=d+'/'+r.id+'.jpg';if(out(r,db[r.id])){console.log('skipped, pin outside its frame or not in the database:',r.id);continue;}if(/^[a-z0-9_]+$/.test(r.id)&&r.date&&fs.existsSync(f)){fs.copyFileSync(f,o+r.id+'.jpg');m[r.id]={date:r.date,c:[+(+r.center_lat).toFixed(6),+(+r.center_lon).toFixed(6)],v:require('crypto').createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0,8)};}}fs.writeFileSync('app/data/sat.json',JSON.stringify(m)+'\\n');console.log(Object.keys(m).length,'pictures')"`
  (only pictures index.json lists; contact sheets in that folder are skipped; so is a picture whose spot is not in
  app/data/spot-db.json or whose pin, in the current database, lies outside its 3 x 2 km frame: copy the database first).
  Worldwide rules: a searched spot uses its own time zone (store.js spotNowIso, days and "Today" from its forecast); spots
  more than 250 km from the home base get no drive time (travel.js FAR_KM) and are never in "Best near"; database rows show
  the place label; search ranks match quality, score, built-in spots, then distance from the base; long dashes in names are
  shown as a hyphen (spotdb.js plainName).
- **Updates (shell v18):** sw.js serves the shell network-first (3.5 s timeout, revalidated past the HTTP cache, the cache as
  the offline fallback); js/update.js registers it with updateViaCache 'none', calls update() on open and on return to the
  foreground, and reloads a page once when a newer release takes over (version handshake, at most once per 30 s, never under
  an open sheet or mid-drag). The footer shows the release (update.js BUILD = the number in sw.js CACHE; a test checks).
  Checked in headless Chrome with two local builds: a new release is on screen on the first open; a resumed tab switches
  by itself; offline opens the cached shell. A phone still on a v17-or-older worker sees the old version once more.
- **Units (Settings > Units):** prefs.height m|ft, prefs.wind kn|km/h|mph, prefs.temp C|F (defaults m, kn, C; rain stays mm). Display only: every value string goes
  through js/units.js (hv/hu/hRange/hSigned, speed/speedTxt, temp, and niceMax/ticks for chart axes, which are round numbers of the shown unit); the model, score and
  stored numbers stay metric and in knots, wind words keep their knot thresholds. Feet: 0.5 ft below 10 ft, whole feet above, ranges "3-5"; km/h, mph and F whole numbers.
  tests/units.test.mjs holds the default-units golden (tests/fixtures/units-default.json, rendered by the code before units existed).
- **Scores:** one headline per spot and day = the best 2-3 h daylight mean (today: from now on); board row, hero, strip,
  spot hero and the time-of-day tabs use the same rule (store.js `meanOf`). rating.js is unchanged.
- **Refresh:** data older than 60 min (`MAX_AGE_MS`) is refetched quietly on open, on return to the foreground and on a
  1-minute timer while open; no banner while that runs. The stale (>3 h) and old (>24 h) banners show only when a refetch
  fails or the phone is offline; after any attempt the next automatic one waits 15 min (Retry is not held). One refresh = 5 Open-Meteo requests for all 17 seed spots (forecast: marine, GFS-Wave,
  weather; ensemble: marine, weather), about 140 weighted calls by Open-Meteo's counting (estimate). Database spots are
  never fetched in bulk: only one that is opened, which then refreshes on its own 60-minute clock while held this visit.
- **Home base:** the hero's first line "Near Kuta" opens a sheet of the three bases (Kuta Lombok, Canggu, Bukit); the choice
  is kept in prefs (localStorage); no location prompt. "In reach" = drive <= 75 min by the travel.js rule, used only behind
  the scenes: no drive minutes, "boat" or drive rule is shown anywhere (owner: "Drop the distance, no need for it").
- **Hour ranges read as clock time** (owner: "What does this 06-08 symbolise?"): the hero says "Best time tomorrow" (today,
  Thu 17) right over the time, the hours large with ":00" small and raised (kit.js heroTime, sized to fit beside the score;
  the plain "06:00-08:00" form would fall to about 38 px at 360). Elsewhere "06:00-08:00" (kit.js hrsT): spot day rows, the
  16 days, the score card's header, the board caption and search. The board's time-of-day capsules show the window's word
  (Best, Dawn, Morning, Midday, Late) and the caption under them its hours; the table view keeps "06-09" under its word.
  v53: the board hero's time has no colon: hours 48 px at 390 wide and 44 at 360 (kit.js boardHeroPx, 'board' form of heroTime),
  the minutes "00" small (about 15 px, never under 12.5) and raised so their top meets the hours' top; the spot hero keeps
  the ":00" form. The hero's wind dial is the minimal one (draw.js dial o.min, 24 px): a hairline ring, the land side a heavier
  arc, the same arrow, no disc or hatching. The score chart's numbers have no white stroke (tv halo flag); tide labels keep it.
- **V16 design rules** (approved mock-ups in the private folder design/v16/; they replace V10's look and the old no-gradient, no-glass rule):
  - One blue sea band at the top of each screen (gradient `--band-top` to `--band-low`, wave edge in the page colour) holding
    search or nav, the status banner and the hero. The page under it is white; the first card overlaps the band.
  - Cards are white glass (`-webkit-backdrop-filter` + `backdrop-filter`, solid white fallback where blur is unsupported or
    reduced transparency is on). One cool blue family plus ink and grey; no red, no coloured chips or badges, no illustration.
  - Apple-style glass (owner: "more glassmorphism"; of two trial strengths he picked the stronger, close to iOS Liquid Glass):
    translucent fill with a frosted top sheen, blur + saturate, a bright top and bottom rim and a faint inner border, a soft
    layered shadow; two large pale light fields under the page (never a wash over the whole screen). Cards, segmented tabs,
    sheets, the search field, the title bar and a status-bar strip on the scrolled board are glass; floating controls (All N
    spots, the title bar's back and info buttons, the sheet's close button) are glass capsules; the first card sits deep in
    the band. Text on glass measured at 4.5:1 or more over the bluest backdrop it can sit on (that is why --ink3 is darker).
  - Tracks read like ordinary charts (owner): each track card has a vertical scale (light grey ticks, faint grid lines; the
    unit beside the card name): score 0-5-10, waves (or swell) and wind on the TIGHTEST round maximum covering the spot's
    days (waves .5/1/1.5/2/3 m, wind 5/10/15/20 kn), the tide on the tightest round amplitude around the mean (0 on the dashed
    line). The scales are the spot's, over all its days and the drawn hours (draw.js trackScale), so swiping days compares
    like with like; a spring tide later in the 16 days can make the tide scale +-2 on a +-1 m day. Waves and wind read off
    the scale; the score keeps its values at the 3-hourly ticks and the tide its highs and lows. Bigger since P (owner: "everything
    is very small"): taller plots, thicker strokes and bars, 12.5 px ticks and pills.
  - Spot track cards scroll (P, owner: "each card independent", "bigger, with scrolling"): each of the four cards is its own
    chart for the whole day, 00:00 to 24:00 (v40, owner: "why after eight does it become dark and the graph ends?"), at the
    hour width that puts the daylight hours across about 1.8 card views (36-72 px an hour; 38 at 390, the card 1196 px, about
    3 screens), real data at every hour (waves, wind at full strength, tide); scrolling sideways on its own under a fixed marker 40% across. The value at the marker is a glass pill
    in its own lane above the plot (it never covers a mark or a label); the hour is a glass pill on the card's own hour axis
    (hour labels under it hide). Tap an hour to bring it under the marker. The scale is a gutter beside the scroller, so
    nothing scrolls under it; marks fade at the scroller's edges and labels hide there (none half shown beside the scale), as does a point label on the marker line (the pill says it). Past
    00:00 and 24:00 (the next day's 00:00) the chart runs on into the neighbouring days' real hours as far as the screen shows,
    so the end positions are not empty (padding before day 0 and after the last day). No grey: first and last light are a
    hairline each, the two times in the footer row. The score exists in daylight only: its line starts at the first daylight
    hour and runs to the end of the last, with a dot at both ends; a night hour reads "night" in the pill and in the now
    card (and "night" wherever "dark" was shown). Scales: every hour of every day (trackScale with no limits); Gerupuk
    Inside's waves scale went 2 to 3 m because of a night hour on a trend day, wind and tide unchanged. Each card keeps its hour across re-renders (refresh,
    resize) and starts over on another day: on now today, on the best window's first hour another day, or on ?hr=. Each
    card has its own polite summary, written when scrolling stops. The "now" card no longer follows a cursor: now today, the
    best window's first hour another day (said in its label); the band follows the same hour. The board's day cards are
    bigger but still fit the width (the marks fit at 360), with no marker.
  - Conditions for a travelling surfer (L): water temperature (marine sea_surface_temperature, best-match only, null at some
    coastal cells), air temperature, rain (chance and mm) and UV per hour; first and last light are civil dawn and dusk computed
    in data.js twilight() (no request). Spot screen: Water, Air, Rain, UV at the "now" card's hour in a slim row of the "now" card;
    first light beside sunrise and last light beside sunset under the graph. Board: the day's water (at the best hour) and
    highest daylight rain chance with the daylight total, one small line under the band's numbers. A missing value is left
    out, never shown as 0. Each request keeps 10 variables or fewer, so a refresh still weighs 3 x 16/14 calls per spot
    (about 58 for the 17 seed spots; a searched spot about 3.4).
  - Swell dial (M, draw.js swellDial): the wind dial's language. Land hatched at the top, so a swell coming straight in
    points up; the spot's swell window is a pale arc on the rim; the arrow is deep blue inside the window and grey outside
    (the same test as the word "blocked"); a secondary swell of 0.3 m or more is a thinner arrow and a "+ 0.4 m 14 s S" line.
    Facing unknown: a compass only (north up, no coast, no window). It shows the "now" card's hour. To fit two dials at 360 the
    "now" card's facts are wind | swell side by side, then the tide on one line, then water, air, rain, UV.
  - Dial sizes (owner: "enlarge the dials"): the "now" card's wind and swell dials 62 px (54 below 375 px wide), the board
    band's 36, list rows 28, 16-day rows 20. Above 30 px every stroke, the hatch pitch, the arrow head, the north tick and the
    swell window arc scale with the size (draw.js dk); the text beside the big dials may wrap to short lines.
  - Appearance (owner, v38): the light look is the default for everyone at every hour: the band, the body and theme-color
    behind Safari's status bar and toolbar, and the card glass are the day values on every screen. The time-of-day band below
    is an option: "Appearance" in the board's and the spot screen's footer opens a sheet with Light / Follow time of day, kept
    in prefs.look ('sky' turns it on; anything else, including installs from before v38, is Light) and applied at once
    (sky.js setLook repaints with the sky the screen last asked for). color-scheme stays light, so the phone's dark mode
    changes nothing. ?sheet=look opens the sheet for screenshots.
  - Time-of-day band (N, js/sky.js; only with "Follow time of day" since v38): the band's three colours (and the body and theme-color behind Safari's status bar) follow
    the hour at the spot: on the board the best window's hour for the picked day (now, on a day with no window), on the spot
    screen now today and the best window's first hour another day (since P); the long range keeps the day band. Stops on the day's own sun times: night navy, dawn and dusk
    deeper with a faint pale-warm light low in the band (behind the first card, never behind the white text), the V16 band
    by day; blended linearly, and the registered custom properties fade over .6 s (none with reduced motion). White on every
    blend is 4.5:1 or more (tests/sky.test.mjs). The card glass thickens as the band darkens (.44 by day, .70 at night) so
    grey text on the first card keeps 4.5:1.
  - Safari edges: Safari tints its status-bar and toolbar areas from the body colour and paints it past the page's ends,
    so body is band blue at rest (the band is under the status bar) and the page colour once scrolled (body.scrolled), when
    the title bar or the board's glass strip is at the top. Checked in the iOS simulator: no band blue above the title bar
    or below the page.
  - Wind words (rating.js windCls / windText, wording only): "glassy" at 4 kn or less as shown (rounded), the same line where
    score.js stops penalising wind; onshore at 5-8 kn reads "light onshore"; otherwise offshore / cross / onshore.
  - Hero: best window as a large time range, spot, height range, period, wind dial and kn, score with "/10" and its word.
    Weak or Skip days say "Best hours" in grey with no window fill. Score words: Skip, Weak, Surfable, Fun, Firing; "Fun*" when
    the score is capped because the height is off the spot's ideal.
  - Zoom (owner, v41: "an option to zoom out so the whole day is seen"): a "Detail | Whole day" switch beside Graph / Table
    (graph view only), for all four cards at once, kept in prefs.zoom (draw.js zoomOf: only 'day' is Whole day), applied in
    place, each card keeping its hour. Detail is the scrolling card above. Whole day fits 00:00-24:00 in the plot (10 px pad
    each end, hour labels every 3 h, no run-on, no edge fades) and the marker moves instead: a tap puts it on the nearest
    hour, a sideways drag moves it (touch-action pan-y, so a vertical swipe still scrolls the page and cancels the drag), the
    arrow keys step it; the time pill stays centred on it and the value pill sits beside it, both kept inside the card
    (draw.js dayZoom, hourAtX, timePillX, valuePillX). No double tap.
    Pinch (owner, v54: "let it also be by pinch"): two fingers together on any chart card = Whole day, apart = Detail (ratio
    under 0.8 / over 1.25, once per gesture; ui/pinch.js pinchStep, bindPinch on Touch Events plus WebKit gesture events). It is
    the same pref and the same path as the switch (spot.js setZoom); on Home it redraws only the four cards, Whole day 00-24
    (draw.js boardRange), no control there. .trkc has touch-action pan-x pan-y so the page does not zoom; a second finger cancels
    the marker drag and the card's scroll position is restored.
  - Day tracks (draw.js boardTracks): four small glass cards, score, waves (break-height ranges), wind arrows drawn against
    the coast (down = offshore), tide relative to mean sea level; each a name and its number, values at the ticks (one label
    when all are the same), the best window carried through, the hour axis under the last card. Board: first light to last
    light (no night margins, scale over daylight hours), fitted to the card's real width. Spot: the whole day, each card scrolling on its own under a
    marker (see "Spot track cards scroll"). Unrated spots: no score card, open-ocean swell instead of break height, compass
    wind arrows. Labels are measured and kept inside.
  - Board links (owner, v39: "when I tap anything it moves me to the spot's screen"): the board's track cards are plain
    cards (no link, no press state). The ways into the best spot are the hero (spot name with the "Long range" chevron, the
    name line plus the time and score block) and one "Open <spot>" capsule under the last track card (long names end in
    an ellipsis), both to #/spot/<id>?day=<board day>&hr=<peak hour>. tests/board-links.test.mjs.
  - 16 days as plain day lists (owner: "don't be so clever"). Spot card: one row per day (day, best window, height, wind dial
    and kn, score and word), first 7 then "All 16 days", tap = that day in Graph / Table below. Long range: per day the best
    spot in reach of the home base (store.reachDays, the board hero's pick), tap = the board on that day; "Swell pulses" and
    "All spots by day" collapsed below. Days 11-16 under "Trend, lower confidence" with "~" heights, no hatching in the lists.
  - Ranges use a plain hyphen (`RANGE_SEP`); no em or en dashes in UI text (a test checks `app/`).
  - Nothing touches a screen or card edge: `--page-x` (20 px, 16 px below 375 px) and `--card-pad` (16 px) in tokens.css.
  - Type: `ui-rounded, "SF Pro Rounded", -apple-system, system-ui, sans-serif`, tabular numerals. Judge it in Safari.
  - Pale label grey is `--ink3` #646D83 (4.8:1 on the page); `--ink4` is for non-text marks only.
  - All colours, radii, glass, shadows, type and spacing live in app/css/tokens.css.
  - Behaviour: the hero follows the selected day; the board and the spot screen open on tomorrow after today's last daylight
    hour unless a day was picked; the 7-day strip shows each day's best reachable window.
  - Safari: body is band blue (`--band-top`) behind a white `#app`, so Safari's top bar matches the band with no seam.
    Safari (iOS simulator, device languages English and Hebrew) offers "Translate to English" on this English page;
    `lang="en"`, `translate="no"` and a content-language meta did not stop it. Likely cause, not proven: Safari detects the
    language from the text, which is full of Indonesian place names. `translate="no"` is kept (standard, honoured by Chrome).
- **Design history (superseded):** first screen, a-corduroy, b-almanac, c-instrument, D1 "Plate", D2 "Backlit", and mock-up
  rounds V2-V9 were rejected or replaced; V10 (palette 3) is live and V16 replaces it once approved.
- **Process:** private files docs/WORKFLOW.md (roles, gates) and docs/STATUS_BUILD.md (task table, validator verdicts).

## Next
1. DONE 2026-12-14: validator passed, owner said yes at Gate A, V10 pushed and checked live (shell cache v7, 23 files,
   SW controlling, 17 seed spots, no spot-db request). Returning visitors see the old UI once, then V10 on the next load
   (cache-first shell refreshed in the background).
2. DONE 2026-12-14 20:35 IST: Gate B passed, spot database public (a138a81: file tracked, SPOT_DB_PUBLIC, precached, shell v12).
3. Gate C: owner installs on iPhone and tests airplane mode. Not verified on a real phone so far.
4. V16 follow-ups on branch `v16-ui`: owner reviews the screenshots in design/v16/app-shots/; on yes, merge into `public` and push.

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
Checked live (2026-12-14, V10): data loads, service worker active, all 23 shell files in the cache `surfcast-shell-v7`. Not checked: true offline (network off) reload,
iPhone Add to Home Screen.

Branches and history (local):
- `public` = the published line. It tracks `origin/main` (single orphan root commit, author and committer `yotamgoo` with the GitHub noreply address).
  Continue work here and push with `git push origin public:main` (plain `git push` refuses because the branch names differ). Local `main` is an archive of the full private history. Do not push it.
- `main` (local) = original history incl. `docs/references/` (third-party captures) and the old author email. Never push it.
- `backup/original-history` and `~/SurfCast-backup-2026-12-13.bundle` = backups of the original history. Never delete.
- Repo-local git identity is the noreply one. On `public`, `docs/references/*` (except BOARD.md) and `docs/directions/board-d1-d2.jpg` exist only as untracked
  local files. Never `git add` them (add them to `.git/info/exclude`).
- Bump `CACHE` in `app/sw.js` whenever a shell file changes.

## v59: Home leads with the conditions right now
`js/ui/hero.js` holds the pure `heroChoice({ nowIso, day, days, rank, bestFrom })` (tested in `tests/hero-choice.test.mjs`): today in daylight = "Now" with the top spot at the
current hour in reach; night = the first daylight hour ahead ("First light tomorrow 05:48" before midnight, "First light 05:48" after); a picked future day keeps its best time.
The best time is a glass pill under the hero facts ("Best today 15-17 · 6.2", "Best is now, until 17") opening a sheet with an "Open <spot>" button. The hero's hour is one
object: `heroHour()` exported from `ui/board.js` and the `surfcast:herohour` event on `document` (height, periodS, windKn, windD, score) for the motion lane.

## v60: spot screen compaction
The spot screen got Home's v58 compaction: the band's time in Home's board style (36 px, no colon, small raised minutes; `HERO_PX` in `ui/spot.js`), 8 px gaps between
cards, a compact now card (50 px dials), a shorter satellite picture, tighter 16-day rows and chart value lanes, 44 px hit areas on the title bar buttons, no label under 12.5 px.
Home's future-day hero now sizes its raised minutes for the 36 px the CSS shows (v58 sized them for 48, so they sat high).

## v61: motion on the glass look
`js/ui/life.js` (ported from the glass-motion mock-up, no variants, no gate): the swell line along the hero band's bottom (height and period of the hero hour, read from the
`surfcast:herohour` event that `ui/board.js` sends for Home and `ui/spot.js` sends for the hour the spot hero shows), a sheen on the cards and the tab bar from scroll position, the tab lens stretch, a squash on press, Home's hero count-up (once per page load), and a Detail / Whole day
cross-fade after a pinch. transform and opacity only; off under reduced motion and `?shot=1`, paused when the tab is hidden or the thing is off screen. Pure helpers tested in
`tests/life.test.mjs`. The mock-up's now pulse is not ported (v59's now hairline stays). The mock-up's wind arrow drift is not shipped: inside the chart svg it repainted
the whole Wind card about 8 times a second (idle main thread about 4x) for a drift of 1-4 px.

## v62: Israel facing from the general coastline
One rule for all 46 il_ rows (fixed before the result): a robust straight line (Tukey-weighted total least squares) through the OSM coastline
within 1 km of the pin, breakwaters, groynes, piers, marinas and ports removed; medium when the stored facing is within 20 deg of the line's
seaward normal and at least 600 m of coast supports it, else low (unrated). `facing_method` in each row gives the normal, the difference and
the support. 40 of 46 are rated; unrated: Bat Galim Casino, Ambatia, Danger, Hshover, Dromi, Tayelet (their stored facing differs 23 to 58 deg).

## v63: the best pill when the day's best has passed
When now lies inside the best window still to come today and the day's best window is over, the pill reads "Best left today: now, until 14"
(kind 'left' in `js/ui/hero.js`), without a score: the hero shows this hour's, the sheet the window's. All other pill cases are unchanged.

## v64: swell and wind map
The page is `#/map?box=indo|med` (`js/map/`: grid, view, coast, swell, particles, slider, pins, readout, map; `css/map.css`), reached for now from a
Settings row. The data contract is in the header of `js/map/grid.js` and `tests/map-data.test.mjs`. `data/map/*` is not in the shell: network first in
its own cache `surfcast-map-v1` (kept across releases); the box file is asked for as `<box>.bin?run=<meta.run>` so a cached pair always matches, and
the worker keeps one run per file. The page shows the run and a stale note after 36 h. Particles are off under reduced motion and `?shot=1`.

### Map data
Cycle choice (`find_cycle`): the newest cycle AWS has complete wins (the last hour's .idx lists SWDIR), even when NOMADS already has a newer
one; NOMADS is asked only when AWS has none of the five candidates, and then every hour comes from NOMADS. The log says which server answered
("cycle 20261216 06z complete on AWS"). Tested against stub servers in `tests/map-cycle.test.mjs`.
Releases after the first data run: the workflow's bot commits put `origin/main` ahead of local `public`, so `git push origin public:main` is refused
(non fast-forward). Before a release push: `git fetch origin` and `git rebase origin/main` on `public`. Never force-push main (it would drop the fresh
data). Release commits do not touch `app/data/map/` (that folder belongs to the workflow).
`tools/map-prep.py` builds `app/data/map/{meta.json,indo.bin,med.bin}` from NOAA GFS-Wave 0.25 deg (AWS open-data bucket noaa-gfs-bdp-pds by byte ranges, NOMADS grib filter subsets as the fallback; 53 frames, 6 channels); `tools/map-coast.py`
builds the two coastline files once from Natural Earth 10m land. `.github/workflows/map-data.yml` runs at 23:10 and 11:10 UTC (about 5 h after the 18z and 06z cycles), falls
back to the previous cycle when the wanted one is not complete, commits only `app/data/map/*` when the run changed, and dispatches `pages.yml`.
Repo growth (the fixed files are committed over and over, option a): about 0.41 MB per run (indo.bin + med.bin + meta.json, 0.91 MB raw, zlib-compressed by git; consecutive runs share almost no bytes, so no delta saving is assumed), so about 0.8 MB a day and about 300 MB a year at two runs a day. 150 MB of map history is reached after roughly 6 months.
To revisit after the trip (mid January 2027) or at 150 MB of map history, whichever comes first. The likely fix is fetching at deploy time instead of committing, which
changes `pages.yml` and needs a separate yes.

## v65: map fixes
Map rules: the swell colour and marks show ground swell only, per box (`GROUND_S` in `js/map/swell.js`: indo 8 s, med 5 s,
judged on the period as shown in whole seconds; the caption takes its number from it). Indo: north of the islands is 3-5 s wind sea, the surf
coast 11-16 s. Med: a real swell is 6-9 s (17 Dec 21z: 1.0-1.5 m at 7-8 s from WNW on the Israeli coast; 8 s would have hidden 17 of 23
coast cells). Shorter is coloured as no ground swell, no mark, and a tap reads "Wind sea: 0.2 m, 4 s, from N".
Opening view: the view the user left on that box (kept while the app runs, so a return from a spot finds it); else, with the home base in
the box, about 4 deg wide on the base (`FOCUS_DEG`; indo: the base a third down, the sea south of it; med: two thirds across, the sea west);
else the whole box. No seam where the data ends: the coast rings are cut 0.5 deg outside the box, and the cut runs are not stroked; past
that rectangle the field runs on from the box edge and land runs on from the edge's land (a sea gap under 40 px, a gulf, runs on as land). Pins: spots the app can rate first, nearest the base first; dots first (30 px apart), then labels in that order, never
over a dot or another label; only the three spots nearest the base may move later dots off the map to get their label. A pin opens
`#/spot/<id>?from=map&box=`, whose back pill reads "Map". The map has no tab: it keeps the tab it was opened from; a direct link selects none.

## v66: Home hierarchy and the map row
Hero for today: "Now" (or the hour of first light, with the quiet note "first light", `heroChoice().note`) high, the score the largest, the best
time as a glass pill on the score's row in two short lines (`pillOf(...).short`; `text` stays the full sentence for the aria-label, which names
the spot when it is not the hero's), the hero hour's tide state as the last fact; water and rain are not on Home's hero. The hero link is a real
box on rows 2-4 of the hero's grid with a subgrid (Safari 16, Chrome 117), so it has its focus ring and its press while the pill, a button
that cannot sit inside a link, shares its row. Charts: the Score card is as white as the others, the wind word is low, the now line is thinner.
The "Rating words" link is on the spot screen only. The list: name, score and word high, the dial, the sparkline and "All N spots" low.
Map row: one row after the list, "Swell and wind map" and the box it opens on (`mapBoxKey`). The Settings row stays: another screen, said once in each.
`sepLine` (kit.js) joins a line's parts with " · " kept at each part's end, so a wrapped line never starts with a separator; use it for such lines.
Map slider: the ticks are local midnights and a day's name sits under the middle of its day (`dayLabels`); the day of the opening hour always has
its name, the others follow at an even stride.
