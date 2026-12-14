> **Superseded (2026-12-14).** This was the D1-era direction. The approved design is V10 with the "Shallow to deep" palette; rules are kept in the private design file and the app tokens are in app/css/tokens.css.

# SurfCast — design direction (one page)

**Thesis.** A forecast is a decision, not a chart pile. The app answers two questions, fast, one-handed, in sun:
*"Where do I go tomorrow morning?"* and *"When is this spot on this week?"*. Everything else is supporting evidence.

**The idea: the Board.** Home screen is a ranked board for one *slot* (a day + a window: Dawn 6–9, Morning 9–12,
Midday 12–15, Late 15–18). Each spot row shows its score for that slot, a one-line reason in surfer language
("1.3 m · 13 s SW · light offshore · tide rising"), and a **week ribbon**: 7 days × 4 windows of small cells, shaded by
score. The ribbon is the week at a glance. Tap a cell anywhere and the board re-ranks for that slot. Compare spots by
going down the list, the week by going across it, with no chart in between.

**Spot screen.** One headline: the next good window ("Tue dawn · 7.4"). Under it, a day strip and one composite
hourly graphic: score bars, with the tide curve drawn through them and wind arrows drawn *relative to the spot*
(arrow points out to sea = offshore). Daylight shades the background, so night hours fall away. Scrub the graphic
with your thumb: the "why" panel below reads out every factor of the score for that hour. No black box:
`score = 10 × size × wind × tide`, each factor shown with its input.

**Honesty built in.** Height at the break is an *estimate* from open-ocean swell × exposure × period. Tide is a
modelled sea level (coarse grid), good for timing, rough for amplitude. Spot facts carry a dot: solid = sourced,
hollow = assumption. All of this is said in the UI, once and short, not hidden in docs.

**Type.** System font stack only (no font download on weak connections): SF Pro / Roboto. Character comes from
scale contrast: big tabular numerals for scores and heights (weight 700, tight tracking), small caps-style labels
(11–12 px, +6 % tracking, uppercase). Minimum body text 15 px; numbers that matter ≥ 20 px.

**Colour.** Two themes, both first-class.
- *Night* (default dark): ink `#0C1114`, raised `#141B20`, text `#E9EEF0`, muted `#8A979E`.
- *Day* (sunlight): paper `#F4F1EA`, raised `#FFFFFF`, text `#0D1418`, muted `#56626A`. High contrast for glare.
- Score ramp is one sequential path, readable by luminance alone (colour-blind safe): slate → deep sea → teal →
  sea-glass → sun. "Good" means bright and warm; poor recedes into the background. Wind: offshore / cross / onshore
  use the same ramp, never red-green.

**Motion.** Almost none. 120 ms press feedback; ribbon re-rank uses a short FLIP slide (220 ms) so you see which
spot moved where, because that motion *is* the information. No intro, no parallax, no smooth-scroll library,
no WebGL: those serve spectacle, and this is a tool. `prefers-reduced-motion` removes the slide.

**Phone feel.** Thumb zone: slot picker and tabs sit at the bottom; content scrolls above. Safe areas, no tap
flash, :active feedback, 16 px inputs, dvh shell, theme-color per scheme. Installable PWA, opens offline on the last
fetch with its age shown ("data 3 h old").

**Speed.** No framework, no build, ES modules, ~40 KB of app code. One marine request + one weather request for all
spots (Open-Meteo takes many coordinates per call). Cached in localStorage; refetched when older than 1 h and online.
