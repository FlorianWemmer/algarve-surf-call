# Pre-registration: "shall we go now" (go, wait, plan B for the next 2 h)

Written 29 Dec 2026, before any look of 30 Dec. Rule frozen as in gonow.py (gonow.patch, SURF_GO_NOW=1).
Nothing below may be changed after the first look of 30 Dec; a changed rule starts a new 5-day window.

## Rule (frozen)
- size: face(h) = model(h) * (seen/model(0))^w, w = 0.7 if look age + h <= 1.5 h, 0.25 up to 3 h, else 0
- wind: vector nowcast fc(h) + 0.8 * 0.9^h * (station - fc(0)); station Sagres for Sagres bays and the west
  (Aljezur when available), Praia da Rocha / Portimao for the south bays
- close-outs: p = (closed + 5*said) / (5 + closed + open), only with 5+ clear waves and a look at most 3 h old
- ok(h): SIZE[level](face) >= 0.6, wind_score >= 0.74, p < 1/3. go = ok(0); wait = ok(1) or ok(2); else plan B

## Data to collect, 30 Dec to 3 Jan
- At least 4 beaches a day, 2 looks each 1 to 3 h apart, at least 2 of them bays (Luz, Meia Praia, Rocha, Mareta).
- Each look: live video 4-5 min where there is a stream (waves_seen, waves_closed, waves_open, face by rider as ruler,
  crowd), otherwise 3+ stills over 15 min. Counter does not see the forecast first (close_outs_live.md "How").
- Station wind at look time (sagres_wind.json, IPMA Rocha/Portimao) copied into the sighting note as "station 12 kn E".
- Every "shall we go" of the group: log the verdict of the rule and the morning-call verdict BEFORE paddling out,
  and afterwards the stars and face (or "did not go").

## Test (computed once, on 4 Jan)
Unit: a pair (look at t0, next look at the same beach at t1, 0.75 h < t1-t0 <= 3 h). Truth at t1: ok(0) computed from
the second look's face, live close-out share and the station wind at t1. Compared: the rule from the first look,
against the morning call (model and forecast wind only) for t1. Levels: the four, counted per pair as in looks.py.
95% interval: 1000 resamples of whole beach-days.

## Adopt (all must hold)
1. 20 or more pairs on 4 or more days, 8 or more in bays.
2. Share of wrong ok(t1) calls lower with the rule than with the morning call, interval leaving zero out.
3. In neither beach type (west open, bays) worse by more than 0.05.
4. Wind part alone on the same hours: surface call wrong not higher than the morning call (archive expects 12% to 9%).
5. Close-outs: the shrunk count's log-loss is lower than the forecast's on the bays pairs with 5+ clear waves.
6. Group sessions with stars (if 5 or more): mean stars when the rule said go >= mean stars when it said wait/plan B.

## Partial outcomes, decided now
- 1 fails: no decision, keep collecting; do not look at the difference.
- 2 fails but bays alone pass 2 and 3: adopt the size and close-out parts for bays only; west keeps the morning call.
- 4 passes, others fail: adopt the wind nowcast only (it is already MEASURED on the 2021-2026 archive).
- 3 fails for the west: set w = 0 in the west.

## What the archive says beforehand (for comparison, not for the test)
- wind (MEASURED, final test 2025-07-01 on, 125 days): surface call wrong 0.120 -> 0.088 (vector .8*.9^h),
  diff -0.032 [-0.049, -0.018]; speed .8*.7^h: -0.026 [-0.038, -0.016]. Bays at h=3: -0.005 [-0.017, +0.007].
- size (106 pairs, 20 beach-days, 10 days): bays -0.14 [-0.46, -0.01], west +0.01 [-0.03, +0.03], all -0.03 [-0.11, +0.01].
- close-outs (29 Dec only, 16 pairs): bays 'closing' call wrong 3 of 3 -> 0 of 3 at 1.5-4.5 h; west no gain.

## Corrections made before the first look of 30 Dec (00:30, 30 Dec 2026)
- **Units.** The archive test (`wind.py`) put wind in knots into `model.wind_score`, whose curves are in km/h, for forecast and station alike: consistent, but its "ok" was about 20 km/h onshore instead of the engine's 11. `engine/gonow.py` now takes km/h, the unit of the engine's forecast and of the IPMA stations. The rule itself is unchanged.
- **Baseline.** "The morning call" in points 2 and 4 is the engine's call as published, with its own station correction (`model.local_wind`). The archive numbers above compared with the raw blend; against the engine's correction a skeptic found about 0 (Sagres -0.023 [-0.059, +0.007], bays -0.004). So point 4 is a real test, not a formality.
- **Who computes it:** the main session, which runs the morning check (handed over on the agents' board). Scripts of the archive test: private data repository, `runs/2026-12-29_big_search/wave3/live/`.
