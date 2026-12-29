# How far off are the webcam readings?

84 archive frames measured from horizon and pixels before opening any old reading or forecast: 64 had a wave to measure, 14 were flat, 6 could not be measured (haze, glare, no horizon). Every frame is in `geometry.json`. Brackets: 90% intervals.

**Height does distort the picture, but the readers had mostly allowed for it.** Over all cameras they read x1.07 of the wave in the picture. Single cameras differ, and distance matters: waves nearer than 150 m were read x1.32 [1.10, 1.57], beyond 250 m x0.79 [0.66, 0.96]. No clear trend with size.

## Cameras

| Camera | Above sea | How found | View | Looks taller by | Read / measured | Frames |
|---|---|---|---|---|---|---|
| Arrifana | 50 ±5 m | skyline 53-58, people 48 | S, 59-66° | 48% | **0.85** [0.68, 1.06] | 14 |
| Monte Clérigo | 26 ±3 | people | W to NW, two views | 20% | **1.41** [1.06, 1.89] | 7 |
| Amado | 22.5 ±2 | people, terrain | SW, turns, zooms | 21% | 1.13 [0.89, 1.43] | 11 |
| Mareta | 34 ±3 | landmarks, terrain | E along the beach | 15-26% | 1.11 [0.84, 1.47] | 7 |
| Martinhal | 25 ±3 | people | S, 60° | 33% | 1.27 [0.87, 1.85] | 4 |
| Luz | 17 ±1 | people, sun | SE to S, turns | 19% | 0.98 [0.76, 1.27] | 6 |
| Meia Praia | 11 ±1.5 | one person | SW, turns, zooms | 11% | 1.11 [0.77, 1.60] | 3 |
| Rocha | 56 ±5 | harbour light, people | S, fixed since Sept 2025 | 16% | 0.92 [0.70, 1.20] | 7 |
| Sagres headland | 42 ±7 | guess | cape, Beliche cliffs, Mareta | - | 1.01 [0.62, 1.65] | 2 |

- Only Monte Clérigo is clearly off. Differences between cameras could still be luck (p = 0.05).
- Reader A reads higher than B and C. Not provable on the 61 usable frames (p = 0.50), but on other days, against the model: x1.16 ±4%.
- On frames left out, the factors cut the gap between reading and measurement from 42% to 36%.

## Method

- Scale: camera height above the tide / pixels below the horizon, with curvature. The zoom hardly matters.
- Height bias: apparent height = H x (cos v + 1.3 sin v / cos s); v = viewing angle, s = how obliquely the wave is seen. 3° adds 7%, 10° 21%, 20° 38%; oblique waves more. The 1.3 (foot of the wave 1.3 heights in front of the crest) is **my assumption**, range 0.85 to 1.75. I found no usable published value.
- Waves hide the water behind them below about 2 to 3°. Only the headland camera's view of Beliche (0.8°) is that flat.
- Without a horizon (old Rocha, some Meia Praia, headland): scale from people or mole lights, ±25%.
- After the comparison I corrected Mareta's lens and height; that would change its sizes by 1%, so I left them.

## What a still misses

By `sets.py`, the biggest of 2 to 4 waves in view has 65 to 75% of the set size, give or take 25 to 30%. Readers added almost nothing for that (x1.07). But guides' reports are only x1.04 ±11% above the cams on the measured scale, where x1.39 was expected. The two disagree; I use x1.15 ±9% for all cameras.

## Sizes

| Beach | Factor shipped | Old script, today's data | New |
|---|---|---|---|
| Arrifana | 0.96 | 0.97 | 1.03 |
| Amado | 0.93 | 0.94 | 0.92 |
| Mareta | 1.09 | 0.98 | 1.00 |
| Martinhal | 0.90 | 0.82 | 0.87 |
| Luz | 1.01 | 0.98 | 1.03 |
| Meia Praia | 0.96 | 0.97 | 0.96 |
| Rocha | 0.85 | 0.86 | 0.88 |

The season archive adds 95 picture days (now 26 to 76 per beach, before 14 to 48); it matches full weather within 10 to 16%. 89 days with a size, mostly May to September, still lack weather (list in `geometry.json`).

| Test | Before | After |
|---|---|---|
| bench to June 2025: gap / bias / rank / missed | 0.338 / 0.99 / 0.257 / 26.4% | 0.340 / 0.985 / 0.257 / 24.5% |
| baselines, reports | 27% | 27% |
| baselines, cams as read | 32% | 32% |
| baselines, cams on the measured scale | 35% | 33% |

**No proven gain in accuracy.**

## People

| Camera | Line-up shown | Of those, countable | Count holds | Was |
|---|---|---|---|---|
| Arrifana | 0.86 | 0.62 | 0.57 [0.31, 0.79] | 0.75 |
| Amado | 0.59 | 0.51 | 0.39 [0.19, 0.66] | 0.5 |
| Mareta | 0.43 | 0.81 | 0.53 [0.21, 0.91] | 0.8 |
| Martinhal | 0.54 | 0.50 | 0.37 [0.09, 0.74] | 0.85 |
| Luz | 0.48 | 0.94 | 0.65 [0.41, 0.96] | 0.5 |
| Meia Praia, west 1.5 km | 0.49 | 0.60 | 0.42 [0.16, 0.73] | 0.5 |
| Rocha | 0.67 | 0.40 | 0.33 [0.06, 0.69] | 0.9 |

- A sitting surfer at the far end is 1.6 to 3.5 px tall. I count 2.2 px as even odds.
- "Count holds" lies between surfers spread evenly and all at the peak in view: a guess, hence the wide ranges.
- Thrown out: two Vau counts (Rocha's camera doesn't show Vau). Beliche, Tonel and Telheiro are blocked. Meia Praia's camera shows 15% of the whole beach.
- Usual numbers rise: Arrifana 21 to 29, Amado 12 to 19, Mareta 13 to 25, and **beaches without counts by 42%**. The forecast is no better: score 1.58 to 1.56, right word 76% to 70%. The limits for "busy" were set for the old numbers.

## Sources

[OpenStreetMap](https://www.openstreetmap.org) (ODbL), [Copernicus GLO-30](https://registry.opendata.aws/copernicus-dem/), Windy players (ids in `cams.json`), `engine/sets.py`. Related: [Almar et al. 2012](https://hal-univ-tlse3.archives-ouvertes.fr/hal-00724936), abstract only.

## Second look, 29 December
Placing surfers in the pictures (`lineup.md`) showed the sea stacks at Amado in the wrong place. The size read from a picture depends on the camera's height, not on its zoom.

| Amado camera above the sea | |
|---|---|
| This study | 22.5 m |
| New fit with a mapped house, headland and rocks | 17.5 m |
| Ground there, laser survey | 20.5 m |
| **Taken** | **20 ±2 m** |

Sizes read at Amado count 11% less in `engine/cam_scale.json`. Tuned again, the beach would go from 0.93 to 0.90; that waits for the next change of the model. Arrifana stays: 46 to 50 m both fit, 4 to 7% in size. The zoom at Amado was probably noted too wide, so a count there may miss more people than we think.
