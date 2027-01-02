# Render farm

Written 2027-01-02 23:15 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 23:15 | 159 GB | 38 %, 88 % | working |

## Running (4)

- **000-0102-strip-160** 6 of 9, pictures, since 23:14, mac-metal-ae13
- **0102-smooth-fold14** 1 of 1, checks, since 23:14, mac-metal-ae13
- **0102-veil-down1** 2 of 22, pictures, since 23:14, mac-metal-ae13
- **0102-white-check12** 0 of 1, pictures, since 23:14, mac-metal-ae13

## Waiting (8), in order

1. 0102-body-one5: 13 pictures
2. 0102-camera-plates3: 39 pictures
3. 0102-pipeline-at: 6 pictures
4. 0102-power-company2: 10 pictures
5. 0102-smooth-fold15: 12 pictures
6. 0102-body-check2: check
7. 0102-camera-trial9: 18 pictures
8. 0102-power-company3: check

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-trial8 | 01-02 23:14 | 10 min | 29/29 ok, JOBS 5, adapter apple/metal-3, render mean 89.4 s | numbers, pictures here |
| 0102-strip-159 | 01-02 23:12 | 9 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | numbers, pictures here |
| 0102-power-company1 | 01-02 23:12 | 9 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 2.4 s | numbers, pictures here |
| 000-0102-release4 | 01-02 23:10 | 0 s | withdrawn before it started | not yet |
| 000-0102-release3 | 01-02 23:08 | 0 s | withdrawn before it started | not yet |
| 000-gate-edc1b0f107 | 01-02 23:06 | 0 s | withdrawn before it started | not yet |
| 0102-body-one4 | 01-02 23:03 | 3 s | run.js rc=2, no results.json: run.js: two jobs write the same out: p/walk-+15.png | yes |
| 000-gate-9d0c155057 | 01-02 23:03 | 93 s | gate: 9d0c155057cf ok | yes |
| 0102-camera-boards1 | 01-02 23:01 | 4 min | run.js rc=1 (results.json written; see logs/) | yes |
| 0102-white-sink | 01-02 23:01 | 89 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 12.5 s | numbers, pictures here |
