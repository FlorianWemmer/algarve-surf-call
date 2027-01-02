# Render farm

Written 2027-01-02 13:01 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 12:49 | 13:01 | 172 GB | 9 %, 42 % | working |

## Running (4)

- **0102-strip-first** 3 of 4, pictures, since 13:00, mac-metal-ae13
- **0102-one-sheet-cut2** 5 of 13, pictures, since 13:00, mac-metal-ae13
- **0102-veil-t1** 6 of 9, pictures, since 13:00, mac-metal-ae13
- **0102-foam-through-check** 0 of 1, pictures, since 13:00, mac-metal-ae13

## Waiting (4), in order

1. 0102-foam-lumps1: 20 pictures
2. 0102-foam-through-film: 8 pictures
3. 0102-foam-through-gate: 72 pictures LARGE
4. 0102-foam-through-trace: 24 pictures, exclusive

## Pictures going up

- 0102-camera-wave3: 17 of 29 parts
- 0102-camera-wave4: 0 of 33 parts
- 0102-critic-air: 0 of 110 parts
- 0102-critic-home: 0 of 74 parts
- 0102-foam-edge-trace: 0 of 2 parts
- 0102-closeout-survey5: 0 of 2 parts
- 0102-sealight-q1: 0 of 3 parts
- 0102-foam-through1: 0 of 2 parts
- 0102-foam-now-films: 0 of 38 parts
- 0102-foam-now-stills: 0 of 2 parts
- 0102-codemap-passes: 0 of 1 parts
- 0102-wedge-eye-q1: 0 of 1 parts
- 0102-farm-crater5: 0 of 21 parts
- 0102-closeout-check6: 0 of 1 parts
- 0102-lip-slabclose: 0 of 38 parts
- 0102-foam-through2: 0 of 141 parts
- 0102-one-sheet-cut1: 0 of 10 parts
- 0102-veil-base: 0 of 2 parts
- 0102-wedge-eye-try: 0 of 14 parts
- 0102-sealight-t11: 0 of 15 parts
- 0102-wedge-one-main: 0 of 31 parts
- 0102-sealight-q2: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-sealight-q2 | 01-02 13:00 | 28 s | run.js rc=1 (results.json written; see logs/) | not yet |
| 0102-wedge-one-main | 01-02 12:59 | 4 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 0102-sealight-t11 | 01-02 12:58 | 5 min | 33/33 ok, JOBS 5, adapter apple/metal-3, render mean 7.0 s | not yet |
| 0102-wedge-eye-try | 01-02 12:58 | 4 min | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 9.3 s | not yet |
| 0102-veil-base | 01-02 12:58 | 4 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 6.1 s | not yet |
| 0102-one-sheet-cut1 | 01-02 12:58 | 5 min | 19/19 ok, JOBS 5, adapter apple/metal-3 | not yet |
| 0102-foam-through2 | 01-02 12:58 | 8 min | 31/31 ok, JOBS 5, adapter apple/metal-3, render mean 18.3 s | not yet |
| 0102-lip-slabclose | 01-02 12:54 | 4 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 16.5 s | not yet |
| 0102-closeout-check6 | 01-02 12:53 | 3 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | not yet |
| 0102-farm-crater5 | 01-02 12:53 | 3 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 12.5 s | not yet |
