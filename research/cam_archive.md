# 583 webcam pictures, read by eye before looking at any forecast

`cam_archive.json`: date, time, spot, size of the set waves, closing out (0 open, 1 partly, 2 total), white water, surface, people, confidence, `reader` (A, B, C: three separate readings, each with its own eye for size). Feb 2023 to 28 Dec 2026, from the public players' day, month, year and lifetime views.

| Beach | Days with weather | What it changed |
|---|---|---|
| Arrifana | 75 | size right as it was; closes out later than the guides say |
| Amado | 60 | the same |
| Luz | 55 | a little smaller |
| Mareta | 53 | right as it was |
| Praia da Rocha | 41 | up from a pure guess |
| Meia Praia | 34 | smaller than the first, few pictures suggested |
| Martinhal | 26 | up from a pure guess |

- One reading is good to about 25%, each reader and camera to about 20%. Under 0.5 m and over 4 m are guesses.
- **Total close-outs depend on size.** Even odds at a predicted 3.2 m at Arrifana and 4.3 m at Amado. Many close-outs with open parts in between are the normal state of both.
- **Tide at Arrifana:** the first set said low tide is much worse than mid tide (12 of 27 pictures against 0 of 13). New days don't confirm it by themselves (4 of 8 against 2 of 5 in real surf). All days together: 15 of 30 against 1 of 16 at 1 to 2.6 m. It counts, but only in part.
- **Period:** in the south and at Sagres, long-period swell arrives smaller than we said and short-period swell bigger: 14% per 3 seconds (10 to 18%). Learned from the cams alone, it also improved the guides' reports. We use 10%.
- **North-west swell:** the guides' reports suggest we say too little (+26% per 20 degrees), ordinary days on the cams don't (+6%, -2 to +14%). Guides write about good days. Not used.
- Beliche is too far from its camera to judge.

94 of these days use a coarser swell archive until their own weather is on file.

To see a picture again: `https://webcams.windy.com/webcams/public/embed/player/<id>/day` (or `/month`, `/year`, `/lifetime`), ids in `engine/cams.json`, then step to the date.
