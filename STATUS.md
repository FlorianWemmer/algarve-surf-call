# Render farm

Written 2027-01-02 21:16 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 21:16 | 160 GB | 77 %, 35 % | working |

## Running (6)

- **0102-camera-trial1** 31 of 31, shaders, since 21:09, mac-metal-ae13
- **0102-veil-final1** 28 of 28, pictures, since 21:13, mac-metal-ae13
- **000-0102-strip-133** 10 of 10, shaders, since 21:14, mac-metal-ae13
- **0102-veil-check20** 1 of 1, checks, since 21:14, mac-metal-ae13
- **0102-white-check10** prepare, since 21:16, mac-metal-ae13
- **0102-smooth-fold2** 0 of 9, prepare, since 21:16, mac-metal-ae13

## Waiting (3), in order

1. 0102-crater-check-4bffb861: check
2. 0102-camera-trial2: 30 pictures
3. 0102-crater-rim7: 6 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-white-sway | 01-02 21:16 | 3 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 13.2 s | numbers, pictures here |
| 0102-crater-bedlow7 | 01-02 21:14 | 96 s | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 9.3 s | numbers, pictures here |
| 0102-smooth-fold1 | 01-02 21:14 | 103 s | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-veil-check19 | 01-02 21:13 | 4 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-crest NOT ok | yes |
| 0102-crater-bed7 | 01-02 21:13 | 2 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 4.1 s | numbers, pictures here |
| 0102-white-pass | 01-02 21:13 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 5.8 s | numbers, pictures here |
| 0102-crater-check-5c259146 | 01-02 21:13 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-5c259146 ok | yes |
| 000-0102-strip-132 | 01-02 21:12 | 63 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 9.4 s | numbers, pictures here |
| 0102-white-burst | 01-02 21:10 | 2 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 11.4 s | numbers, pictures here |
| 0102-white-closed | 01-02 21:10 | 2 min | 16/16 ok, JOBS 5, adapter apple/metal-3, render mean 13.8 s | numbers, pictures here |
