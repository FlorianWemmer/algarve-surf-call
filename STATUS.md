# Render farm

Written 2027-01-02 12:33 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:33 | 187 GB | 43 %, 57 % | working |

## Running (4)

- **0102-lip-day-film** 63 of 68 LARGE, pictures, since 12:28, mac-metal-ae13
- **0102-lip-day-gate** 12 of 85 LARGE, pictures, since 12:28, mac-metal-ae13
- **0102-closeout-above5** 11 of 11, pictures, since 12:30, mac-metal-ae13
- **0102-closeout-check5** 0 of 1, pictures, since 12:32, mac-metal-ae13

## Waiting (8), in order

1. 0102-closeout-gate5: 60 pictures
2. 0102-closeout-reel5: 6 pictures
3. 0102-closeout-wavecheck5: wavecheck
4. 0102-closeout-wavecheck5base: wavecheck
5. 0102-critic-air: 18 pictures
6. 0102-critic-home: 17 pictures
7. 0102-foam-edge-trace: 24 pictures, exclusive
8. 0102-sealight-t11: 31 pictures

## Pictures going up

- 0102-critic-front: 20 of 53 parts
- 0102-crater-own: 0 of 2 parts
- 0102-foam-edge-mask: 0 of 1 parts
- 0102-critic-side: 0 of 58 parts
- 0102-camera-wave2: 0 of 14 parts
- 0102-foam-edge-gate3: 0 of 8 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-foam-edge-gate3 | 01-02 12:32 | 3 min | 78/78 ok, JOBS 5, adapter apple/metal-3, render mean 3.8 s | not yet |
| 0102-camera-wave2 | 01-02 12:30 | 2 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 16.9 s | not yet |
| 0102-critic-side | 01-02 12:28 | 3 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 17.5 s | not yet |
| 0102-crater-own | 01-02 12:28 | 3 min | 23/23 ok, JOBS 5, adapter apple/metal-3, render mean 3.7 s | not yet |
| 0102-critic-front | 01-02 12:28 | 3 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 13.6 s | not yet |
| 0102-foam-edge-mask | 01-02 12:28 | 3 min | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 19.4 s | not yet |
| 0102-foam-edge-film2 | 01-02 12:27 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 15.9 s | yes |
| 0102-foam-edge-mask2 | 01-02 12:27 | 2 min | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 11.9 s | yes |
| 0102-foam-edge-draws | 01-02 12:25 | 58 s | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 3.9 s | yes |
| 0102-closeout-wavecheck4base | 01-02 12:24 | 2 min | wavecheck, 7 cases | yes |
