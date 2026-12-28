# Red team: is the surf model as good as claimed?

28 Dec 2026. "Miss" is the typical size error of `bench.py`. Brackets: 95% intervals, resampling days (cams: weeks). Log points: 0.01 is about 1%. Simple rules never learned from the month they were judged on. Main tables again: `python3 out/baselines.py` (12 s).

## Verdicts

| Claim | Verdict |
|---|---|
| 23% typical size error | **Falls as a general figure.** True for 44 photos on one website; 33% on cams, 47% on own sightings |
| Sea floor and lost swell, no beach tuning: 31% to 24% | **Mostly stands.** These two alone: 30% to 24%, gain 5.8 points [1.5, 10.6]. The rest came from a bug fix and other changes |
| Same, with beach tuning | **Not proven**: gain 0.9 points [-1.8, 3.6] |
| "Reports nobody tuned on" | **Falls**, with little effect |
| Beats something simple | **Not on reports. Yes on cams** and own sightings (2 days) |
| Top five in half the cases | **True, but five fixed popular beaches do as well** |
| Rating knows the day | **Stands**: a wrong day's rating gets 27-29% |
| Close-out number | **Falls as a probability** |
| Swell ±11% | Not testable here (no buoy series). **Untrue at the beach** |

## 1. The test

- **Leak.** Factors in `spots.json` match a fit on all reports, not on earlier ones (Beliche 1.00: 1.00 against 0.94). Relearned on earlier reports, the miss is 23.3% [18.6, 28.6], not 23.0%.
- **Reused.** `research/lab/judge` scores at least 18 configurations on this set, and three shipped choices match its options. In my resampling the best of 12 size variants looks 2.7 log points better than it is; the best of 19 rating variants, 6.7 points on top five.
- **Not independent.** All 44 sizes were read off one guide's photos. I found no record of whether the reader had seen a forecast. At least 11 of his 172 posts mention one.
- **Easy.** One size for every beach and day misses by 28%. The model misses by 36% on the 165 earlier reports.

## 2. Simple rules

Miss, then points by which the model is better:

| | Reports since Oct 2021 (100) | Cams (145 beach-days) | Own (10) |
|---|---|---|---|
| **Model as shipped** | 26% [22, 31] | 33% [29, 37] | 47% |
| One size everywhere | 27%, +1 [-6, 8] | 64%, +31 [21, 42] | 102% |
| Beach's usual size | 24%, -2 [-8, 4] | 45%, +12 [7, 19] | 87% |
| Offshore x coast constant | 40%, +13 [7, 20] | 45%, +12 [4, 20] | 105% |
| Offshore x beach constant | 29%, +3 [-2, 9] | 42%, +9 [-1, 18] | 71% |
| Beach x height^b x period^c | 21%, -5 [-10, 0] | 35%, +2 [-2, 6] | 76% |
| Yesterday = today | - | 42% (96 pairs), +9 [-1, 18] | 13% against 34% (4 pairs) |

Over all 209 reports the height-period formula wins by 8 points [3, 14], on the west coast by 13 [3, 24].

**Why they disagree:** guides photograph beaches that work, so sizes cluster and a constant looks clever. It fails on days nobody chose. Reports alone can't rank size models.

Model against usual size, log points:

| Reports, swell under 1.5 m | Reports, 2.5 m and up | Cams, 2.8 m and up | Reports Nov-Mar | Reports Apr-Oct |
|---|---|---|---|---|
| -14 [-24, -6] | +2 [-7, 9] | +20 [10, 27] | -4 [-9, 1] | -7 [-17, 4] |

Three flat reports are too few to judge.

## 3. Which beach

| Top five of 26 (chance 19%) | Since Jul 2025 (46) | All (209) |
|---|---|---|
| Rating, as benched | 50% [36, 64] | 48% [41, 54] |
| Five most popular | 50% | 53% |
| West below 1.8 m, else south | 53% | 53% |
| His habits in similar weather | 46% | 60% |
| **Rating, "advanced" only** | 59% | **60%**, +12 [6, 19] |

The rating adds information to popularity (log-likelihood per session +0.28 [0.14, 0.41]) and to his habits (+0.19 [0.09, 0.29]). Its scale is off: his five-star sessions average 3.4, and 42% fall below our threshold of 3.

## 4. Parts

| Part | Removing it costs | Verdict |
|---|---|---|
| Wind score | 15 points of top five [9, 21] | Keep |
| Wind table per beach | 3 [0, 7] | Unproven |
| Sea floor | 3.8 log points [2.1, 5.5]; with factors 0.9 [-0.1, 1.9] | Keep |
| Lost swell | 1.2 [0.1, 2.4]; with factors 0.9 [-0.2, 2.2] | Keep |
| Size growing slower than swell | 3.1 [1.2, 5.2] | Keep |
| Beach factors | -1.0 [-4.0, 2.2] since Oct 2021 | Unproven |
| `tide_size` | 0.9 [0.4, 1.2] on cams | Keep |
| Tide weights | 5.5 points of top five [0, 11], likelihood unchanged | Weak |
| Close-outs in the score | likelihood 0.05 [0.02, 0.08] | Keep |
| Hollow, current | choice improves without | Taste, not skill |
| `SHORT`, `WRAP_PERIOD`, share by period, `EASTERLY`, `PERIOD` | under 1 point or negative | **No proof** |

**Close-outs, 153 cam pictures:** squared error 0.33 against 0.23 for each beach's average, worse by 0.10 [0.02, 0.21], though two limits were tuned on these pictures. "Closing out" was right in 49%.

## 5. Learning

| Test | Miss without > with |
|---|---|
| Own, leave one out (10; flat counts as 0.1 m here, 0.25 above) | 54% > 40% |
| Own, neighbours only (10) | 54% > 62% |
| Reports as diary (184) | 32% > 32% |
| Cams (143) | 33% > 31%, +1.2 [-1.0, 3.2] |
| Cams, beach level already right | 29% > 31%, -2.0 [-3.7, -0.3] |

- **Simulated** with its own assumptions: 32% to 18% within two days, 14% by day 14. Where beaches are already right, the first week gets slightly worse.
- **One sighting twice too big:** Zavial x1.78 that day, x1.52 two weeks later, same coast x1.09.

## 6. Ranges

80% of seen/said lies in x0.63-1.44 on cams, x0.77-1.41 on recent reports. Within 11%: 23% and 32%.

## Change, in this order

1. Show a beach range of about -35% to +45%. Quote 33%, not 23%.
2. Judge size on cams and own sightings first; log bad beaches too. Run `baselines.py` with every change.
3. Bench "advanced" alone, beside the popular five. Rescale the rating.
4. Don't show close-outs as a likelihood.
5. Remove unproven constants one at a time, checking cams.
6. Learning: noise 0.20 to 0.30, `SWELL` 0.12 to 0.20. Gains under 1 point.
7. Sealed set only: damped sizes, 1.4 x (face/1.4)^0.8, gain 3.4 log points [2.0, 5.1] on cams but worsen own sightings (47% to 53%).
