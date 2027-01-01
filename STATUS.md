# Render farm

Written 2027-01-01 21:44 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 21:38 | 21:44 | 192 GB | 71 %, 52 % | PAUSE: update of farm.py |

## Running (2)

- **007cv4-wavecheck-back** wavecheck, since 21:44, mac-metal-ae13
- **000-2146-sky-v1-gate** 30 of 30, pictures, since 21:44, mac-metal-ae13

## Waiting (1), in order

1. 007cx-lip-split: 134 pictures LARGE

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-2150-film-pairs | 01-01 21:43 | 28 s | 4/4 ok, JOBS 6, adapter apple/metal-3, render mean 14.3 s | yes |
| 007aao10-s5m | 01-01 21:42 | 117 s | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | yes |
| 000-2142-sky-v1 | 01-01 21:42 | 58 s | 7/7 ok, JOBS 6, adapter apple/metal-3, render mean 6.8 s | yes |
| 000-2145-ride-grade-stills | 01-01 21:42 | 51 s | 8/8 ok, JOBS 6, adapter apple/metal-3, render mean 6.9 s | yes |
| 007cm-face-gain | 01-01 21:41 | 55 s | 12/12 ok, JOBS 6, adapter apple/metal-3, render mean 6.1 s | yes |
| 007cv3a-translate-back | 01-01 21:40 | 91 s | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 007cv3b-wavecheck-back | 01-01 21:39 | 24 s | wavecheck of gpu/back-main rc=4, no summary.json: its shaders are not translated, queue a translate job first | yes |
| 007fe-foamlook-5 | 01-01 21:39 | 51 s | 60/60 ok, JOBS 6, adapter apple/metal-3, render mean 3.7 s | yes |
| 007cu2-wavecheck-back-base | 01-01 21:38 | 2 min | wavecheck, 7 cases | yes |
| 007cv2-wavecheck-back | 01-01 21:36 | 11 s | wavecheck of gpu/back-main rc=4, no summary.json: its shaders are not translated, queue a translate job first | yes |
