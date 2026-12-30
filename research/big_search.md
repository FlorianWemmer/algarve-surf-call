# The big search for a step in accuracy (night of 29 to 30 December 2026)

Florian's friend said there was something like a 10x improvement hiding in the forecast. Four waves of helpers looked for it: eight angles, then five new data sources, then the group's own data, then wave research. A skeptic attacked every claim with its own code. Rules for every test: fit and test apart by whole weeks, readings from July 2025 on as a final test looked at once, 95% intervals by resampling whole days, number of variants stated.

**Result: no 10x, and nothing that clearly makes the forecast better was found.** What was proven went in (first table). Everything else is listed so nobody spends the time again. Scripts, outputs and the full reports are in the private data repository, `runs/2026-12-29_big_search/`.

## Why there is no 10x in the size
- Against webcams the miss is about 0.30 (log) of real miss plus 0.18 to 0.21 from reading one picture.
- After each beach's level, what is left belongs to that beach on that day. The same beach in nearly the same sea weeks apart still differs by 0.22 to 0.26. No stored input explains it: not the open sea, not the wind, the tide, the sea floor, the sandbars seen from space, the waves of past weeks, or a full wave simulation.
- Ten times as many old readings would give almost nothing: the learning curve is flat from about 230 readings.
- A perfect open sea at the hour of the reading gains -0.001 (-0.009 to +0.008).
- The share of the miss common to the whole coast on one day comes out at 15 to 24% on the webcam archive, not the 44% in `morning_check.md`.
- Only a look on the day reaches the rest, and only for an hour or two: misses at the same beach correlate +0.66 within 1.5 hours and -0.02 beyond.

## Why there is no 10x in the decision
On real webcam days the first pick for advanced was a wasted session (under 3 on the picture) 40% of the time, all levels 37%, more than the "2 in 10" the page says. On 42 to 47% of those days no observed beach was good. Even perfect knowledge of the camera beaches only brings wasted sessions to 24%.

## Changed tonight
| What | Proof | Where |
|---|---|---|
| Several webcam looks at a beach on one day count as one for later days: a third the next day, a sixth later | 533 pairs in the bays, .33 against .5: -0.026 (-0.035 to -0.018) | `carry_over.md`, on |
| Easterly sea on the south coast keeps half of the cut for short periods | 52 webcam readings on easterly days: 41.9 to 35.7 (log x 100), gain 4.2 to 8.4; other days the same | `small_bays.md`, on |
| East to south-east wind Lagos to Portimao up to 25% stronger | stations Rocha and Portimao airfield: 3.15 to 2.55 knots | `wind.md`, on |
| Beach levels without a broken 2013 report day | webcams one week out -0.010 (-0.014 to -0.006); reports do not confirm | `levels.md`, **off**, `SURF_LEVELS=1` |
| Plan B with a check from the sand for each first pick (text only, no score changes) | advanced wasted 0.40 to 0.30 against forecast only; against the morning webcam round -0.045 (-0.13 to +0.03) | `engine/gate.py`, on since 30 Dec (Florian), `SURF_GATE=0` turns it off |

## Tested and not taken
| Idea | Claimed | After the skeptic |
|---|---|---|
| A fresh look moves its beach by 0.5 to 0.75 instead of 1/6 | +5.6 points of typical miss | mostly the same reader twice on 27-29 Dec; chosen one day out it was worse |
| Whole-coast factor counted twice at beaches seen that day | -0.011 | the fix alone -0.002 (-0.005 to +0.002) |
| Honest odds | page says 22% good at scores 3 to 5, 5 to 6% are | raw odds match the webcams in every band; the halving of trust (TRUST .5) makes them worse by 0.016; old reports say the opposite. Only the group's stars can settle it |
| "Days 5 to 7: height within 16 to 21%" | 8 in 10 | fitted on the same days; Nov 2026 holds 6 to 7 in 10. At the beach day 5 to 7 is about as sure as tomorrow (x1.66 against x1.59); wind direction is the weak part |
| A fixed higher bar for going (score 5) | wasted 0.37 to 0.25 | drops about 40% of sessions: the group's choice, not a forecast gain |
| Reading 6 or more webcams every morning | 24% to 13% | 6 selected days; 3 beaches give +1.8 (-1.8 to +5.3) |
| Learned models (trees, Gaussian process, MOS) | -0.011 log | the same as the size model on trial (`sizes.py`) |
| Better mapping from the open sea to each beach, incl. a full simulation | | +0.000 (-0.007 to +0.007) |
| Buoys of the last hours, lagged blends, ranges by model spread | | -0.001, or no change |
| Pick by the score averaged over the size range | steadier picks | not more correct: 0.36 to 0.365 wasted |
| Wave energy of the past 3 to 30 days (beach memory, Wright 1985, Davidson 2013) | | about 0; final test worse |
| Sandbars from Sentinel-2 | | signal gone within a week; below the model's close-out rule |
| Close-out and quality statements from 2,325 texts, reports, films | shape() ranks them 0.81 | the labels helped build shape(); one beach and day once: 0.685, size alone 0.617 |
| Iribarren number at the break (Battjes 1974) | +0.037 nats | stands in for reader and beach; with those about 0 |
| Breaking depth by steepness, closing face x (12/T)^0.3 | +2 AUC points on stills | reports and videos say -0.9 |
| Tide per beach in the size; spring against neap lows | | 12 versions, none; final test worse |
| Directional spread by swell age; dispersion and distance to the storm | | the wrong sign; final test worse |
| Refraction: long period bigger at the points, smaller in the lee | opposite signs | not seen; per-beach slopes worse |
| Storm memory in the close-out limit; reefs and tide; currents at the cape | | about 0 or worse |
| Crowd above the usual number as a sign of good surf | following the crowd | about as bad as a random beach; as a go-check +0.02 without the close-out label, and unsafe |
| Group's stars to tune "advanced" | perfect ranking | circular, 1 of 6 surfed |
| Live video or films as size truth | 0.12 against 0.21 log | one day, one reader |
| Station reading for the next 1 to 3 hours | 12.0% to 8.8% wrong surface calls | against the engine's own station correction about 0 |
| A same-beach look 0 to 3 h before, bays; a live close-out count carried for hours | 33% to 19%; 3 of 3 to 0 of 3 | 6 days, mostly Mareta; 2 truths on one day. Pre-registered for 30 Dec to 3 Jan |

## Worth knowing
- Per beach, the close-out rule ranks webcam close-outs at 0.80 at Arrifana and 0.76 at Amado, but 0.39 at Mareta (worse than chance). Pooled it looks like chance.
- Live readings on 29 December ran far above the same morning's stills at the south beaches (Mareta +0.92 log, Luz +0.41). Part of "the south coast twice as big" that day may be how it was read.
- The Sagres wind vane read 70 to 95 degrees wrong from 20 February to 8 March 2026 (`wind.md`).

## What will help from here
Not a new model but the group's own observations, as `AGENTS.md` already asks: stars and the seen size for every surfed session (not for looks from the shore), whether it closed out, 4 or more webcams every morning, a look at the pick before going, and waves closed and seen on live video. About ten days of these would allow a fair test of the close-out limits and of the plan B with a check.
