# Render farm

Written 2027-01-02 23:00 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 23:00 | 148 GB | 20 %, 49 % | working |

## Running (4)

- **0102-camera-trial7** 26 of 26, shaders, since 22:52, mac-metal-ae13
- **0102-smooth-fold13** 28 of 28, pictures, since 22:57, mac-metal-ae13
- **0102-camera-boards1** 5 of 5, shaders, since 22:57, mac-metal-ae13
- **0102-white-sink** 7 of 14, pictures, since 22:59, mac-metal-ae13

## Waiting (3), in order

1. 000-gate-9d0c155057: gate, exclusive
2. 0102-body-one4: 13 pictures
3. 0102-camera-trial8: 28 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-crater-hook8 | 01-02 23:00 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-veil-paint2 | 01-02 23:00 | 3 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 12.7 s | numbers, pictures here |
| 000-0102-release1 | 01-02 22:59 | 3 min | check: gpu/0102-release1 ok | yes |
| 0102-camera-plate2 | 01-02 22:58 | 2 min | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 11.7 s | numbers, pictures here |
| 0102-camera-plate1 | 01-02 22:58 | 3 min | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 15.2 s | numbers, pictures here |
| 0102-strip-158 | 01-02 22:57 | 5 min | 19/19 ok, JOBS 5, adapter apple/metal-3, render mean 10.2 s | numbers, pictures here |
| 0102-body-one3 | 01-02 22:57 | 22 s | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 4.4 s | numbers, pictures here |
| 0102-smooth-fold12 | 01-02 22:57 | 5 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 14.2 s | numbers, pictures here |
| 0102-crater-open7 | 01-02 22:54 | 2 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 17.7 s | numbers, pictures here |
| 0102-body-one2 | 01-02 22:52 | 22 s | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 4.3 s | numbers, pictures here |
