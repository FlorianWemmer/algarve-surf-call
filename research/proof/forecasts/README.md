# Forecasts as they were known before the day

So a test can judge the call of the evening before, not the day seen with hindsight. 29 Dec 2026.

## What is here

| File | What | Issued | Valid days |
|---|---|---|---|
| `offshore_lead.json` | offshore waves at two points (Sines coast, Faro coast) as forecast 0, 1, 2, 3, 5 and 7 days ahead; 05-20 UTC | every day, fixed 24 h steps | west point: heights of 4 models 17 Nov 2025 - 30 Nov 2026; Meteo-France direction and swell period at both points Nov 2025 - Mar 2026 and 15 Oct - 30 Nov 2026 |
| `runs.json` | index of the real engine inputs in `data/runs/`, with the time they were pulled | 15 pulls, 28 Dec 19:44 - 29 Dec 19:20 2026 | 26 Dec 2026 - 10 Jan 2027 |
| `beach_sizes.json` | the face per beach that the page published (mean 08-17), per issue | 41 distinct issues, 28-29 Dec 2026 | 28-31 Dec 2026 |
| `load.py` | the loader below, plain Python 3.9 | | |
| `build.py` | rebuilds the three files from `private/raw/weather/open_meteo_history_01.tar.xz` (unpacked) and the repository | | |
| `lead_test.py`, `lead_stats.py` | the webcam test below (stats need numpy) | | |

Lead k in `offshore_lead.json` is the Open-Meteo Previous Runs value "predicted k x 24 h before the valid hour" (CC BY 4.0). An evening call uses the 12 UTC run for 08-17 next day, 20-29 h after the run; lead 1 is 24-35 h, so slightly staler than the real call. Lead 0 is the freshest run, the same model as the stored hindsight days.

Days on file with lead 1 (and 2, 3, 5, 7), by month: Nov 2025 14, then every day Dec 2025 - Nov 2026 (31, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30): 379 days. Not covered: Oct 2025 and 1-27 Dec 2026 (no lead archive), anything before Nov 2025 (Open-Meteo keeps previous runs only since then for these wave models).

## Loader

```python
import sys; sys.path.insert(0, "research/proof/forecasts"); import load
raw = load.as_known("2026-01-15", lead=1)   # engine input for that day as known 24 h ahead, or None
run = model.run(raw)                         # rows as backtest.day() gives them, clock time
load.hindsight(d)                            # the stored day itself (= lead 0)
load.leads(d)                                # leads on file, e.g. [0, 1, 2, 3, 5, 7]
for issued, path in load.real_runs():        # the real pulls: the call exactly as made then
    run = model.run(load.real_run(path))     # times in run["times"]; lead = valid day - issued
load.beach_sizes()                           # {issued: {day: {beach: face}}} as published
load.coverage()                              # {month: {lead: days}}
```

`engine/proof.py` can call `load.as_known(d, 1)` wherever it now calls `backtest.day(d)`.

**How a past lead is built.** The archive has lead forecasts at two points, not at the engine's cells. So the stored hindsight day is changed hour by hour by what the lead forecast got wrong at the nearest point: height x (lead / fresh), swell period x (lead / fresh), directions + (lead - fresh). West cells take Sines; the south cells mix in Faro the further east they lie (S1 3%, S6 44%). Apr-Sep 2026 has heights only. Wind stays as in hindsight. One way of doing it, not tuned on any test data.

## First result: the size known a day ahead is hardly worse

Webcam readings of the set face (`research/cam_archive.json`, confidence above 0, engine beaches), 17 Nov 2025 - 30 Nov 2026: 255 readings, 254 beach-days, 183 days, 50 weeks. Engine size against the reading, log, bias taken out, 95% intervals by resampling weeks:

| Lead | Bias | Scatter | Scatter minus hindsight |
|---|---|---|---|
| hindsight | -0.24 | 0.419 | |
| 1 day (evening before) | -0.23 | 0.419 | +0.000 [-0.004, +0.005] |
| 2 days | -0.22 | 0.419 | +0.000 [-0.005, +0.006] |
| 3 days | -0.21 | 0.420 | +0.001 [-0.006, +0.009] |
| 5 days | -0.19 | 0.423 | +0.004 [-0.007, +0.017] |
| 7 days | -0.18 | 0.436 | +0.017 [-0.012, +0.044] |

- The lead itself adds 0.02 [0, 0.06] in log at 1 day and 0.12 [0, 0.20] at 7 days (square root of the difference of the variances). Offshore height a day ahead differs from the fresh run by 0.053 in log (Sines, 11 UTC), at 3 days 0.089, at 7 days 0.20, and runs lower the further ahead.
- West coast, south coast, winter (with direction and period) and summer (height only) give the same picture.
- The real pulls of 29 Dec 2026 agree (one day, 28 webcam and own readings, no interval): evening before 0.274, morning 0.258, latest 0.259; the evening-before sizes were 5% lower, scatter 0.056 between them.
- So the scatter against webcams (0.42 here, readings of single stills) is the picture and the beach, not the lead. Up to 3 days ahead the call is as good as the inputs will let it be; from day 5 the lead starts to count.

Limits: the lead error comes from points 70-100 km from the cells, so a local miss at the cells is not in it; wind is not at lead; summer has heights only; webcam readings are stills, read low (x0.65-0.73) and scattered.
