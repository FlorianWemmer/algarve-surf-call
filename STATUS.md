# Render farm

Written 2027-01-02 19:36 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 19:36 | 169 GB | 13 %, 14 % | working |

## Running (4)

- **000-0102-strip-124** 4 of 4, shaders, since 19:35, mac-metal-ae13
- **0102-camera-facecheck** 1 of 1, checks, since 19:35, mac-metal-ae13
- **0102-closeout-heapsoft** 4 of 14, pictures, since 19:35, mac-metal-ae13
- **0102-white-weld15** 5 of 8, pictures, since 19:35, mac-metal-ae13

## Waiting (1), in order

1. 0102-camera-time4: 3 pictures, exclusive

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-pass1 | 01-02 19:34 | 3 min | 77/77 ok, JOBS 5, adapter apple/metal-3, render mean 6.1 s | numbers, pictures here |
| 0102-crater-sweep1 | 01-02 19:34 | 3 min | 41/41 ok, JOBS 5, adapter apple/metal-3, render mean 4.7 s | numbers, pictures here |
| 0102-smooth-rim6 | 01-02 19:34 | 3 min | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 6.8 s | numbers, pictures here |
| 000-0102-strip-123 | 01-02 19:32 | 78 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 13.1 s | numbers, pictures here |
| 0102-closeout-heaptime | 01-02 19:31 | 34 s | 3/3 ok, JOBS 5, adapter apple/metal-3, render mean 8.4 s | numbers, pictures here |
| 0102-white-weld14 | 01-02 19:30 | 0 s | withdrawn before it started | not yet |
| 000-0102-strip-122 | 01-02 19:30 | 35 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | numbers, pictures here |
| 0102-lip-risk9 | 01-02 19:30 | 43 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.6 s | numbers, pictures here |
| 0102-veil-check15 | 01-02 19:29 | 3 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-ends ok | yes |
| 0102-lip-read9 | 01-02 19:29 | 49 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 9.6 s | numbers, pictures here |
