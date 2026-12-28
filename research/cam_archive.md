# 179 webcam pictures, read by eye before looking at any forecast

`cam_archive.json`: date, time, spot, size of the set waves, closing out (0 open, 1 partly, 2 total), white water, surface, people in the water, confidence. 30 Dec 2025 to 28 Dec 2026, seven beaches, from the players' 24-hour, 30-day and 12-month views.

| Beach | Days | Seen / said by the old model | Correlation |
|---|---|---|---|
| Arrifana | 46 | 0.98 | 0.77 |
| Amado | 39 | 0.84 | 0.83 |
| Praia da Rocha | 27 | 1.27 | 0.81 |
| Mareta | 16 | 0.78 | 0.43 |
| Luz | 10 | 1.21 | 0.75 |
| Monte Clérigo (not in the model) | 10 | 0.89 of Vale Figueira | 0.96 |
| Meia Praia | 7 | 1.45 | 0.78 |

- One reading is good to about 25%, and each camera's scale to about 20%. Under 0.5 m and over 4 m are guesses. Hourly readings of one beach scatter by 7 to 25%: average several.
- **Total close-outs at Arrifana:** 12 of 27 pictures in the low third of the tide, 0 of 13 in the middle, 6 of 15 in the high third.
- **Amado:** 5 of 6 above 4 m predicted, 9 of 38 below. **Rocha:** 7 of 12 at low tide, 2 of 16 otherwise, whatever the size.
- People were counted almost only between 10:00 and 12:00.

To see a picture again: `https://webcams.windy.com/webcams/public/embed/player/<id>/day` (or `/month`, `/year`), ids in `engine/cams.json`, then step to the date.
