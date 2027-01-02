# Render farm

Written 2027-01-02 12:41 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:41 | 183 GB | 97 %, 57 % | working |

## Running (4)

- **0102-camera-wave3** 24 of 24, pictures, since 12:38, mac-metal-ae13
- **0102-camera-wave4** 16 of 20, pictures, since 12:39, mac-metal-ae13
- **0102-critic-air** 0 of 18, pictures, since 12:39, mac-metal-ae13
- **0102-critic-home** 0 of 17, pictures, since 12:39, mac-metal-ae13

## Waiting (6), in order

1. 0102-foam-edge-trace: 24 pictures, exclusive
2. 0102-foam-now-films: 9 pictures
3. 0102-foam-now-stills: 12 pictures
4. 0102-one-sheet-cut1: other
5. 0102-sealight-t11: 31 pictures
6. 0102-wedge-eye-try: 9 pictures

## Pictures going up

- 0102-critic-front: 49 of 53 parts
- 0102-crater-own: 0 of 2 parts
- 0102-foam-edge-mask: 0 of 1 parts
- 0102-critic-side: 0 of 58 parts
- 0102-camera-wave2: 0 of 14 parts
- 0102-foam-edge-gate3: 0 of 8 parts
- 0102-closeout-above5: 0 of 39 parts
- 0102-closeout-check5: 0 of 1 parts
- 0102-lip-day-film: 0 of 31 parts
- 0102-lip-day-gate: 0 of 6 parts
- 0102-closeout-reel5: 0 of 28 parts
- 0102-closeout-gate5: 0 of 14 parts
- 0102-closeout-wavecheck5: 0 of 1 parts
- 0102-closeout-wavecheck5base: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-closeout-wavecheck5base | 01-02 12:39 | 3 min | wavecheck, 7 cases | not yet |
| 0102-closeout-wavecheck5 | 01-02 12:39 | 3 min | wavecheck, 7 cases | not yet |
| 0102-closeout-gate5 | 01-02 12:39 | 3 min | 60/60 ok, JOBS 5, adapter apple/metal-3, render mean 3.6 s | not yet |
| 0102-closeout-reel5 | 01-02 12:38 | 3 min | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 37.9 s | not yet |
| 0102-lip-day-gate | 01-02 12:35 | 7 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 0102-lip-day-film | 01-02 12:35 | 7 min | 68/68 ok, JOBS 5, adapter apple/metal-3, render mean 9.0 s | not yet |
| 0102-closeout-check5 | 01-02 12:35 | 3 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | not yet |
| 0102-closeout-above5 | 01-02 12:35 | 4 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 19.9 s | not yet |
| 0102-foam-edge-gate3 | 01-02 12:32 | 3 min | 78/78 ok, JOBS 5, adapter apple/metal-3, render mean 3.8 s | not yet |
| 0102-camera-wave2 | 01-02 12:30 | 2 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 16.9 s | not yet |
