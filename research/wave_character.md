> **Correction, 28 Dec 2026, 23:15.** The 27 of 35 below depends on texts from before October 2021. With photos and surely dated new texts only it is 18 of 35, the same as always saying "soft". Beaches add nothing either (761 text reports tried). Only "from 2 m the lip likely throws" stands: 19 of 19 days.

# Does the lip throw? Second version

*28 Dec 2026. 91 beach-days judged from guides' photos, 39 more from dated texts, replayed with the current engine. Test: `python3 engine/character_check.py`.*

**Verdict.** Size decides, nothing else we tried adds to it. Version one (tide over the bank, wind, `hollow`) did not survive the new labels and is gone. The product is one size rule in honest words.

## Rule

Chance that the set waves throw = `s(-1.60 + 2.82 ln(face))`, with our own forecast face. Even odds at 1.8 m.

| Our face | Words | Threw, all days | Threw, after June 2025 |
|---|---|---|---|
| under 1.2 m | soft lip | 9/35, 26% (14-42) | 1/10 |
| 1.2 to 2 m | lip may throw | 20/46, 43% (30-58) | 7/16 |
| 2 m and more | lip likely throws | 10/10 (72-100) | 9/9 |

The word limits were chosen with all days in view. The photos' own sizes give a sharper picture (from 1.7 m, 42 of 48 waves throw). Our forecast size is less exact, so the words are softer.

## Test

Fitted up to 30 June 2025 (56 photo days, 39 text days), tested on 35 later beach-days, 95% intervals:

| | Right | Threw | Soft |
|---|---|---|---|
| **Size, even odds** | 27/35, 77% (61-88) | 10/17 | 17/18 |
| Throws from 1.6 m | 28/35, 80% (64-90) | 11/17 | 17/18 |
| `hollow` | 21/35, 60% (44-74) | 11/17 | 10/18 |
| Never throws | 18/35, 51% (36-67) | 0/17 | 18/18 |
| Beach's usual lip | 15/35, 43% (28-59) | 3/17 | 12/18 |

- Loss against always saying the average: -0.162 (-0.291 to -0.044), so size helps on later days.
- **Over all 91 days, each left out in turn, it is weak:** 61 right against 52 for "never throws", loss -0.022 (-0.102 to +0.073). It names only 12 of 39 throwing days.

**What else helps?** Change in loss when added to size, below zero is better:

| Added | Our size | Photo's own size |
|---|---|---|
| Low tide | +0.011 (0.000 to +0.024) | +0.004 |
| Offshore wind | +0.003 (-0.014 to +0.022) | +0.003 |
| Period | -0.004 (-0.015 to +0.008) | 0.000 |
| `hollow` | +0.002 (-0.003 to +0.008) | -0.009 (-0.027 to +0.008) |
| Offset per beach | -0.008 (-0.023 to +0.007) | -0.006 (-0.017 to +0.003) |

None is distinguishable from nothing, and there is no evidence for a different limit per beach. Labs do find a wind effect ([Douglass & Weggel 1988](https://icce-ojs-tamu.tdl.org/icce/article/download/4253/3934/17899), [Feddersen 2023](https://www.cambridge.org/core/product/4236FD21F9A9EA5AFCF6ED8966B93596/core-reader)); 91 days are too few to see a small one. That slope and Iribarren number fail on a real beach is known ([Weishar & Byrne 1978](https://icce-ojs-tamu.tdl.org/icce/article/download/3282/2946/13988)).

## The real limit is our size

With the photo's own size the same rule gets 77 of 91 right (partly because one eye judged both). With ours, 61. Our sizes follow the photos at 0.74 after June 2025, but only at 0.25 before. It is not a mix-up of days: photo sizes and written reports agree at 0.90.

**28 December, two measured videos:** Zavial 2.9 m, we say 1.9. Cabanas Velhas 1.5 m, we say 1.0. Both a third too low (without diary corrections). On the measured sizes the rule gives 80% for Zavial (it barrelled) and 39% for Cabanas (it was soft).

## In the score

The `hollow` penalty is removed. At equal size, hollow beaches threw no more often, and size already has its own limits for each level. A penalty on the size-based chance was tried at three strengths and gained nothing clear.

| `bench.py 2012-01-01 2025-06-30` | rank | top5 | missed |
|---|---|---|---|
| Current engine | 0.255 | 0.503 | 0.264 |
| **Without the penalty** | 0.246 | 0.515 | 0.233 |
| 15% x chance of throwing | 0.246 | 0.528 | 0.252 |
| 30% | 0.248 | 0.509 | 0.258 |
| 50% | 0.253 | 0.491 | 0.264 |

Change in rank -0.012 to -0.006 (80% range, days resampled). Guides like barrels, so this bench cannot show whether *our group* would miss the penalty.

**Consequences**
- `hollow_weight` in the profile no longer does anything. AGENTS.md still describes it.
- Zavial rises most: 29 December, 10:00, from 6.2 to 8.3 for "advanced". With our size raised by the half the video asks for (2.3 m) it is 1.5. The size decides there, not the lip.

## Not in the product

- **Peel speed, take-off, ride length:** nothing to check them against.
- **Open face** is `shape()` in words. Photos can't test it: only 3 days without a shoulder.
- **Power** is face squared x period in words, a definition.
- **No phrase** under 3 judged beach-days: Arrifana, Luz, Bordeira, Martinhal, Vau (2 each), Amado, Vale Figueiras (1), Arrifana point, Carrapateira left, Ponta Ruiva, Telheiro, Salema (0).
- **Bed slopes** with origin and error are in `out/slopes.json`, unused.

## Limits

Photos show good moments, so throwing is probably rarer than here. A blind second reader agreed on "throws or not" in 32 of 40. Four September days have no stored weather.
