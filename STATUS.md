# Render farm

Written 2027-01-02 21:30 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 21:30 | 158 GB | 85 %, 55 % | working |

## Running (5)

- **0102-camera-trial3** 24 of 25, pictures, since 21:25, mac-metal-ae13
- **0102-smooth-fold5** 4 of 5, pictures, since 21:27, mac-metal-ae13
- **0102-veil-noise1** 1 of 7, pictures, since 21:27, mac-metal-ae13
- **0102-body-census1** 29 of 30, pictures, since 21:28, mac-metal-ae13
- **000-0102-strip-138** 6 of 6, shaders, since 21:28, mac-metal-ae13

## Waiting (5), in order

1. 0102-closeout-crest6: 17 pictures
2. 0102-camera-longest1: 12 pictures
3. 0102-veil-limit2: 20 pictures
4. 0102-body-cut1: 12 pictures
5. 0102-veil-check22: check

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-crater-check-4e595886 | 01-02 21:28 | 3 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-4e595886 ok | yes |
| 000-0102-strip-137 | 01-02 21:27 | 67 s | 2/2 ok, JOBS 5, adapter apple/metal-3, render mean 9.8 s | numbers, pictures here |
| 0102-veil-check21 | 01-02 21:27 | 4 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-crest ok | yes |
| 0102-smooth-fold4 | 01-02 21:26 | 61 s | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 8.5 s | numbers, pictures here |
| 0102-veil-limit1 | 01-02 21:25 | 3 min | 33/33 ok, JOBS 5, adapter apple/metal-3, render mean 6.9 s | numbers, pictures here |
| 000-0102-strip-136 | 01-02 21:25 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 10.3 s | numbers, pictures here |
| 0102-closeout-crest | 01-02 21:25 | 2 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 16.1 s | numbers, pictures here |
| 0102-crater-soft7 | 01-02 21:24 | 2 min | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 16.2 s | numbers, pictures here |
| 0102-smooth-fold3 | 01-02 21:22 | 4 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 8.4 s | numbers, pictures here |
| 0102-camera-trial2 | 01-02 21:22 | 4 min | 31/31 ok, JOBS 5, adapter apple/metal-3, render mean 29.2 s | numbers, pictures here |
