# Render farm

Written 2027-01-02 10:42 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 10:13 | 10:42 | 112 GB | 51 %, 42 % | working |

## Running (4)

- **0102-wedge-films** 43 of 43, pictures, since 10:24, mac-metal-ae13
- **0102-closeout-wavecheck-base** wavecheck, since 10:40, mac-metal-ae13
- **0102-crater-film** 0 of 5, pictures, since 10:41, mac-metal-ae13
- **0102-lip-base-ats** 0 of 3, pictures, since 10:41, mac-metal-ae13

## Waiting (2), in order

1. 0102-lip-zoom: 18 pictures
2. 0102-sealight-diag2: 78 pictures LARGE

## Pictures going up

- 0102-wedge-labs2: 25 of 33 parts
- 0102-tools-films: 7 of 60 parts
- 0102-crater-base2: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-crater-base2 | 01-02 10:41 | 35 s | 15/15 ok, JOBS 6, adapter apple/metal-3, render mean 5.9 s | not yet |
| 0102-wedge-labs2 | 01-02 10:41 | 13 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 0102-tools-films | 01-02 10:41 | 10 min | 3/3 ok, JOBS 6, adapter apple/metal-3, render mean 67.2 s | not yet |
| 0102-sealight-diag1 | 01-02 10:40 | 11 min | 103/103 ok, JOBS 6, adapter apple/metal-3, render mean 10.0 s | yes |
| 0102-closeout-base-film | 01-02 10:40 | 5 min | 3/3 ok, JOBS 6, adapter apple/metal-3, render mean 25.1 s | yes |
| 0102-foam-try1 | 01-02 10:38 | 8 min | 100/100 ok, JOBS 6, adapter apple/metal-3, render mean 5.2 s | yes |
| 0102-tools-hooks | 01-02 10:34 | 9 min | 10/10 ok, JOBS 6, adapter apple/metal-3, render mean 20.6 s | yes |
| 0102-lip-base-lab | 01-02 10:28 | 102 s | 4/4 ok, JOBS 6, adapter apple/metal-3 | yes |
| 0102-wedge-labs | 01-02 10:28 | 4 min | run.js rc=1 (results.json written; see logs/) | yes |
| 0102-foam-parts0 | 01-02 10:27 | 2 min | 36/36 ok, JOBS 6, adapter apple/metal-3, render mean 6.5 s | yes |
