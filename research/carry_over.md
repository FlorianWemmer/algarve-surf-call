# How long is a surprise on the webcam worth something? (29 December 2026)

**Why:** Florian asked why intermediates were sent to Meia Praia on 30 December: 0.7 m in a small north-west swell. 0.35 m came from the swell, 0.15 m from a west swell only one wave model shows, and 0.2 m from that day's webcam looks, in an easterly that was over by then.

## 1. The carried-over correction: changed
Pairs of webcam readings of one beach, some days apart. The surprise of the first day times a share is the forecast for the later one; typical error (log). `python3 research/lab/judge/carry_over.py`

| | Share 0 | 0.17 | 0.33 | 0.5 | 0.33 against 0.5 |
|---|---|---|---|---|---|
| Bays, next day (71 pairs) | .374 | .360 | **.357** | .367 | -.009 (-.022 to +.003) |
| Bays, 2 to 10 days (533) | **.388** | .397 | .414 | .440 | -.026 (-.035 to -.018) |
| West, next day (60) | .272 | .258 | **.251** | .253 | -.002 (-.012 to +.011) |
| West, 2 to 10 days (591) | **.291** | .299 | .315 | .339 | -.024 (-.033 to -.016) |

With the level of the beach left in, 0.17 is best or level from the second day on; same signs.

**The fault:** three live looks at one beach on one day counted as three proofs. Together they moved the beach by 0.5 for more than a week. **Now** (`carried()` in `engine/learn.py`): on the day itself as before; for other days all webcam looks of a beach on one day count as one, a third for the next day, a sixth from the second day on. What people report stays as it was: no data against it.

## 2. A second swell from the west that NOAA does not show: not changed
23 readings on 19 days: leaving it out -.053 (-.144 to +.036). It may be chance. Where NOAA agrees (22 readings) leaving it out gains nothing.

## 3. Also tried, not changed
- A larger share of the miss that belongs to the day, for all or for the bays: within +-.001 on 414 replayed readings, west slightly worse.
- The whole-coast factor: 0.4 of it for the next day is still the best value, but +.004 (-.006 to +.013) is no proof. Working it out against that day's estimate instead of the lasting one: no difference.
- **North-west against easterly:** with the readers on the measured scale, the bays come x0.87 (.82 to .93, 163 readings) of what we say in a north-west swell and x1.21 (1.11 to 1.33, 52 readings) in an easterly. That contrast is the bigger fault; tested apart.
- **Wind and surface** (485 webcam readings): the wind score tells rough from clean with 0.85 (0.78 to 0.92) on readings since July 2025. Eleven variants, none worth changing. Easterlies of 9 to 14 knots at Rocha and Luz are not scored too harshly: 6 of 10 were rough.
