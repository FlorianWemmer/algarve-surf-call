# What pictures and people teach

Whole weeks were left out or resampled; brackets are 90% intervals. I picked the drivers and the shape of the scatter on these same counts, so expect slightly worse on new ones.

## 1. Crowd forecast (`engine/crowd.py`)

498 counts, 233 days, 9 beaches. On 207 counts without weather on file, the picture's own size and surface stand in, which is no test of the forecast. With forecast weather only: miss 2.79 to 2.25. **n = surfers in the water at the whole beach, as counted from the shore.** Page data: `day.crowd[spot][hour] = {n, low, high, word}`.

| Tested on unseen weeks | Own seasonal median | Ours | Difference |
|---|---|---|---|
| Winter, miss (surfers) | 2.83 | 2.17 | -0.66 [-0.98, -0.43] |
| Winter, range score | 2.10 | 1.62 | -0.48 [-0.65, -0.34] |
| Arrifana in winter, miss | 6.93 | 4.74 | -2.19 [-3.22, -1.23] |
| April to October, miss | 9.85 | 9.63 | -0.22 [-1.24, +0.80] |

- The word is right 77% of the time in winter; always saying "quiet" gets 79%. Of 43 busy pictures we said busy 17 times, some 19, quiet 7. At Arrifana the word is right 66% of the time (always "quiet": 45%).
- The 8-in-10 range held 93% in winter: too wide.

| Driver | Effect on numbers |
|---|---|
| Wind score | to the power 3.0 |
| Above 2 m / below 1 m | (2/face)^4.0 / face^1.4 |
| Mid-July against January | x4.8 |
| Holidays | x1.5 |
| Weekend | x1.06; without a starting belief x0.96 [0.75, 1.23] |
| Dead low water | x0.74 |
| Good waves elsewhere | nothing found; small belief kept |

Counters differ: older archive x0.62 of the careful count, west x1.26, south x0.92.

**Guesses, marked in the code:** course of the day (one Monday), share of a beach a cam sees, 17 beaches without counts, size at which a beach feels full. Beliche's cam counts are left out: it showed 0 to 5 while a surfer there said "very crowded". Without his notes in training, we call those sessions "some" and "quiet".

## 2. People as judges

Our "advanced" rating and head counts agree (rank correlation 0.67 Arrifana, 0.64 Amado, archive only).

- **Size:** Arrifana fills at 1.0 to 1.6 m, Amado at 1.6 to 2.4 m (few days).
- **Tide, Arrifana:** against mid tide, low x0.38 [0.25, 0.58], high x0.51 [0.33, 0.79]. The new counters alone show the same.
- **Tide, Amado:** archive said "never at low water"; new counters don't. Dropped.
- **Period, close-outs:** nothing reliable beyond size.
- **Rocha:** too few people.

## 3. Surface and wind

166 pictures: the wind score separates smooth from rough 89% of the time [83, 94].

- Scaling the wind by 0.6 to 1.5 never helped. No correction for cliffs or light mornings.
- Direction values hold. Doubtful: Arrifana S (2 days), Rocha W (3 cam days), Tonel N to NW (6 reports, 5 with ERA5 wind). We missed clean reports on 23% of ERA5 days, 9% of later ones.

## 4. White water

Ranks days better than judged size at Arrifana (0.74 against 0.62, difference [0.04, 0.22]), not elsewhere. It adds nothing to size, and spots total close-outs no better.

## 5. Timing, storms

- **Lag:** cams fit best 0 to 2 h early, reports 3 h late, both flat. Noise.
- **Sandbanks:** one storm in the daily series. Can't be answered.

## Changes

| Change | Bench before | After |
|---|---|---|
| Arrifana tide 0.9/1/0.55 to 0.7/1/0.55 | rank 0.305, top 5 42.3% | 0.304, 42.9% |

Rank change -0.0012 [-0.0022, -0.0005]; the rest unchanged. The baseline was 0.293 until the stored weather was updated during the work.

New: `engine/crowd.py`, `engine/crowd.json`, `research/crowd_counts.csv`. Changed: `engine/build.py`, `web/template.html`, `AGENTS.md`, `engine/spots.json`.
