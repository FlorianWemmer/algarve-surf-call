# Render farm

Written 2027-01-02 20:14 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 20:14 | 166 GB | 26 %, 29 % | working |

## Running (5)

- **000-sealight-lipside3-check** 1 of 1, checks, since 20:13, mac-metal-ae13
- **0102-power-wait1** 10 of 10, shaders, since 20:13, mac-metal-ae13
- **0102-power-wait2** 2 of 4, pictures, since 20:13, mac-metal-ae13
- **0102-lip-edge15** 0 of 27, pictures, since 20:14, mac-metal-ae13
- **0102-lip-edgefilm15** 0 of 6, pictures, since 20:14, mac-metal-ae13

## Waiting (1), in order

1. 0102-veil-crest11: 13 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-veil-crest10 | 01-02 20:13 | 37 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 7.1 s | numbers, pictures here |
| 000-sealight-side8 | 01-02 20:12 | 32 s | 11/11 ok, JOBS 5, adapter apple/metal-3, render mean 5.8 s | numbers, pictures here |
| 0102-veil-crest9 | 01-02 20:12 | 48 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.7 s | numbers, pictures here |
| 000-sealight-line | 01-02 20:11 | 2 min | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 7.5 s | numbers, pictures here |
| 0102-veil-crest8 | 01-02 20:11 | 94 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 10.5 s | numbers, pictures here |
| 0102-lip-edgefilm14 | 01-02 20:11 | 2 min | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 14.2 s | numbers, pictures here |
| 0102-lip-edge14 | 01-02 20:11 | 114 s | 27/27 ok, JOBS 5, adapter apple/metal-3, render mean 6.8 s | numbers, pictures here |
| 0102-veil-crest7 | 01-02 20:09 | 36 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | numbers, pictures here |
| 000-sealight-lipside-check | 01-02 20:08 | 92 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-sealight-lipside2 ok | yes |
| 000-sealight-side7 | 01-02 20:08 | 53 s | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 5.6 s | numbers, pictures here |
