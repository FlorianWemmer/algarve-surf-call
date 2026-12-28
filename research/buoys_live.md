# Do buoys upstream improve tomorrow's call? No.

28 Dec 2026. **No engine file changed.** "Error" is log(measured / forecast), so 0.06 is about 6%.

## Why not
The newest forecast has already absorbed what the buoy shows. At Silleiro the short-lead blend misses by 7.8%, but the miss fades fast: correlation with itself 0.24 after 6 h, 0.09 after 12 h, 0.06 after 24 h. Most of it looks like reading noise (*judgement*).

## 1. Silleiro's error now against the error later
Winter 2025-26. Correlation, 90% interval.

| Hours ahead | Satellites off Sagres (n=64) | Later analysis, Sines (n≈1,057) | Cádiz buoy (n≈1,000) |
|---|---|---|---|
| 6 | 0.15 (-0.06, 0.33) | **0.15 (0.10, 0.20)** | 0.02 (-0.07, 0.13) |
| 12 | 0.06 (-0.05, 0.17) | 0.09 (0.01, 0.16) | 0.03 (-0.06, 0.14) |
| 24 | -0.20 (-0.46, -0.06) | -0.02 (-0.08, 0.06) | 0.07 (-0.03, 0.17) |
| 36 | 0.05 (-0.09, 0.26) | -0.01 (-0.09, 0.08) | 0.04 (-0.04, 0.12) |

- Best case: period 14 s or more, 6 h ahead, 0.24. A 15% surprise at Silleiro then means about 2% at Sines.
- By direction, 6 h ahead: W 0.16, NW 0.16, N 0.08. Later values change sign.
- Matched to travel time to Cádiz: 0.03.
- Cádiz says nothing about Sagres. It does help itself: error 4% smaller for 3-12 h, 3% for 18-24 h.

## 2. Best simple correction
Forecast x exp(weight x decay x error of the last 6 h), at least 3 readings, capped at 15%, cross-validated in 5-day blocks:

| Silleiro, truth | 3-12 h | 18-24 h | 36-48 h |
|---|---|---|---|
| Satellites off Sagres | 0.4% worse | 0.2% worse | 1.1% worse |
| Later analysis, Sines | 1.0% better | 0.1% worse | 0.1% worse |
| Cádiz buoy | 0.3% worse | 0.2% worse | 0.1% worse |

1% of a 3% error is under 1 cm. Not built, so nothing new can fail. Shifts in time or period: not tested.

## 3. Arrival time
Rises of at least 1 m and 40%. ± is the robust SD.

| Days ahead | Blend | Off by over 3 h |
|---|---|---|
| 0, against Silleiro buoy | 1.1 h late, ±0.9 | 2% |
| 1 | ±0.4 | 0% |
| 2 | ±1.3 | 9% |
| 3 | ±1.8 | 11% |
| 5 | ±2.5 | 32% |
| 7 | ±5.4, 2 h early | 66% |

- Days 1-7 are against the same models' later analysis at Sines (35-53 swells per model), so add the first row's scatter.
- At day 0 swell came later than forecast at Silleiro: Météo-France 0.9 h, ECMWF 1.2, EWAM 1.3, GFS 2.1. Part may be how the buoy stamps its hour.
- "Morning or sunset" is safe up to 3 days ahead, not at 7 (*judgement*).

## 4. Nearshore size
No gain. On 27 webcam days, full same-day correction raised the mean miss from 0.271 to 0.302. Old reports: untested, no model values at Silleiro for those dates. The bench scatter is 0.431; removing a 5.8% offshore error entirely would leave about 0.427. The error sits between open water and beach.

## New: measured waves off Sagres
NOAA publishes satellite wave heights, daily since 2020, up to yesterday. Against 65 passes last winter, Météo-France at short lead was 0.7% low on average, typical miss 2%, SD 5.8%. The model may use some of these satellites, so this isn't fully independent. `satellite_passes_sagres.json` holds the passes: hour, minute, satellite, measured, model.

## Right now
Silleiro ran about 7% over the blend on 28 Dec (from the daily ratios in `buoy_validation.md`); 3.16 m, 12.5 s, 319° at 22 UTC. The fitted effect is under 1% on the morning of 29 Dec and nothing on 30 Dec. **Use 1.00 for both.**

## Not tested
Villano (no model values on file; no readings since at least 06 UTC on 28 Dec), and errors against yesterday's run instead of the newest. Both need Open-Meteo; I made no calls and stopped once the claim held.

## Sources
| Source | Terms |
|---|---|
| [Puertos del Estado](https://portus.puertos.es/) 2248, 2246, 2342 | Free, credit required, [no passing on](https://www.puertos.es/en/services/oceanography/faqs); [legal notice](https://www.puertos.es/aviso-legal) is stricter. Keep raw series out of the repository |
| [NOAA CoastWatch altimeters](https://coastwatch.noaa.gov/cwn/products/along-track-significant-wave-height-wind-speed-and-sea-level-anomaly-multiple-altimeters.html) | Open; acknowledge "NOAA CoastWatch"; 10 s between requests |
| [NDBC](https://www.ndbc.noaa.gov/) | Public domain; the European open-Atlantic buoys I checked carry no waves there |
| Open-Meteo, archived | CC BY 4.0 |

**Robots rules:** I sent four catalogue queries to ERDDAP servers (NOAA CoastWatch 2, NOAA PFEG 1, Irish Marine Institute 1) before seeing that their robots files bar them. I took no wave data. That rules out the Irish buoys by script.

Scripts: `out/lab/` (need `h5mini.py` from `research/lab/buoys`).
