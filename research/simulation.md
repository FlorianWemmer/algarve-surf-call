# Real wave simulation from the open sea to 26 beaches

**Verdict: not adopted. The engine is unchanged.** The simulation passes most checks and explains one correction we had only fitted. Untuned, it ties with the present physics on webcams (253 days) and loses on old reports.

## What was built
- **S, spectral balance:** SWAN 41.51, plus our own solver of SWAN's equations for 36 directions at once. 148,556 nodes, 25 m at the beaches, friction 0.038.
- **D, with true diffraction:** mild-slope equation from Ponta Ruiva to Rocha, 12 periods from 8 to 22 s, up to 11.5 million nodes. Main candidate at Sagres and in the south; S on the west coast.
- **Floor:** 2011 LiDAR, EMODnet outside. Water 1 m below and 1 m above mean sea level.
- No wind growth.
- Rules, spread and tables were fixed before the first comparison (`protocol.md`, two dated additions).

## Checks

| Check | Result |
|---|---|
| SWAN's own refraction and shoaling tests | within 0.2% of theory |
| Our solver against SWAN, 3 directions, coarse mesh | median height x1.00, 90% of points mostly within 5%, direction 0.5 deg |
| Mesh 1.4 times coarser | median within 1%, 90% within 11% |
| Mild slope: plane slope (Snell) | within 2% |
| Mild slope: breakwater, 10 deg spread | within 0.03 of theory from 1.5 km on; up to 0.11 off at 600 m |
| Spread against the Faro buoy, swell 285-300 / 300-315 deg | shadow lets through 0.45-0.50 / 0.26-0.33, measured 0.42 / 0.33 |
| Meteo-France cells S2-S6, 310 deg | **disagree**: ours 0.22-0.28, theirs 0.37-0.65. The buoy supports ours; their grid misses the capes |
| SWAN with breaking, 4 m / 14 s | no loss before 10 m depth (up to 4%), except Martinhal: 30% on its reefs |
| Published SWAN, Monte Clerigo | breakers 2.0 / 3.0 / 4.6 m, published 1.7 / 3.1 / 4.4 |
| Published SWAN, Arrifana | **failed**: 1.6 / 2.5 / 4.0 m, published 1.0 / 1.9 / 2.8 |

## How far the shares move (median, 90% range)

| Change | West | Sagres | South |
|---|---|---|---|
| Sand of 26 Dec 2026 instead of 2011 | x1.01 (0.98-1.03) | x1.01 (0.94-1.03) | x1.00 (0.99-1.02) |
| 2011 bars smoothed away | x1.01 (0.98-1.08) | x1.01 (0.99-1.19) | x1.00 (0.98-1.03) |
| No friction | x1.02 | x1.04 | x1.05 |
| EMODnet instead of LiDAR | x1.02 (0.93-1.15) | x0.87 (0.56-1.18) | x1.00 (0.57-1.27) |
| Diffraction | not used | x0.86 (0.35-1.04) | x0.91 (0.68-1.18) |

Sand stays under 10%, so one grid is enough (height outside the break; how waves break on the bars is another matter). Diffraction mostly *lowers* the deep shadow, because the balance smears energy into it.

## Test
Mean |log(seen/said)|, present -> simulation, 95% interval of the difference, whole days resampled. "Present" includes its two fitted corrections (`LONG`, `north`) but no beach factors.

| | n | Present | Simulation | Difference |
|---|---|---|---|---|
| **Webcams, level removed** | 454 | 0.264 | 0.261 | -0.003 [-0.013, +0.006] |
| West | 202 | 0.236 | 0.237 | +0.002 [-0.004, +0.007] |
| Sagres (Mareta, Martinhal) | 104 | 0.306 | 0.272 | -0.034 [-0.070, +0.003] |
| South | 148 | 0.273 | 0.286 | +0.013 [-0.004, +0.031] |
| **Reports to June 2025, no factors** | 165 | 0.352 | 0.383 | +0.031 [+0.007, +0.057] |
| **Reports, factors relearned, unseen months** | 165 | 0.305 | 0.330 | +0.025 [+0.005, +0.045] |
| Webcams, factors relearned | 454 | 0.290 | 0.293 | +0.003 [-0.008, +0.014] |
| Two videos, 28 Dec | 2 | 0.67 | 0.66 | same |

28 Dec, 15:00, metres, no factors:

| | Zavial | Cabanas | Beliche | Tonel | Mareta | Rocha | Meia Praia | Luz |
|---|---|---|---|---|---|---|---|---|
| Seen | 2.9 | 1.5 | 1.5 | 2.3 | 0.6 | 0.8 | 0.5 | 0.9 |
| Present | 1.27 | 0.90 | 1.12 | 2.39 | 0.58 | 0.79 | 0.42 | 0.65 |
| Simulation | 1.35 | 0.87 | 0.69 | 2.57 | 0.31 | 0.66 | 0.31 | 0.48 |

- Adoption rule, by coast: the west and south fail on webcams, Sagres passes there (better in 96% of draws) but fails on reports (+0.032).
- Satellite foam widths, 58 scenes: no provable difference.
- Period and direction bands (`results.txt`): none proven on webcams; reports from 290-315 deg get worse (+0.059 [+0.016, +0.102]).
- Reports since July 2025: none here, **not tested**.

## The three things it should explain
1. **Long swell arrives smaller in the south: yes.** Present physics without `LONG` leaves -0.05 per 3 s [-0.12, 0.00]; with diffraction -0.00 [-0.05, +0.04]. Without diffraction it stays (-0.07).
2. **More size from the north-west: only at Cabanas.** Share at 320 against 290 deg: Cabanas 1.01 (present without `north` 0.77), Zavial 0.78 (0.73). Overall +0.08 per 20 deg [+0.02, +0.15] stays unexplained.
3. **Satellite hints: same beaches, same order, less of it.** Gain per 3 s over the present model with / without `LONG`: Barranco x1.32 / 1.19, Ingrina x1.28 / 1.16, Zavial x1.14 / 1.03; satellite x1.47, x1.47, x1.19.

## Where they differ most, and who is right
- **Mareta, Martinhal, swell of about 13 s:** simulation smaller. Miss 0.37 -> 0.27, closer in 68% of 25 readings. Simulation right.
- **Luz, Porto de Mos, Meia Praia:** simulation too small (seen/said 1.3-1.7). Present model right.
- **Barranco, Ingrina:** simulation 30-50% bigger. Reports lie in between (11 only).
- **Zavial:** both far too small. 2.9 m needs a share of about 0.7; we get 0.28, and no spot along the beach is more than 13% above the mean. Refraction and diffraction can't explain it.

## What it taught
- On the west coast two very different share models differ by 5% from day to day, yet both miss by 24%. The error there is not in the shares.
- About a fifth of the webcam variance is shared by all coasts on the same day: swell input or reader, not beach.
- `LONG` has a physical reason. Keep it.

## Worth testing on the sealed set
Found *after* the verdict: the mean of both sizes at Mareta and Martinhal cuts the webcam miss by 0.038 [0.014, 0.062]. Several combinations were tried, so expect less.

## Files
`transfer_sim.json` (84 KB: shares, easterly sea, direction at the break); `engine_sim_switch.patch` (`SURF_SIM=sagres`; bench identical when off, one self-test fails when on: over 0.4 m per degree); `code/`, `results.txt`, `protocol.md`.

## Sources
[SWAN](https://swanmodel.sourceforge.io) (GPL). EMODnet LiDAR 2011 (DGT, APA, IHPT) and DTM 2024, CC BY 4.0. Sand: contains modified Copernicus Sentinel data 2023-2026. Weather: Open-Meteo, CC BY 4.0. Arrifana: Loureiro 2012a (`research/nearshore.md`). SWAN against sensors at Amoreira, RMSE 0.06-0.13 m: [Capitao & Fortes 2011](https://www.redalyc.org/pdf/3883/388340134003.pdf).
