# Render farm

Written 2027-01-02 21:03 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 21:03 | 162 GB | 16 %, 46 % | working |

## Running (7)

- **0102-camera-sweep6** 7 of 7, shaders, since 21:01, mac-metal-ae13
- **0102-strip-130** 14 of 14, pictures, since 21:02, mac-metal-ae13
- **000-0102-strip-131** 3 of 13, pictures, since 21:02, mac-metal-ae13
- **0102-white-closes** 0 of 8, pictures, since 21:03, mac-metal-ae13
- **0102-white-closes2** 0 of 14, pictures, since 21:03, mac-metal-ae13
- **0102-white-closes3** 0 of 8, pictures, since 21:03, mac-metal-ae13
- **0102-crater-bandsum** 0 of 5, pictures, since 21:03, mac-metal-ae13

## Waiting (2), in order

1. 0102-veil-layer3: 26 pictures
2. 0102-crater-check-975cab85: check

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-veil-check18 | 01-02 21:02 | 61 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-band ok | yes |
| 0102-lip-edge25-check | 01-02 21:01 | 63 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-lip-edge ok | yes |
| 0102-wedge-one-n6c-p | 01-02 21:01 | 69 s | 3/3 ok, JOBS 5, adapter apple/metal-3, render mean 10.3 s | numbers, pictures here |
| 0102-veil-band4 | 01-02 21:00 | 68 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 5.5 s | numbers, pictures here |
| 0102-lip-edgefinal25 | 01-02 21:00 | 13 s | run.js rc=2, no results.json: run.js: unknown build: a925dbf1ac8ab9b6d477f2c64ada658eb196bfa4 | yes |
| 0102-camera-clash1 | 01-02 21:00 | 46 s | 48/48 ok, JOBS 5, adapter apple/metal-3, render mean 3.1 s | numbers, pictures here |
| 0102-camera-sweep5 | 01-02 20:59 | 3 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 24.7 s | numbers, pictures here |
| 0102-lip-edge24 | 01-02 20:59 | 31 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 8.7 s | numbers, pictures here |
| 0102-wedge-one-n6b-p | 01-02 20:59 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 14.6 s | numbers, pictures here |
| 0102-wedge-pass3 | 01-02 20:59 | 2 min | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 13.2 s | numbers, pictures here |
