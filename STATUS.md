# Render farm

Written 2027-01-02 12:07 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:07 | 195 GB | 48 %, 50 % | working |

## Running (4)

- **0102-crater-back** 20 of 20, checks, since 12:03, mac-metal-ae13
- **0102-crater-columns** 1 of 2, pictures, since 12:06, mac-metal-ae13
- **0102-foam-torn2** 23 of 23, pictures, since 12:06, mac-metal-ae13
- **0102-lip-slab-check** 2 of 4, pictures, since 12:06, mac-metal-ae13

## Waiting (3), in order

1. 0102-lip-slab-gate: 84 pictures LARGE
2. 0102-sealight-t9: 24 pictures
3. 0102-sealight-through-gate2: 60 pictures

## Pictures going up

- 0102-camera-try8: 0 of 73 parts
- 0102-closeout-gate: 0 of 14 parts
- 0102-closeout-wavecheck3: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-closeout-wavecheck3 | 01-02 12:06 | 2 min | wavecheck, 7 cases | not yet |
| 0102-closeout-gate | 01-02 12:06 | 4 min | 60/60 ok, JOBS 5, adapter apple/metal-3, render mean 5.1 s | not yet |
| 0102-camera-try8 | 01-02 12:06 | 4 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 18.0 s | not yet |
| 0102-camera-gate3 | 01-02 12:03 | 111 s | 30/30 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | yes |
| 0102-closeout-final | 01-02 12:03 | 93 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 10.8 s | yes |
| 0102-ship-c-gate | 01-02 12:01 | 103 s | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 4.0 s | yes |
| 0102-wedge-motion | 01-02 12:01 | 99 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 20.2 s | yes |
| 0102-ship-c-check | 01-02 12:00 | 48 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-ship-c ok | yes |
| 0102-lip-slab7 | 01-02 12:00 | 2 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 9.5 s | yes |
| 0102-crater-facelight | 01-02 12:00 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 6.8 s; check: gpu/0102-crater-facelight ok | yes |
