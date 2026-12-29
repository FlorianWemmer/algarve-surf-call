# Close-outs at Arrifana by script: helper yes, judge no

**The script finds the waves, but it can not be trusted to call a close-out.** On video it had not seen (09:43 and 09:51, 29 Dec 2026) it got 12 of 12 open waves right and 1 of 4 closing ones. That is 13 of 16; always saying "open" gives 12 of 16. Count by eye.

## Against the eye
| | open, right | open, wrong | closing, right | closing, called open | closing, missed |
|---|---|---|---|---|---|
| Test: 2 stretches, script frozen, eye written first | 12 | 0 | 1 | 2 | 1 |
| Development: 4 stretches, used for tuning | 27 | 1 | 3 | 0 | 0 |

- 6 more waves were unclear to me; the script called 4 open and 2 closing. 3 waves of stretch 1 have no numbers. Together 56 waves.
- Seconds of open shoulder: correlation with the eye 0.41 in the test (15 waves), 0.60 in development. Not a measurement yet.
- False alarms in the test: 1 (white water near the beach). In the four development stretches the script lists 18 more waves I did not write down; I can not say which of us is right.
- Weak spots of this proof: only 4 closing waves in the test, one of them borderline (6a); stretch 1 was not blind; beach positions in stretches 1 and 2 were added after I had seen the script's output; I matched waves generously (same time, same part of the beach).

## Why it fails
Foam of the wave before hides the moment a place turns white (seen at 135-155 m and 265-285 m along the beach). That place then seems to break seconds later, and this looks like an open shoulder (5e, 6a). Two other ways to set the brightness limits made it worse. More tuning on these few closing waves would only fit them.

## Not tested
- Other light: only sun from 09:12 to 09:54. No grey light, glare, rain or afternoon.
- Other tides: only falling, about 2.1 to 1.7 m in our table.
- Small waves: below half the main sets, on old foam, it missed 1 of 9 judged and called 1 open wave closing. Beyond 350 m along the beach it does not judge.

## By eye, four minutes (use this)
1. `closing.grid(closing.ARRIFANA, h)` draws lines every 50 m and the seconds over the running video. h = 50.4 minus the tide in our table.
2. Per wave note: second of the first white, second when the last dark gap of the face is gone, where that gap was.
3. Open: one gap or end stayed dark for 3 s or more while the white ran into it. Closing: 50 m or more fell at 12 m/s or faster and no such gap was left. 2.5 to 3.5 s: write "borderline".
4. Leave out waves below half the main sets. Only then run `closing.result()`: use its list to find waves you missed, not to change a verdict.

## By eye today, without small waves
| Clock | Open | Closing | Unclear |
|---|---|---|---|
| 09:13-09:15 | 5 | 1 | 0 |
| 09:20-09:22 | 6 | 0 | 1 |
| 09:27-09:30 | 5 | 0 | 1 |
| 09:36-09:39 | 9 | 2 | 1 |
| 09:44-09:45 | 5 | 2 | 0 |
| 09:52-09:54 | 5 | 1 | 0 |

6 of 41 clear waves closed (15%). One morning at one tide, stretches minutes apart, so this is one look, not six.
