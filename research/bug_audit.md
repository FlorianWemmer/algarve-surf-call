# Fault hunt in the surf engine, 28 December 2026

Line numbers are those of the code as I received it. Every "wrong" value comes from running that code on the 22:16 pull, a stored past day, or a changed copy of either. "Fixed" means fixed in this workspace, not in the shared repository.

**Take over only these files:** `surf.py`, `engine/{model,build,fetch,journal,learn,backtest}.py`, `web/template.html`, and the new `engine/check_engine.py`. `out/fixes.patch` holds exactly these changes, in case the files have moved on since. `data/today.json` and `web/index.html` here are test output. `shared/` holds a call for 29 December written by a test run: leave it.

## Findings, worst first

| # | Where | Input | Wrong | Right | Effect | Fixed |
|---|---|---|---|---|---|---|
| 1 | `model.py` 361-374, 353 | No wind numbers for an hour, a day or a site | 0 km/h, "clean", full marks | No rating, "the wind data are missing" | 2 Jan has gusts of 42 km/h at Amado and no advanced pick. Without wind data it said Arrifana 13-17 h, 6.7/10, a 58 minute drive | yes |
| 2 | `model.py` 74-88 (`trains`) | Meteo-France gives every third hour. Open-Meteo draws straight lines between, also when two swells swap places in the list | Swell from a direction nobody forecast. 24 Dec 2026, bay cell S2: 302° at 06:00 and 122° at 09:00 became 182° at 08:00. Salema 0.55 m at 07:00, 1.70 m at 08:00 | The hours between take the nearest real hour | 24 Dec, advanced: Cabanas Velhas 08-10 h (7.0) instead of Beliche 11-13 h (6.5). Alone it changes the first pick on 3 to 6 of 161 days, depending on level | yes |
| 3 | `model.py` 192, 198, 199 | Hard cuts at 200° and 360° (Arrifana), 20°, 70° and 225° (Sagres and south coast) | Around 225° a swell counted twice or not at all. 14 Nov 2025, 08:00 to 09:00: Zavial 4.2 to 2.0 m, Luz 3.3 to 1.2 m. At 200° Arrifana went from 0 to 3.1 m in one degree | Shares fade over 20°; between 215° and 235° both cells share the energy | South-west storms, south coast | yes |
| 4 | `surf.py` 169-171, `build.py` 232, `journal.py` 24-43 | `log` or `sync` on a computer whose last pull is days old | Prints a call with "confidence high", stamps the page "Updated now" and overwrites the shared call of somebody with fresh data. Replayed with two clones: Arrifana 09-12 h became Beliche 09-11 h for everyone | Warning with the age; the page shows the time of the pull; an older pull never replaces a newer call | Wrong advice in chat, wrong record of what we said | yes |
| 5 | `model.py` 74-88, `build.py` 94-108 and 212 | No wave numbers, or swell without period or direction | 0.0 m, "Too small everywhere", confidence medium. Without direction: 0.02 m, confidence high | Swell rebuilt from the total where possible, else "the wave data are missing" | A good day looks flat | yes |
| 6 | `web/template.html` 11 | Weak signal: the font server does not answer | The page stays empty until it does: 15.1 s with a server that waits 15 s | 0.06 s | Nothing to read at the car park | yes |
| 7 | `build.py` 247-250 | Any `update` or `log` after sunset on the last day (10 Jan, 17:36) | Stops with "No forecast for 2027-01-11" before sharing. The page build would fail at 19:10 and 21:10, a sighting would stay on that computer | Shows the last day | Last evening | yes |
| 8 | `model.py` 85-87 | Beyond Meteo-France's range (from 7 Jan) | Map shows the blend of ECMWF and NOAA, beaches are worked out from NOAA alone. 10 Jan 16:00: 1.78 m shown, 1.10 m used | Same height for both | Picks for 7 to 10 Jan, weak anyway | yes |
| 9 | `build.py` 207, `template.html` 461 | One feed is old | Said only in the footer, without a date; confidence counted from today | Said under the headline with day and time; confidence counted from the oldest feed | 31 Dec with waves from 27 Dec: high, now medium | yes |
| 10 | `fetch.py` 78, `backtest.py` 40 | Forecast that reaches over a clock change; stored summer days | Open-Meteo stamps a whole answer with one offset. Waves and wind sit an hour away from tide and light | Real clock time | Not this trip. A trip over 28 March 2027, and 70 of 276 stored days with 69 of 229 reports | yes |
| 11 | `model.py` 203-206, 344 | Short wind sea on top of a swell | The wave gets smaller, by up to 13% (Carrapateira left, 1.5 m at 3 s on 2 m at 8 s) | Never smaller: the cut for short sea stays with its own train | A few percent on windy days | yes |
| 12 | `journal.py` 31 | Update between 16:00 and sunset | The day's call is replaced by picks for the whole day, morning included, marked "forecast" | Frozen once under two hours of light are left | Our own record looked better than it was | partly, see questions |
| 13 | `build.py` 213-214 | Water and air temperature beyond the feed | "Water 0°" on the page from 7 to 10 Jan. This was on the page as I received it | Last known value, or left out | Trust | yes |
| 14 | `surf.py` 74-104 | Odd sightings | Accepted: end before start, "25:99", `20261228`, last year's date, `"source":"webcam"` (counted as seen by a person), stars without a level (lost). Crash: a number as time or size, ratings as a list | A plain sentence, nothing saved | Wrong or lost lessons | yes |
| 15 | `model.py` 217-219 | Beliche, 30 km/h wind turning from 319° to 320° | Wind score 0.52 to 0.85 | Opens over 20° | NW wind at Beliche | yes |
| 16 | `model.py` 336 | Learned bonus applies only above a score of 1 | With the largest bonus, 1.0 stays 1.0 and 1.1 becomes 3.6, enough for a pick | Fades in up to 2.5 | Small today: largest bonus is 0.8 | yes |
| 17 | `model.py` 125 | A wave model missing from the answer altogether | Crash | Goes on with the others | No update | yes |
| 18 | `model.py` 110, 364 | -999 or 9999 in a feed | Offshore -498 m, wind -396 km/h on the page | Treated as a gap; one or two hours take the nearest hour | Never seen, only simulated | yes |
| 19 | `model.py` 142 | Shares stored per 3° and 1 s, worked out for whichever hour came first | Up to 20% apart for the same sea, depending on order (Zavial point, 8 s) | Fixed steps, linear between | Small | yes |

## Calls before and after, 22:16 pull, level "advanced" first

| Day | Level | Before | After |
|---|---|---|---|
| 29 Dec | advanced | Arrifana 09-12 h, 7.6, 1.59 m | the same |
| | beginner | Meia Praia 09-11 h, 8.5 | the same; second is now Mareta 09-11 h (5.3), was Burgau (6.2) |
| | expert | Carrapateira left 09-14 h, 8.1 | the same |
| | together | nothing | around Sagres 09-12 h |
| 30 Dec | advanced | Tonel 10-14 h, 6.2, 1.69 m | Tonel 11-13 h, 6.9, 1.70 m |
| | beginner | Meia Praia 15-17 h, 7.0 | Meia Praia 10-15 h, 7.4 |
| | expert | Castelejo 08-11 h, 7.8 | Castelejo 08-11 h, 7.9 |
| 31 Dec | advanced | Arrifana 11-14 h, 7.7, 1.56 m | Arrifana 11-13 h, 7.8, 1.48 m |
| | beginner | Meia Praia 12-17 h, 8.1 | Meia Praia 12-17 h, 8.0 |
| | expert | Zavial point 14-17 h, 7.1 | Zavial point 12-17 h, 6.7 |

Over 161 stored days since October 2021, all fixes together change the first pick on 11 (beginner), 17 (advanced) and 14 (expert) days.

## Does it get worse against reports?

`engine/bench.py`, before / after. Differences this small are noise: the fixes stand on the faults, not on the score.

| | All (209 sizes) | Since Oct 2021 (100) | Since Jul 2025 (44) |
|---|---|---|---|
| Typical gap | 0.333 / 0.333 | 0.263 / 0.261 | 0.229 / 0.230 |
| Within 30% | 0.651 / 0.651 | 0.700 / 0.700 | 0.795 / 0.750 |
| Rank of the chosen beach (lower is better) | 0.258 / 0.255 | 0.245 / 0.239 | 0.275 / 0.264 |
| Missed good sessions | 0.278 / 0.278 | 0.206 / 0.206 | 0.152 / 0.174 |

The last column loses two sizes out of the 30% band and one good session; it gains in rank.

## Suspicious, not confirmed

- **Clock change on a live pull.** Shown on stored days (645 summer hours equal the UTC archive to the last digit) and in line with Open-Meteo's [documentation](https://open-meteo.com/en/docs) as quoted by a search. Not tried on a live pull, because the quota was used up.
- **Archive days list one swell only.** When Meteo-France swaps them, the other is truly gone (15 Dec 2021, Salema 0.7 to 2.1 m at 08:00). Affects the backtest, not live data.
- **`backtest_partitions.json.gz`** has other heights than `backtest_days.json.gz` for W1, W2 and W4 on all 46 days, probably another grid cell.
- **6 entered as feet** is stored as 6 m. A question back when a size is over twice the forecast would catch it.
- **No sunrise in the feed** still stops the update.

## Checked and found right

- **Tide.** Against tide-forecast.com for Lagos, 28 to 31 Dec (10 times): within 3 minutes and 6 cm. Against [temperaturadomar.pt](https://www.temperaturadomar.pt/europa/portugal/lagos/tides/month/all/?m=2027-1), 1 to 10 Jan (39 times): within 6 minutes; highs within 9 cm, lows about 19 cm higher than theirs. **Neither is official.** The Instituto Hidrográfico's 2026 tables were too large to read as a page and I found no 2027 edition; meteoconsult.fr refuses automated access, so I left it.
- **Clock.** Portuguese time against the time zone database, every half hour from 2021 to 2029: right, apart from the hour that exists twice in October.
- **Breaker formula, units (km/h), directions through north, sea floor table all the way round.**
- **`shared_hours()`**: yesterday's waves, wind or sea level each line up with today's.
- **`spots.json`**: positions, facing, car parks and drive times equal the research files; wind ratings agree with their wind notes and with the angles, except Telheiro in a south wind (0.35 where the note says "ok to bad"). `geometry.py` reproduces `wrap.json` and `exposure.json` exactly.
- **Page against engine**: 12 random spots and hours, all values equal apart from the last rounded digit of two sizes.
- **Two people logging the same beach and hour**: both entries kept.

## Questions for the owner of the code

1. The log now freezes a day's call at the last update with two hours of light left, so it reads "Arrifana 15-17 h", not the morning's call. The honest record is probably the last call before first light. That changes a rule in AGENTS.md, so I left it.
2. `engine/check_engine.py` (36 checks, 2 seconds) could run in `page.yml` before the update.
