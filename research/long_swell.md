# Long-period swell in mixed seas

**Verdict: partly adopt.** The swell NOAA separates was already in Météo-France's energy and mean period. What is lost is different: Météo-France exports two swells at most (past days: one), and the rest was dropped. In 16% of stored winter hours that is over 10% of the energy.

## Adopted
1. **Close the budget.** Total minus parts becomes a train; its period follows from energy flux, its direction from the mean direction. Where the second swell is known and large, the median miss is 0.1 s and under 1°.
2. **Peak period = 1.31 x mean for every part** (was 1.1 and 1.15 for two of them).
3. **Period in the score weighted by energy flux.**
4. **Third NOAA swell**, only beyond Météo-France's range.

Error in energy flux against ECMWF, which the engine doesn't use for this: 8.3% to 5.6%; mixed seas 14.7% to 6.7%.

| Size gap / scatter | since 2012 (164) | since Oct 2021 (55) | since Oct 2024 (1) |
|---|---|---|---|
| Before* | .375 / .442 | .334 / .381 | .106 |
| 1 | .366 / .429 | .309 / .333 | .052 |
| 1+2 | .367 / .428 | .312 / .328 | .147 |
| 1+2+3: size same, chosen beach missed | 29% to 25% | 27% to 16% | |

*Other models' data added for 14 Nov 2024; without it .374, .332, .018.

**Within noise:** size error since 2021 -0.017 (90%: -0.054 to +0.017). Predictions now run 7% high there.

## Mixed days (before > after, seen/1.16)
Better 10, worse 11.

- **Beliche:** 17-03-22 2.00>2.14 (1.03); 26-02-23 1.02>1.07 (1.47); 27-02-23 1.52>1.56 (2.24); 17-02-24 1.36>1.69 (1.21)
- **Cordoama:** 07-12-22 .78>1.24 (1.29); 18-12-22 1.02>1.25 (.86); 31-01-23 .41>.79 (1.12); 20-02-23 2.00>2.01 (1.38); 21-02-23 1.33>1.43 (.86); 14-11-24 1.56>1.98 (1.72)
- **Tonel:** 26-01-23 1.23>1.29 (1.47); 05-02-23 .56>1.12 (1.72)
- **Arrifana:** 05-12-22 1.28>1.46 (1.12); 30-04-23 .91>.92 (1.12)
- **Others:** Cabanas 06-11-22 .62>.71 (1.47); Meia Praia 06-12-22 1.10>1.11 (1.03); Mareta 10-12-22 1.10>1.11 (.95); Zavial 17-12-22 1.17>1.31 (1.21); Barranco 29-12-22 .78>.89 (1.12); Castelejo 30-01-23 1.18>1.41 (1.47); Ingrina 13-03-23 .95>1.56 (1.12)

## Dropped
- **NOAA split:** fits the Cádiz buoy's mean period better (miss 1.03 to 0.81 s), but moves faces 1-3 cm on 29 December, and once put easterly sea into a northwest swell (+1.1 m, Zavial). No open record tests it.
- **Root sum of squares of breaker heights:** splitting one sea in two would add 7%. The formula conserves energy flux, which adds up over trains; the engine already did that. Bench worse.
- **Short-sea cut per train:** slightly worse.
- **Groupiness:** long swell gives longer sets, not higher ones relative to Hs. Mixed seas are lower, usually under 6%. Within noise.

## Limits
45 of 46 days with NOAA parts have no open record. The south coast may need recalibrating.

## Sources
[Vandever 2008](https://www.nortekgroup.com/assets/documents/Influence-of-spectral-width-on-wave-height-parameter-estimates-in-coastal-environments.pdf), [SWAN](https://swanmodel.sourceforge.io/online_doc/swantech/node16.html), [set statistics](https://uhslc.soest.hawaii.edu/outreach/vary/why_surf_varies.html), [Open-Meteo](https://open-meteo.com/en/docs/marine-weather-api), Puertos del Estado buoy 2342. Search extract only: [Komar & Gaughan](https://scispace.com/pdf/airy-wave-theory-and-breaker-height-prediction-c8qaq6jva3.pdf), [Longuet-Higgins 1984](https://data-ww3.ifremer.fr/BIB/Longuet-Higgins_PTRSLA1984.pdf).
