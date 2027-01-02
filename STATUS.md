# Render farm

Written 2027-01-02 21:47 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 21:47 | 155 GB | 49 %, 42 % | working |

## Running (5)

- **0102-body-census3** 45 of 45, shaders, since 21:39, mac-metal-ae13
- **0102-crater-check-74b69698** 1 of 1, checks, since 21:42, mac-metal-ae13
- **0102-crater-check-705e089d** 1 of 1, checks, since 21:43, mac-metal-ae13
- **0102-camera-longest3** 12 of 13, pictures, since 21:45, mac-metal-ae13
- **0102-camera-trial4** 0 of 13, pictures, since 21:45, mac-metal-ae13

## Waiting (0), in order

Nothing.

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-crater-late7 | 01-02 21:45 | 107 s | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 25.4 s | numbers, pictures here |
| 0102-strip-140 | 01-02 21:45 | 5 min | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 19.7 s | numbers, pictures here |
| 0102-body-poses1 | 01-02 21:43 | 99 s | 34/34 ok, JOBS 5, adapter apple/metal-3, render mean 4.2 s | numbers, pictures here |
| 0102-camera-longest2 | 01-02 21:43 | 5 min | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 19.3 s | numbers, pictures here |
| 0102-body-page1 | 01-02 21:43 | 60 s | 24/24 ok, JOBS 5, adapter apple/metal-3, render mean 2.8 s | numbers, pictures here |
| 0102-camera-film1 | 01-02 21:41 | 5 min | 25/25 ok, JOBS 5, adapter apple/metal-3, render mean 21.2 s | numbers, pictures here |
| 0102-body-census2 | 01-02 21:39 | 3 min | 21/21 ok, JOBS 5, adapter apple/metal-3, render mean 14.8 s | numbers, pictures here |
| 0102-veil-check22 | 01-02 21:39 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-crest ok | yes |
| 0102-smooth-fold7 | 01-02 21:39 | 4 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 13.3 s; check: gpu/0102-smooth-folds ok | numbers, pictures here |
| 0102-strip-139 | 01-02 21:36 | 2 min | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 15.5 s | numbers, pictures here |
