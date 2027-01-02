# Render farm

Written 2027-01-02 18:57 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 18:57 | 167 GB | 0 %, 33 % | working |

## Running (5)

- **0102-white-all3** 12 of 12, pictures, since 18:53, mac-metal-ae13
- **0102-strip-holes16** 23 of 24, pictures, since 18:55, mac-metal-ae13
- **0102-curve-foot2** 8 of 10, pictures, since 18:56, mac-metal-ae13
- **0102-lip-edge4** 15 of 20, pictures, since 18:56, mac-metal-ae13
- **0102-camera-body1** 0 of 6, pictures, since 18:57, mac-metal-ae13

## Waiting (5), in order

1. 000-sealight-foamshade-check: check
2. 0102-veil-ends2: 8 pictures
3. 0102-strip-110: 9 pictures
4. 0102-lip-read4: 6 pictures
5. 0102-veil-stay1: 36 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-veil-ends1 | 01-02 18:56 | 2 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 8.0 s | numbers, pictures here |
| 0102-lip-read3 | 01-02 18:55 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 000-sealight-shade4 | 01-02 18:55 | 2 min | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 6.6 s | numbers, pictures here |
| 0102-strip-108 | 01-02 18:53 | 2 min | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 11.8 s | numbers, pictures here |
| 0102-crater-dark1 | 01-02 18:53 | 4 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 8.9 s; check: gpu/0102-one-body-next6 ok | numbers, pictures here |
| 0102-curve-foot1 | 01-02 18:53 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-lip-edge3 | 01-02 18:53 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-veil-set1 | 01-02 18:53 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 4.3 s | numbers, pictures here |
| 000-sealight-shade3 | 01-02 18:51 | 106 s | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 6.4 s | numbers, pictures here |
| 000-0102-strip-109 | 01-02 18:51 | 104 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 12.3 s | numbers, pictures here |
