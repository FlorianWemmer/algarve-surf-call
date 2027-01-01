# What the gap to the webcams consists of, and what a look in the morning is worth

334 webcam readings on days with weather, each reader on his own scale (28 Dec 2026).

- **Reading one picture** scatters by 0.18 (log), from 31 pairs of readings of the same beach within 1.5 hours. Alone that looks like a 15% miss.
- **The model itself** is typically 22% off: 16 to 18% on the west coast, 25 to 27% in the south. The 32% in `statistics_audit.md` is both together.
- **44% of the model's variance is shared by all beaches on a day.** It is not the weather archive: days with their own forecast show the same.
- **It lasts one day**: correlation with other beaches 0.18 a day later, nothing after two days.

**Checked again on 29 Dec, 00:10, after Lorenz's agent found two flaws**: the level of each beach and reader had been fitted with the test day included, and "same day" is not "earlier the same day". Now whole days are left out of everything (`python3 research/lab/judge/morning_check.py`):

| Known | Beach-days | Typical miss | Gain in points |
|---|---|---|---|
| three other beaches, same day | 107 on 20 days | 21.1% to 15.8% | 5.0 (-0.6 to 9.8) |
| three other beaches, seen earlier that day | 45 on 17 days | 27.6% to 20.6% | 6.8 (-0.2 to 13.4) |

Both intervals just touch zero: **likely, not proven.** It stays in use with a cautious weight, because it is cheap, limited to a factor of 1.4 and fades after a day. From three beaches on, `engine/learn.py` (`shared_day`) moves the whole coast for that day, by half to three quarters of what was seen, and by 40% of that the day after.

**One factor for the whole coast, or one per side? (29 Dec, 13:00)** At midday Rocha and Luz were bigger than the bare model, Amado smaller, so a split looked tempting. On 115 beach-days (22 days) it does not help: typical error (log) 0.276 as it is, 0.281 with only the own side, 0.276 with the other side at a third, 0.280 with the median. Beaches of the same side move together a little more (0.35 against 0.17, intervals overlap). Nothing changed. `python3 research/lab/judge/coasts.py`

**A beach's own reading wins (30 Dec).** At 08:00 0.3 m at Luz (one still, a tenth of the beach) and 0.5 at Rocha set the coast factor to x0.90, which took Amado from 2.0 to 1.8 m and Arrifana from 1.48 to 1.34, while both had just been read at 2.2 and 1.5 on live video. Now (`learn.coast()`) a beach seen that day gets the factor of the other beaches only, and only as far as it pulls towards its own reading, never past or against it. Beaches nobody saw keep the factor as it was, so its purpose stays. One factor per side is still not supported (above). Replay on 28 to 30 Dec, six cut-offs, later looks at beaches seen before: typical miss (log) .275 to .271 on 33 looks, .321 to .317 on 17 others (`research/lab/judge/same_day_replay_own.py`). Small, few days.

**Shore-break readings set the coast factor (1 Jan 2027). Written down that evening, before the next morning's looks.**
- **What happened:** at 07:55 to 07:57 three stills set the coast factor to its floor, x0.70, for every beach: Luz 0.4, Meia Praia 0.3 and Praia da Rocha 0.3. All three were taken within an hour and a quarter of high tide, and two were logged as shore break only (`dumps`).
- **Arrifana:** came in at x0.8 of the forecast before midnight (2.0 m). The cut helped.
- **Beliche:** about x0.63 (1.0 m by Florian). The cut helped.
- **Cabanas Velhas:** 1.5 m, open and excellent for Florian, against 1.56 before midnight and 1.08 after the cut. The cut hurt: it moved the advanced pick away from the best session of the day.
- **Candidate:** `shared_day` ignores readings logged as `dumps`. A shore break measures the sand at that tide, not the swell. With this rule, on 1 January only Luz would have counted, and with fewer than three beaches there would have been no coast factor.
- **Judged on new days:** every morning with at least three sized readings before 10:00, at least one of them `dumps`. The factor with and without them is compared against the same day's later readings at other beaches (people first, blind cameras second), by the median of |log(seen / said)|.
- **Decided** after at least 5 such mornings. It goes in if it is better on at least 3 of them and in total. 1 January found the idea and does not count.
