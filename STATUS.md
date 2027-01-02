# Render farm

Written 2027-01-02 11:34 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:28 | 11:34 | 201 GB | 25 %, 51 % | working |

## Running (4)

- **0102-foam-edge-check** 0 of 1, pictures, since 11:34, mac-metal-ae13
- **0102-foam-edge-gate** 5 of 73 LARGE, pictures, since 11:34, mac-metal-ae13
- **0102-lip-slab4** 0 of 40, pictures, since 11:34, mac-metal-ae13
- **0102-closeout-above** 0 of 6, pictures, since 11:34, mac-metal-ae13

## Waiting (2), in order

1. 0102-closeout-wavecheck1: wavecheck
2. 0102-crater-shots: 9 pictures

## Pictures going up

- 0102-camera-try4: 37 of 58 parts
- 0102-crater-switch: 0 of 15 parts
- 0102-sealight-through-gate: 0 of 6 parts
- 0102-sealight-through-meas: 0 of 2 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-sealight-through-meas | 01-02 11:33 | 51 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 7.7 s | not yet |
| 0102-sealight-through-gate | 01-02 11:33 | 2 min | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 3.6 s; check: gpu/0102-sealight-through ok | not yet |
| 0102-crater-switch | 01-02 11:33 | 3 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 9.2 s | not yet |
| 0102-camera-try4 | 01-02 11:33 | 3 min | 26/26 ok, JOBS 5, adapter apple/metal-3, render mean 14.3 s | not yet |
| 0102-foam-edge2 | 01-02 11:32 | 2 min | 31/31 ok, JOBS 5, adapter apple/metal-3, render mean 4.3 s | yes |
| 0102-wedge-check-onset | 01-02 11:31 | 3 min | 64/64 ok, JOBS 6, adapter apple/metal-3, render mean 16.1 s | yes |
| 0102-farm-time | 01-02 11:29 | 58 s | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | yes |
| 0102-sealight-try4 | 01-02 11:28 | 19 s | 73/73 ok, JOBS 6, adapter apple/metal-3, render mean 7.3 s | yes |
| 0102-lip-slab3 | 01-02 11:26 | 3 min | 57/57 ok, JOBS 6, adapter apple/metal-3, render mean 7.1 s | yes |
| 0102-closeout-check1 | 01-02 11:26 | 3 min | 1/1 ok, JOBS 6, adapter ?/?; check: gpu/0102-closeout ok | yes |
