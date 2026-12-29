# Two versions of the size model, decided by days that had not happened yet

`old` is what the app shows. `new` learns sizes, ranges and the daily correction from all 924 old sightings at once (`research/fusion.md`), with webcams at half weight.

On past weeks left out, `new` was about 3% closer on webcams (gain 1.5 to 4.1) and on reports of ordinary days (0.5 to 6.2), equal on films (-3.6 to 3.1), and no better at choosing the beach. Its ranges fit better. It says a third less than `old` at Cabanas Velhas and Beliche from 30 December on, where our own two days were bigger than both.

Both forecasts were saved here on 29 December at 01:22, for five days. Rule, written before the first of these days:

1. Compare with every size seen from 29 December on: videos first, then eyes, then webcams, one value per beach and day.
2. `new` replaces `old` if its typical miss is not larger, on at least 25 beach-days, and it does not miss Cabanas, Zavial and Beliche by more than `old` does.
3. The sealed half of the reports is opened once, for the version that wins.

Changed on 29 December after five beach-days: among webcam readings the blind ones come first, because readings by somebody who knew the forecast turned out to lie too close to it. This was seen before the change; it does not favour either version on purpose.

From the night of 29 December every update saves both forecasts by itself (`shared/forecasts`, key `new`). `python3 engine/two_sizes.py` applies rules 1 and 2. The last double forecast made before a look counts, so both versions may learn from earlier looks.

A third idea, a wave simulation from the open sea to the beach, was tested the same night and not adopted (`research/simulation.md`): equal on webcams (-0.003, -0.013 to 0.006), worse on old reports (+0.031, 0.007 to 0.057).
