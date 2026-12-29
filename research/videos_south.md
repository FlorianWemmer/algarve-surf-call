# Dated surf videos, Sagres to Rocha: how to use them

77 sessions from 76 public YouTube clips, 2014 to 2026, 64 of them November to March. 60 have a size, 40 a certain date. **Test the model on the 26 with `use_for_test: true`** (certain date and a rider as scale).

## How it was measured
I looked at still pictures at chosen moments, not whole clips. The rider gives the scale; crest to trough times 0.8 is the face.

- `size_basis`: 35 sizes rest on three or more readings, 12 on one or two, 13 on the eye, the horizon or a flat sea.
- `face_main_m` is my judgement from the readings, usually below the two biggest.
- Rider height is a guess by posture, 1.0 to 1.6 m.
- Speed, tide and wind come from pictures; surfers are the most heads in one picture.
- Close-out share is empty: no raw clip allowed an honest count.
- Ride length is timed for ten sessions only.

## Second measurement
Ten sessions again, on other pictures, often a second away in the same ride. I knew the first values, so this is not blind.

- Two biggest readings against two biggest: 0.24 m apart on average, no lean.
- Against `face_main_m`: 0.29 m apart, second value 0.25 m higher on average, worst 0.76 m (Tonel, 6 Jan 2023).

## Known leans
- Most clips are edited and show the better waves. Only 8 are raw, 7 of them under three minutes.
- Cliff cameras (Tonel, Porto de Mos) make waves look bigger. Four sessions are corrected by eye.
- 37 dates are ranges. One French trip (`bug-` ids) fits three different weeks in late 2022.
- The 24 Dec 2021 clip names no beach; I recognised Zavial by the headland.

## Independence
I looked up no forecast, buoy or rating, but some clips name the swell:

- One December 2026 clip prints swell numbers; I left it out.
- Tonel March 2024 and Mareta February 2026 speak about it; both carry no size.
- Three descriptions mention swell in words, read before measuring (`independence` field). Only Zavial, 24 Dec 2021, is in the test set.

## Set timing (two clips)
- Zavial, February 2020: a wave on the outer line about every 12 s, groups of 4 to 5. Too short for set gaps.
- Luz, November 2020: 21 minutes by brightness of the outer line. Bigger waves about every 2.4 minutes, gaps 68 to 225 s.

## Paddling out (as seen from the beach)
- **Mareta, big day:** current runs right to left, about 150 m in a minute (stated).
- **Tonel:** the rip right of the big rock carries you out, then pulls behind the rock towards it (stated).
- **Zavial point, small day:** in over the stones by the headland, on the right.
- **Zavial beach, 2020:** quieter strip under the headland, on the right.

## Gaps
Nothing usable for Salema and Vau. One session each for Cabanas Velhas, Meia Praia and Porto de Mos. Few small days: 13 under 1.3 m.
