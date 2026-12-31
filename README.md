# NFOPD: No Friends On Powder Days

<img src="brand/nfopd-mark.svg" width="72" alt="NFOPD mark: two ski tracks weaving figure-8s in fresh powder below a snow stake">

Snow forecasts for the pre-dawn powder check. NOAA-first forecasts, a multi-model blend with real odds, each resort's own snow report and webcams, and a public track record of how the forecasts did. Covers every operating downhill area in the US and Canada, with hand-checked snow reports and cams for Idaho.

The whole app is one file, `nfopd.html`.

## Ways to run it

| How | What you get |
| --- | --- |
| **Vercel** (this repo deploys as-is) | Everything, live, and installable as an app from the browser (`manifest.webmanifest`, `sw.js`, `icons/`; `build.py` adds the tags to `index.html`). `api/proxy.js` fetches from the forecast, observation, avalanche and resort hosts the app uses, and nothing else. |
| **Local server**: `python3 serve.py`, then open http://127.0.0.1:8765 | Everything, live, in any browser. Python 3 standard library only. |
| **Claude desktop app** (open the published artifact in the Claude desktop app, click **Install as app**, then **Allow live data**) | Everything, live, fetched with `curl` on your Mac. Forecast history is kept in `~/Library/Application Support/NFOPD/history`. |
| **Published artifact in a browser** | The saved snapshot only. |

## Which ski areas

Every operating downhill area in the western US and Canada. East of the Rockies only those with 1,000 ft or more of vertical (`EAST_MIN_VERT` in `nfopd.html`). About 950 larger areas outside North America are listed with model forecasts only.

Forecasts for North American resorts are read at an upper-mountain point for each resort (`FXPT` in `nfopd.html`), not at the listed base location. A base-village point can put the NWS grid cell and the models on the valley floor, which under-forecasts snow.

## Data sources

- **NOAA / National Weather Service** (US): the official grid forecast (hourly snowfall, temperature, snow level, wind), the 7-day point forecast (the same one weather.gov's MapClick page shows), observations, watches and warnings, Area Forecast Discussions, and RIDGE radar loops.
- **Environment and Climate Change Canada** (Canada): the official city forecast nearest each resort, with current conditions and alerts.
- **Weather models** via Open-Meteo: NOAA's NBM, HRRR and GFS, plus ECMWF, GEM and ICON. On trial: NOAA's RRFS and ECMWF's AI model (AIFS), shown and scored but not blended. Also the GEFS (31 runs) and ECMWF (51 runs) ensembles, and an archive of past model runs.
- **USDA NRCS SNOTEL**: observed snow depth, snow water and precipitation at the nearest station.
- **Avalanche danger**: avalanche.org centers (US) and Avalanche Canada.
- **Resorts**: each resort's own snow report and webcam images (see `REPORTS` and `CAMS` in `nfopd.html`).
- **Ski area list**: [OpenSkiMap](https://openskimap.org), data © OpenStreetMap contributors (ODbL).
- **Skiable acres and lifts**: Wikipedia's [Comparison of North American ski resorts](https://en.wikipedia.org/wiki/Comparison_of_North_American_ski_resorts) (CC BY-SA), typed into `SIZE` in `nfopd.html`. Many figures date from 2019.
- **Local forecasters**: each avalanche center's mountain-weather discussion (avalanche.org), plus the latest post from free independent forecasters: Jim Steenburgh (Wasatch Weather Weenies), Chris Tomer, Mike Weissbluth (SnowAlarm), Cliff Mass, Daniel Swain (Weather West), Jim Woodmencey (MountainWeather.com) and Powderchasers. NFOPD shows a short excerpt and links to the original. NWAC, CAIC, Utah Avalanche Center and Avalanche Canada weather forecasts are linked, not fetched.

## What NFOPD adds

- **NFOPD Daily.** A short regional snow discussion for each western region, written by AI from the latest NWS Area Forecast Discussions and NBM/GFS/ECMWF summit snowfall (`api/daily.js`). It runs through Vercel AI Gateway on a zero-cost model (NVIDIA Nemotron 3.5 Lightning), authenticated with the deployment's OIDC token, so it needs no API key and costs nothing. Each region is regenerated at most every 6 hours (edge cache). Set `NFOPD_DAILY_MODEL` (for example `anthropic/claude-haiku-5.5`) to use a paid model once AI Gateway credits are added.
- **NFOPD blend.** A weighted blend of NWS (3), NBM (3), HRRR (2), ECMWF (2), GFS (1), GEM (1) and ICON (1), shown with the model range. With four or more models, the single highest and lowest are left out of the average, so one runaway model can't drive the number. The trial models, RRFS and AIFS, are left out of the blend and its range.
- **Odds and confidence out to 15 days.** For the next 5 days, days 6–10 and days 11–15: the likely range (10th to 90th percentile across 82 ensemble runs), the chance of 1", 6" and 12"+, and a 0–100 confidence score (the share of runs within 40% or 1" of the middle run).
- **Track record.** For each resort with a nearby SNOTEL gauge, what the models forecast 1, 3 and 5 days ahead over the last 30 days, compared with the water the gauge measured. You see storm days caught and whether forecasts ran wet or dry.
- **Snow timeline.** On every resort page: daily snowfall for the last 15 days, the last 24 hours and the next 15 days, grouped in 5-day blocks with totals and the model range. Past days are model estimates, not measurements.
- **Pinpoint map.** Each forecast page shows a satellite map of the exact forecast point. Tap the map to move the point and load that spot's forecast.
- **Snow from liquid, hour by hour.** Each model's hourly liquid is converted at the mountain's elevation: `snow = liquid × snowFraction(wet bulb) × min(10, 0.75 × Kuchera(T))` (`api/_snow.js`, served by `/api/snow`). Tested against 22 SNOTEL gauges over 48 days, it cut per-model daily error by 16% compared with the older daily method. NWS stays as issued. The full write-up with charts is at [/methods](https://nfopd.vercel.app/methods).
- **BS meter.** In each resort's Accuracy report. It reads the resort's written snow report and marks the words against measured snow, rain, temperature and wind: unearned hype, soft-pedalled phrases and bad weather left out add points, plain talk takes them off (0 to 100; one score a day is kept on the device). The resort's snow count is checked separately against the nearest SNOTEL gauge (the larger of its depth gain and ten times its water gain; up to 1.3× counts as straight).
- **Server-side cache.** `api/_cache.js` keeps the last good copy of model and SNOTEL data in Vercel's Runtime Cache, so one fetch serves every visitor and a rate limit shows saved data instead of an error. `serve.py` does the same in memory.
- **Powder alerts.** A morning push notification when a favorite reports, or is forecast in the next 24 hours, 6" or more (3, 9 and 12 can be picked). See [Powder alerts](#powder-alerts).
- **Sorry, can't make it.** When a resort has new snow, or some on the way, a button makes a share picture: an excuse for the boss or for friends over the real number and its source. It is drawn on the device.
- **Beat the Blend.** Guess the next three-day storm at the resort's nearest SNOTEL gauge, against the NFOPD blend and the Weather Service. Numbers lock before the snow starts and the gauge settles it. Guesses stay on the device.
- **Ski days.** `#tracks` reads GPX files (from Slopes, Ski Tracks or anything else) and Ski Tracks' SKIZ files, and puts runs and vertical next to the snow that fell and what NFOPD said the day before. Files are read on the device and never uploaded; only the totals and start and end times are kept, not the route.
- **Pass filter.** Epic, Ikon and Indy on the Find page and the home ranking. The lists are `PASSES` in `nfopd.html`, for the US and Canada in 2026-27. **Refresh them each fall.**
- **Three-way 24-hour check.** The resort's reported new snow, the SNOTEL depth gain and the model estimate, side by side.
- **Snow level against the mountain.** The snow level is plotted against base and summit elevation.

## Powder alerts

Visitors turn alerts on under their favorites on the home page. There are no accounts: a signup is the browser's push address, its favorites, the threshold and the time zone, kept in Redis until alerts are turned off or the device stops accepting them.

**Setup:** in the Vercel project, open **Storage**, add **Redis** (Redis Cloud) or **Upstash for Redis**, connect it to the project, then redeploy. That sets `REDIS_URL`, or `KV_REST_API_URL` and `KV_REST_API_TOKEN`, the only settings needed; the keys that sign the pushes are made on first use and kept in the same database. Without a database the page doesn't offer alerts.

- `api/push.js` takes signups. `api/alerts.js` is a private function that `vercel.json` runs every half hour; the rules are in `api/_alerts.js`.
- A device is checked from 6:00 to 8:59 am its own time and gets at most one alert a day. Checking all morning catches resorts that post their report late.
- The forecast is the NFOPD model blend for the next 24 hours, without the NWS forecast. A resort's reported total is ignored when even the snowiest model has less than a quarter of it, because some resorts leave an old number up. So is one left over from the day before, told by its season total or, without one, its timestamp. The job looks at reports once more at 11 am, without alerting, to catch those posted late.
- `api/_resorts.js` is generated by `build.py` from the `server:start` blocks in `nfopd.html`, so the job uses the page's own resort list, report readers and blend.
- Alerts belong to the web address they were turned on at. When the site gets a new address, keep the old one serving the site instead of redirecting it, or alerts turned on there break; visitors turn them on again at the new one.
- iPhone and iPad only allow web push for sites added to the Home Screen (iOS 16.4 or later).

## Error tracking and feedback

`build.py` adds Sentry (errors, plus a Feedback button in the top bar) to the website build when a DSN is set: put it in `SENTRY_DSN` in `build.py`, or run `NFOPD_SENTRY_DSN=... python3 build.py`. With no DSN, nothing is loaded.

## Brand

| | |
| --- | --- |
| Name | **NFOPD**, short for No Friends On Powder Days |
| Mark | `brand/nfopd-mark.svg`: a blaze-orange snow stake above fresh powder, carved by two tracks weaving figure-8s |
| Wordmark | NFOPD in Barlow Condensed ExtraBold Italic: NFO in snow white, PD in powder blue `#6FB4FF` with a snow-white cap across the top of each letter; tagline in Barlow Condensed Bold caps, tracked wide, in lamp amber |
| Colors | Blaze orange `#FF6A13` · Night navy `#0B1626` · Snow white `#EEF3F8` · Powder blue `#6FB4FF` · Lamp amber `#F6C46A` |

## Idaho coverage (hand-checked feeds)

| Resort | Snow report | Webcams |
| --- | --- | --- |
| Tamarack | Resort snow report page, with every run and its grooming | 5 YouTube live cams |
| Brundage | Brundage app-data JSON, with every run from its grooming report | 6 stills, 4 live streams |
| Bogus Basin | Conditions page | 9 (PrismCam, YouTube, parking cams) |
| Sun Valley | Mountain report page, with every run and its grooming | 7 stills (Prism, HDRelay) |
| Schweitzer | MTNPowder feed, with every run and its grooming | Roundshot panorama, 6 YouTube cams |
| Silver Mountain | Snow report page | 4 stills |
| Lookout Pass | PowderWatch JSON, with every run and its grooming | 3 live cams |
| Lost Trail | Snow report page | Chair 1 cam, which streams only while open |
| Grand Targhee | Mountain report page, with every run from its lift and trail report | 6 (stills and YouTube) |
| Pomerelle | Conditions page | None published |
| Soldier Mountain | SnoCountry feed | 1 (the site blocks automated reads) |
| Magic Mountain, Kelly Canyon | OnTheSnow feed | Kelly: 3 YouTube cams |
| Pebble Creek | Resort JSON | 1 YouTube cam |
| Little Ski Hill | Status and announcements only | None published |

Every other US and Canadian area gets forecasts, odds, the track record (where there's a SNOTEL gauge), avalanche danger and the official forecast.

## Publishing a fresh snapshot (for the Claude artifact)

1. `python3 serve.py`
2. Open http://127.0.0.1:8765 and run `await NFOPD.saveSnapshot()` in the browser console. This writes `snapshot.json`.
3. `python3 build.py` writes `index.html` (the web app) and `dist/nfopd.html` (the artifact, snapshot embedded).

## Adding a resort feed

Every area is already in the catalog. To add a resort's own report or cams, add an entry to `REPORTS` that returns `{ new24, new48, new7d, overnight, base, summit, season, liftsOpen, liftsTotal, runsOpen, runsTotal, status, conditions, updated, comment }`, plus `runs: [{ name, level, groomed, open }]` with every run if the resort lists them with grooming (leave it out when it doesn't), and webcams to `CAMS` as `{ name, image, page }` (add `bust: true` when the image server caches too long). Then add the resort's hosts to `ALLOW` in `api/proxy.js`.
