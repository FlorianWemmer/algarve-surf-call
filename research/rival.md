# A rival size model, and what it says about ours

**Verdict.** Keep the current model: it orders the beaches better. But it exaggerates large waves, above all at Amado. Correcting that gains as much as adding a second model.

## The rival

`rival.py` with `rival_params.json` (83 KB), plain Python, runs on 3.9. A mix fixed by cross-validation on the training part:

- **75% rays and energy flux.** About 97,000 wave rays traced back from the 8 m line over the EMODnet sea floor, breaking height after Komar and Gaughan, then slope, tide, region and a cautious beach correction.
- **25% statistics.** Offshore height, period, direction, wind, tide, beach effects pulled towards the mean.
- **Nearest days** was dropped: held-out gap 0.32, mix 0.29.

Training: 228 records. Test: 150 records on 65 days (106 webcam, 44 reports). Model and predictions were frozen before I opened the other model.

## Same records, both models

Each beach, day and kind of witness counts once. Brackets: 95%, bootstrap by day. With its beach factors refitted on the training part only, the current model scores 0.335.

| | Typical gap | Seen/said | Scatter | Webcam | Reports | Two beaches in right order |
|---|---|---|---|---|---|---|
| Current model | 0.329 [0.277, 0.386] | x1.04 | 0.349 | 0.346 | 0.295 | **0.90** |
| Rival | 0.293 [0.248, 0.336] | x1.00 | 0.354 | 0.353 | 0.182 | 0.82 |
| Half and half | 0.290 [0.249, 0.337] | x1.02 | 0.322 | 0.321 | 0.232 | 0.86 |
| *Current, toned down (afterthought)* | 0.279 [0.240, 0.318] | x1.05 | 0.312 | 0.320 | 0.200 | 0.89 |
| Always the beach's usual size | 0.462 [0.385, 0.547] | | 0.432 | 0.524 | 0.347 | 0.86 |

- **Rival against current:** -0.028 [-0.066, +0.005] in mean log miss: not proven. The whole lead comes from the reports, and halves if photos are read as 20% too high, the current model's own rule.
- **Order of beaches:** the current model is better by 0.02 to 0.16.
- **Flat (seen 0.6 m or less, 12 records):** the rival said 0.8 m or more 11 times, the current model 3 times.
- **Big (seen 2.5 m or more, 31 records):** gap 0.26 rival, 0.30 current, but the rival runs low (seen/said x1.24).

## Does combining help?

- Errors correlate at 0.67.
- Against the current model, yes: -0.030 [-0.049, -0.012].
- Against the rival, not on typical gap: -0.002 [-0.021, +0.021]. Scatter falls from 0.354 to 0.322.
- The weight fixed on the whole training part was 100% rival, so by the agreed rule mixing gains nothing. On training days with the app's own feed, Meteo-France, it was 75% rival; that mix scores 0.288.
- **Most of the gain is not a second opinion.** Pulling the current model towards the middle (log slope 0.59, fitted on training days) does as well as the mix: difference 0.009 [-0.010, +0.030]. Fitted on webcams alone the slope is 0.76 and the gap 0.320, so the right slope is uncertain.

## Does disagreement warn?

Only when it is large. On 266 Meteo-France records, training part held out:

| | Within 40% | More than 40% apart (n=40) | Difference |
|---|---|---|---|
| Gap, current model | 0.30 | 0.58 | 0.15 to 0.44 |
| Gap, rival | 0.25 | 0.54 | 0.14 to 0.45 |

As a graded signal it is weak: rank correlation with the current model's miss 0.26 [0.12, 0.42] on the test, 0.10 [-0.09, 0.29] on training days.

## Who is right when they differ by more than 40%

- **Amado, WNW to NW swell, about 4 m offshore: the current model is too high.** The rival was closer on 8 of 10 days (seen 3.2, rival 2.9, current 4.6). When the current model says 2 m or more, the webcam shows 0.75 of it [0.69, 0.81], 31 days; below that, 1.01.
  - Part of the cause: the factor 1.06 includes 7 July 2013, when the older ERA5 feed gave a mean direction of 103 degrees and the model said almost nothing. The same recipe on Meteo-France days gives 0.90.
- **Mareta, NW to N swell: the rival is too high.** The current model was closer on 8 of 11 days.
- **Zavial, when the current model says 2 m or more: probably too high** (0.76 [0.65, 0.90], 7 days, photos reduced by 20%).
- **Martinhal in storms: probably too low.** Seen 1.9 and 3.0 m, current 0.65 and 1.8, rival 1.8 and 2.9. Two records only. Nobody has looked in ordinary NW swell.
- **Bordeira, Cordoama, Carrapateira left, above 3 m offshore:** the current model reads about 50% higher. Too few reports to judge.

## Recommendation

1. Do not replace the current model or show an average.
2. Refit beach factors on Meteo-France days only.
3. Tone down the top end, first at Amado. Test slopes of 0.6 to 0.8 on the sealed reports.
4. Run the rival in the background. More than 40% apart: widen the range. Not at Mareta and Martinhal, where they usually differ.

## Caveats

- The current model was tuned on records that include my test part.
- Toning down, Meteo-France-only weights and single beaches came after the test was opened: leads, not proof.
- Before freezing I saw per-camera ratios in `cam_archive.md` and the photo constant in `backtest.py`. I used neither.
- Six report days in September 2025 have no stored sea data.

Full output: `out/compare*.txt`.
