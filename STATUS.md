# Render farm

Written 2027-01-02 19:18 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:18 | 168 GB | 39 %, 35 % | working |

## Running (5)

- **000-sealight-cut6-check** 1 of 1, checks, since 19:16, mac-metal-ae13
- **000-0102-strip-118** 4 of 6, pictures, since 19:16, mac-metal-ae13
- **0102-veil-ends5** 1 of 14, pictures, since 19:16, mac-metal-ae13
- **0102-camera-body3** 15 of 28, pictures, since 19:16, mac-metal-ae13
- **0102-white-weld12** 1 of 5, pictures, since 19:16, mac-metal-ae13

## Waiting (7), in order

1. 0102-smooth-rim4: 6 pictures
2. 0102-wedge-pass2: 8 pictures
3. 0102-lip-edge8: 16 pictures
4. 0102-veil-stay2: 12 pictures
5. 0102-lip-read8: 6 pictures
6. 0102-camera-time2: 6 pictures, exclusive
7. 0102-lip-risk8: 12 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-time1 | 01-02 19:16 | 90 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 27.9 s | numbers, pictures here |
| 000-0102-strip-117 | 01-02 19:15 | 21 s | 3/3 ok, JOBS 5, adapter apple/metal-3, render mean 6.0 s | numbers, pictures here |
| 0102-crater-check-0a24559e | 01-02 19:15 | 87 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-0a24559e ok | yes |
| 0102-strip-116 | 01-02 19:14 | 90 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 13.4 s | numbers, pictures here |
| 0102-lip-risk7 | 01-02 19:14 | 65 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 6.8 s | numbers, pictures here |
| 0102-wedge-pass1 | 01-02 19:13 | 84 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 17.9 s | numbers, pictures here |
| 0102-white-weld11 | 01-02 19:13 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 10.8 s | numbers, pictures here |
| 0102-smooth-rim3 | 01-02 19:13 | 2 min | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 5.5 s | numbers, pictures here |
| 0102-camera-body2 | 01-02 19:13 | 2 min | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 14.1 s | numbers, pictures here |
| 000-sealight-cut6 | 01-02 19:13 | 2 min | 35/35 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | numbers, pictures here |
