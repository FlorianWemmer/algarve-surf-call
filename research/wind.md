# Wind: forecast against stations, and shelter by terrain

Oct-Apr, 07-18 h, knots, before / after. Errors are root mean square, ranges 90% (days resampled).

## Data

- **NOAA GHCN-hourly** (CC0): Sagres 2021 to May 2022 and Nov-Dec 2026, Sines, Faro.
- **IPMA** (free, non-commercial, name the source; they ask API users to email webmaster@ipma.pt): Aljezur, Praia da Rocha, Portimão airfield, 2,600 hours each since 2020, from 132 Internet Archive copies of the 24-hour file.
- **Open-Meteo** (CC BY 4.0): five models, up to 5 days ahead; 7 calls, no 429.
- **Copernicus GLO-30** terrain (free, © DLR, Airbus; EU/ESA).

Skipped, robots barred: Ogimet, Meteomanz, NCEI `/data`. No finer model covers the Algarve.
**Trap:** Sagres and Sines bulletins of 00, 06, 12, 18 h in 2021-22 are often converted from knots twice (x0.51). Repaired here.

## 1. Error by days ahead

| | 0 | 1 | 2 | 3 | 5 |
|---|---|---|---|---|---|
| Sagres | 2.8 / 2.4 | 2.8 / 2.4 | 2.8 / 2.7 | 2.6 / 2.7 | 3.7 / 3.7 |
| Sagres, degrees | 16 / 11 | 30 / 26 | 31 / 28 | 34 / 32 | 39 / 35 |
| Rocha | 3.5 / 3.3 | 3.6 / 3.4 | 3.6 / 3.4 | 3.6 / 3.5 | 4.3 / 4.1 |
| Portimão airfield | 2.6 / 2.6 | 2.9 / 2.8 | 2.8 / 2.7 | 3.0 / 3.0 | 3.5 / 3.4 |
| Faro | 2.6 / 2.5 | 2.8 / 2.7 | 2.9 / 2.8 | 3.1 / 3.0 | 3.7 / 3.6 |

Sagres has 329 days for day 0, only 52 for the rest. Fitted before 2023 and tested since, day 0 gains 7 to 26%, day 1 -1 to 20%; from day 2 nothing is proven.

**Direction matters more than the choice of model.** Measured / forecast:

| | N | NE | E | SE | S | SW | W | NW |
|---|---|---|---|---|---|---|---|---|
| Sagres | 1.00 | 1.00 | .89 | .88 | .75 | .82 | .84 | .98 |
| Rocha | 1.17 | 1.27 | 1.35 | 1.32 | 1.17 | .87 | .71 | .65 |
| Faro | 1.12 | 1.10 | 1.16 | 1.18 | 1.12 | 1.09 | 1.16 | 1.13 |

## 2. When the wind picks up

Mornings under 7.5 kn, then 9 kn or more. It came on about 60%, typically at 11-12 h.

| | Mornings | Foreseen | False alarm | Within 1 h |
|---|---|---|---|---|
| Sagres, day 0 | 133 | 78 / 65% | 29 / 14% | 66 / 72% |
| Faro, day 0 | 495 | 60 / 71% | 2 / 7% | 64 / 63% |
| Faro, day 1 | 117 | 36 / 55% | 2 / 8% | 72 / 68% |

- Typical miss 1.3 h. Sagres trades misses for false alarms: days called right 75 / 73%.
- Rocha has 15 such mornings: too few.
- Cape mornings are calmer than forecast: 7.2 against 8.9 kn at 06-08 h.

## 3. West, cape, south

- Sagres minus Rocha: measured +2.3 kn, forecast +2.6; hourly correlation 0.50 / 0.67.
- Carrapateira to Zavial share one ECMWF cell.
- Aljezur reads half the forecast, but lies in a valley inland. **The west coast is uncorrected and unverified**, and so are Zavial to Luz.

## 4. Shelter

Horizon angle upwind of the surf, checked against 181 sessions and 177 webcam readings.

- **Arrifana, N to SE:** 8-15 degrees, Beliche 7-9. Clean on 3 of 3 pictures in 11-15 kn north. Now halved like Beliche.
- **Tonel, N:** 3 degrees; four sessions at 9-19 kn called light or soft. 0.6 to 0.8.
- **Barranco, W:** 10 degrees, one session. 0.6 to 0.85.
- Unchecked candidates: Arrifana point NW, Barranco SW, Burgau W.

## 5. Gusts

No better than mean wind at telling bumpy from clean: 0.82 each, difference -0.002 (-0.018 to 0.017).

## Bench

Rank 0.253 / 0.253, top five 0.472 / 0.497, missed 0.313 / 0.288: four sessions each, no proof. Webcam ranking 0.901 / 0.894, slightly worse (-0.018 to -0.001): easterlies of 9-14 kn at Rocha and Luz looked clean, so `wind_score` is probably too harsh there.

## Didn't help

One shelter rule for all beaches; sea grid cells (1-4 kn too strong); the 07 h station reading (useless after 3 h). Weaker W-NW wind at Rocha isn't applied: buildings probably shelter the station.

# Added on 29 December 2026

## East wind from Lagos to Portimao: corrected
Praia da Rocha and Portimao airfield, October to April, about 70 days each; error in knots, tested on weeks left out, intervals by day.

| | All directions | East to south-east |
|---|---|---|
| Rocha | 3.53 to 3.31, gain .22 (.10 to .37) | 3.49 to 2.73, gain .76 (.32 to 1.14) |
| Airfield | 2.72 to 2.69, gain .03 (-.07 to .12) | 2.73 to 2.33, gain .40 (.13 to .63) |

`local_wind()`: speed x (1 + .25 x cos(direction - 110)), never below 1. Fitted early and tested late it gains .56 (.28 to .82), the other way round .74 (-.03 to 1.21); one and two days ahead the same, from three days on not proven. Not west of Lagos: Burgau lies half way to Sagres, which shows no such excess. Albufeira shows none either. Mornings before 10 h may be corrected too much. Eight shapes tried, a full curve gains only at Rocha, where buildings shelter the station from the west.
**It makes the wind truer, not the choice of beach:** on 84 pictures clean and bumpy are told apart as before (0.836).

## A reading from the same morning: not used
It helps for two to three hours (Sagres 2.40 to 1.95 knots after one hour, 2.20 after two), but readings appear up to 1.6 hours late: .1 to .2 knots are left. For "shall we go now" at the cape: forecast + .8 x .7^hours x (measured - forecast).

## Usual miss
Means over three hours: Sagres 3.7 km/h, airfield 4.1, Rocha 5.5. `MISS_WIND` = 5 is right in the south, a little wide at the cape. Not changed.

## Trap: the Sagres vane
From 20 February to 8 March 2026 it read 70 to 95 degrees wrong. Leave those directions out of every fit. The errors in degrees for Sagres one to five days ahead in section 1 are too large because of it.

## Surface
See `carry_over.md`, section 3.
