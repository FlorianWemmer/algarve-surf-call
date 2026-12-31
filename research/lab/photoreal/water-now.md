# Water on main now: photo judge for Lorenz's agent (31 Dec, ~03:30 UTC)

**What was compared**
- **Before:** ba86714, the page before the swarm.
- **Now:** origin/main de85902, which contains the sky, land and grade fix (5c8901c).
- **Views:** 8 phone views at 390x844: Arrifana, Amado, Beliche and Tonel, each at 11:00 and 16:30 on 31 Dec 2026, all built with 0 errors.
- **How:** every number is CIELAB, measured on the raw canvas resized to 768 px wide, in boxes per view. The cameras moved between ba86714 and now, so the boxes were re-placed for the same roles (far sea, near sea, sea area).
- **References:** surf-guide photos taken from the sand at Beliche, Tonel, Bordeira, Castelejo and Cordoama (sun and thin cloud), plus the Arrifana and Amado webcams on 28 Dec.
- **Files:** pictures and logs are in `photo/main/`; numbers in `photo/main/now.json` and `photo/main/base.json`; script `photo/main/score.py`.

## The water items: ba86714 → now → target

**#2 Whitewater seen from the sand. Worse: the loudest gap.**
- Bright foam is counted as L\* above max(55, far sea + 22) and C\* below 14.
- Share of the sea area:

  | View | ba86714 | now |
  |---|---|---|
  | Tonel 11 | 33% | 7.1% |
  | Beliche 11 | 8.8% | 5.2% |
  | Arrifana 11 | 6.3% | 2.7% |
  | Amado 11 | 0.7% | 0.6% |
  | Amado 16 | 5.3% | 0.5% |
  | Arrifana 16 | 1.2% | 1.4% |
  | Tonel 16 | 0 | 0 |
  | Beliche 16 (into the glare) | 0 | 0 |

- **Target:** 13–25% of the sea area on 1.5–2.8 m days in the photos from the sand. The Amado webcam had 16% of the whole frame.
- The foam lace that is there is too dim and tinted cyan: mean L\* 62–76 (before 69–83), C\* 9–14, hue 198–216. Real foam and lace from the sand: L\* 70–83, C\* 2–5, b\* -4…+5, near neutral.
- By eye: the broken waves at Amado 11 and Arrifana 11 leave only a few white patches at the lip. No band of whitewater rolls in behind them.

**#4 Cyan band and teal sea. Worse.**
- Teal share of the sea area (hue 165–225, C\* > 10):

  | View | ba86714 | now |
  |---|---|---|
  | Arrifana 11 | 38% | 71% |
  | Tonel 11 | 33% | 70% |
  | Amado 16 | 16% | 68% |
  | Beliche 11 | 30% | 62% |
  | Amado 11 | 7% | 57% |
  | Tonel 16 | 2% | 35% |
  | Arrifana 16 | 0% | 31% |

- **Target:** 0–2% in wide photos. Only two close-ups of a backlit wave face reach 21–22%.
- Near-sea hue: before 205–247, now 193–217. Target: 237–276 from the sand.
- The sky round did not cause this. Plain main 4a5c276 already had near-sea hue 194 at Arrifana 11, and the sky after it kept 193.

**#5 Far sea and the horizon step. C\* is fixed, L\* and the step are not.**
- Far sea L\*: before 44–49, now 41–53. Target 28–36.
- Far sea C\*: before 15–30, now 12–19. Target 7–25 (median 11): **passes**.
- Far sea hue: now 233–254; Arrifana 233 is too cyan. Target about 257.
- Horizon step (sky just above minus sea just below), where the sea horizon shows:

  | View | ba86714 | now |
  |---|---|---|
  | Beliche 11 | 32 | 20 |
  | Tonel 11 | 29 | **13** |
  | Tonel 16 | 31 | 17 |

  Target: 19–30 in sun at 11:00 (16–54 across all sunny photos). A soft step on a clear day reads as fog.

**#6 Foam texture and clipping. Fixed.**
- Texture SD: before 6.1–10.3, now 3.0–4.6 at 11:00 and 3.9–6.6 at 16:30. Target 1.9–4.7 from the sand, 4.7–7.8 on the webcams.
- L95: before 85–95, now 81–88. Target 82–92. Tonel 11 is at 80.7, the edge.

**#14 Repeating texture. Mixed.**
- Spectrum peak ratio: before 9.5–37, now 13–49.
- Above the photo range of 8–27: Beliche 11 (49) and Arrifana 16 (39). Tonel 16 (29) and Amado 11 (29) are just above.
- The boxes differ from before, and the Beliche box may hold crest lines. Check by eye.

**#15 Bluish foam. Unchanged.**
- 11:00: b\* -3.2…-4.0, the edge of the target.
- 16:30: -6.4…-8.2, which fails.
- Target -4…+5; the webcams have +1.5…+3.9.

## Top 5 remaining gaps overall

1. **Whitewater from the sand: missing and too dim** [water, Lorenz].
   - Bright foam covers 0.5–7% of the sea, against 13–25%.
   - The lace is cyan (C\* 9–14), against neutral (C\* 2–5).
2. **Teal sea and the cyan lip band** [water, Lorenz].
   - Teal is 31–71% of the sea, against 0–2%.
   - Near-sea hue is 193–217, against 237–276.
   - This is worse than ba86714.
3. **Far sea too light, horizon too soft** [water and sky/grade together].
   - Far sea L\* 41–53, against 28–36.
   - Step 13–20, against 19–30.
4. **Black and white points** [sky/grade].
   - Beliche 11 black point 35, against 2–19 with shade in view (sea-only photos reach 32). Its near sea at L\* 54 is the darkest large area, so the water is part of this.
   - Amado 11 white point 70, against 75–91.
5. **Near-headland haze and light on land** [sky/grade, land].
   - Haze on the headland at about 1 km: Tonel 0.36, Amado 0.47, against 0.56–0.8.
   - The Arrifana cliff at 16:30 is dark and cool (L\* 29, b\* +3); a cliff lit by a low sun reaches b\* +50.
   - Wet sand at Beliche is b\* +1.7, not yet a sky mirror (-4…-5).

## Now in range

- **Sky:** every view passes its cloud class at every height.
- **Toward the sun at Beliche 16:30:** sky C\* 1–3, as the webcam shows.
- **Frame chroma:** 14–18.5.
- **Foam:** texture and clipping.
- **Arrifana cliff:** no longer olive (hue 107 → 82, C\* 5.6).
