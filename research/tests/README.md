# Tests on evidence the model had never seen, 29 December 2026

Model frozen at 23:33 on 28 December (commit d4dd507), questions written down before anybody looked at the reports.

## 1. Measured public videos, whole coast (`videos_west.json`, `videos_south.json`)

58 sessions with a sure date and a size measured in the picture, rider for scale. The model never saw one of them. The simple rules had an advantage: they were allowed to learn from the other videos.

| Weather as good as today's (since October 2021), 35 videos | Typical miss | Within about 30% | Worse than ours by (95%) |
|---|---|---|---|
| **Our model** | **20%** | 74% | |
| Beach constant x height x period | 24% | 77% | 0.03 (-0.04 to 0.10): not proven |
| Usual size of the beach in the other videos | 27% | 74% | 0.06 (-0.03 to 0.14): not proven |
| Offshore height x beach constant | 35% | 63% | 0.12 (0.03 to 0.20) |
| Offshore height x coast constant | 37% | 57% | 0.13 (0.04 to 0.21) |
| One size everywhere | 42% | 31% | 0.17 (0.08 to 0.24) |

West coast (16) 20% (11 to 28), Sagres and south (19) 21% (11 to 35). With the coarse weather of older years (23 videos) we are 50 to 76% off, and a simple rule does as well as we do.

**Lip**, same 35 videos, judged from stills:

| We say | Soft | Between | Throws or barrels |
|---|---|---|---|
| mostly soft (under 1.2 m) | 7 | 0 | 0 |
| may throw | 9 | 1 | 6 |
| likely throws (from 2 m) | 0 | 1 | 11 |

Mind: most films are edited and show picked waves on good days, so sizes lie close together, small and bad days are missing, and the usual size is a strong rival. Size and lip were judged by the same reader.

## 2. Reports nobody selected

194 reports on 177 days, 2015 to 2026, most from a surfer who wrote on good, bad and flat days alike. 43 of the 57 sizes are from years with coarse weather.

| Question | Result |
|---|---|
| Size | 43% off (34 to 55); since October 2021 33% (17 to 56, only 14 sizes); usual size of the beach 53% |
| Size with 18 more days of 2015 | 50% off (40 to 62), usual size 49% |
| On days called good / bad | seen / said 0.98 / 0.74 |
| Flat days get the lower size | 94% of pairs |
| Good days get the higher score | 69 to 72% of pairs, **but that includes flat days: without them 59% (47 to 71), not proven** (`research/score_check.md`) |
| Clean water gets the better wind score | 87% of pairs |
| Close-outs get the higher risk | 58% of pairs: hardly better than chance |

A second half of these reports is sealed for the final version.

## What it means

With weather data as good as today's, size is typically 20% off on filmed days and 33% off in reports that include bad days. The old years mainly test the old weather. Close-outs are the weakest part. On bad days we say too much.

## Used up, 29 December 2026
The study of the small bays (`research/small_bays.md`) and the close-out study used the reports after July 2025 and the open half. For those two questions they are no longer a clean final test. Clean are the sealed half and every day from now on.
