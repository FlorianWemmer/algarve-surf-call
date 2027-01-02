# Render farm

Written 2027-01-02 19:28 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:28 | 167 GB | 0 %, 35 % | working |

## Running (5)

- **0102-veil-check15** 1 of 1, checks, since 19:26, mac-metal-ae13
- **0102-lip-edge9** 17 of 20, pictures, since 19:26, mac-metal-ae13
- **0102-closeout-heap** 21 of 22, pictures, since 19:26, mac-metal-ae13
- **0102-veil-pair1** 7 of 28, pictures, since 19:26, mac-metal-ae13
- **000-0102-strip-121** 0 of 5, pictures, since 19:27, mac-metal-ae13

## Waiting (8), in order

1. 0102-smooth-rim6: 9 pictures
2. 0102-crater-sweep1: 40 pictures
3. 0102-white-weld14: 6 pictures
4. 0102-camera-pass1: 76 pictures LARGE
5. 0102-lip-read9: 6 pictures
6. 0102-closeout-heaptime: 2 pictures, exclusive
7. 0102-camera-facecheck: check
8. 0102-lip-risk9: 12 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-white-weld13 | 01-02 19:26 | 2 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 7.8 s | numbers, pictures here |
| 0102-strip-119 | 01-02 19:26 | 2 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 7.5 s | numbers, pictures here |
| 000-0102-strip-120 | 01-02 19:26 | 87 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 6.7 s | numbers, pictures here |
| 0102-camera-face1 | 01-02 19:26 | 2 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 11.4 s | numbers, pictures here |
| 0102-smooth-rim5 | 01-02 19:26 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 8.2 s | numbers, pictures here |
| 0102-camera-time3 | 01-02 19:25 | 0 s | withdrawn before it started | not yet |
| 0102-camera-time2 | 01-02 19:24 | 88 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 28.6 s | numbers, pictures here |
| 0102-lip-read8 | 01-02 19:22 | 54 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 9.9 s | numbers, pictures here |
| 000-sealight-arch | 01-02 19:22 | 35 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 11.0 s | numbers, pictures here |
| 0102-lip-risk8 | 01-02 19:21 | 0 s | withdrawn before it started | not yet |
