# Data sources: Arrifana to Portimão

All sources tested by script from Portugal on Monday 28 Dec 2026, 19:41-19:57 UTC (local time is the same). HTTP codes are what came back, not what the docs say.

Verdicts: **use** (pipeline input), **cross-check** (compare, don't feed the model), **manual** (a person opens it), **no**.

## 1. Build on these

| Source | Gives | Endpoint | Tested | Limits and catches | Verdict |
|---|---|---|---|---|---|
| Open-Meteo marine | Hs, direction, period, swell partitions, sea level, sea temperature; `past_days` up to 92 | `https://marine-api.open-meteo.com/v1/marine?latitude=..&longitude=..&hourly=..&models=..` | 200 | No key, non-commercial. 600 calls/min, 10,000/day. Several points per call. Always name the models: `best_match` is Météo-France with one EWAM field mixed in | **use** |
| Open-Meteo forecast | Hourly wind, gusts, temperature, rain | `https://api.open-meteo.com/v1/forecast?..&models=ecmwf_ifs,icon_eu,..&wind_speed_unit=kn` | 200 | Same | **use** |
| Open-Meteo wind ensembles | 51 ECMWF, 31 GFS, 40 ICON members, for confidence | `https://ensemble-api.open-meteo.com/v1/ensemble?..&models=ecmwf_ifs025` | 200 | Wind works. **Wave ensembles return only nulls** (section 2) | **use** (wind) |
| IPMA stations | Measured wind, temperature, pressure, humidity, hourly: Sagres 1200533, Aljezur 1210789, Rogil 1210791, Praia da Rocha 6210879, Portimão airfield 1210878 | `https://api.ipma.pt/open-data/observation/meteorology/stations/observations.json` | 200 | 19:00 reading was there by 19:44. **Holds only the last 24 h, so archive it daily.** Direction is an 8-point code: 1 and 9 = N, 2 NE, 3 E, 4 SE, 5 S, 6 SW, 7 W, 8 NW. -99 = missing | **use** |
| Puertos del Estado buoy 2342, Golfo de Cádiz | Measured Hs, Tp, Tm02, mean direction, hourly | `https://poem.puertos.es/portus/StationData?code=2342&params=Hm0,Tp,Tm02,MeanDir&from=20261226@0000&to=20261228@2359` | 200 | JSON behind their documented chart widget (`PortusData/rtChart?station=2342`); the JSON call itself is undocumented and could change. No robots file. At 36.49N 6.96W, about 185 km ESE of Sagres | **use** (model check) |
| Puertos del Estado IBI wave model | Independent wave model, 0.083 deg, hourly, 72 h: Hs, Tp, direction, 2 swells, wind sea | OPeNDAP: `https://opendap.puertos.es/thredds/dodsC/wave_regional_ibi/2026/12/HW-<from>-<to>-B<run>-FC.nc.ascii?VHM0.VHM0[..][..][..]` | 200 | Percent-encode the brackets, or it returns 400. NCSS path returned 404. Latest run at test time was 27 Dec 12 UTC, so about a day old. Lagos-Portimão cells at 37.08N are land or wind chop only: use 37.00N | **use** (4th fine model) |
| Windguru micro | 1-2 km Iberia wind (`iwgibs`) and 1 km South Portugal wind (`uwrfpt`), hourly, about 30 h; 13 other models | `https://micro.windguru.cz/?s=32&m=iwgibs&v=WSPD,GUST,WDEG` | 200 | Documented plain-text service. Free for official spots only; custom spots answer "PRO subscribers". One spot with `m=all` is a single call. I could not read their terms page by script | **use**, lightly |

## 2. Open-Meteo in depth

### Wave models at the cape (37.02N 9.05W)

| Model id | Grid | Data ran to | Fills | `wave_period` means |
|---|---|---|---|---|
| `meteofrance_wave` | 0.083 deg | 7 Jan 00h | Total, wind sea, swell 1, swell 2 | Mean/energy type |
| `ecmwf_wam` | 9 km | 12 Jan 12h | **Total only, no swell partitions** | Mean; use `wave_peak_period` |
| `ecmwf_wam025` | 0.25 deg | 12 Jan 12h | Total only | As above |
| `ncep_gfswave016` | 0.16 deg | 12 Jan 23h | Total, wind sea, swell 1, 2, 3 | **Peak** |
| `ncep_gfswave025` | 0.25 deg | 12 Jan 23h | Same as 016 | Peak |
| `ewam` | 0.05 deg | 31 Dec 18h | Total, wind sea, swell 1, `swell_wave_peak_period` | Mean |
| `gwam` | 0.25 deg | 4 Jan 18h | Same as EWAM | Mean |
| `era5_ocean` | 0.5 deg | null for these dates | | |
| `ecmwf_wam025_ensemble`, `ncep_gefswave025` | 0.25 deg | **All members null**, here and at two open-ocean points | | |

- **Never compare `wave_period` across models.** On 27 Dec 12h: GFS 15.4 s, Météo-France 10.7 s, same swell. The "means" column is inferred from comparison with the buoy; Open-Meteo doesn't state it. For peak period use `ecmwf_wam.wave_peak_period`, GFS `wave_period`, EWAM `swell_wave_peak_period`.
- **Partitions do differ.** On 29 Dec 12h Météo-France shows 2.08 m at 9.9 s plus 0.36 m easterly chop; GFS shows 1.68 m at 12.2 s plus 0.84 m at 16.2 s. GFS is the only one that separates a long-period forerunner.
- GFS swell direction runs about 10 deg more westerly than the others. That matters for the south coast.
- Run times seen today (UTC): ECMWF 12Z ready 18:23, GFS 12Z 17:15, EWAM 12Z 15:52, GWAM 12Z 16:13, Météo-France 00Z 12:05. If the morning cycle lags the same, a 07:00 run gets 00Z ECMWF, GFS and EWAM, but Météo-France from the previous 12Z. Check: `https://api.open-meteo.com/data/<model>/static/meta.json`.

### Wind models at Sagres

| Covers Sagres | Doesn't ("No data is available for this location") |
|---|---|
| `ecmwf_ifs` 9 km (to 12 Jan), `icon_eu` (to 2 Jan), `meteofrance_arpege_europe` (to 1 Jan), `gfs_seamless`, `ukmo_seamless`, `gem_global`, `icon_global`, `ecmwf_aifs025_single` (no gusts) | AROME France and AROME HD, ICON-D2, KNMI and DMI Harmonie, MET Nordic |

`best_match` is ICON-EU, then ICON global.

Scored against the IPMA Sagres station, 24 hourly readings 27 Dec 20h to 28 Dec 19h (one day only):

| | ECMWF 9 km | GFS | ICON-EU | ARPEGE | UKMO |
|---|---|---|---|---|---|
| Bias, kn | -0.4 | -0.1 | -1.7 | -0.5 | +3.6 |
| RMSE, kn | **1.7** | 1.9 | 2.1 | 2.2 | 5.0 |

### Past data for 26-28 Dec

- `start_date`/`end_date` work on both APIs. `historical-forecast-api.open-meteo.com` returned 200 for wind.
- What was forecast 1 or 3 days earlier is also available: `wave_height_previous_day1`, `_previous_day3` on marine; `previous-runs-api.open-meteo.com` for wind. GFS Hs for 27 Dec 12h was 2.16 m three days out and 2.20 m on the day.

**Baseline for 27 Dec (first diary day)**, model values: open west coast 2.0-2.7 m at 06h, 2.2-2.9 m at 12h, 2.4-3.2 m at 18h, NW, ECMWF peak period 12 to 16 s, building through the day, including 1.3-2.3 m of wind sea depending on the model. Wind N 15-17 kn 09-15h (UKMO 23), gusts about 30.
Measured: IPMA Sagres N 22-26 km/h from 20h to 23h. **Daytime station readings for the 27th had already dropped out of the 24 h file.**

## 3. Model spread, next days

Mean Hs 09-15h at the cape, metres:

| Day | Météo-France | ECMWF | GFS | GWAM | EWAM | Spread |
|---|---|---|---|---|---|---|
| Tue 29 | 2.11 | 2.00 | 1.99 | 2.00 | 2.27 | 0.28 |
| Wed 30 | 1.75 | 1.57 | 1.47 | 1.64 | 1.83 | 0.36 |
| Thu 31 | 2.27 | 2.13 | 2.40 | 2.16 | 2.47 | 0.34 |
| Fri 1 | 3.47 | 3.28 | 2.93 | 2.84 | - | 0.63 |
| Sat 2 | 2.98 | 2.59 | 1.85 | 1.92 | - | **1.13** |
| Sun 3 | 2.36 | 2.35 | 2.19 | 2.52 | - | 0.33 |

Mean wind 09-15h at Sagres, kn/direction:

| Day | ECMWF | ICON-EU | ARPEGE | GFS | UKMO |
|---|---|---|---|---|---|
| Tue 29 | 6/099 | 3/097 | 3/066 | 5/110 | 6/090 |
| Wed 30 | 4/344 | 3/321 | 4/339 | 3/324 | 3/324 |
| Thu 31 | 13/360 | 10/002 | 10/358 | 18/357 | 20/004 |
| Fri 1 | 8/353 | 7/354 | 8/352 | 13/001 | 10/001 |
| Sat 2 | 14/293 | 7/293 | - | 10/312 | 18/271 |
| Sun 3 | 12/336 | - | - | 9/305 | 20/349 |

Scored at the Cádiz buoy, 68 hourly readings 26-28 Dec, short-lead forecasts:

| | GFS | Météo-France | ECMWF | EWAM | GWAM |
|---|---|---|---|---|---|
| Hs bias, m | -0.03 | +0.02 | -0.13 | +0.16 | +0.32 |
| Hs RMSE, m | **0.10** | 0.12 | 0.16 | 0.20 | 0.33 |

ECMWF peak period was within 0.2 s of the buoy on average, GFS 0.9 s long. Latest buoy reading: 28 Dec 19:00 UTC, 0.82 m, Tp 13.1 s, 245 deg.

## 4. South coast: NW swell wrapping round the cape

This is where the models fail, and where your own observations are worth most.

Hs on 28 Dec 06h (NW swell, about 14 s peak) at the cell each model returns for the spot:

| Spot | Météo-France | ECMWF | EWAM | GFS | GWAM |
|---|---|---|---|---|---|
| Cape, west side | 3.12 | 2.82 | 3.24 | 2.52 | 2.76 |
| Mareta / Sagres south | 2.28 | 0.94 | 1.90 | 2.52 | 2.76 |
| Zavial | 1.78 | 0.94 | 1.90 | 1.82 | 1.90 |
| Salema | 1.78 | 0.56 | 0.34 | 1.82 | 1.90 |
| Luz | 0.70 | 0.10 | 0.46 | 1.46 | 1.90 |
| Meia Praia | 0.46 | 0.10 | 0.34 | 1.46 | 1.90 |
| Praia da Rocha | 0.34 | 0.24 | 0.58 | 1.20 | 1.50 |

Two causes:

1. **Grid cell.** GFS and GWAM have no cell inside the bays. For Mareta both return a cell on the open side of the cape. Their south coast numbers are offshore values, not beach values.
2. **Shadow physics.** At the same offshore line (37.00N 8.67W, or each model's nearest cell) they still differ: GFS 1.46 m, Météo-France 1.12, EWAM 1.04, Puertos IBI 0.87, ECMWF 0.44. EWAM turns the swell to WSW near shore (244 deg at Luz); Météo-France keeps it NW (310 deg).

**Share of west-side Hs reaching the south coast, by offshore direction.** Median over the last 92 days, west side at least 1 m, hours with easterly sea on the south coast left out. Direction is each model's own.

| Spot | Offshore direction | Météo-France | EWAM | ECMWF | GFS |
|---|---|---|---|---|---|
| Mareta / Sagres south | 260-285 | 0.90 | 0.85 | 0.56 | 1.00* |
| | 285-300 | 0.86 | 0.78 | 0.47 | 1.00* |
| | 300-315 | 0.81 | 0.73 | 0.41 | 1.00* |
| | 315-340 | 0.75 | 0.61 | 0.36 | 1.00* |
| Zavial-Salema, offshore | 260-285 | 0.82 | 0.78 | 0.57 | 0.91 |
| | 285-300 | 0.75 | 0.66 | 0.41 | 0.85 |
| | 300-315 | 0.67 | 0.59 | 0.31 | 0.78 |
| | 315-340 | 0.59 | 0.45 | 0.24 | 0.72 |
| Meia Praia | 260-285 | 0.46 | 0.51 | 0.39 | 0.83 |
| | 285-300 | 0.36 | 0.34 | 0.23 | 0.75 |
| | 300-315 | 0.23 | 0.24 | 0.13 | 0.66 |
| | 315-340 | 0.18 | 0.15 | 0.09 | 0.55 |
| Praia da Rocha | 260-285 | 0.46 | 0.57 | 0.45 | 0.77 |
| | 285-300 | 0.34 | 0.38 | 0.26 | 0.68 |
| | 300-315 | 0.19 | 0.29 | 0.15 | 0.57 |
| | 315-340 | 0.13 | 0.18 | 0.09 | 0.44 |

*Same cell as the west side.

How to use it:

- Take offshore height, period and direction from the multi-model consensus on the **west** side.
- Multiply by a factor per spot and direction. Start with the mean of Météo-France and EWAM, then correct it from the diary.
- Leave GFS and GWAM out of south coast heights.
- Add local E-SE wind sea separately; it is often the bigger wave from Luz to Rocha (29 Dec: 0.4-0.7 m from 120-150 deg).
- These are model ratios in open water, not breaking heights. No open wave buoy sits between Sagres and Portimão to check them.

## 5. Tides

**One tide clock serves the whole stretch.** Open-Meteo puts Arrifana 3-7 min after Lagos, Sagres within 3 min of Lagos, Portimão 0-3 min before. Heights agree within a few cm.

Lagos, Open-Meteo `sea_level_height_msl` (hourly, parabola through the peak) against tide-forecast.com. Windfinder shows identical numbers, so the two are one source.

| | Table | Open-Meteo | Minutes | Table minus Open-Meteo |
|---|---|---|---|---|
| 28 Dec high | 05:10 3.38 m | 05:11 +1.06 | +2 | 2.32 |
| 28 Dec low | 11:31 0.69 | 11:34 -1.82 | +3 | 2.51 |
| 28 Dec high | 17:44 2.98 | 17:43 +0.64 | 0 | 2.34 |
| 28 Dec low | 23:40 0.93 | 23:43 -1.56 | +3 | 2.49 |
| 29 Dec high | 06:02 3.21 | 06:04 +0.86 | +2 | 2.35 |
| 29 Dec low | 12:26 0.86 | 12:25 -1.60 | -1 | 2.46 |
| 29 Dec high | 18:39 2.83 | 18:36 +0.50 | -2 | 2.33 |
| 30 Dec low | 00:37 1.09 | 00:37 -1.37 | +1 | 2.46 |
| 30 Dec high | 06:59 3.03 | 07:00 +0.68 | +1 | 2.35 |
| 30 Dec low | 13:26 1.03 | 13:21 -1.38 | -4 | 2.41 |
| 30 Dec high | 19:39 2.71 | 19:38 +0.36 | -1 | 2.35 |

- **Time offset: mean 0 min, range -4 to +3 (up to -9 on 31 Dec). Height offset: +2.40 m.** Better fit: `table = 0.95 x OpenMeteo + 2.38`, within 5 cm.
- **Independent check:** the real gauge at Cascais matched Open-Meteo within 8 min on six tides (27-28 Dec), with ranges within a few cm.
- **Published heights use two different zeros.** surf-forecast.com gives Sagres, Arrifana and Portimão 0.47 m lower than Lagos for the same tide (Open-Meteo + 1.93). Pick one zero for the app; the Lagos one looks like chart datum. "Mid-tide" as a share of the day's range avoids the problem.
- Beachcam's Sagres table is 6-13 min earlier than Open-Meteo (28 Dec 05:06, 11:24, 17:38, 23:32). Treat any tide time as good to about 10 min.

| Tide source | Tested | Verdict |
|---|---|---|
| Open-Meteo sea level | 200 | **use** |
| tide-forecast.com `/locations/Lagos-Portugal/tides/latest` | 200, no robots limits; `/Sagres-Portugal/` 404 | cross-check |
| windfinder.com `/tide/lagos_tide` | 200, allowed by robots.txt | same data as above |
| IOC gauges `https://www.ioc-sealevelmonitoring.org/service.php?query=data&code=casc&timestart=..&timestop=..&format=json` | 200, minutes old | cross-check, **Cascais only** |
| IOC Lagos gauge `lgos` | 200, live | **no**: high water 2 h late and about half the range, so it isn't reading the open-coast tide |
| IOC gauges Arrifana, Sagres, Albufeira | 200 but empty; last data Oct 2022, Jul 2021, Mar 2022 | no |
| Instituto Hidrográfico tables (the official ones) | Not fetched, see section 8 | manual |
| tabuademares.com, meteoconsult.fr | 403 | no |

## 6. Forecast platforms

| Source | Tested | What you get | Limits | Verdict |
|---|---|---|---|---|
| surf-forecast.com | 200 | Per-spot table, see below | robots.txt bars Anthropic agents from `/breaks/*` but allows `/breaks/*/forecasts/*`: fetch only forecast pages. Terms allow personal reference, not commercial use. Don't show its numbers on a public page | **cross-check** |
| Windguru main site | 200 | JavaScript shell, no numbers in the HTML | Use the micro service instead | manual |
| Windfinder `/forecast/sagres` | 200 | GFS-type wind, waves, tide in the HTML | `/api/` and `/widget/forecast/` barred by robots.txt | manual |
| IPMA daily sea forecast, days 0-2 | 200 (day 0) | One point off Sagres (37.07N 8.94W): 28 Dec 2.0-2.4 m NW, sea 16 C | One range per day | cross-check |
| beachcam.meo.pt | 200 | Per-beach 3-hourly wave, wind, tide, plus cams | robots.txt allows all; model not named | cross-check |
| Surfline (and Magicseaweed, which redirects there) | 403 | Nothing by script | A person can open Sagres-area spot pages; some features need an account | manual |
| Windy | 200, empty shell | Map in a browser | Point Forecast API needs a key | manual |
| Stormglass | 403 "API key is invalid" | - | Key needed | no |
| yeew.com | 403, redirects to a domain-sale site | - | Gone, as far as I can tell | no |
| swellmap.com | 200 | Lands on New Zealand forecasts | No Algarve coverage seen | no |
| "wellmap" (wellmap.com) | 200, 114 bytes | Empty page | - | no |

### surf-forecast.com

`https://www.surf-forecast.com/breaks/<slug>/forecasts/latest/six_day`, three columns a day (AM, PM, Night). `/forecasts/latest` also works.

**Rows that parse:** rating 0-10, wave height + direction + period, energy (kJ), swell 1/2/3 and wind waves with energy each, wind speed + direction, wind state (off, cross-off, cross, cross-on, on, glassy), high and low tide with heights, sunrise, sunset, rain, temperature.

**Slugs, from the site's own Algarve list** (spellings are theirs; HTTP 200 confirmed only where marked +):

- West coast: `Praiade-Odeceixe`, `Carriagem`, `Amoreira`, `Monte-Clerigo`, `Lage-do-Pescador`+ (37.32N 8.88W, just north of Arrifana), `Arrifana`+, `Figueiros` (about 5 km from Arrifana), `Vale-Figueira`, `Praia-do-Bordeira`, `Carrapateira`, `Praiado-Amado`, `Cordama`, `Castelejo`, `Ponta-Ruiva`
- Sagres: `Beliche`+, `Tonel`, `Mareta`+, `Martinhal`
- South coast: `Ingrina`, `Zavial`+, `Salema`, `Burgau`, `Luz-1`, `Luz-Rocha-Negra`, `Meia-Praia`+, `Alvor`, `Praiada-Rocha`+

**Best fields per spot: energy (kJ), rating and wind state, not wave height.**

- Meia Praia, PM 30 Dec: height row says 0.9 m WNW 14 s, energy says 0 kJ, rating 0. It looks as if the height is offshore and the energy accounts for the shadow.
- `Mareta` is treated as open ocean (2.5 m, 2450 kJ, almost the same as Arrifana). Too big for that bay.
- `Zavial` is adjusted: 0.2-1.3 m on 28-30 Dec against 1.4-2.5 m at Arrifana.

### Windguru spot ids

| Free on micro (tested) | Header only, "PRO" for the 1 km models |
|---|---|
| 32 Sagres, 48964 Carrapateira, 1578 Meia Praia | 2296 Arrifana, 15103 Castelejo, 1115699 Martinhal, 96897 Lagos |

3112 (Cabo de São Vicente) opens on the main site; not tested on micro. No id found for Portimão.

## 7. Webcams

**Stills a script can fetch** (JPEG, 200, 23-30 min old when tested). They work at night on infrared; Arrifana showed clear lines of whitewater after dark.

| View | URL |
|---|---|
| Arrifana, the useful one | `https://images.webcamgalore.com/27747-current-webcam-Aljezur.jpg` |
| Praia da Luz | `https://images.webcamgalore.com/27748-current-webcam-Praia-da-Luz.jpg` |
| Lagos: town and bay, little surf visible | `https://images.webcamgalore.com/27749-current-webcam-Lagos.jpg` |
| Alvor | `https://images.webcamgalore.com/27750-current-webcam-Alvor-Algarve.jpg` |
| Praia da Rocha | `https://images.webcamgalore.com/27751-current-webcam-Portimao.jpg` |

No robots file on the image host. Most are MEO Beachcam pictures: fine to look at, don't republish.

**Live video, open by hand:** `https://beachcam.meo.pt/livecams/<name>/`

- 200 today: `arrifana`, `praia-do-amado`, `cordoama`, `sagres`
- In its list, not opened: `monte-clerigo`, `odeceixe`, `praia-da-luz`, `meia-praia`, `alvor`, `alvor-nascente`, `praia-da-rocha`, `praia-da-rocha-marina`, `praia-da-rocha-miradouro`
- `portimao-praia-do-amado` is a different Amado.
- The video comes from an authenticated host, so I didn't touch the stream. The preview pictures are stock photos, not live. I haven't checked which videos play without a Beachcam+ subscription, or which beach the `sagres` cam shows.

**No cam found** for Tonel, Beliche, Castelejo (Cordoama is next door) or Zavial. For Mareta, Martinhal and Ponta da Atalaia, Windy lists cams (ids 1190446582, 1753099420, 1753272739, which is which not checked); they need a browser, or a Windy key for stills.

## 8. Not available

| Source | What happened | What a person can do |
|---|---|---|
| Instituto Hidrográfico (Faro and Sines buoys, official tide tables) | `www.hidrografico.pt/robots.txt` bars Anthropic agents by name; `api-features.hidrografico.pt` didn't connect | Open hidrografico.pt/boias in a browser. **The Faro and Sines readings are the best thing to add to the diary by hand** |
| EMODnet Physics | `erddap.` bars `/erddap/tabledap/` for all robots, `data-erddap.` bars everything. A third host has no robots file; I didn't use it to get round the other two | Browse the map viewer |
| Copernicus Marine in situ | Login required | Free account, see below |
| NDBC relay | 200, but no station between 34-40N and 5-13W | - |
| Ogimet (Sagres SYNOP history) | robots.txt bars all robots | Look up station 08533 by hand for 27 Dec daytime wind |
| Meteostat 08533 | 404 | - |
| METAR via Iowa State | 200 for Faro airport, nothing for Portimão | Outside our area |

**The one signup worth considering: Copernicus Marine (free).** Its Iberian in-situ product (`INSITU_IBI_PHYBGCWAV_DISCRETE_MYNRT_013_033`) is the most likely open route to Portuguese buoy data. I couldn't confirm that Faro or Sines are in it.
