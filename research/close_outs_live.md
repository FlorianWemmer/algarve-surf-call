# Close-outs, counted on live video

Our weakest forecast: on unseen reports the higher risk was said on closing days in 58-61% of comparisons, guessing gives 50%.
Rules written on 29 December 2026 before the first count, after three short looks at Arrifana that morning.

## What counts
- **Wave:** breaks in the picture, and is at least about half as high as the main sets at that time.
- **Closing:** the lip comes down along 50 m or more faster than anybody can ride, 12 m per second or more, and no open shoulder of three seconds is left.
- **Open:** at least one shoulder runs for three seconds or longer in front of the white water.
- **Unclear:** partly outside the picture, hidden by glare, or two waves in one. Counted, not used.
- Main sets and waves in between are counted apart when they can be told apart.

## How
1. Four to five minutes of running video per look, at three fixed times a day. The tide moves by about 50 minutes a day, so all tides come up within a week.
2. Count first, then look at what the forecast said for that hour.
3. By eye, wave by wave, with the 50 m lines and the clock that `research/lab/live/closing.js` draws (`closing.grid`). Its own verdict is not used: on unseen video it called only 1 of 4 closing waves (`lab/live/closing_report.md`). Its list helps to find waves that were missed.
4. Watching only: no recording, no stored pictures (terms of MEO Beachcam).
5. Log: `"source":"cam","live":true,"waves_seen":14,"waves_closed":5`. `shape` stays the overall word: closing from two thirds closed, open below one third.

## Where
Arrifana first, the camera stands still and shows the whole bay. Praia da Rocha and Luz when time allows. Amado's camera turns: by eye only. Beliche, Zavial, Cabanas and Tonel have no camera: only what people report.

## Two kinds
A wave too big for the banks, and a small wave that dumps straight onto the sand. Only the first says something about the limit. The second is logged with `"dumps":true` and counted apart (`close_outs_2.md`: small dumping waves are why the reports looked so bad).

## Looks that settle most (forecast of 29 December, 09:00)
| When | Arrifana | Settles |
|---|---|---|
| 31 Dec 15:00 | 2.0 m, 15 s, low | long period, against 2 January |
| 1 Jan 09:00, 12:00, 15:00 | 2.5 m, 15 s, high, mid, low | the tide: rule says 41, 34, 52%, without tide about 31% each time |
| 2 Jan 15:00 | 1.9 m, 11 s, low | short period: 31% with a period term, 35% without |

## When something changes
- Not before 15 looks at Arrifana on 5 days, with low, mid and high tide each seen on at least 3 days.
- The limits of the beach are then fitted on the first two thirds of the days and must beat the present ones on the last third.
- The sealed reports stay sealed.

## Counts
| Date, time | Beach | Tide | Sets, m | Seen | Closed | Open | Unclear | We said |
|---|---|---|---|---|---|---|---|---|
| 29 Dec, 09:08 | Arrifana | 2.1 m, falling | 1.8 | 5 | 1 | 3 | 1 | 15% |
| 29 Dec, 09:09 | Amado (blind) | 2.1 m, falling | 2.2 | 11 | 3 | 3 | 5 | 25% |
| 29 Dec, 09:17 | Luz (blind), dumps on the sand | 2.0 m, falling | 0.8 | 7 | 4 | 1 | 2 | 8% |
| 29 Dec, 09:20 | Meia Praia (blind) | 2.0 m, falling | 0.8 | 10 | 2 | 2 | 6 | 4% |
| 29 Dec, 09:23 | Praia da Rocha (blind) | 2.0 m, falling | 1.4 | 7 | 4 | 1 | 2 | 10% |
| 29 Dec, 09:27 | Amado (blind) | 1.9 m, falling | 2.5 | 9 | 2 | 3 | 4 | 25% |
| 29 Dec, 09:30 | Praia da Rocha (blind) | 1.9 m, falling | 1.4 | 5 | 3 | 1 | 1 | 10% |
| 29 Dec, 09:33 | Arrifana (blind), both closed ones were main sets | 1.9 m, falling | 2.2 | 9 | 2 | 2 | 5 | 15% |
| **29 Dec, 09:13-09:54** | **Arrifana, every wave of six stretches** | 2.1 to 1.7 m, falling | - | 44 | 6 | 35 | 3 | 15% |
| **29 Dec, 12:50-13:05** | **Arrifana (blind), three stretches** | 0.9 to 1.0 m, just after low | 1.9 | 29 | 5 | 15 | 9 | 40% |
| 29 Dec, 12:50 | Amado (blind), both closed ones were main sets | 0.9 m, just after low | 2.1 | 10 | 2 | 4 | 4 | 41% |
| 29 Dec, 12:52 | Praia da Rocha (blind) | 0.9 m, just after low | 1.1 | 6 | 3 | 1 | 2 | 28% |
| 29 Dec, 12:55 | Luz (blind) | 0.9 m, just after low | 1.0 | 7 | 2 | 4 | 1 | 11% |
| **29 Dec, 16:40-16:55** | **Arrifana, three stretches, 16 waves followed by eye** | 2.4 to 2.5 m, rising | 2.1 | 16 | 1 | 12 | 3 | 22% |
| 29 Dec, 16:45 | Amado (blind) | 2.4 m, rising | 1.7 | 13 | 0 | 8 | 5 | 37% |
| 29 Dec, 16:42 | Meia Praia (blind) | 2.4 m, rising | 0.9 | 11 | 1 | 4 | 6 | 9% |
| 29 Dec, 16:40 | Mareta (blind), breaks close to the sand | 2.4 m, rising | 1.0 | 5 | 3 | 1 | 1 | 2% |
| 30 Dec, 12:53 | Arrifana (blind), all three closed ones were main sets, none on the sand | 0.3 m, low | 1.5 | 7 | 3 | 1 | 3 | 20% |
| 30 Dec, 12:58 | Amado (blind), camera pans, so many unclear | 0.3 m, low | 2.0 | 9 | 0 | 3 | 6 | 23% |
| 30 Dec, 16:40 | Arrifana (blind), lefts peeling 4-6 s, only the inside closed | 2.0 m, rising | 1.7 | 8 | 0 | 6 | 2 | 17% |
| 30 Dec, 16:45 | Amado (blind), camera pans; 1 main set and 2 in between closed on the inner bar, none on the sand; an outer set unclear with a rider escaping | 2.0 m, rising | 2.0 | 7 | 3 | 1 | 3 | 23% |
| 30 Dec, 16:48 | Praia da Rocha (blind), all dumping onto the sand, nothing rideable: the second kind, logged with dumps | 2.0 m, rising | 0.5 | 6 | 6 | 0 | 0 | 24% |
| 31 Dec, 07:45 | Arrifana (blind), first light; the closed one was the front wave of a set on the inner bank, two others closed 35-50 m where peaks met but kept a shoulder | 2.9 m, high | 1.5 | 13 | 1 | 7 | 5 | 18% |
| 31 Dec, 07:54 | Amado (blind), camera pans; both closed ones looked like outer set lines | 2.9 m, high | 1.6 | 7 | 2 | 2 | 3 | 36% |
| **31 Dec, 12:50-12:56** | **Arrifana (blind), all eight closed ones were main sets, white along the whole line-up; the open one a small inside left; size not judged (glare)** | 1.4 m, falling | - | 13 | 8 | 1 | 4 | 35% |
| 31 Dec, 12:56 | Meia Praia (blind), only the west end in view, dumps on the sand: the second kind | 1.4 m, falling | 0.3 | 3 | 3 | 0 | 0 | 3% |
| 31 Dec, 12:59 | Praia da Rocha (blind), shore break along the sand: the second kind | 1.4 m, falling | 0.4 | 6 | 4 | 1 | 1 | 16% |
| **31 Dec, 14:58-15:06** | **Arrifana (blind), planned look: long period (watch.js 14 s) at low tide; every clear wave broke along 200-400 m of the outer and middle bar within 2-8 s, about 6 main sets and 4 in between, soft lips; north end under glare** | 1.3 m, just after low | 1.3 | 15 | 10 | 0 | 5 | 47% (54% after the 12:50 count) |
| **31 Dec, 16:40-16:54** | **Arrifana (blind), rising, two hours after low; of the 8 closed 3 clearly main sets, 5 not told apart; white water joined across the bay in 3-5 s, sets with throwing lips, no shore dump; the open one a small inside left; size weak (no rider standing). Amado (camera into the sun) and Luz (camera on the sky) gave nothing** | 1.7 m, rising | 1.9 | 13 | 8 | 1 | 4 | about 45% (53% at 16:00, 39% at 17:00, after the 15:00 count) |
| 1 Jan, 07:43-07:48 | Arrifana (blind), first light, nobody out; 4 closed were sets, 2 in between that peaked in the middle and closed both ways; the open one a borderline set wave (south shoulder about 4 s); size not logged (no person) | 2.6 m, rising, 1.5 h before high | - | 8 | 6 | 1 | 1 | 57-61% |
| 1 Jan, 07:49-07:51 | Amado (blind), camera turning, spray haze on the outer break; size not logged | 2.6 m, rising | - | 4 | 1 | 1 | 2 | 66-71% |
| **1 Jan, 08:59-09:04** | **Arrifana (blind), planned look at high tide; peaks joined along 150-200 m within about 4 s, probably 3 sets and 1 in between closing; the open one a left at 09:01; nobody out, size not logged (geometry only, 2.2 ± 0.8)** | 2.7 m, high | - | 10 | 4 | 1 | 5 | 44% (41% by the rule, without tide about 31%) |
| 1 Jan, 10:38-10:43 | Arrifana (blind), extra look before leaving time; three set peaks mid-bay peeled south (rights) 4-7 s, the two closed were sets; nobody out, size not logged; frame gaps left 5 unclear | 2.4 m, falling | - | 11 | 2 | 4 | 5 | 48% |
| **1 Jan, 12:50-12:53** | **Arrifana (blind), planned look at mid tide, falling; every wave unclear (no shoulder followed for 3 s), lean mixed: lines broke in two or three places along about 150 m within 3 s, short lefts at the north end; nobody out; not logged as a count** | 1.9 m, falling | - | 6 | 0 | 0 | 6 | 35-40% (34% by the rule) |
| 1 Jan, 12:56-13:01 | Meia Praia (blind), shore break on the sand only: the second kind | 1.9 m, falling | 0.4 | 4 | 1 | 1 | 2 | 7% |
| 1 Jan, 13:02-13:04 | Luz (blind), 7-8 surfers sitting by the rocks; the closed one a set line dumping along the beach | 1.8 m, falling | 0.8 | 3 | 1 | 1 | 1 | 14% |
| **1 Jan, 14:58-15:03** | **Arrifana (blind), planned look at low tide, snapshots 1 s apart; closing: two sets and one in between, mid-bay; open: lefts and rights off the peaks 4-5 s, one with a surfer; 3 out** | 1.3 m, low | 2.0 | 9 | 3 | 4 | 2 | 51% (52% by the rule) |
| 1 Jan, 16:40-16:45 | Arrifana (blind), overcast; two sets joined along more than 50 m within 2-3 s, one in between crumbled along the whole line; both open ones borderline (about 3 s); 2-3 out the back, learners inside; a sample (frame gaps) | 1.6 m, rising | 2.0 | 7 | 3 | 2 | 2 | 59% |
| 1 Jan, 16:46-16:48 | Meia Praia (blind), shore break onto the sand only: the second kind | 1.6 m, rising | 0.4 | 6 | 4 | 0 | 2 | 3% |
| 2 Jan, 12:50-12:52 | Arrifana (blind), the stream stalled after 76 s; one set closed, the rest unclear; not logged as a count | 2.0 m, falling | - | 5 | 1 | 0 | 4 | 41-46% |
| 2 Jan, 12:54-12:57 | Luz (blind), shore break, two short dumps and two small peels; nobody in | 2.0 m, falling | 0.7 | 6 | 0 | 2 | 4 | 8% |
| 2 Jan, 12:57-12:59 | Meia Praia (blind), shore break onto the sand only: the second kind | 2.0 m, falling | 0.4 | 4 | 3 | 0 | 1 | 4% |
| **2 Jan, 14:58-15:03** | **Arrifana (blind), planned look: the swell came at 13 s (watch.js 13.5-14 s), not the short period planned; the five closed were sets, 60-170 m white in 2-4 s; the open ones held a shoulder 4-5 s; camera panned four times; size not judged (no rider standing)** | 1.6 m, falling | - | 13 | 5 | 5 | 3 | 60% |
| 2 Jan, 16:40-16:45 | Arrifana (blind), notes on single waves only for the last 1 min 45 s; the biggest set closed along the whole outer bar in about 3 s, three unclear; nobody rode a wave; not logged as a count | 1.4 m, low | - | 4 | 1 | 0 | 3 | 62% |
| 2 Jan, 16:46-16:50 | Praia da Rocha (blind), thin shore break at the waterline, white along 100 m in 1-2 s: the second kind; nobody in | 1.4 m, low | 0.4 | 10 | 10 | 0 | 0 | 24% (0.8 m) |
| 2 Jan, 16:50-16:55 | Luz (blind), camera moving; breaks 10-30 m off the sand, 2-3 peaks joining in 2-4 s; one left end held 5 s; 6-8 out off the rocks | 1.4 m, low | 0.9 | 7 | 4 | 1 | 2 | 9% (0.7 m) |

29 Dec, 09:08 to 09:10: looks every few seconds, not every wave seen from start to end. The three open ones were waves of normal size, one ran open for more than ten seconds. The closed one was the biggest set of the look. The first script failed and is not used.

**Main sets against waves in between, 09:13 to 09:54:** 4 of 19 main sets closed (21%), 2 of 22 in between (9%). Bigger waves may close more, but these numbers are too small to show it. The remark at 09:08 and 09:33 that the big sets close rested on three waves.
The counter had read our 15% in the table of rules before counting. The next counts start from the rules alone: whoever counts gets only the sections "What counts" and "How".

**Does Arrifana close out at low tide? Partly. 29 Dec, 12:50 to 13:05:** 5 of 20 clear waves closed, 25% (11 to 47), after 15% (7 to 28) in the morning. More, in the direction the tide rule says, but the difference can be chance (p = 0.5). We had said 40%: rather too high, still inside the interval. Main sets 3 of 8, in between 2 of 12. The counter knew neither our number nor the question.
- South and middle of the bay fall in one long section. The ride is the left towards the north, 3 to 10 seconds, and often ends with 40 to 90 m dropping at once. 14 lefts, 1 right.
- Looked at every 2 to 4 seconds, not without a gap: 9 of 29 stayed unclear, and three of the counted ones are borderline.
- "Main set" here was judged by how far out a wave broke, one every 1.5 to 2.5 minutes. That is a wider meaning than in `engine/sets.py` (about 8 minutes), so it is not logged as `set_gap_min`.

**Arrifana, 16:40 to 16:55:** 1 of 13 clear waves closed, 8% (1 to 33); we had said 22%. Rather too kind: three of seven main sets stayed unclear and two more probably closed while nobody looked. The reader saw the provider's number for the open sea by accident, so this one is not marked blind. 11 lefts, 1 right.
**First day together, Arrifana:** 6 of 41 falling from high, 5 of 20 just after low, 1 of 13 rising to high. The order low, mid, high is the one the tide rule expects. One day, one swell: nothing is changed.

**First day together, west against south** (clear waves only, our number weighted by the waves counted):

| | Closed | Said |
|---|---|---|
| Arrifana | 12 of 74, 16% | 23% |
| Amado | 7 of 25, 28% | 33% |
| Luz, Meia Praia, Praia da Rocha, Mareta | 22 of 37, 59% | 10% |

The west fits. On the south coast three of five waves closed and we had said one in ten. Small waves close to the sand (0.8 to 1.4 m), so mostly the second kind, dumping. Meia Praia was the open one (3 of 9). One day in an easterly: nothing is changed, but this is the miss to watch first tomorrow.

**31 December, Arrifana through the day** (all blind, live):

| Time | Tide | Closed of clear | Said |
|---|---|---|---|
| 07:45 | 2.9 m, high | 1 of 8 | 18% |
| 12:50 | 1.4 m, falling | 8 of 9 | 35% |
| 14:58 | 1.3 m, low | 10 of 10 | 47% |
| 16:40 | 1.7 m, rising | 8 of 9 | about 45% |

Open at high tide, closed from mid tide falling through low and back up to mid. On 29 and 30 December the same bay closed on 17 of 88 clear waves over all tides. What differs is the swell: 13 to 14 s on watch.js and a new long pulse arriving. The beach's limit says the opposite of today about high tide (0.86 of mid at high, 0.69 at low): high was the open hour. The morning call put the advanced session at 11:00 to 13:00, into the closing hours; the check from the sand would have caught it; the only open look of the day was at high tide before 08:00. Nothing is changed (12 looks on 3 days, the rule above wants 15 on 5); the looks on 1 January at 09:00, 12:00 and 15:00 are the ones for the tide.

**1 January, the three planned tide looks** (swell 2.5 to 3.7 m at 15 to 16.5 s, blind, live):

| Look | Tide | Closed of clear | Rule | Page at the time |
|---|---|---|---|---|
| 09:00 | high | 4 of 5 | 41% | 44% |
| 12:50 | mid, falling | none clear (6 unclear) | 34% | 35-40% |
| 15:00 | low | 3 of 7 | 52% | 51% |

Extra looks: 07:45, rising to high, 6 of 7; 10:40, falling, 2 of 6; 16:40, rising, 3 of 5 (we said 59%). High tide was the worst hour today, while on 31 December it was the only open one. The tide shape of the limit (low worst, mid best) fits neither day. Both days say more about size and swell than about the tide: today bigger and longer at high tide, yesterday a long pulse arriving from midday. The mid-tide look gave no count, so the question stays open. Arrifana now has 17 counted looks on 4 days; the rule above wants 5 days, so nothing changes before tomorrow evening.

**2 January, the planned short-period look** (Arrifana 15:00, blind, live):

| Look | Tide | Swell | Closed of clear | Said |
|---|---|---|---|---|
| 31 Dec 14:58 | 1.3 m, just after low | 2.6 m, 16 s, 329°, wind across | 10 of 10 | 47% |
| 2 Jan 14:58 | 1.6 m, falling, low at 16:40 | 3.3 m, 13 s, 320°, wind onshore | 5 of 10 | 60% |

The short period did not come: on 29 December the forecast had 1.9 m at 11 s for this hour, the day brought 3.3 m at 13 s, and on the water watch.js measured 13.5-14 s, as on 31 December (14 s). So this look does not test the period term. Same hour, the same period on the water, half as many closed: 31 December had a new long pulse arriving, today the swell was steady. 5 of 10 fits 60% about as well as 35% (likelihood 0.20 against 0.15), so nothing changes. Arrifana has 18 counted looks on 5 days; whether each tide was seen on 3 days is checked in the evening review.

## Same day: a test written down on 31 December 2026, evening, before the data
After three looks that saw Arrifana closing (26 of 28 clear waves), the page still said 47% for 17:00. Two choices hold it back: `DAY_SD` 0.15 in `engine/learn.py` (how far one day may move the limit) and `DAY_HALF` 3 h in `engine/model.py` (how fast it fades).
- **Candidate:** `DAY_SD` 0.35, nothing else changed.
- **Judged on:** every counted live look from 1 January 2027 on that has, the same day and at the same beach, an earlier counted look that closed out (`learn.closed_out`). Each is predicted from the earlier looks of that day only, with 0.15 and with 0.35. Score: the binomial log-likelihood of its clear waves (closed of closed plus open), with the same `ALIKE` discount as the learning.
- **Decided** after at least 8 such looks on at least 3 days: 0.35 goes in if its total is better and it is better on at least two of three days, otherwise 0.15 stays. 29 to 31 December found the idea and do not count.
- **Tally, 1 January:** 4 such looks on 1 day, all Arrifana after the closing one at 07:45: 09:00, 10:40, 15:00 and 16:40. Not scored until the sample is complete.
- **Tally, 2 January, 15:00:** none new; the 12:50 look gave no count, so no earlier closed-out look that day.
