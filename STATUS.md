# Render farm

Written 2027-01-02 22:06 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 22:06 | 154 GB | 82 %, 41 % | working |

## Running (6)

- **0102-veil-limit3** 18 of 40, pictures, since 22:00, mac-metal-ae13
- **0102-body-falls1** 60 of 60, shaders, since 22:00, mac-metal-ae13
- **0102-camera-trial5** 25 of 25, shaders, since 22:00, mac-metal-ae13
- **0102-strip-143** 5 of 7, pictures, since 22:05, mac-metal-ae13
- **0102-body-reel1** 0 of 39, pictures, since 22:06, mac-metal-ae13
- **0102-camera-linecheck** prepare, since 22:06, mac-metal-ae13

## Waiting (1), in order

1. 0102-camera-film2: 24 pictures

## Pictures going up

- 0102-smooth-fold9: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-smooth-fold9 | 01-02 22:06 | 3 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 15.0 s | not yet |
| 0102-veil-check23 | 01-02 22:05 | 5 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-veil-crestfix ok | yes |
| 0102-strip-142 | 01-02 22:00 | 84 s | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 11.4 s | numbers, pictures here |
| 0102-smooth-fold8 | 01-02 21:59 | 48 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 8.3 s | numbers, pictures here |
| 0102-strip-141 | 01-02 21:58 | 4 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 69.2 s | numbers, pictures here |
| 0102-camera-trial4 | 01-02 21:58 | 12 min | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 197.3 s | numbers, pictures here |
| 0102-camera-longest3 | 01-02 21:58 | 12 min | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 36.9 s | numbers, pictures here |
| 0102-crater-check-705e089d | 01-02 21:50 | 7 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-705e089d ok | yes |
| 0102-crater-check-74b69698 | 01-02 21:49 | 6 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-74b69698 ok | yes |
| 0102-body-census3 | 01-02 21:48 | 8 min | 45/45 ok, JOBS 5, adapter apple/metal-3, render mean 7.4 s | numbers, pictures here |
