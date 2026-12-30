# Are the stated odds right? (30 December 2026)

**Changed.** `model.honest()` pulled every chance halfway towards 4 in 10 good and 3 in 10 wasted. On hours the engine itself calls hopeless the page therefore said about 2 in 10 good where about 1 in 100 came true. The pull now fades out below a 15% chance of a good session (above 85% wasted). Where the call is open, and at the top, nothing changes.

Webcam days of the tune and dev weeks (to Oct 2026, 281 beach-days, 79 weeks). "Came" is the share of good sessions the size read on the webcam gives, with the reading's noise allowed for. Brier score: lower is better. Brackets: 95%, weeks resampled.

| Hours the page shows | n | Came | Said before | Said now | Brier before → now |
|---|---|---|---|---|---|
| Beginner | 86 | 21% | 31% | 22% | 0.082 → 0.063 |
| Intermediate | 70 | 17% | 31% | 23% | 0.079 → 0.062 |
| Advanced | 70 | 15% | 30% | 23% | 0.065 → 0.048 |
| Expert | 35 | 15% | 26% | 15% | 0.056 → 0.032 |

- Gain on those hours: +0.017 to +0.023 per level, every interval above zero. On all hours +0.030 to +0.037.
- Open hours (our own chance 15% or more) and the top band (4 in 10 or more): identical to before by construction. On these the engine's raw odds would have been bolder and no better, for beginners slightly worse.
- Stating the engine's raw odds everywhere scores the same as this rule on all hours (differences within ±0.006). It was not taken because it is bolder exactly where the top picks stand.
- The final period was not opened for this. Three variants were judged: as before, raw, and this one. The 15% line was the skeptic's definition of an open hour, set before the test. No parameter was fitted.
- Not solved: wasted sessions. On the hours the page shows, 35 to 45% were wasted and we say about 3 in 10. Neither skip rule tried tonight lowered that (`research/big_search.md`); the check from the sand with a plan B (`engine/gate.py`) is the present answer.

`python3 research/lab/odds/test.py`, table in `research/lab/odds/table.json` (what the engine said and what the webcam reading gives, built from `research/cam_archive.json`).
