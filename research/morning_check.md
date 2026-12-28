# What the gap to the webcams consists of, and what a look in the morning is worth

334 webcam readings on days with weather, each reader on his own scale (28 Dec 2026).

- **Reading one picture** scatters by 0.18 (log), from 31 pairs of readings of the same beach within 1.5 hours. Alone that looks like a 15% miss.
- **The model itself** is typically 22% off: 16 to 18% on the west coast, 25 to 27% in the south. The 32% in `statistics_audit.md` is both together.
- **44% of the model's variance is shared by all beaches on a day.** It is not the weather archive: days with their own forecast show the same.
- **It lasts one day**: correlation with other beaches 0.18 a day later, nothing after two days.

| Known in the morning | Typical miss at the other beaches |
|---|---|
| nothing | 19% |
| at least three other beaches seen | 15% |
| everything seen the day before (all days) | 21% to 20% |

So: from three beaches on, `engine/learn.py` (`shared_day`) moves the whole coast for that day, by half to three quarters of what was seen, and by 40% of that the day after. Whole days were left out in the test. Three beaches or more on 107 beach-days only, so the size of the gain is uncertain.
