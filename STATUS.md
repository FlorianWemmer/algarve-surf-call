# Render farm

Written 2027-01-02 12:05 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:05 | 195 GB | 95 %, 48 % | working |

## Running (4)

- **0102-closeout-gate** 23 of 60, pictures, since 12:01, mac-metal-ae13
- **0102-camera-try8** 26 of 28, pictures, since 12:01, mac-metal-ae13
- **0102-crater-back** 5 of 20, pictures, since 12:03, mac-metal-ae13
- **0102-closeout-wavecheck3** wavecheck, since 12:03, mac-metal-ae13

## Waiting (6), in order

1. 0102-crater-columns: 1 pictures
2. 0102-foam-torn2: 22 pictures
3. 0102-lip-slab-check: 2 pictures
4. 0102-lip-slab-gate: 84 pictures LARGE
5. 0102-sealight-t9: 24 pictures
6. 0102-sealight-through-gate2: 60 pictures

## Pictures going up

- 0102-closeout-final: 29 of 31 parts
- 0102-camera-gate3: 0 of 7 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-gate3 | 01-02 12:03 | 111 s | 30/30 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | not yet |
| 0102-closeout-final | 01-02 12:03 | 93 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 10.8 s | not yet |
| 0102-ship-c-gate | 01-02 12:01 | 103 s | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 4.0 s | yes |
| 0102-wedge-motion | 01-02 12:01 | 99 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 20.2 s | yes |
| 0102-ship-c-check | 01-02 12:00 | 48 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-ship-c ok | yes |
| 0102-lip-slab7 | 01-02 12:00 | 2 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 9.5 s | yes |
| 0102-crater-facelight | 01-02 12:00 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 6.8 s; check: gpu/0102-crater-facelight ok | yes |
| 0102-sealight-try7 | 01-02 12:00 | 58 s | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 6.7 s | yes |
| 0102-foam-torn1 | 01-02 11:59 | 99 s | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 7.8 s | yes |
| 0102-closeout-check3 | 01-02 11:58 | 74 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | yes |
