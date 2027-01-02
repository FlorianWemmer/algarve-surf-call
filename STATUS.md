# Render farm

Written 2027-01-02 19:19 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:19 | 169 GB | 46 %, 41 % | working |

## Running (4)

- **0102-veil-stay2** 0 of 13, pictures, since 19:19, mac-metal-ae13
- **0102-smooth-rim4** 0 of 7, pictures, since 19:19, mac-metal-ae13
- **0102-wedge-pass2** 0 of 9, prepare, since 19:19, mac-metal-ae13
- **0102-lip-edge8** 0 of 16, prepare, since 19:19, mac-metal-ae13

## Waiting (4), in order

1. 0102-camera-time2: 6 pictures, exclusive
2. 0102-strip-119: 9 pictures
3. 0102-lip-read8: 6 pictures
4. 0102-lip-risk8: 12 pictures

## Pictures going up

- 000-sealight-arredge: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-sealight-arredge | 01-02 19:19 | 28 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 6.1 s | not yet |
| 000-sealight-cut6-check | 01-02 19:19 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-sealight-cut6 ok | yes |
| 0102-white-weld12 | 01-02 19:19 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 8.7 s | numbers, pictures here |
| 0102-camera-body3 | 01-02 19:19 | 2 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 11.4 s | numbers, pictures here |
| 0102-veil-ends5 | 01-02 19:18 | 2 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 4.5 s | numbers, pictures here |
| 000-0102-strip-118 | 01-02 19:18 | 117 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 14.3 s | numbers, pictures here |
| 0102-camera-time1 | 01-02 19:16 | 90 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 27.9 s | numbers, pictures here |
| 000-0102-strip-117 | 01-02 19:15 | 21 s | 3/3 ok, JOBS 5, adapter apple/metal-3, render mean 6.0 s | numbers, pictures here |
| 0102-crater-check-0a24559e | 01-02 19:15 | 87 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-0a24559e ok | yes |
| 0102-strip-116 | 01-02 19:14 | 90 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 13.4 s | numbers, pictures here |
