# How far can the call be trusted?

28 Dec 2026. Simulated on 276 stored days and 165 ordinary December and January days (2021-26). Assumed errors: sets, typical gap 25% on the west coast and 33-37% on sheltered beaches; wind 5 km/h, 1.2 h, 20°. Sources: `learn.py`, old reports, webcam readings; the wind figures are my estimate.

**Verdict.** The choice of beach is already close to the best possible. What was wrong is the certainty, and the missing rule for when it fails. Both are now in the code.

## 1. Fragility

Ordinary winter days, all errors together:

| | Beginner | Advanced | Expert |
|---|---|---|---|
| Another beach would have been first | 50% | 68% | 66% |
| Score promised / delivered | 6.3 / 4.9 | 6.1 / 3.9 | 6.6 / 4.9 |
| Sessions under 3 (wasted) | 23% | 36% | 23% |
| Points lost against hindsight | 1.5 | 2.1 | 1.7 |

One error at a time, advanced:

| Error | First pick changes | Points lost |
|---|---|---|
| Size, per coast and beach | 61% | 1.7 |
| Size, shared | 31% | 0.4 |
| Wind speed / timing / direction | 15 / 10 / 14% | under 0.1 each |
| Tide / close-out limit | 10 / 9% | 0.1 each |
| Swell direction ±10° (stored days) | 25-33% | 0.3 |
| Swell period ±12% (stored days) | 26-44% | 0.3-0.5 |

**Cliffs.** Sets 25% bigger cost "advanced" 1.6 points on average and push 23% of picks under 3. Steepest: the power limit, then the beach's maximum size (for experts the latter).

**Too often:** Cabanas Velhas, first for advanced on 25% of days, although our first look found it 40% smaller than forecast. Carrapateira left, first for experts on 24%, with no dated report in our files.
**Never:** Porto de Mós, although reports show 13 good school sessions there.

## 2. Which rule picks best?

| Rule (ordinary days) | Beginner | Advanced | Expert |
|---|---|---|---|
| Now | 4.54 | 3.56 | 4.66 |
| Highest average score | 4.59 | 3.63 | 4.85 |
| Highest chance of 6 or more | 4.45 | 3.44 | 4.73 |
| Average, half weight on a good neighbour | 4.57 | 3.58 | 4.82 |

Delivered score minus drive. The simulation takes the model's idea of a good wave as true.

Real choices don't back a change. By average score the beach a guide chose ranks lower: 22.3% from the top against 20.3% (163 sessions to June 2025, difference 2.1 ± 0.7). The 46 later ones show no clear difference. Of 16 usable `chose_instead` pairs the present order gets 12 right, the average 11, the chance of 6+ 7.5. **Order not changed.**

**Shipped instead:** the call only changes when another beach is 0.5 points better. With update-sized noise, changes fall from 23% to 9% for advanced, at a cost of 0.03 points.

## 3. Odds

`model.odds()` replays the session 100 times with our usual misses.

Test on 166 webcam pictures (60 days, not picked for good surf). Event: sets 1.2-2.3 m, clean, no total close-out.

| Said | 4% | 16% | 33% | 46% | 62% |
|---|---|---|---|---|---|
| Came true | 6% | 14% | 55% | 47% | 62% |

Squared miss: odds 0.148, plain yes/no 0.265, always saying the average 0.206. Skill 0.28 (90%: 0.19 to 0.36), 0.24-0.26 with beach factors moved 15%. For Arrifana alone 0.14 (-0.04 to 0.30).

**How far that goes:**
- "8 in 10" is untested: no picture reached it.
- A *score* of 6 or more has only been checked in simulation. There, 67% said means 80% if our errors are 0.7 times as big as assumed and 47% if 1.4 times.
- Beach factors and close-out limits were partly tuned on these same pictures.

## 4. Plan B

| Simulated, 15% eyeballing error | Beginner | Advanced | Expert |
|---|---|---|---|
| Wasted, staying put | 22% | 37% | 24% |
| Wasted, with the rule | 16% | 28% | 19% |
| Points gained | +0.22 | +0.18 | +0.25 |

- **Rule:** if sets are outside the range that still scores 3, or it closes out or is blown out, go to the best beach for the rest of the day, counting the drive from there.
- Looking at the cam first adds 0.01 to 0.08.
- Leave when it is bad (under 3), not when it is ordinary: leaving under 5 loses points for advanced.
- Forcing another coast is worse (-0.12 for advanced). Misses belong mostly to single beaches, so any other beach is a fresh chance.
- Today's second pick, re-timed, is nearly as good (3.84 against 3.86). The gain comes from the trigger, and only against a group that would have stayed.

## 5. Timing

- Half the windows last two hours. Starting an hour early costs 0.2-0.35 points in simulation.
- **Not confirmed by reality:** 40% of 122 timed good sessions fall inside our window, chance gives 39%. Guides keep school hours.
- The group surfed 16:00-17:30 both days. Our windows stop at 17:00.

## 6. What a guide would add

Crowds (Beliche and Mareta were "very crowded"), a plain "rest day" when half the versions are wasted, the state of the Arrifana road.

## Changed

- `engine/model.py`: `session`, `odds`, `works`.
- `engine/build.py`: new fields `odds`, `works`, `plan_b` per level; the 0.5 margin; text output. Fixed: wind words changed at random between runs when two directions tied.
- Old fields: same numbers, picks and hours on all 15 days. `bench.py` identical, build 1.9 s, runs on Python 3.9. The page doesn't show the new fields yet.
