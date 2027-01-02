# Render farm

Written 2027-01-02 12:03 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:03 | 196 GB | 76 %, 47 % | working |

## Running (4)

- **0102-closeout-final** 8 of 8, commit, since 12:01, mac-metal-ae13
- **0102-closeout-gate** 9 of 60, pictures, since 12:01, mac-metal-ae13
- **0102-camera-gate3** 30 of 30, pictures, since 12:01, mac-metal-ae13
- **0102-camera-try8** 1 of 28, pictures, since 12:01, mac-metal-ae13

## Waiting (4), in order

1. 0102-crater-back: 15 pictures
2. 0102-foam-torn2: 22 pictures
3. 0102-lip-slab-check: 2 pictures
4. 0102-lip-slab-gate: 84 pictures LARGE

## Pictures going up

- 0102-wedge-motion: 35 of 42 parts
- 0102-ship-c-gate: 0 of 14 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-ship-c-gate | 01-02 12:01 | 103 s | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 4.0 s | not yet |
| 0102-wedge-motion | 01-02 12:01 | 99 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 20.2 s | not yet |
| 0102-ship-c-check | 01-02 12:00 | 48 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-ship-c ok | yes |
| 0102-lip-slab7 | 01-02 12:00 | 2 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 9.5 s | yes |
| 0102-crater-facelight | 01-02 12:00 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 6.8 s; check: gpu/0102-crater-facelight ok | yes |
| 0102-sealight-try7 | 01-02 12:00 | 58 s | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 6.7 s | yes |
| 0102-foam-torn1 | 01-02 11:59 | 99 s | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 7.8 s | yes |
| 0102-closeout-check3 | 01-02 11:58 | 74 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | yes |
| 0102-farm-time3 | 01-02 11:58 | 23 s | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 7.2 s | yes |
| 0102-wedge-judge-face | 01-02 11:57 | 3 min | 102/102 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | yes |
