# Render farm

Written 2027-01-02 19:01 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:01 | 167 GB | 80 %, 34 % | working |

## Running (6)

- **0102-camera-body1** 6 of 6, shaders, since 18:57, mac-metal-ae13
- **000-sealight-foamshade-check** 1 of 1, checks, since 18:58, mac-metal-ae13
- **0102-veil-ends2** 12 of 12, shaders, since 18:59, mac-metal-ae13
- **0102-veil-stay1** 36 of 38, pictures, since 18:59, mac-metal-ae13
- **0102-white-seven1** 1 of 12, pictures, since 18:59, mac-metal-ae13
- **0102-lip-edge5** 0 of 16, prepare, since 19:01, mac-metal-ae13

## Waiting (1), in order

1. 0102-lip-read5: 6 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-lip-read4 | 01-02 18:59 | 87 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 14.1 s | numbers, pictures here |
| 0102-strip-110 | 01-02 18:59 | 78 s | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 7.5 s | numbers, pictures here |
| 0102-strip-holes16 | 01-02 18:58 | 2 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 9.0 s | numbers, pictures here |
| 0102-lip-edge4 | 01-02 18:58 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 8.8 s | numbers, pictures here |
| 0102-curve-foot2 | 01-02 18:58 | 2 min | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 8.8 s | numbers, pictures here |
| 0102-white-all3 | 01-02 18:58 | 4 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 11.8 s | numbers, pictures here |
| 0102-veil-ends1 | 01-02 18:56 | 2 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 8.0 s | numbers, pictures here |
| 0102-lip-read3 | 01-02 18:55 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 000-sealight-shade4 | 01-02 18:55 | 2 min | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 6.6 s | numbers, pictures here |
| 0102-strip-108 | 01-02 18:53 | 2 min | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 11.8 s | numbers, pictures here |
