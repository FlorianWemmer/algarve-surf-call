# Render farm

Written 2027-01-02 11:57 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 11:57 | 197 GB | 7 %, 56 % | working |

## Running (1)

- **0102-wedge-judge-face** 102 of 102 LARGE, commit, since 11:54, mac-metal-ae13

## Waiting (5), in order

1. 0102-closeout-check3: check
2. 0102-crater-facelight: 5 pictures
3. 0102-foam-torn1: 12 pictures
4. 0102-lip-slab7: 22 pictures
5. 0102-sealight-try7: 9 pictures

## Pictures going up

- 0102-camera-gate2: 6 of 7 parts
- 0102-sealight-try6: 0 of 4 parts
- 0102-camera-try7: 0 of 56 parts
- 0102-crater-face: 0 of 9 parts
- 0102-wedge-judge-low: 0 of 8 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-wedge-judge-low | 01-02 11:57 | 96 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 10.4 s | not yet |
| 0102-crater-face | 01-02 11:57 | 5 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 12.1 s; check: gpu/0102-crater-face ok | not yet |
| 0102-camera-try7 | 01-02 11:57 | 5 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 16.6 s | not yet |
| 0102-sealight-try6 | 01-02 11:55 | 2 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 7.1 s | not yet |
| 0102-camera-gate2 | 01-02 11:54 | 2 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 5.4 s | not yet |
| 0102-lip-slab6 | 01-02 11:52 | 2 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 6.1 s | yes |
| 0102-closeout-wavecheck2 | 01-02 11:51 | 109 s | wavecheck, 7 cases | yes |
| 0102-closeout-before-biggest2 | 01-02 11:51 | 82 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 19.5 s | yes |
| 0102-wedge-judge-main | 01-02 11:51 | 5 min | 53/53 ok, JOBS 5, adapter apple/metal-3, render mean 13.5 s | yes |
| 0102-closeout-before-biggest | 01-02 11:50 | 2 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 9.5 s | yes |
