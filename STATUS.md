# Render farm

Written 2027-01-02 12:09 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 11:39 | 12:09 | 195 GB | 63 %, 52 % | working |

## Running (3)

- **0102-lip-slab-gate** 85 of 85 LARGE, pictures, since 12:07, mac-metal-ae13
- **0102-sealight-t9** 0 of 28, pictures, since 12:07, mac-metal-ae13
- **0102-sealight-through-gate2** 53 of 61, pictures, since 12:07, mac-metal-ae13

## Waiting (0), in order

Nothing.

## Pictures going up

- 0102-camera-try8: 42 of 73 parts
- 0102-closeout-gate: 0 of 14 parts
- 0102-closeout-wavecheck3: 0 of 1 parts
- 0102-foam-torn2: 0 of 2 parts
- 0102-crater-columns: 0 of 2 parts
- 0102-crater-back: 0 of 21 parts
- 0102-lip-slab-check: 0 of 4 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-lip-slab-check | 01-02 12:08 | 90 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 13.4 s; check: gpu/0102-lip-slab ok | not yet |
| 0102-crater-back | 01-02 12:07 | 4 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 7.6 s; check: gpu/0102-crater-back ok, gpu/0102-crater-closeface ok | not yet |
| 0102-crater-columns | 01-02 12:07 | 56 s | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 14.4 s | not yet |
| 0102-foam-torn2 | 01-02 12:07 | 52 s | 23/23 ok, JOBS 5, adapter apple/metal-3, render mean 5.3 s | not yet |
| 0102-closeout-wavecheck3 | 01-02 12:06 | 2 min | wavecheck, 7 cases | not yet |
| 0102-closeout-gate | 01-02 12:06 | 4 min | 60/60 ok, JOBS 5, adapter apple/metal-3, render mean 5.1 s | not yet |
| 0102-camera-try8 | 01-02 12:06 | 4 min | 28/28 ok, JOBS 5, adapter apple/metal-3, render mean 18.0 s | not yet |
| 0102-camera-gate3 | 01-02 12:03 | 111 s | 30/30 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | yes |
| 0102-closeout-final | 01-02 12:03 | 93 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 10.8 s | yes |
| 0102-ship-c-gate | 01-02 12:01 | 103 s | 61/61 ok, JOBS 5, adapter apple/metal-3, render mean 4.0 s | yes |
