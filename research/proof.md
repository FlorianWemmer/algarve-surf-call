# The one test: `engine/proof.py`

Built 29 Dec 2026 because six tests overlapped (bench, baselines, backtest, two_sizes, golden, lab/judge) and most beach-days carry one noisy reading, so nobody could tell a 5-point gain from luck. `golden.py` stays: it guards against accidental change. Everything that asks "is the forecast better?" goes through `proof.py`.

```
python3 engine/proof.py                            the engine as it is (about 30 s with 2 processes, faster when cached)
SURF_SIZE=new python3 engine/proof.py --against main   a candidate against the shared main, paired
python3 engine/proof.py --final                    opens the final period; every run is a line in research/proof/log.csv
python3 engine/proof.py --self-check               shuffled dates and planted gains
```

## What it measures

- **Every ruler in one table**: webcam stills of the archive (readers A, B, C), stills logged on the trip, live video (blind or not), own eye, own video, measured films (west and south), guides' reports (chosen good days), and any `research/proof/rulers/*.json` that other helpers add (satellite, new webcam readings).
- **Scale** of each ruler, not taken from the forecast: webcam readings x `engine/cam_scale.json` (horizon geometry) x 1.15 (sets a still misses); guides / 1.16 (photos favour good waves); everybody else is read as set face.
- **Noise** of one reading, measured each run and written to `research/proof/rulers.json` with the method.
- **The forecast** for every reading: hindsight (weather as it came, `backtest.stored()`, the engine in its own process, any `SURF_*` switch), and, for the trip days, real forecasts made before the reading (`data/runs` run through today's engine, and `shared/forecasts` as the page showed them).
- **Primary number, fixed before any candidate was run**: true size error = sqrt(mean over beach-days of e^2 minus the noise variance of that day's readings), e = log(reading / scale) - log(forecast), on webcam and own days. Lower is better. 95% intervals by resampling whole weeks.
- Also: bias per coast, how often the 80% range holds the readings (against what a calibrated range would hold given the noise), order of beaches on the same day, and the decision per level (called good, good at the size seen, wasted).
- **Rule** (top of the file): better = the paired interval of the gain is above zero and no level loses more than 2 points of good sessions. Judged on the development weeks; the final period is opened with `--final` and every opening is counted.

## Splits (by date, in the file)

tune before 2025-10-01 | dev 2025-10-01 to 2026-10-31, cross-validation fold = ISO week mod 5 | final from 2026-11-01 and every live day.

## Noise of each ruler (one reading, log units)

| ruler | readings | noise | measured how |
|---|---|---|---|
| webcam still (archive) | 490 | 0.19 [0.11, 0.20] | 32 pairs of pictures of one beach at most 60 min apart |
| still logged on the trip | 7 | as above | same |
| live video | 20 | 0.09 | 8 pairs, one day only: weak |
| own eye | 10 | 0.33 | 5 pairs against a webcam within 2 h: an upper bound |
| film | 62 | 0.14 [0.06, 0.21] | 7 films measured twice |
| guide | 221 | not measurable | no report read twice; nothing removed, chosen days |

Triple collocation (forecast, ruler A, ruler B on the same beach-days) runs by itself once a third ruler has 10 shared beach-days with webcams, e.g. satellite foam widths.

## The floor

A perfect forecast would still show about 0.185 against webcam and own readings (the noise floor): that is what "as read" can never get below. The true error removes it.

## Present numbers (29 Dec 2026, main ed774f8, hindsight)

| | beach-days | weeks | as read | true error [95%] |
|---|---|---|---|---|
| tune, webcam and own | 57 | 33 | 0.34 | 0.29 [0.20, 0.35] |
| **dev, webcam and own (PRIMARY)** | 224 | 46 | 0.41 | **0.36 [0.31, 0.41]** |
| final, webcam and own (opened once, by the builder) | 183 | 10 | 0.36 | 0.31 [0.26, 0.34] |
| dev, guides (chosen days) | 44 | 17 | 0.22 | 0.22 (no noise removed) |

0.36 log means the set size is typically about 43% off before any sighting is learned. Dev bias: west -0.09 [-0.17, -0.03], Sagres -0.15 [-0.24, -0.04], south 0.00 (readings smaller than said). The 80% range holds 67% of the readings where a calibrated one would hold 73%. Beaches that clearly differ on one day are put in the right order 92% of the time (53 pairs). Real lead time exists for 28 readings on 29 Dec only (lead 0 to 7 h): 0.30 against 0.29 in hindsight; as the page showed it 0.34, mean +0.16 (it said too much).

First candidate: `SURF_SIZE=new` against main: 0.342 against 0.360, gain +0.018 [-0.013, +0.055], good sessions -1.3 to 0 points: **no proven difference**.

## What it can see (self-check)

- A correction taken from shuffled dates (30% of another day's error): gain -0.016 [-0.036, +0.004], no gain found, as it should.
- Simulated truth on the same 224 beach-days with the measured noise: a planted gain is found in 4 runs of 5 from **3%** of the true error when the candidate only moves towards the truth, and from **10%** (0.036 log) when it also moves the forecast at random by 0.1 log, as real rewrites do. With no gain planted it claims one in 0 and 1 run of 30.
- So a change of under about 10% of the error is invisible unless it changes very little else. Many more webcam readings on dev days (several per beach-day) lower that.

## Limits

The cam scale comes from horizon geometry with 1 to 9 frames per camera; if it is off, all biases move together (the paired comparison is not affected unless a candidate changes the overall level). Eye and live noise rest on 5 and 8 pairs. Guides' days are chosen good days: last, never alone. The cache (`data/proof_cache/`) is keyed by the engine files, `proof.py` and the `SURF_*` switches.
