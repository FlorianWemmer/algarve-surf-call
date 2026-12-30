# Can we predict close-outs better? 29 December 2026

**No. Nothing we have beats the present rule, so there is no patch.** At Arrifana and Amado the rule already works. The 58-61% on the reports comes mostly from small waves dumping on the sand, which a rule about size cannot catch.

Brackets: 95%, whole weeks resampled. "Pairs": how often the closing scene gets the higher risk, 50% is chance.

## Where the present rule stands
| Labels | Closing / not | Pairs |
|---|---|---|
| Arrifana and Amado stills, as shipped (its limits were fitted on these) | 53 / 152 | 81% [74-88] |
| same, limits fitted on other weeks only | 53 / 152 | 80% [74-87] |
| same, size alone / beach average | | 79% [72-87] / 50% |
| Reports, open half, closing against open | 48 / 19 | 61% [47-73] |
| - waves reported at 1.2 m or more (split chosen afterwards) | 27 / 8 | 81% [64-94] |
| - waves reported under 1.2 m | 17 / 9 | 35% [11-66] |
| South and Sagres stills | 82 / 104 | 39% [28-51] |

Stated against real, limits from other weeks: 6% said, 5% came; 15%, 16%; 28%, 31%; 44%, 38%; 68%, 63%. Good at these two beaches, not checked elsewhere.

## How good are the labels?
- No picture had been read twice. I read 40 again (20 Arrifana, 20 Amado, old label hidden, but I knew the mix): "total close-out or not" agreed on 34. Kappa 0.61 [0.31-0.89], 0 is chance. Both readers are AI and may share mistakes.
- **One still is one moment.** Pictures of one beach up to an hour apart: 13 of 26 pairs changed between total and not, no better than chance. 18 of the pairs are from 28 December.
- White water across the bay can be a wave that peeled first. On 28 December, 15:57, surfers sit unbothered outside such a line.
- If the stated risk were exactly right, single stills would give 77% [70-84] of pairs. We get 81%. **More stills of these two beaches cannot show an improvement.**

## Tried: 48 candidates on Arrifana and Amado, added to size
| Candidate | Change in pairs | Verdict |
|---|---|---|
| Longer period lowers the limit, x (12 / period)^0.94 | +1.6 points [-1.3, +3.4] over the rule | best one, not proven; on the reports -3 [-6, 0] |
| Angle, signed angle, peel speed, share above 12 m/s | -1 to +1 | nothing |
| Crossing swells, second swell, crest length | -1 to +2 | nothing |
| Bars from the December sea floor: crest carried over the real bed, 8 measures at 2 breaking depths | -1 to +1 | nothing; sand moves, labels span 4 years |
| Low and high tide | Arrifana +5 [-2, +15], Amado +1 [-3, +5] | in the rule already, keep; not proven |
| Rising or falling, offshore, onshore, side wind, season, hour | -1 to +1 | nothing |
| Storms 3, 10, 30 days before; what was seen days earlier | -1 to 0; no memory | nothing |

Luck test on 35 of them: with meaningless numbers the best one looks as good as our best in 8% of tries. Rocha: 10 of 21 stills close at low tide, 1 of 8 at mid, 5 of 18 at high. Low tide alone gives 69% [52-92] of pairs, but the loss is not clearly better. Not used.

## The second kind: small waves dumping on the sand
- 50 of the 63 "total close-outs" one reader noted in the south and at Sagres were "shore dump only", mostly under 1 m.
- Chance = 1 / (1 + (our face / 0.73 m)^2.2). In weeks left out it tells dumping from proper surf in 80% [73-89] of pairs.
- Added to the rule, the reports go from 60 to 70%: +10 points [-8, +27], not proven. The guides' texts get worse, from 84 to 64%: -19 points [-34, -5]. We saw Mareta open and fun at 0.5 m on 27 December. **Not switched on.**
- Do count it apart: "dumps on the sand" is not "too big for the banks".

## Found on the way: a lopsided start in `learn.limits()`
Logging any shape raises that beach's limit by about 10% before the evidence counts: the average runs over an even grid, not over its logarithm. One close-out still at Arrifana (2 m) *raises* the limit by 5%; it should lower it by 4%. Today all six learned limits are 7 to 10% too high.
Repair, tested in my copy only: divide the starting weights by `m`, and return `exp(sum(log(m) * x) / sum(w))`.
The function also ignores `waves_seen` and `waves_closed`: 5 of 14 waves says far more than one word.

## What live video can settle, and when (Arrifana, this morning's forecast)
| When | Size, period, tide | Rule | With period | Without tide |
|---|---|---|---|---|
| 31 Dec 15:00 | 2.0 m, 15 s, low | 41% | 53% | 22% |
| 1 Jan 09:00 | 2.5 m, 15 s, high | 41% | 53% | 32% |
| 1 Jan 12:00 | 2.5 m, 15 s, mid | 34% | 46% | 32% |
| 1 Jan 15:00 | 2.4 m, 15 s, low | 52% | 64% | 30% |
| 2 Jan 15:00 | 1.9 m, 11 s, low | 35% | 31% | 20% |

Simulated week, three looks a day of 15 waves: size limit to about 12%, low-tide factor to 17%, period only roughly (0.94 +-0.5). So the limit in a week, tide in one to two, period needs several more swells. Scripts: `closeouts2/work/`. The sealed half was not copied or opened.

## Seen closing today (30 December 2026)
On 30 Dec the advanced call kept Amado first after a blind live look at 07:59 (2.2 m, 2 of 3 clear waves closed, 4 unclear, nobody in). Now `learn.same_day()` lowers a beach's limit for the rest of that day when people or running video saw it close out: the word "closing", or two thirds of the clear waves counted. Mixed stays unpunished, stills and waves dumping on the sand do not start it. Every shaped look of that beach and day counts, so a later open one pulls it back. `model.today()` lets it fade: half gone after 3 hours, gone with a change of about a third of the tide range, and once sets are clearly smaller; at that size and bigger it holds.

**The evidence is weak, so the effect is small** (`DAY_SD` .15, the lasting limit has already taken most of the look). `python3 research/lab/judge/same_day_replay_pairs.py`: 5 beach-days seen closing before noon with a later look, 3 stayed mostly closing (Mareta 28 Dec, Rocha 29 Dec, Monte Clérigo 28 Dec), 2 did not (Arrifana and Amado, 28 Dec). Only one of them started from live video (Rocha, 29 Dec: 4 of 5, then 3 of 4 at 12:52). Later looks of the same beach and day closed in 20 of 47 after a close-out, 41 of 149 otherwise; mostly stills from 28 Dec, not independent. On Amado itself it is -3% on the limit today. `python3 research/lab/judge/same_day_replay_own.py`, six cut-offs on 28 to 30 Dec: close-out log-likelihood of 25 later looks -98.8 to -97.5. A direction, no proof. `engine/proof.py` cannot judge this: it scores the model without learning.
