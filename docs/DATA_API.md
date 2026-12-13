# SurfCast data API (`app/js/store.js`)

Plain data only, no DOM. Read `state` after `await load()`; call `rebuild()` after changing logs or spot list.
All "now" logic = `localNowIso()` (spot-local time, minute precision). Days: `dayIndex 0` = today (spot-local), 7 shown.
Drive time uses the CURRENT `prefs.base`, so changing base or `prefs.maxDrive` needs no rebuild.

```ts
load(force?): Promise<void>            // fetch (<=1 h cache), builds state; keeps old data on failure
subscribe(fn): unsubscribe             // fn(state) on every change
prefs: { units, theme, base, maxDrive } ; savePrefs()

boardView({ dayIndex=0, windowId='dawn'|'morning'|'midday'|'late', area? }): Row[]   // sorted by score desc, null last
Row = { spotId, name, area, region, drive: min|null, score: number|null, hr: number|null,   // best hour in the window
        hb: m, swT: s, swD: deg, windKn, windKind: 'offshore'|'cross'|'onshore'|null,
        tideWord: 'low'|'low-mid'|'mid'|'mid-high'|'high'|null, rising: boolean|null,
        conf: { label:'low'|'medium'|'high', c:0..1, why }|null,   // null without ensemble data
        ribbon: { score: number|null }[4][7] }                    // [day 0..6][window dawn..late]

spotView(spotId, dayIndex?): null | {                // dayIndex default = day of `next`
  spot: { id,name,area,region,type,dir,level,lat,lon, facing, offshore /*geometric, used by score*/, guideWind /*guides', fact only*/,
          swell:[from,to], tide, tideNote, quality, size:{min,ideal:[lo,hi],max}, conf:{coords,facing,swell,offshore,tide:'s'|'a'},
          sources:string[], notes, user:boolean, drive },
  cal: { n, factor, mean, good, active },
  next: { day,t,hr,score,good,hb,swT,swD,windKn,windKind,tideWord,rising,conf } | null,   // first daylight hour >= 6 from now (current hour counts), else best
  days: { date, best: number|null, windows: { id,label,from,to,score,hr }[4] }[7],
  date: 'YYYY-MM-DD',                                  // the day `hours` describes
  hours: { t,hr,light,score,hb,swH,swT,swD,sw2H,sw2T,sw2D,wind,gust,windD,windKind,windRel,sea,tideN,tideWord,rising,conf,
           dominantSwT,dominantSwD, factors:{quality,size,wind,tide,calib}|null }[24],
  sun: { rise, set } /*decimal local hours*/,
  tide: { min, max, highs:{hr,sea}[], lows:{hr,sea}[] } }      // hr fractional (parabola), sea in m above MSL

bestSessions({ reachableOnly=true, limit=10 }): Session[]
Session = { spotId,name,region,area,day,from,to,score,hb,swT,swD,windKn,windKind,tideWord,win,risk,drive,conf }
todayTomorrow(): { today, tomorrow }                   // each { text, win, risk, session: Session|null }
pulsesView(): { region, ref, trend:'building'|'peaking'|'fading'|null,
                pulses:{ region,arrival,peak,fade,peakH,peakT,peakDir,ongoing, lights:{spotId,name,score,at}[] }[] }[]
dataStatus(): { kind:'fresh'|'stale'|'old'|'none', minutes: number|null, loading, error:'offline'|'fetch-failed'|null }
```

## Rules (one line each)
- **Score** = `10 x quality x size x wind x tide`, rounded to 0.1. `factors` shows each; they multiply to `score` within +-0.05. `calib` is shown but already inside `hb` (and so `size`), not a fourth multiplier.
- **Window score** = best daylight hour inside Dawn 6-9, Morning 9-12, Midday 12-15, Late 15-18. Night hours never score.
- **Confidence** = lead-time decay (1.0 to 48 h, 0.6 at 168 h) x (0.6 wave-model agreement + 0.4 wind-model agreement); high >= 0.7, medium >= 0.45, else low; needs >= 2 models per group.
- **Session** = best contiguous 2-3 daylight hours at one spot on one day (max mean score), from now on; one per spot per day; ranked by score. `win` / `risk` are rule-text from the weakest/strongest factor.
- **Pulse** = local maximum of smoothed swell energy `H^2 x T` that is >= 20% above the preceding minimum (peak >= 0.5 m); arrival/fade at the halfway level; `lights` = spots scoring in that period.
- **Drive time** = straight line x 1.5 / 35 km/h + 5 min; `null` = other island (boat). Reachable = `drive <= prefs.maxDrive` (default 75 min) from `prefs.base`. `bestSessions` and `todayTomorrow` honour it; `boardView` returns everyone with `drive`.
- **Calibration** = from 4 logs per spot, `hb x (1 + 0.2 x mean size error)`, clamped 0.7-1.3; per spot, on this device only.
- **Model output**: swell height/period/direction, secondary swell, wind speed/direction/gusts, sea level (all Open-Meteo, hourly; see docs/TIDE.md), model-agreement confidence.
- **Estimated by us**: `hb` (open-ocean swell x window exposure x period factor, not a spot forecast), spot class `quality`, size range, swell window, offshore direction (geometry), `tideN` (0..1 within the local +-12 h range), drive time, tide high/low times (hourly + parabola, not a tide table).
