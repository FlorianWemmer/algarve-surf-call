# Render farm

Written 2027-01-01 21:37 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 21:00 | 21:37 | 182 GB | 26 %, 36 % | PAUSE: update of farm.py |

## Running (1)

- **007cu2-wavecheck-back-base** wavecheck, since 21:35, mac-metal-ae13

## Waiting (1), in order

1. 007fe-foamlook-5: 60 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 007cv2-wavecheck-back | 01-01 21:36 | 11 s | wavecheck of gpu/back-main rc=4, no summary.json: its shaders are not translated, queue a translate job first | yes |
| 007acc-foam-lean-small | 01-01 21:35 | 3 s | 11/11 ok, JOBS 6, adapter apple/metal-3, render mean 6.0 s | yes |
| 007cl-mirror-diag | 01-01 21:34 | 67 s | 10/10 ok, JOBS 6, adapter apple/metal-3, render mean 5.5 s | yes |
| 000-2131-ride-grade-translate | 01-01 21:27 | 95 s | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 007ck-swell-backs | 01-01 21:09 | 2 min | 46/46 ok, JOBS 6, adapter apple/metal-3, render mean 3.8 s | yes |
| 000-2112-sky-chroma | 01-01 21:08 | 61 s | 26/26 ok, JOBS 6, adapter apple/metal-3, render mean 4.7 s | yes |
| 007acb-foam-lean | 01-01 20:51 | 10 s | 47/47 ok, JOBS 6, adapter apple/metal-3, render mean 6.1 s | yes |
| 007fd-foamlook-4 | 01-01 20:51 | 114 s | 32/32 ok, JOBS 6, adapter apple/metal-3, render mean 3.7 s | yes |
| 007cw-back-gate | 01-01 20:50 | 86 s | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 4.0 s | yes |
| 007cv-wavecheck-back | 01-01 20:49 | 63 s | FAILED, see FAILED.txt | yes |
