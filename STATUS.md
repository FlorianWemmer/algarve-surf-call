# Render farm

Written 2027-01-02 11:59 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 11:59 | 197 GB | 16 %, 52 % | working |

## Running (3)

- **0102-crater-facelight** 6 of 6, pictures, since 11:57, mac-metal-ae13
- **0102-lip-slab7** 20 of 24, pictures, since 11:57, mac-metal-ae13
- **0102-sealight-try7** 0 of 11, pictures, since 11:59, mac-metal-ae13

## Waiting (3), in order

1. 0102-ship-c-check: check
2. 0102-ship-c-gate: 60 pictures
3. 0102-wedge-motion: 6 pictures

## Pictures going up

- 0102-camera-try7: 45 of 56 parts
- 0102-crater-face: 0 of 9 parts
- 0102-wedge-judge-low: 0 of 8 parts
- 0102-wedge-judge-face: 0 of 31 parts
- 0102-farm-time3: 0 of 1 parts
- 0102-closeout-check3: 0 of 1 parts
- 0102-foam-torn1: 0 of 2 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-foam-torn1 | 01-02 11:59 | 99 s | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 7.8 s | not yet |
| 0102-closeout-check3 | 01-02 11:58 | 74 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | not yet |
| 0102-farm-time3 | 01-02 11:58 | 23 s | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | not yet |
| 0102-wedge-judge-face | 01-02 11:57 | 3 min | 102/102 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | not yet |
| 0102-wedge-judge-low | 01-02 11:57 | 96 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 10.4 s | not yet |
| 0102-crater-face | 01-02 11:57 | 5 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 12.1 s; check: gpu/0102-crater-face ok | not yet |
| 0102-camera-try7 | 01-02 11:57 | 5 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 16.6 s | not yet |
| 0102-sealight-try6 | 01-02 11:55 | 2 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 7.1 s | yes |
| 0102-camera-gate2 | 01-02 11:54 | 2 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 5.4 s | yes |
| 0102-lip-slab6 | 01-02 11:52 | 2 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 6.1 s | yes |
