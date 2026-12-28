# Where the surf model is wrong, from old reports

164 sized reports (55 Météo-France, 109 ERA5), 156 good sessions. Gains in log error (0.01 is about 1%), cross-validated by date, 10 folds, 20 repeats; level, photo and era offsets refitted per fold. Intervals are 90%, resampling dates. Present spot factors were probably tuned on these reports, flattering every baseline.

## Real errors

1. **Missing swell in the replay.** All Météo-France days used (2021-24) lack the second swell. On about half, the listed waves fall over 10% short of the model's own total energy. Live data lists it, so it's mostly a test fault: live faces change by over 10% in 3.6% of Sagres and south-coast daylight spot-hours.
2. **North swell bug.** Swell from 0-20° got the south-west share on the south coast (Zavial, 12 s: 1.00 instead of 0.19).
3. **Compression, mostly not model error.** Small predictions read high, big ones low.

## Changes tested

| Change | Parameters | CV gain | Interval | Verdict |
|---|---|---|---|---|
| Both fixes, Météo-France days | 0 | +0.016 | -0.018, +0.052 | **Shipped**; shuffle p = 0.006 |
| Same, squared error | 0 | +0.035 | -0.004, +0.084 | Same |
| Height exponent 0.8 to 0.42 | 1 | +0.028 | +0.009, +0.048 | No: selection |
| 30% spot's usual size | 1 | +0.043 | +0.026, +0.060 | No: selection |
| More NW swell, south | 1 | +0.013 | +0.001, +0.026 | No: -0.007 since 2021 |
| Photo-only sizes run high | 1 | +0.014 | +0.003, +0.026 | Real (p = 0.002), but it's the ruler |
| WRAP_PERIOD, spread | 1-2 each | +0.003 | -0.004, +0.010 | Noise |
| SHORT, cosine, region, tide, season | 1-3 each | -0.001 to +0.001 | none clearly above 0 | Noise |
| Spot factors re-estimated from 1 | 21 | -0.014 | -0.024, -0.004 | Keep present ones |
| ERA5 period x1.17, not 1.31 | 0 | -0.003 | -0.009, +0.004 | No gain |

## Why compression stays

- Simulated with a correct model and a choosy guide, the 30% blend *seems* to gain 0.057 on his reports but loses 0.054 over all beaches.
- Separate test, his choices: an exponent of 0.5 moves his beach from 21.6% to 25.3% from the top; blending never helps.
- A fitted exponent lifts the three flat reports from 0.55 / 0.31 / 0.46 m to 0.94 / 0.66 / 0.71 m.
- A published SWAN run supports 0.8: from 1.7 to 4.7 m swell its breakers grow x2.59, ours x2.64.
- Not settled: matched simulations allow 0.34 to 0.82, leaning towards 0.55.

## Score

No weight or curve reliably improved the ranking. Weaker wind, tide or size weights fit the choices slightly better, about what luck gives the best of 15 tries. The bench ranks by the higher of "advanced" and "expert"; the guide behaves like "advanced" (21.6% against 26.8%).

## Bench, before / after

| | All | Since Oct 2021 |
|---|---|---|
| Typical gap | 0.374 / 0.368 | 0.332 / 0.315 |
| Within 30% | 0.610 / 0.591 | 0.600 / 0.545 |
| Bias | 1.00 / 0.97 | 1.02 / 0.92 |
| Scatter | 0.442 / 0.429 | 0.381 / 0.329 |
| Rank | 0.273 / 0.268 | 0.255 / 0.240 |
| Missed | 0.288 / 0.263 | 0.273 / 0.200 |

"Within 30%" falls as bias moves to 0.92: PHOTO = 1.16 now looks too high. With 1.2 for photo-only sizes and 1.0 otherwise it is 0.65 / 0.62 since 2021.
