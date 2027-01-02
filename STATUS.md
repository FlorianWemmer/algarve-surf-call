# Render farm

Written 2027-01-02 10:37 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 10:13 | 10:37 | 109 GB | 35 %, 38 % | working |

## Running (6)

- **0102-wedge-films** 43 of 43, pictures, since 10:24, mac-metal-ae13
- **0102-wedge-labs2** 47 of 51, pictures, since 10:28, mac-metal-ae13
- **0102-sealight-diag1** 52 of 103 LARGE, pictures, since 10:28, mac-metal-ae13
- **0102-foam-try1** 100 of 100 LARGE, commit, since 10:29, mac-metal-ae13
- **0102-tools-films** 3 of 3, pictures, since 10:30, mac-metal-ae13
- **0102-closeout-base-film** 3 of 3, pictures, since 10:34, mac-metal-ae13

## Waiting (5), in order

1. 0102-closeout-wavecheck-base: wavecheck
2. 0102-crater-film: 4 pictures
3. 0102-lip-base-ats: other
4. 0102-lip-zoom: 18 pictures
5. 0102-sealight-diag2: 78 pictures LARGE

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-tools-hooks | 01-02 10:34 | 9 min | 10/10 ok, JOBS 6, adapter apple/metal-3, render mean 20.6 s | yes |
| 0102-lip-base-lab | 01-02 10:28 | 102 s | 4/4 ok, JOBS 6, adapter apple/metal-3 | yes |
| 0102-wedge-labs | 01-02 10:28 | 4 min | run.js rc=1 (results.json written; see logs/) | yes |
| 0102-foam-parts0 | 01-02 10:27 | 2 min | 36/36 ok, JOBS 6, adapter apple/metal-3, render mean 6.5 s | yes |
| 0102-lip-base | 01-02 10:24 | 60 s | 28/28 ok, JOBS 6, adapter apple/metal-3, render mean 6.1 s | yes |
| 0102-crater-base | 01-02 10:23 | 17 s | 10/10 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | yes |
| 0102-base-gate | 01-02 10:21 | 47 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 5.3 s | yes |
| 000-0-2-1017-pipeline-newform-wc | 01-02 10:15 | 116 s | wavecheck, 7 cases | yes |
| 000-0-2-1016-pipeline-newform-check | 01-02 10:14 | 53 s | check: gpu/pipeline-newform ok | yes |
| 000-0-2-1015-pipeline-newform | 01-02 10:14 | 40 s | 4/4 ok, JOBS 6, adapter apple/metal-3, render mean 8.0 s | yes |
