# Render farm

Written 2027-01-02 19:25 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:25 | 168 GB | 83 %, 41 % | working |

## Running (5)

- **0102-strip-119** 1 of 11, pictures, since 19:24, mac-metal-ae13
- **0102-camera-face1** 23 of 28, pictures, since 19:24, mac-metal-ae13
- **0102-white-weld13** 1 of 8, pictures, since 19:24, mac-metal-ae13
- **0102-smooth-rim5** 1 of 6, pictures, since 19:24, mac-metal-ae13
- **000-0102-strip-120** 0 of 5, pictures, since 19:24, mac-metal-ae13

## Waiting (8), in order

1. 0102-veil-check15: check
2. 0102-lip-edge9: 16 pictures
3. 0102-closeout-heap: 20 pictures
4. 0102-veil-pair1: 26 pictures
5. 0102-lip-read9: 6 pictures
6. 0102-camera-time3: 6 pictures, exclusive
7. 0102-closeout-heaptime: 2 pictures, exclusive
8. 0102-lip-risk9: 12 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-time2 | 01-02 19:24 | 88 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 28.6 s | numbers, pictures here |
| 0102-lip-read8 | 01-02 19:22 | 54 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 9.9 s | numbers, pictures here |
| 000-sealight-arch | 01-02 19:22 | 35 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 11.0 s | numbers, pictures here |
| 0102-lip-risk8 | 01-02 19:21 | 0 s | withdrawn before it started | not yet |
| 0102-wedge-pass2 | 01-02 19:21 | 2 min | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 10.9 s | numbers, pictures here |
| 000-sealight-arredge8 | 01-02 19:21 | 42 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 6.4 s | numbers, pictures here |
| 0102-lip-edge8 | 01-02 19:21 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 8.2 s | numbers, pictures here |
| 0102-veil-stay2 | 01-02 19:21 | 2 min | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 11.0 s | numbers, pictures here |
| 0102-smooth-rim4 | 01-02 19:21 | 101 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 10.3 s | numbers, pictures here |
| 0102-veil-ends6 | 01-02 19:20 | 0 s | withdrawn before it started | not yet |
