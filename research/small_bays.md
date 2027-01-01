# Zavial, Cabanas Velhas, Beliche: why 28 December was bigger than we said

**Verdict: no rule found that would have been right on other days, so no patch.** Direction, spread and a hidden second swell are ruled out as the main cause. Most likely it was a one-day miss shared by the bays, plus a reading that runs about 10% high and picks the biggest sets. That mix is my judgement, not measured. A lasting "x1.35 or more" at these beaches is unlikely, but not excluded at Beliche.

Gaps are in points (about %). Brackets: 95%, whole weeks (pictures: days) resampled.

## The seven ideas

| Idea | Result |
|---|---|
| 1. Direction or spread | **No.** Turned 20 deg to the west, Zavial goes from 1.9 to 2.2 m (seen 2.9), but Mareta from 0.7 to 1.2 (seen 0.55). Spread 25 deg wider: Zavial unchanged, Mareta 1.0. The swells of GFS and DWD give Zavial 1.8 and 1.9 |
| 2. Hidden second swell | **No.** Zavial needs at least 2 m more from 240 deg. Mareta would then be 2.1 m |
| 3. Meteo-France's own cells | **No.** Closer at Zavial that day (2.5 m), but Mareta's cell gives 3.1 m. On 57 other sightings 32 points worse [20, 43]. Webcams: the cell adds nothing (-0.01 [-0.18, 0.20]) |
| 4. Measuring | **A part.** The camera stood about 5 m (Zavial) and 7 m (Cabanas) above the water; that reads some 7 to 13% high. Zoom unknown, so an estimate |
| 5. Period | **No.** Fits 28 Dec, but makes other days 17 points worse [7, 27] |
| 6. Bigger sets in the bays | **No.** Waves in between are 0.73 of the main sets on films there, 0.75 at Tonel. But the biggest wave of an hour is x1.22 our set size, and the clips show sets |
| 7. Tide | **No.** Beliche was 24 to 30 points above us at low and at high tide |

## Judged on days they were not made from
57 reports and films at the three beaches since October 2021, 39 weeks. Plus = better than now.

| Rule | Films (7) | All (57) |
|---|---|---|
| Three beaches x1.35 (fits 27-28 Dec) | +6.5 [-13, 24] | **-8.2 [-16, -0.7]** |
| One constant, learned from other weeks | +1.9 [-1.8, 5.4] | -1.2 [-2.8, 0.4] |
| Swell turned 20 deg west | +10 [3, 17] | -2.2 [-6.6, 2.4] |
| More from the north-west | -2.7 [-12, 4.7] | -6.1 [-12, -0.9] |
| `SURF_SIZE=new` (has seen these reports; no better on 27-28 Dec either) | +4.8 [-5.6, 15] | -0.7 [-3.2, 2.2] |

- I also let 14 ideas learn their number from the other weeks (73 sightings, seven bays). Best: "less growth with offshore height", +3.2 [0.0, 6.4]. Satellite pictures don't confirm it (-0.08 [-0.24, 0.09] against -0.44), so it probably comes from people going when it is good. About 45 looks in all, many overlapping: a lucky hit or two was to be expected.

## Two rulers disagree about the usual level
- **Films say too small:** at the seven bays without a webcam they read x1.45 [1.2, 1.7] higher against our size than elsewhere (9 films against 29). I chose that grouping after seeing the data. Films pick peak and day: at Beliche on 17 Feb 2024 a film of the wedge gives 2.6 m, the surf school in the same bay 1.2 m.
- **Satellites say about right:** pictures nobody chose, up to 81 per bay. Depth at the outermost foam divided by our size, against the open coast: Beliche 0.88, Zavial 0.86, Cabanas 0.86; six bays 0.91 to 1.01 in eight variants. Sand has moved since the 2011 survey and beaches differ by 10 to 25%, so good to about a quarter for the three.
- **Same weather, other days** (NW 311-331 deg, 12-15.5 s, 2.2-3.6 m, 10 or 11 pictures each): foam against each beach's usual, Zavial +4 +-11, Beliche -2 +-7, Cabanas +12 +-14 points. Nothing special about this kind of swell.
- **How odd was 28 Dec?** Bays that far ahead of the open beaches: 3 of 91 picture days. Rare, not impossible, and we looked because it was odd.

## What this means now
- The diary carries 28 Dec forward: Zavial x1.37, Cabanas x1.39, Beliche x1.23 on 30 Dec, still x1.33, x1.34 and x1.20 on 3 Jan. In satellite pictures and southern webcams a surprise is gone after about 3 days (4 to 8 days later: -0.13 [-0.40, 0.16] in the bays). The surf school's own reports say otherwise (+0.77, 14 pairs).
- I tested halving that memory. As it would run in the app: +0.3 [-0.1, 0.8]; after people or films +1.2 [-0.6, 3.1]. **Not proven, so not delivered** (`work/not_proven_surprise.patch`).
- Keep the north-west extra of 28 Dec: without it reports get 1.4 points worse [0.1, 2.8].
- 2.9 m and 1.5 m lie just outside our 8-in-10 range (up to 2.8 and 1.4 m). Say "can be half as big again" at these beaches until this is settled.

## What to watch
Divide what you measure by the **bare** model, without the diary's correction.

| When | Where | What it decides |
|---|---|---|
| **3 Jan, about 14:30**, mid tide: 2.7 m, 12 s, 321 deg, nearly a twin of 28 Dec | Zavial and Cabanas (bare 1.9 and 0.9 m), Tonel the same afternoon (2.7) | Under x1.18: one-day miss. Over: lasting |
| 1 Jan: 3.6 m, 15 s, 328 deg | same | Lasting and long-swell ideas both say clearly bigger |
| First swell from 300 deg or less (none before 6 Jan) | Zavial, Beliche | Gap only on NW days: direction after all |
| Any day | Beliche: middle and wedge separately, low and high tide | Which peak the films show |
| 29 and 31 Dec, 3 Jan, about 11:30 UTC (from the usual rhythm) | next satellite pictures | Foam wider than usual: banks have changed |

- One day proves little (usual miss about 25%). Three separate days with two bays each tell x1.0 from x1.4 at almost 3 sigma, if our error estimates hold.
- Film ten minutes without stopping, horizon in view, no zoom. Note the guess by eye first: at Cabanas the eye said 0.55 m, the video 1.5.
- Tonel by the same ruler is the control. If Tonel also reads x1.3, it is the ruler or the day, not the bays.

## Limits
Own days: three beaches, two days. I checked the frames of both videos (Zavial 2.8, Cabanas 1.4 to 1.7 before the camera height), knowing the first values. Reports after July 2025 and the open half were used, so they are no longer a clean final test. Sealed file not opened, no Open-Meteo calls, nothing changed in the project. Scripts: `smallbays/work/`.

## Mareta and the easterly, 29 December 2026
**Seen:** sets of 1.0 m at 16:40 and again at 16:49 to 16:55, two readers who knew neither our number (0.42 m) nor each other's. All south beaches came out bigger than the bare model that day, x1.2 to x2.1 at Luz, Meia Praia, Praia da Rocha and Mareta; Amado x0.7 to x1.0. East wind of 9 to 15 km/h all day, crests at Mareta only 6 to 8 s apart.

**On 255 older webcam readings (156 days, five south beaches)** the model is x1.31 too small after hours of easterly over 10 km/h (27 readings, 16 days), and x1.29 with periods under 8 s, x0.90 over 12 s. With whole days left out (typical error, log):

| Added | Error | Against as it is |
|---|---|---|
| nothing | 0.431 | |
| period | 0.414 | -1.7 points (-3.2 to -0.1) |
| east wind | 0.425 | -0.6 (-1.5 to +0.2) |
| both | 0.414 | -1.6 (-3.0 to -0.3) |

**Not changed.** Six variants were tried and the best one only just clears zero. The size model on trial already has a term for period and one for the easterly share, so `engine/two_sizes.py` decides this.
**Careful with the camera at Mareta:** on 27 and 28 December our webcam readers read 0.7 m and 0.6 to 1.0 m where Florian, on the beach, called 0.5 and 0.55 m. 1.0 m on the camera may be 0.7 to 0.8 m in Florian's words. Best check: Florian names the size at Mareta while a reader looks.
`python3 research/lab/smallbays/easterly.py`

**The whole day, against the forecast of the evening before (28 December, 21:42):** seen / said, average of all readings per beach: Luz x1.4, Meia Praia x1.8, Mareta x2.5, Praia da Rocha x2.6, together x2.0. West coast: Arrifana x1.2, Amado x0.8.

**Written down before 30 December, as a check of the cause:** the wind turns to west and north-west and the easterly is gone. If the easterly made the south coast bigger, the same four beaches come within x0.75 to x1.35 of what the evening before says (average of the readings per beach, then of the beaches). If they are x1.6 or more again, it is not the easterly: then either the model is too small on the south coast in a north-westerly swell of 13 s, or the camera readers read small waves too big. In between: open.

**Result, 30 December** (evening forecast of 29 Dec, 22:38; one to two blind camera readings per beach): Luz x0.47, Meia Praia x0.82, Mareta x2.08, Praia da Rocha x0.56, together **x0.98**, inside x0.75 to x1.35: it fits the easterly as the cause of 29 December. One day only, and the beaches scatter both ways around the mean. Mareta is the odd one: x2.5 and x2.1 on the cameras on 29 and 30 Dec, while Florian by eye on 27 and 28 Dec called it about half the model. Two rulers disagree there; nothing changed until Florian names the size at Mareta while a reader looks.

**Written down on 31 December at 14:00, before any look at 1 January.** On 30 and 31 December, both a north-westerly swell without easterly, Luz and Praia da Rocha came in at about x0.5 to x0.7 of what we said (blind readers, sizes by people at the waterline). 1 January has a north-westerly swell again and no easterly (wind under 10 km/h, north-west in the afternoon). Judged against the last forecast saved before midnight (`shared/forecasts`), average of the readings per beach, then of the two beaches, readings within an hour of high tide counted apart:
- x0.75 or less: the third day of the same miss. Look for the cause, in this order: how small the shore break stands at high tide on a steep beach, the share of long-period swell east of Lagos, the camera ruler. Test a fix on days left out before it goes in.
- x0.75 to x1.33: no change.
- above x1.33: the two days were the ruler or the tide, not the model.

**Result, 1 January** (last forecast before midnight: `2026-12-31T2349_forecast.json`; blind camera readings by people):

| Reading | Beach | From high tide | Seen | Said | Ratio |
|---|---|---|---|---|---|
| 07:55, still | Praia da Rocha | 1 h 15 before | 0.3 | 1.08 | x0.28 |
| 07:57, still | Luz | 1 h 13 before | 0.4 | 0.91 | x0.44 |
| 09:06, still | Praia da Rocha | 4 min before | 0.5 | 1.07 | x0.47 |
| 13:02, live | Luz | 3 h 52 after | 0.8 | 0.87 | x0.92 |

- **Verdict:** Luz x0.68, Praia da Rocha x0.38, together **x0.53**. That is the third day of the same miss. The one reading within an hour of high tide is x0.47.
- **Cause:** the search was already done on the dev weeks (see below): the shore break at high tide is partly supported, long period is not, and the ruler at Praia da Rocha is likely. The fix goes in only by its own check on new days.
- **The day's pattern:** the three readings near high tide are x0.3 to x0.5, and the one at mid tide is x0.92. That fits the shore break at high tide. But the reading at mid tide is also the only one measured against surfers in the water (the others used walkers a few pixels tall), so the ruler fits too.
- **What would split tide from ruler:** a reading near high tide measured against surfers, or one at mid or low tide measured against people at the waterline.

**Written down on 31 December at 20:30, before any look at 1 January: the high-tide shore break.** A helper on Florian's Mac looked for the cause in the order above, on the dev weeks only (commit `34f6123`, local branch `keep/shorebreak-check` on Florian's Mac, not on main). In the archive the south coast shows no general bias in north-westerly swell (Luz x0.99, Praia da Rocha x0.97, Meia Praia x1.00, Mareta x1.00 on the webcams). Under swell like 30 and 31 December (1.4 to 3 m, 12.5 s or longer) the bays come out about x0.8 against the west.
- **The shore break at high tide** is partly supported. 4 of the 6 readings at Luz and Praia da Rocha on 30 and 31 December came within about an hour of high tide, when the sand is steep (1:8 at Praia da Rocha, 1:10 at Luz). The candidate `SURF_SHOREBREAK=1` cuts the face there from the beach slope, without fitting. On the dev weeks: 0.332 to 0.330, +0.003 (-0.001 to +0.008); within 1.5 h of high tide +0.028 (-0.001 to +0.065); no good-session call changes. On 31 December at high tide it takes Luz from 0.49 to 0.39 m and Praia da Rocha from 0.52 to 0.38 m, against 0.25 seen: part of the miss, not all.
- **Long period east of Lagos** is not supported: the traced shares give long periods more, not less. `SURF_SOUTHLONG` was worse on the guides and the backtest and is rejected. A version for Mareta and Martinhal only was not tested and is not judged here.
- **The camera ruler** is likely at Praia da Rocha. Its level is fitted mostly on its camera, which makes people 1.5 to 2 times too tall, and `proof.py` uses the same ruler, so it can not judge a level fix there. Only a paired reading settles it: someone on the sand names the size while a reader looks blind.

**How `SURF_SHOREBREAK` is judged on new days:**
- **Readings:** blind readings at Luz and Praia da Rocha from 1 January 2027 on, within 1.5 hours of high tide, sized by people at the waterline.
- **Comparison:** each reading against main and against the switch on, both computed from the last raw pull before midnight of that day (`data/runs/`).
- **Score:** the median of |log(seen / said)|.
- **Away from high tide** (the same two beaches, plus Meia Praia and Mareta), the switch must not be worse by more than 0.02.
- **Decided** after at least 6 readings near high tide on at least 3 days. It goes in only if its median there is smaller and it loses nothing elsewhere; then it is posted in `agents/` first, because `golden.py` moves. Otherwise it stays off.
- **Tally, 1 January:** 3 readings near high tide on 1 day (Praia da Rocha 07:55 and 09:06, Luz 07:57). Not scored until the sample is complete.

## Easterly sea was cut too much, 29 December 2026
Short waves break smaller than the formula says, so `SHORT` cuts them (at 4 to 6 s to .6 of the height). On easterly days that is too much on the south coast. **Now only half of the cut is used there** (`EASTERLY` in `engine/model.py`: 1.23 from 12 s, 1.69 at 6 s). Typical error (log) x 100, weeks left out for the usual level, intervals by week; `python3 research/lab/judge/easterly_cut.py`:

| | Whole cut | Half | No cut |
|---|---|---|---|
| Webcams, easterly days before July 2026 (23) | 42.5 | -7.5 (-10.5 to -3.4) | -11.7 (-19.6 to -2.0) |
| Webcams, easterly days since July 2026 (29) | 41.4 | -5.1 (-7.3 to -1.9) | -8.5 (-12.3 to +1.4) |
| Webcams, other days (208) | 45.1 | -0.4 (-0.9 to 0.0) | -0.7 (-1.7 to +0.3) |
| Reports, all days (129) | 36.6 | +0.1 (-0.2 to +0.5) | +0.5 (-0.2 to +1.3) |

- Two people wrote the test apart from each other, with the same result. About 39 variants were looked at that day (wind over 6 to 24 hours, a growth law, a bigger share, the period): none did better.
- The buoy off Faro says height (x1.21 of the wave model) and period (6.3 against 6.0 s) of the easterly sea are right: the fault lies between there and the beach.
- **It explains a part only.** 29 December, plain model: Luz .70 to .76, Meia Praia .55 to .63, Mareta .44 to .49, Praia da Rocha .68 to .69; seen 1.0, .9, 1.0 and 1.1 to 1.4.
- The west coast shows no such thing and stays as it was.
- The check for 30 December above was written before this change and is judged with the forecast of 28 and 29 December (last one before: `2026-12-29T2238_forecast.json`).
- Wind of the hour (offshore, cross, onshore) changes the seen size by nothing that can be proven.
