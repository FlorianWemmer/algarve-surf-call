# Beach levels: a broken report day held Amado too high (29 December 2026)

`engine/tune.py` sets each webcam beach's level from old reports and webcam readings. A report day almost twice off (more than 0.6 in log) was clipped to 0.6 and still counted: "a day that far off tells about its weather data, not about the beach", as the comment says. At Amado one such day, 7 July 2013 (seen x8.7 of the model, its weather nearly flat), held the level at 0.93; the webcams (86 days) say about 0.75, the live readings with a rider as ruler on 29 December about 0.83.

**Change, on trial and off by default:** such report days are left out, not clipped. `python3 engine/tune.py candidate` writes the levels to `engine/levels_candidate.json`; `SURF_LEVELS=1` uses them. The close-out limits are not touched.

| Beach | Now | Candidate |
|---|---|---|
| Amado | 0.93 | 0.86 |
| Meia Praia | 0.96 | 0.87 |
| Praia da Rocha | 0.89 | 0.96 |
| Mareta | 1.09 | 1.05 |
| Arrifana | 0.98 | 1.01 |
| Luz | 1.03 | 1.01 |
| Martinhal | 0.86 | 0.85 |

Part of each move is only tonight's other changes (easterly sea, carry-over), which the shipped levels never saw.

**Tests** (mean absolute log miss, one week left out each time, intervals by day; `python3 research/lab/judge/levels.py . <cache folder>`):

| | n | Now | Leaving out report days against clipping |
|---|---|---|---|
| Webcams, all | 485 | 0.298 | -0.010 (-0.014 to -0.006) |
| Webcams since July 2025 | 436 | 0.297 | -0.012 (-0.015 to -0.007) |
| Amado webcams | 95 | 0.293 | -0.031 (-0.038 to -0.022) |
| Reports, all | 54 | 0.304 | +0.002 (-0.015 to +0.016) |

Leaving out webcam days that far off as well was worse at Martinhal (+0.022) and is not used.
`engine/baselines.py` with `SURF_LEVELS=1`: webcams 35 to 34%, own sightings of this trip 36 to 34%, reports 24% both, beach chosen in the top five 49 to 48% (within noise). `engine/backtest.py`: top five 49 to 48%, top half 85 to 83%.
**Not proven for the choice of beach.** It waits for the fixed test (`engine/proof.py`) before it is switched on.

## A skeptic's check (29 December, 23:55)
Refitted on training weeks only, against the shipped levels: Amado -0.045 (-0.055 to -0.035) on webcams. Two thirds of that needs no code change: rerunning `tune.py` with this morning's corrected camera scale already gives Amado 0.90. Dropping the broken report day adds -0.018 (-0.026 to -0.010) at Amado. The webcam test is partly circular: target and fit come from the same camera, and its scale rests on 5 to 6 frames per reader. Guide reports at Amado do not confirm it (median miss 0.122 to 0.173, 9 days), Arrifana's get worse (0.231 to 0.262). No sighting by the group's own eyes at Amado yet. Dropping low webcam days too was worse at Martinhal (+0.021): the candidate keeps clipping webcam days, as recommended. **Not switched on before the fixed test, and Amado not below 0.85 before four sessions by the group's own eyes.** Scripts: `/private/tmp/claude-501/s/386354979280/scratchpad/hunt/attack1/` (refit.py, heldout.py).
