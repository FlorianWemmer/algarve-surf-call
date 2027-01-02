# Render farm

Written 2027-01-02 23:21 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 23:21 | 159 GB | 64 %, 81 % | working |

## Running (6)

- **0102-body-one5** 14 of 14, shaders, since 23:16, mac-metal-ae13
- **0102-camera-plates3** 41 of 41, shaders, since 23:16, mac-metal-ae13
- **0102-white-fan1** 3 of 3, pictures, since 23:18, mac-metal-ae13
- **000-0102-strip-161** 9 of 9, pictures, since 23:20, mac-metal-ae13
- **0102-power-company3** 1 of 1, checks, since 23:20, mac-metal-ae13
- **0102-veil-paint3** 0 of 21, pictures, since 23:20, mac-metal-ae13

## Waiting (5), in order

1. 0102-crater-check-b76a47bd: check
2. 0102-body-check2: check
3. 0102-camera-trial9: 18 pictures
4. 0102-power-ends1: 16 pictures
5. 0102-body-one6: 15 pictures

## Pictures going up

- 0102-smooth-fold15: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-smooth-fold15 | 01-02 23:20 | 4 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 15.5 s | not yet |
| 0102-power-company2 | 01-02 23:20 | 113 s | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 9.3 s | numbers, pictures here |
| 0102-crater-check-1fce8c97 | 01-02 23:19 | 0 s | withdrawn before it started | not yet |
| 0102-pipeline-at | 01-02 23:18 | 68 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 24.8 s | numbers, pictures here |
| 0102-white-check12 | 01-02 23:16 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-white-rope ok | yes |
| 0102-smooth-fold14 | 01-02 23:16 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-smooth-folds3 ok | yes |
| 0102-veil-down1 | 01-02 23:16 | 2 min | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 12.9 s | numbers, pictures here |
| 000-0102-strip-160 | 01-02 23:15 | 106 s | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-camera-trial8 | 01-02 23:14 | 10 min | 29/29 ok, JOBS 5, adapter apple/metal-3, render mean 89.4 s | numbers, pictures here |
| 0102-strip-159 | 01-02 23:12 | 9 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | numbers, pictures here |
