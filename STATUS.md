# Render farm

Written 2027-01-02 19:30 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:30 | 169 GB | 21 %, 28 % | working |

## Running (1)

- **0102-closeout-heaptime** 0 of 3, pictures, since 19:30, mac-metal-ae13, exclusive

## Waiting (6), in order

1. 0102-smooth-rim6: 9 pictures
2. 0102-crater-sweep1: 40 pictures
3. 0102-white-weld14: 6 pictures
4. 0102-camera-pass1: 76 pictures LARGE
5. 0102-camera-facecheck: check
6. 0102-closeout-heapsoft: 12 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-0102-strip-122 | 01-02 19:30 | 35 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | numbers, pictures here |
| 0102-lip-risk9 | 01-02 19:30 | 43 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.6 s | numbers, pictures here |
| 0102-veil-check15 | 01-02 19:29 | 3 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-ends ok | yes |
| 0102-lip-read9 | 01-02 19:29 | 49 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 9.6 s | numbers, pictures here |
| 000-0102-strip-121 | 01-02 19:29 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 13.0 s | numbers, pictures here |
| 0102-veil-pair1 | 01-02 19:29 | 2 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 7.5 s | numbers, pictures here |
| 0102-closeout-heap | 01-02 19:28 | 2 min | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 8.1 s | numbers, pictures here |
| 0102-lip-edge9 | 01-02 19:28 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 10.3 s | numbers, pictures here |
| 0102-white-weld13 | 01-02 19:26 | 2 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 7.8 s | numbers, pictures here |
| 0102-strip-119 | 01-02 19:26 | 2 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 7.5 s | numbers, pictures here |
