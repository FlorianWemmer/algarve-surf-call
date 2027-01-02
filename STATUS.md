# Render farm

Written 2027-01-02 21:33 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 21:33 | 158 GB | 54 %, 51 % | working |

## Running (7)

- **0102-camera-trial3** 25 of 25, shaders, since 21:25, mac-metal-ae13
- **0102-body-census1** 30 of 30, shaders, since 21:28, mac-metal-ae13
- **0102-veil-limit2** 3 of 23, pictures, since 21:30, mac-metal-ae13
- **0102-closeout-crest6** 11 of 19, pictures, since 21:30, mac-metal-ae13
- **0102-camera-longest1** 13 of 13, pictures, since 21:30, mac-metal-ae13
- **0102-body-cut1** 6 of 14, pictures, since 21:30, mac-metal-ae13
- **0102-smooth-fold6** 1 of 4, pictures, since 21:31, mac-metal-ae13

## Waiting (4), in order

1. 0102-strip-139: 7 pictures
2. 0102-veil-check22: check
3. 0102-smooth-fold7: 8 pictures
4. 0102-body-census2: 20 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-smooth-fold5 | 01-02 21:30 | 3 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 12.1 s | numbers, pictures here |
| 0102-veil-noise1 | 01-02 21:30 | 3 min | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 5.8 s | numbers, pictures here |
| 000-0102-strip-138 | 01-02 21:30 | 83 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 15.5 s | numbers, pictures here |
| 0102-crater-check-4e595886 | 01-02 21:28 | 3 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-4e595886 ok | yes |
| 000-0102-strip-137 | 01-02 21:27 | 67 s | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 9.8 s | numbers, pictures here |
| 0102-veil-check21 | 01-02 21:27 | 4 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-crest ok | yes |
| 0102-smooth-fold4 | 01-02 21:26 | 61 s | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 8.5 s | numbers, pictures here |
| 0102-veil-limit1 | 01-02 21:25 | 3 min | 33/33 ok, JOBS 5, adapter apple/metal-3, render mean 6.9 s | numbers, pictures here |
| 000-0102-strip-136 | 01-02 21:25 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 10.3 s | numbers, pictures here |
| 0102-closeout-crest | 01-02 21:25 | 2 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 16.1 s | numbers, pictures here |
