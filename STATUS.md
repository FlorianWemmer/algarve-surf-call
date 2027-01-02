# Render farm

Written 2027-01-02 12:22 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:22 | 193 GB | 74 %, 44 % | working |

## Running (4)

- **0102-closeout-reel** 7 of 7, pictures, since 12:20, mac-metal-ae13
- **0102-camera-wave1** 4 of 24, pictures, since 12:20, mac-metal-ae13
- **0102-closeout-wavecheck4** wavecheck, since 12:20, mac-metal-ae13
- **0102-closeout-wavecheck4base** wavecheck, since 12:21, mac-metal-ae13

## Waiting (7), in order

1. 0102-foam-edge-draws: 12 pictures, exclusive
2. 0102-foam-edge-film2: 4 pictures
3. 0102-foam-edge-gate3: 76 pictures LARGE
4. 0102-foam-edge-mask: 4 pictures
5. 0102-lip-day-film: 61 pictures LARGE
6. 0102-lip-day-gate: 84 pictures LARGE
7. 0102-sealight-t11: 31 pictures

## Pictures going up

- 0102-closeout-above4: 19 of 39 parts
- 0102-closeout-check4: 0 of 1 parts
- 0102-critic-probe: 0 of 22 parts
- 0102-crater-ridge2: 0 of 1 parts
- 0102-closeout-gate4: 0 of 14 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-closeout-gate4 | 01-02 12:21 | 2 min | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 5.3 s | not yet |
| 0102-crater-ridge2 | 01-02 12:20 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 3.9 s | not yet |
| 0102-critic-probe | 01-02 12:20 | 2 min | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 10.9 s | not yet |
| 0102-closeout-above4 | 01-02 12:20 | 2 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 12.1 s | not yet |
| 0102-closeout-check4 | 01-02 12:20 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-closeout ok | not yet |
| 0102-camera-wave0 | 01-02 12:19 | 86 s | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 10.9 s | yes |
| 0102-foam-edge-check3 | 01-02 12:18 | 114 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-foam-edge ok | yes |
| 0102-sealight-t10 | 01-02 12:18 | 2 min | 23/23 ok, JOBS 5, adapter apple/metal-3, render mean 9.3 s | yes |
| 0102-foam-edge-gate2 | 01-02 12:18 | 2 min | 78/78 ok, JOBS 5, adapter apple/metal-3, render mean 3.9 s | yes |
| 0102-foam-edge-check2 | 01-02 12:18 | 118 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-foam-edge NOT ok | yes |
