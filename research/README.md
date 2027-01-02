# What we know, what failed, what is open

Read this before you change the forecast or the 3D view. The full notes are in git history at commit 073c64a: `git show 073c64a:research/<note>.md`, with the note named in brackets below.
Sizes are the face of the set waves. "Log" is the miss |log(seen / said)|: 0.10 is about 10%. Number pairs in brackets are 95% intervals.

## 1. What the model rests on

| Rule | Source | Measured |
|---|---|---|
| Open-sea height: Météo-France 3, ECMWF 2, GFS x1.05 1; rising to x1.05 on day 7 | buoys off Sines and Faro [model_mix] | winter RMSE 0.25 m today, 0.60 m on day 7; 8 days in 10 within 11% and 21% when the models agree |
| Peak period = 1.31 x Météo-France's mean swell period | Sines buoy [buoy_validation] | RMSE about 1.6 s |
| Energy missing from the listed swells becomes its own train | energy balance [long_swell] | energy flux error against ECMWF 8.3% to 5.6% |
| Face = 0.8 x Komar-Gaughan breaker height, sets x1.27 | lab and field fit [calibration, error_hunt] | growth from 1.7 to 4.7 m swell x2.64, published SWAN run x2.59 |
| Arrifana breaks at 0.62 to 0.65 of the open coast | SWAN, Loureiro 2012 [nearshore] | a model, no sensors |
| Sagres and south: geometric mean of traced rays and a diffraction estimate; the west keeps the older shares | EMODnet sea floor [seafloor] | unseen days 0.398 to 0.382 log; without beach factors 0.537 to 0.452 |
| Sagres and south: 10% smaller per 3 s of period above 12 s, bigger below | webcams: 14% (10 to 18) [cam_archive] | a simulation with diffraction shows the same [simulation] |
| South, easterly sea: only half of the cut for short waves | webcams [small_bays] | 29 later days: 0.414 to 0.363 log |
| Sagres wind weaker except from north; Lagos to Portimão E-SE up to 25% stronger | stations [wind] | Sagres 2.8 to 2.4 kn, Rocha E-SE 3.5 to 2.7 kn |
| Wind score per beach and direction | guides, terrain [carry_over, statistics_audit] | tells rough from clean 0.85 [0.78, 0.92]; without it 15 points fewer top-five hits |
| Tide from Open-Meteo sea level | tables, Cascais gauge [data_sources] | good to about 10 min |
| Close-out risk from size against the beach's limit, and tide | guides, webcams [close_outs_2] | Arrifana and Amado: 80% of pairs in order [74, 87]. South and Sagres: 39% [28, 51], no skill |
| The lip throws by size alone, even odds at 1.8 m | 91 judged beach-days [wave_character] | 35 unseen films: soft under 1.2 m 7 of 7, throws from 2 m 11 of 12, open in between |
| Set rhythm from the swell trains | 12 US buoys [sets] | mean interval scatters 18%; 82% of waits last 0.2 to 2.15 x the mean |
| A webcam surprise counts 1/3 the next day, 1/6 later | 1,255 pairs [carry_over] | bays, later days: 1/3 beats 1/2 by 0.026 [0.018, 0.035] |
| Three beaches seen move the whole coast for that day | webcams [morning_check] | gain 5.0 points [-0.6, 9.8]: likely, not proven |
| Odds pulled halfway to 4 in 10 good, less on hopeless hours | 281 webcam days [odds] | hopeless hours: Brier better by 0.017 to 0.023 |
| Crowd from wind, size and season | 498 counts [crowds] | winter miss 2.2 surfers, seasonal median 2.8; no proven gain April to October |
| Way out drawn at 7 beaches | 53 satellite dates, guides [paddle_out] | less effort in 86% of pictures of a winter left out; nobody has paddled them as a test |

**Overall, before sightings are learned:** true size error 0.36 log [0.31, 0.41] on webcam and own days [proof]. Typically 20% off on 35 unseen films since October 2021. 8 in 10 webcam sizes lie between x0.65 and x1.45 of ours.

**How to judge a change** [proof, statistics_audit]
- Use `engine/proof.py`. Gains under about 10% of the error can be invisible there.
- Leave out whole weeks or days. State how many variants you tried: the best of 12 looks 2.7 log points better than it is.
- Guides' reports are chosen good days. Never judge size on them alone.
- Read webcams blind: readers who know the forecast read too close to it. One still is one moment.
- The sealed half of the reports is opened once, for a winning size model. Keep it closed.

## 2. Tested and rejected

Size
- Learned models (trees, Gaussian process, MOS): 0.011 log, no more than the size model on trial [big_search].
- Rays plus statistics: -0.028 [-0.066, +0.005], but orders two beaches right in 82%, ours 90% [rival].
- Full wave simulation: webcams -0.003 [-0.013, +0.006], reports worse by 0.031 [simulation].
- Traced shares alone: gap 0.478 against 0.374 [seafloor]. Rays over the finer LiDAR: +0.001 to +0.017 log [terrain].
- Pulling sizes 30% to the usual one: +0.043 on reports, -0.054 over all beaches in a simulation [error_hunt].
- Zavial, Cabanas, Beliche x1.35: 8.2 points worse [0.7, 16]. Swell turned 20° west: 2.2 worse, not proven [small_bays].
- Météo-France's own bay cells: 32 points worse [small_bays].
- Long swell smaller east of Lagos: worse on guides and backtest [small_bays].
- A perfect open sea at the hour: -0.001 [-0.009, +0.008]. The error sits between there and the beach [big_search].
- Upstream buoys: 1.0% better at best, under 1 cm [buoys_live].
- NOAA's swell split: 1 to 3 cm, and once +1.1 m by mistake at Zavial [long_swell].
- Tide per beach in the size (12 versions), waves of the past 3 to 30 days: about 0. Sandbars from Sentinel-2: signal gone within a week [big_search].
- One coast factor per side: 0.281, one for all 0.276 [morning_check].
- Beach levels without broken report days: webcams -0.010, reports +0.002, Amado and Arrifana worse there [levels].

Close-outs, lip, score
- 48 close-out candidates (angle, crest length, second swell, bars, storms, wind): the best, longer period, +1.6 points [-1.3, +3.4], on reports -3 [close_outs_2].
- A rule for small waves that dump on the sand: reports +10 points [-8, +27], guides' texts -19 [-34, -5] [close_outs_2].
- Breaking depth by bed slope in the 3D view: 0.60 m better [-3.85, +4.71], large waves worse [foam_depth].
- Tide, wind, period or beach in the lip rule: no change beyond noise [wave_character].
- Another score form, paddling effort in the score: guide's beach in the top five 44 and 48%, before 51% [session].
- Ranking by average score: guide's beach 22.3% from the top, before 20.3% [call_audit].
- Backwash in the score: missed sessions 28.8 to 33.7% [terrain].
- Following the crowd: about as bad as a random beach. A bar of 5 for going: wasted 37 to 25%, but 40% of sessions dropped [big_search].
- Gusts instead of mean wind: 0.82 both [wind]. Station wind for the next hours: about 0 beyond our correction [big_search].

## 3. Uncertain or never measured

- **South coast size.** Luz and Praia da Rocha came at about half the forecast on three NW days running. Mareta reads about x2 on cameras and x0.5 by eye. Needed: a person names the size while a blind reader looks [small_bays].
- Big waves may be said too big, above all at Amado: from 2 m webcams show 0.75 of ours [0.69, 0.81] [rival].
- No wave buoy between Sagres and Portimão. Currents were never measured here: good to a factor of 1.5.
- Nothing explains the 2.9 m filmed at Zavial on 28 December. The extra for NW swell rests on chosen days; webcams say +6% per 20° (-2 to +14).
- The cut for short waves rests on two Hawaiian values. Wind on the west coast and from Zavial to Luz is unverified.
- Sandbanks are those of 26 December 2026. The survey of 2011 misses today's sand by about 0.5 m in the south, 0.7 to 1.0 m in the west [shallows].
- Close-out limits at Telheiro, Martinhal, Salema and Vau are guesses. Arrifana's tide shape fits neither 31 December nor 1 January.
- Is a high score a good session? One diary: 59% of pairs [47, 71]. Only the group's stars can tell, bad days included [score_check].
- Meia Praia stayed the beginner Go on 31 December to 2 January while the camera saw a 0.3 to 0.4 m dump: the beginner curve gives 0.4 m 0.75 of ideal and `dumps` never enters the score. But cameras call 30 of 33 readings under 0.5 m at the south beaches a dump, Mareta too when the group surfed 0.6 m there with 4 stars. Needs a beginner rating at 0.3 to 0.45 m or a reading from the sand at Meia. A seen beach taking the coast factor of the other two was better on 2 of 5 days only, in sample: not in.
- Judgement only: the intermediate level, lefts and rights, boards, the penalty for hollow beaches. Summer and southerly swell are little tested.

**Trials with rules fixed in advance. Do not change a rule after looking.**
- Second size model (`engine/two_sizes.py`): wins if no worse on 25 beach-days and no worse at Zavial, Cabanas and Beliche. On 2 January, 30 beach-days (Burgau's video added): 40% off against 47%, but 55% against 37% at those bays: ours stays.
- High-tide shore break (`SURF_SHOREBREAK`, commit 34f6123 on Florian's Mac, not on main): 6 blind readings at Luz and Rocha within 1.5 h of high tide, on 3 days. Needs a lower median miss there and at most 0.02 worse elsewhere. 3 readings so far, none new on 2 January (no look near high tide) [small_bays].
- Coast factor without shore-break readings (`dumps`): better on 3 of 5 new mornings and in total [morning_check]. No new morning on 2 January; that day's cut came at 16:46 (Rocha, Meia Praia and Luz).
- `DAY_SD` 0.35 instead of 0.15 after a close-out seen today: 8 later live looks on 3 days, better in total and on 2 of 3 days [close_outs_live].
- Arrifana's close-out limit: 15 live looks on 5 days, low, mid and high tide each on 3; fit on the first two thirds, win on the last [close_outs_live]. On 2 January 18 looks on 5 days: low on 5, high on 4, mid only on 29 and 30 December.

## 4. 3D view: physical targets

H = height crest to trough, h = depth, c = crest speed [realism_targets, sea_preview].

| What | Target |
|---|---|
| H/h at breaking | 0.6 to 0.8 in the field, to 1.2 on steep slopes; scene 0.78 |
| Breaker type, ξ = slope / √(H0/L0) | spills under 0.5, plunges 0.5 to 3.3 |
| Front face at onset (top 80%) | 22° spilling, 30° plunging; only the very top is vertical |
| Asymmetry before the lip leaves | near -0.8: the back stays gentle |
| Vertical face to lip landing | 1.5 to 1.65 √(H/g): 0.5 s at 1 m, 0.7 s at 2 m |
| Lip | falls at 0.75 to 0.8 g. After our photos: lands about 0.7 H ahead, 0.8 to 0.9 H down; 0.05 H thick at the tip, 0.10 H at the root |
| Tube | length over width 2 to 3; rounder on steep beds and in offshore wind |
| Chance to throw | the forecast's: 1/4 at 1.2 m, 1/2 at 1.8 m, 2/3 at 2.2 m, none under 1 m |
| Peel angle | 30 to 70°, under about 25° a close-out; peel speed c / tan(angle) |
| White water | inner surf 0.42 h (RMS); roller area 0.9 H², front slope 10 to 20° |
| Foam | fresh: e-fold 1.4 to 4.8 s, albedo 0.4. Old lace: life never measured, scene 16 s |
| Spray | only from landing, splash and offshore wind at the crest; 1 mm drops fall at 4 m/s |
| Light | red over green falls as exp(-0.28 d); reflection 2% straight on, 13.5% at 70°, 58% at 85° |
| Sets | 2 to 4 waves every 5 to 10 min |

- Scale: a riding surfer is 1.64 to 1.69 m tall in the scene; set waves measure 0.80 to 1.05 x the forecast face.
- Mesh rows in the break stay at most 0.7 m apart, or the wave falls between them.
- Open: waves between sets come at the peak period, 16 to 43% too slowly.

## 5. Licences and data sources

**Credit due, and missing or incomplete in the top-level `README.md` and `data/geo/LICENSE.md`**
- `web/land/gravel-diff.jpg` and `gravel-nor_gl.jpg` use the 1K diffuse and OpenGL normal maps of [Sandy Gravel](https://polyhaven.com/a/sandy_gravel) from Poly Haven (CC0). [Luz street photographs](https://marealgarve.com/en/blog/praia-da-luz-guide/) informed paving scale, wall finishes and trim. Individual paving types and building details are inferred.
- `web/land/cliff-side.jpg` and `cliff-normal.jpg` use the 1K diffuse and OpenGL normal maps of [Cliff Side](https://polyhaven.com/a/cliff_side) by Dario Barresi, James Ray Cock and Jenelle van Heerden, Poly Haven (CC0). The scan provides surface detail, with geological colours and orientation selected per beach.
- `web/land/*.webp`: [Ortofotos 2025](https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d). Fonte: Direção-Geral do Território (DGT), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cropped, resampled, masked, compressed and shaded.
- `web/terrain.png`: [Mapzen terrain tiles](https://github.com/tilezen/joerd/blob/master/docs/attribution.md), produced using Copernicus data and information funded by the European Union (EU-DEM layers); land also from the 2011 LiDAR credited in `LICENSE.md`.
- `web/algarve.jpg`: contains modified Copernicus Sentinel data 2025. Foam and sand studies: 2017-2026, via [Earth Search](https://earth-search.aws.element84.com/v1).
- Set tests: [USACE Field Research Facility, Duck](https://chldata.erdc.dren.mil/thredds/catalog/frf/catalog.html), free with acknowledgement.

**Duties beyond a credit**
- [Puertos del Estado](https://portus.puertos.es/): never pass on raw buoy series.
- [IPMA](https://api.ipma.pt): non-commercial; API users are asked to write to webmaster@ipma.pt.
- [Open-Meteo](https://open-meteo.com/en/docs/marine-weather-api): non-commercial, 600 calls a minute, 10,000 a day.
- MEO Beachcam: link only; no embedding, recording or storing. No webcam pictures in the repository.
- surf-forecast.com: personal reference, never on the page; agents may fetch forecast pages only.
- Closed to scripts: hidrografico.pt, EMODnet ERDDAP, Ogimet, Surfline.

**Traps** [data_sources, wind, shallows]
- `wave_period` is a peak for GFS and a mean for the others; `best_match` mixes models. Always name the model.
- Météo-France lists two swells at most, one for past days, and real values every third hour.
- GFS and GWAM have no cell inside the south coast bays. Wave ensembles return only nulls.
- IPMA keeps 24 hours: archive daily. The Sagres vane was 70 to 95° wrong from 20 February to 8 March 2026.
- The zero of the 2011 survey lies 2.4 m below that of `engine/tide.py`.

## 6. Decisions of the group

Florian's, unless another name stands there.
- Beaches are ranked by score only, never by drive. No drive minutes, departure times or directions, no hint when it gets dark.
- No emergency numbers, hospitals, lifeguards or patrols on the page or in answers.
- Current takes only a little off a score. Words start at 0.5, 0.9 and 1.3 m/s; only "dangerous" goes last. Beginners get no hour from 0.5 m/s.
- Four levels. Friends get one plan, and nobody comes along for less than 4 points.
- Crowd in words, never a number of people. Energy in kJ only behind its word.
- Seven days at most; yesterday and today stay. The board stands under the picture, on a computer too.
- Only real danger stands at the top. One fact, one place. What the picture shows is not written beside it.
- The check from the sand with plan B stays on.
- Videos of the group stay private. Beachcam: links are enough, no request, no subscription (the group).
- 3D: photoreal, clear, in the light of the hour; all water of a wave looks like one water.
- 3D (Lorenz): no turquoise sea. Waves, break and crowd as forecast, but always one surfer. No spray or foam before water has landed, no smoke-like sprites. Smooth on an iPhone 14.
- Full screen (Lorenz): tap or pull the panel for the forecast, no pause button. A swipe never changes the beach.
- `claude/mac-renders` holds numbers and logs, few pictures: on 2 January 2027 Florian had the 96 GB of old pictures deleted (GitHub's size quota).
