# Render farm

Written 2027-01-02 11:10 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 10:13 | 11:10 | 106 GB | 5 %, 48 % | PAUSE: update of the kit and farm.py |

## Running (1)

- **0102-wedge-check-crater** 104 of 104 LARGE, pictures, since 11:06, mac-metal-ae13

## Waiting (0), in order

Nothing.

## Pictures going up

- 0102-camera-try1: 0 of 11 parts
- 0102-lip-slab1: 0 of 7 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-try1 | 01-02 11:10 | 3 min | 4/4 ok, JOBS 6, adapter apple/metal-3, render mean 49.3 s | not yet |
| 0102-lip-slab1 | 01-02 11:10 | 3 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 0102-foam-try4 | 01-02 11:09 | 2 min | 24/24 ok, JOBS 6, adapter apple/metal-3, render mean 4.7 s | yes |
| 0102-sealight-back-gate | 01-02 11:06 | 3 min | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s; check: gpu/0102-sealight-back ok | yes |
| 0102-sealight-try2 | 01-02 11:05 | 3 min | 66/66 ok, JOBS 6, adapter apple/metal-3, render mean 5.5 s | yes |
| 0102-foam-try3 | 01-02 11:04 | 2 min | 27/27 ok, JOBS 6, adapter apple/metal-3, render mean 5.2 s | yes |
| 0102-foam-air1 | 01-02 11:03 | 89 s | 25/25 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | yes |
| 0102-crater-curb | 01-02 10:59 | 4 min | 31/31 ok, JOBS 6, adapter apple/metal-3, render mean 10.0 s; check: gpu/0102-crater ok | yes |
| 0102-lip-z37 | 01-02 10:59 | 64 s | 8/8 ok, JOBS 6, adapter apple/metal-3, render mean 17.5 s | yes |
| 0102-sealight-sand | 01-02 10:59 | 51 s | 9/9 ok, JOBS 6, adapter apple/metal-3, render mean 11.1 s | yes |
