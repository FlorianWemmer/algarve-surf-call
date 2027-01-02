# Render farm

Written 2027-01-02 12:24 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:24 | 193 GB | 27 %, 51 % | working |

## Running (1)

- **0102-foam-edge-draws** 9 of 13, pictures, since 12:24, mac-metal-ae13, exclusive

## Waiting (10), in order

1. 0102-crater-own: 10 pictures
2. 0102-critic-front: 12 pictures
3. 0102-critic-side: 12 pictures
4. 0102-foam-edge-film2: 4 pictures
5. 0102-foam-edge-gate3: 76 pictures LARGE
6. 0102-foam-edge-mask: 4 pictures
7. 0102-foam-edge-mask2: 4 pictures
8. 0102-lip-day-film: 61 pictures LARGE
9. 0102-lip-day-gate: 84 pictures LARGE
10. 0102-sealight-t11: 31 pictures

## Pictures going up

- 0102-camera-wave1: 22 of 31 parts
- 0102-critic-probe2: 0 of 21 parts
- 0102-closeout-wavecheck4base: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-closeout-wavecheck4base | 01-02 12:24 | 2 min | wavecheck, 7 cases | not yet |
| 0102-critic-probe2 | 01-02 12:24 | 106 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 10.2 s | not yet |
| 0102-camera-wave1 | 01-02 12:24 | 3 min | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 14.8 s | not yet |
| 0102-closeout-wavecheck4 | 01-02 12:23 | 2 min | wavecheck, 7 cases | yes |
| 0102-closeout-reel | 01-02 12:22 | 95 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 29.4 s | yes |
| 0102-closeout-gate4 | 01-02 12:21 | 2 min | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 5.3 s | yes |
| 0102-crater-ridge2 | 01-02 12:20 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 3.9 s | yes |
| 0102-critic-probe | 01-02 12:20 | 2 min | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 10.9 s | yes |
| 0102-closeout-above4 | 01-02 12:20 | 2 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 12.1 s | yes |
| 0102-closeout-check4 | 01-02 12:20 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | yes |
