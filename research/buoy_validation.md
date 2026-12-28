# Wave models against buoys near Sagres

28 Dec 2026. Numbers are **computed** from hourly buoy records. The Result section is *judgement* based on them. Full tables: `buoy_validation.json`.

**Factor = measured / modelled Hs. Multiply the forecast by it.** Winter = Nov-Mar. Scatter = SD of (model - buoy) / mean buoy Hs.

## Result

1. **West coast: don't correct Météo-France, EWAM or ECMWF.** The two Sines buoys disagree (1.04 and 0.96 for Météo-France), so any bias is within about 4%.
2. **GFS is too small in long-period swell:** x1.10 when peak period is 14 s or more.
3. **South coast in NW swell: average Météo-France and EWAM, factor 1.00.** Drop GFS, GWAM and ERA5.
4. What happens between open water and beach isn't measured here. The diary has to learn it.

## Winter factors

| Buoy | Period | Météo-France | EWAM | ECMWF 0.25 | ECMWF 9 km | GFS | GWAM | ERA5 |
|---|---|---|---|---|---|---|---|---|
| Sines coastal, 70 km N of Arrifana | Feb 25-Nov 26 | 1.04 | 1.03 | 0.99 | 1.02 | 1.05 | 0.92 | 1.02 |
| Sines offshore, 86 km NW of Arrifana | Jun 22-Nov 25 | 0.96 | 0.96 | 0.96 | - | 1.03 | 0.95 | 1.05 |
| Faro offshore, 90 km S of Portimão | Oct 21-Apr 26 | 0.96 | 0.94 | 1.05 | 0.95 | 0.99 | 0.93 | 1.07 |
| Faro coastal, 61 km E of Portimão | Feb 25-Nov 26 | 1.05 | 0.99 | - | 0.97 | **0.84** | **0.82** | **1.26** |
| Scatter, Sines coastal | | 0.10 | 0.13 | 0.10 | 0.09 | 0.13 | 0.14 | 0.14 |

Up to 5,691, 8,075, 13,146 and 5,357 hours, top to bottom; fewer for GFS (from Oct 2024), ECMWF and GWAM. 90% intervals: about ±0.01-0.02 in open water, ±0.03-0.04 at Faro coastal.

**West coast by direction** (Sines coastal; each model's own direction)

| | Météo-France | EWAM | ECMWF 0.25 | GFS |
|---|---|---|---|---|
| NW 300-345 | 1.03 | 1.03 | 0.98 | 1.08 |
| W 255-300 | 1.04 | 1.02 | 1.00 | 1.04 |
| SW 180-255 | 1.06 | 1.07 | 1.00 | 0.98 |

SE: too few hours at Sines. Across size bins these four stay within 0.97-1.07. Summer factors are up to 0.06 lower.

**Faro coastal by offshore direction** (the only test of swell bending round the cape)

| | Météo-France | EWAM | ECMWF 9 km | GFS | GWAM |
|---|---|---|---|---|---|
| NW 300-345 | 1.06 | 0.96 | 1.01 | 0.73 | 0.71 |
| WNW 285-300 | 0.97 | 0.96 | 0.91 | 0.79 | 0.73 |
| W 255-285 | 1.00 | 0.99 | 0.90 | 0.88 | 0.86 |
| Easterly sea | 1.23 | 1.04 | 1.14 | 0.95 | 1.01 |

Measured Faro height as a share of Sines: 0.83 at 240-270°, 0.57 at 270-285°, 0.42 at 285-300°, 0.33 at 300-315°.

## Period and direction

- The buoys report peak period (Tp) and Tm02. Open-Meteo's `wave_period` is peak for GFS and an energy-type mean for the rest ([source code](https://github.com/open-meteo/open-meteo/tree/main/Sources/App)).
- Peak against peak at Sines coastal: ECMWF median -0.1 s, GFS -0.35 s; within 2 s in 90% and 86% of hours.
- To get Tp, multiply `wave_period` by 1.15 (Météo-France), 1.17 (EWAM), 1.19 (ECMWF). Multiply `swell_wave_period` by 1.31 (Météo-France) or 1.11 (EWAM). RMSE about 1.6 s.
- Mean direction at Sines offshore: median error under 2°.
- Hmax/Hs: median 1.4-1.5.

## Lead time (Sines coastal, scatter)

| Days ahead | 0 | 1 | 2 | 3 | 5 | 7 |
|---|---|---|---|---|---|---|
| Météo-France | 0.10 | 0.10 | 0.12 | 0.12 | 0.16 | 0.22 |
| ECMWF 0.25 | 0.10 | 0.11 | 0.11 | 0.13 | 0.19 | 0.27 |
| GFS | 0.13 | 0.14 | 0.15 | 0.16 | 0.22 | 0.30 |

The factors use day-0 values.

## This swell

Daily mean, buoy / model on the day (28 Dec to 20:00 UTC):

| Buoy | Day | Buoy Hs | Météo-France | ECMWF 9 km | GFS |
|---|---|---|---|---|---|
| Silleiro (42.1N) | 27 | 3.17 m | 1.01 | 0.99 | 1.11 |
| | 28 | 3.54 m | 1.07 | 1.05 | 1.18 |
| Gran Canaria | 28 | 2.20 m | 1.10 | 0.98 | 1.27 |
| Cádiz | 28 | 0.93 m | 1.00 | 1.29 | 0.95 |

**Don't carry this to Sagres.** Last winter, Météo-France's daily misses at Silleiro and Cádiz barely matched those at Sines (correlation 0.15 and 0.01).

## Limits

- No buoy sits between Sagres and Portimão. Faro coastal is in open water, not inside the bays.
- Tested on winter 2025-26, factors from earlier months changed open-water RMSE by 0.04 m at most, and made it worse for GFS offshore. At Faro coastal they made Météo-France and EWAM slightly worse.
- Faro offshore directions look faulty from Dec 2025; not used.

## Sources and access

- [Puertos del Estado](https://portus.puertos.es/): live buoys.
- [Open-Meteo marine](https://open-meteo.com/en/docs/marine-weather-api): model values.
- [Copernicus Marine in situ files](https://data-marineinsitu.ifremer.fr/glo_multiparameter_nrt/) (Portuguese buoys: Instituto Hidrográfico): history to 30 Nov 2026. 27-28 Dec are missing for Sines and Faro. The documented route needs a free account.
