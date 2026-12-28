# AI surf tools and forecast method (checked 28 Dec 2026)

Tags: **[V]** read or tested directly. **[E]** seen only as a search extract or abstract (Surfline, Medium, BioOne refuse automated access). **[C]** vendor claim. **[J]** our judgement.

## A. What already exists

| Tool | What it does / ML | Algarve | Use for us |
|---|---|---|---|
| [Surfline LOTUS](https://www.surfline.com/lp/whatsnew/features/lotus-swell-model) | Trained on forecaster observations; 10,000+ spots [C,E]. A [2018 post](https://medium.com/surfline-labs/machine-learning-for-surf-forecasting-4a007f13b3e3) describes a small neural net mapping model data to human reports; claims errors cut "up to almost 70%" at some spots [C,E]. At most spots the rating [uses only height and wind](https://www.surfline.com/lp/whatsnew/releases/apr-25) [E]. | Spot-level coverage not checked | Copy: learn model → human report. Beat it on tide. No independent accuracy study found. |
| [Surfline "Forecast matches"](https://www.surfline.com/lp/whatsnew/releases/oct-25) | Matches logged sessions to future swell spectra [E] | Not checked | Copy: "most similar logged day" |
| [Should I Go?](https://shouldigo.surf/docs) | Score, confidence, best window, plain-words reason. ML use not stated. | Yes: Arrifana, Amado, Cordoama, Beliche, Tonel, Zavial, Meia Praia, Rocha, Faro [V] | **Free JSON API, no key [V].** Second opinion; credit and link required. Its confidence means data coverage, not odds of good surf. |
| [Surf-forecast.com](https://www.surf-forecast.com/pages/faq) | Rule-based stars, no ML mentioned [V] | Not checked | Manual cross-check |
| [Lazy Surfer](https://apps.apple.com/us/app/id1450887020), [Wave Day](https://apps.apple.com/app/wave-day/id6469349836), [Surf Prophet](https://apps.apple.com/us/app/surf-prophet/id6749921029) | Learn from logged sessions [C] | Not checked | Our concept; no published verification found |
| 2026 launches: [AISurf](https://apps.apple.com/app/id6761520746) (Apr), [SurfPal](https://apps.apple.com/app/id6803609910) (4 Nov; lists Portugal), [Hoanalu](https://apps.apple.com/app/id6809508604) (7 Nov) | Level-based picks with worded reasons [C] | Not checked | UI ideas; 0-4 store ratings each, unproven |
| [ECMWF AIFS Single Wave](https://www.ecmwf.int/en/forecasts/dataset/set-xii) | AI wave model, planned start 12 May 2026. ECMWF reports [about one day of medium-range skill gained](https://www.ecmwf.int/en/about/media-centre/aifs-blog/2025/representing-ocean-wind-waves-ecmwfs-aifs) in Hs, with smoothing at long lead. | Global, 0.25° | **On [open data](https://data.ecmwf.int/forecasts/) [V]**: Hs, mean period, direction, height by period band. Extra vote for days 4-10; no partitions. |
| [Open-Meteo](https://open-meteo.com/en/docs/marine-weather-api) | Physics wave models, plus AI *winds* (AIFS, GraphCast) | Yes [V] | Main feed. AIFS waves returned nothing [V]. |
| Magicseaweed | Absorbed by Surfline | – | Its API gave [separate solid and faded ratings](https://github.com/jcconnell/msw/blob/master/msw/msw.py). No official formula found. |

"Yeew": no service found under that name; ask the user for a link.

**Open source worth copying**
- [ne-surf](https://github.com/reed-vbz/ne-surf) (MIT): partition, shadow, wind and tide scoring; see below.
- [surf-mcp](https://github.com/kkeng11235/surf-mcp) (MIT): stores each forecast before the observation, then compares them.
- [CJSurf](https://github.com/jimdowling/cjsurf): nearest-neighbour surf heights for Lahinch. Its [2005 paper](https://icml.cc/Conferences/2005/proceedings/papers/015_Predicting_CarneyEtAl.pdf) predicts the probability that height falls in a surfer's chosen range, which suits our three levels.

## B. Method

### 1. Offshore swell to face height

**Breaker height** (Komar & Gaughan), metres and seconds:

`Hb = 0.39 · 9.81^0.2 · (Tp · H0²)^0.4 = 0.616 · (Tp · H0²)^0.4`

Fitted to lab data and [field breakers of 1.2-3.5 m](https://icce-ojs-tamu.tdl.org/icce/article/download/3282/2946/13988); larger is extrapolation. An independent beach gave 0.36. It ignores refraction and friction.

| H0 (m) | 8 s | 10 s | 12 s | 14 s | 16 s |
|---|---|---|---|---|---|
| 1 | 1.4 | 1.5 | 1.7 | 1.8 | 1.9 |
| 2 | 2.5 | 2.7 | 2.9 | 3.1 | 3.3 |
| 3 | 3.4 | 3.7 | 4.0 | 4.3 | 4.5 |

**What the number means.** Hs averages the highest third. Surf reports [describe H1/3 to H1/10](https://uhslc.soest.hawaii.edu/outreach/vary/why_surf_varies.html). For Rayleigh-distributed waves, H1/10 = 1.27 × H1/3. Show "typical" = Hb and "sets" = 1.27 × Hb.

**Caldwell & Aucan (2007)** use `Hsurf = Hb · Kr(Hb)`, fitted to Oahu's high-refraction reefs. Paper not accessible. A [secondary source](https://github.com/mossmankauai-byte/ocean-safety/pull/205) gives `Kr = -0.0013Hb² + 0.1262Hb + 0.3025` (Hb in feet): unverified and tuned to Hawaii, so **do not use it here**. Their published anchors help:
- [6 ft at 12 s → 11 ft face](https://uhslc.soest.hawaii.edu/outreach/climo/oahu_surf_climatlogy.html). Our 1.27 × Hb gives 11.2 ft.
- 6.4 ft at 8.4 s → about 5 ft; ours gives 10.3 ft. The method is called unrealistic below ~10 s.

So short periods need a cut. A line through those two anchors [J]:

`k(Tp) = clamp(0.5 + 0.14·(Tp − 8.4), 0.5, 1.0)`

ne-surf also cuts short periods (0.55 at 7 s, 0.8 from 12 s), but tuned to other forecasts, not observations.

**Exposure and shadowing.** Swell arrives as a fan, `D(θ) ∝ cos^2s(θ/2)`. [Goda](https://icce-ojs-tamu.tdl.org/icce/article/download/3297/2965/14059) proposes s = 10 wind sea, 25 younger swell, 75 long-travelled swell. Height factor `E = √(share of the fan inside the spot's open window)`. Our calculation for one headland edge:

| Mean direction vs edge | s=10 | s=25 | s=75 |
|---|---|---|---|
| 20° inside window | 0.89 | 0.95 | 0.99 |
| on the edge | 0.71 | 0.71 | 0.71 |
| 10° in shadow | 0.59 | 0.52 | 0.38 |
| 20° in shadow | 0.46 | 0.33 | 0.13 |
| 30° in shadow | 0.34 | 0.17 | 0.02 |

This omits refraction, which matters at Cape St Vincent. Open-source models let swell bend 15-25° past the edge. Start at 20° for Tp ≥ 12 s, 10° below [J]. Sanity check: Faro's mean offshore Hs is [only 0.92 m](https://www.mdpi.com/2077-1312/14/7/649) for its dominant W-SW waves.

**Combine partitions:** compute each separately, then `H = √(ΣHi²)`.

**Trap found today [V].** Off Sagres at 12:00, Open-Meteo gave swell period 10.0 s (MFWAM, apparently a mean), 13.6 s (GFS) and peak 14.85 s (DWD). `best_match` mixes them. Using 10 instead of 14.85 cuts Hb by 15% and distorts period scores. Hs also ranged 2.3-2.9 m, so show model spread.

### 2. How raters score

- **Surf-forecast.com:** 0-10 stars from size and period; onshore wind [lowers stars in proportion to speed](https://www.surf-forecast.com/pages/faq); very strong wind from any direction gives 0.
- **ne-surf** multiplies, so good wind cannot rescue flat surf: `100 · size · (0.5+0.5·period) · (0.35+0.65·wind) · (0.6+0.4·tide)`, times a bottom-shape factor. Caps: 20 if blown out, 15 on a wrong tide.
- **ne-surf wind:** under 5 kt = 1. Onshore component fades from 3 kt to 0 at 12 kt; cross-shore fades from 5 to 15 kt with a 0.25 floor; offshore fades from 25 to 40 kt with a 0.6 floor. Fade = `0.5(1+cos πt)`.
- **surf-mcp wind angle** from true offshore: ≤45° offshore, ≤80° cross-off, ≤100° cross, ≤135° cross-on, above that onshore.
- **Skill:** Hutt et al. (2001) put beginners at [0.7-1.0 m and top surfers above 4 m](https://eprints.leedsbeckett.ac.uk/id/eprint/171/1/Anthropometric%20variables%20and%20their%20relationship%20to%20surfing.pdf) (secondary source).

I found no validation of these weights against surfer ratings.

### 3. Learning from few observations

Work in logs: `r = ln(observed sets / modelled sets)`.

- Regional bias: `g = Σr / (N+4)`
- Spot factor: `ln F = g + n/(n+2) · (mean r at spot − g)`

The "2" is σ²/τ² with observation noise σ≈0.35 and between-spot spread τ≈0.25 [J]. This is a Kalman filter with gains 1/3, 1/4, 1/5…

Our simulation (8 spots, 3 visited daily, 12 days, assumed errors); RMS log-height error, roughly %:

| Visits to a spot | Uncorrected | Spot average only | Shrunk |
|---|---|---|---|
| 1 | 29% | 33% | 22% |
| 3 | 29% | 19% | 16% |
| 5 | 29% | 15% | 14% |
| 8 | 29% | 12% | 11% |

One visit helps **only with shrinkage**; 3-5 capture most of the gain. Revisit key spots.

**Recency.** Weather services use `d_new = (1−a)·d + a·error` with [a = 0.02-0.05](https://repository.library.noaa.gov/view/noaa/30583/noaa_30583_DS1.pdf). Too slow for us: ten reports at 0.02 absorb 18% of a bias. Use a 10-day half-life, and halve a beach break's n after surf above 3 m [J].

**How people err**
- Lifeguards, [1,566 observations](https://bioone.org/journals/Journal-of-Coastal-Research/volume-35/issue-4/JCOASTRES-D-18-00128.1/Determining-the-Accuracy-of-Visual-Wave-Height-Observations-and-the/10.2112/JCOASTRES-D-18-00128.1.full): 0.48 m too low on average, 1.75 m too low on 3-4 m waves [E].
- Experienced Oahu observers: [10-15% uncertainty](https://bioone.org/journals/Journal-of-Coastal-Research/volume-2005/issue-216/03-0092.1/Validity-of-North-Shore-Oahu-Hawaiian-Islands-Surf-Observations/10.2112/03-0092.1.full), growing with size [E].

**What to ask [J].** Set-wave face against a standing surfer: knee 0.5 m, waist 1.0, chest 1.3, head 1.7, head-and-a-half 2.5, double 3.4. Also spot, time, surface (glassy / clean / bumpy / blown out), quality 1-5, observer. Answer **before** seeing the forecast. Log bad and unsurfed checks too.

### 4. Honest verification

- Freeze and timestamp each forecast first; a hindcast on later model data flatters us.
- Baselines: yesterday's conditions, the uncorrected model, and always picking the same spot. In one wave study, the best forecasts [only slightly beat 24-hour persistence](https://data-ww3.ifremer.fr/BIB/Woodcock_Greenslade_WF2007.pdf) [E].
- Report height MAE, % within ±25%, hit rate for "worth surfing", and Brier = mean (p − outcome)².
- **Limits (our calculation).** 11 hits in 15 is 73%, with a 95% interval of 48-89%. A skilful forecast beats "always 50%" on Brier in 83% of 15-case samples and 95% of 45-case samples. Same-day spots are correlated, so they count for fewer. Claim "less biased than raw", not "X% accurate".

## Recommended model spec

1. Inputs: hourly partitions from one wave model, others for spread; ECMWF wind; tide. **Supported**
2. Peak period only; never mix period definitions. **Supported (tested)**
3. Per partition: E from the cos^2s fan (s = 10/25/75) and spot window. **Supported; the bend allowance is judgement**
4. `H0 = Hs·E`; `Hb = 0.616·(Tp·H0²)^0.4`. **Supported**
5. Multiply by k(Tp), 0.5 → 1.0 from 8.4 to 12 s. **Two Hawaiian anchors; weak**
6. Combine `√ΣH²`; multiply by spot factor F. **Combination standard**
7. Starting F: 0.75 beach, 1.0 reef or point. **Judgement**
8. Show typical = H, sets = 1.27·H, plus model spread. **Supported**
9. Learn F with the shrinkage formula, 10-day half-life, limits 0.5-2. **Form supported; constants judgement**
10. Wrap-dependent south-coast spots: use n/(n+0.5), as the prior is poor. **Judgement**
11. Score per level: `100·size·(0.5+0.5·period)·(0.35+0.65·wind)·(0.6+0.4·tide)`. **Copied; unvalidated**
12. Size, ideal face: beginner 0.4-0.9 m, advanced 1.2-2.2 m, expert 1.8-3.5 m. **Judgement**
13. Period: 0 at 6 s to 1 at 13 s. **Judgement**
14. Wind: ne-surf thresholds; allow for cliff shelter per spot. **Copied; unvalidated**
15. Tide: per-spot preference; lowers a score, never raises it. **Judgement**
16. Hard safety cap per level on set height, never relaxed by learning. **Judgement**
17. Best window: highest 2-hour average in daylight. **Judgement**
18. Confidence: model agreement + lead time + visits. **Judgement**
19. Quality ratings (1-5): adjust the spot score only after 5+ visits. **Judgement**
20. Show the most similar logged day. **Judgement**
21. Archive every forecast; score daily against the baselines. **Supported**
