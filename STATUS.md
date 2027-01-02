# Render farm

Written 2027-01-02 19:46 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 19:46 | 169 GB | 68 %, 24 % | working |

## Running (4)

- **0102-crater-check-cf4efb83** 1 of 1, checks, since 19:42, mac-metal-ae13
- **0102-strip-126** 8 of 8, pictures, since 19:44, mac-metal-ae13
- **0102-lip-sky11** 14 of 14, pictures, since 19:45, mac-metal-ae13
- **0102-smooth-bar3** 5 of 5, shaders, since 19:45, mac-metal-ae13

## Waiting (4), in order

1. 000-sealight-side1: 19 pictures
2. 0102-white-weld17: 8 pictures
3. 0102-smooth-bar2: 7 pictures
4. 0102-lip-rimtest1: 8 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-veil-blink1 | 01-02 19:45 | 3 min | 17/17 ok, JOBS 5, adapter apple/metal-3, render mean 15.7 s | numbers, pictures here |
| 0102-lip-read11 | 01-02 19:45 | 2 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 14.5 s | numbers, pictures here |
| 0102-smooth-bar1 | 01-02 19:44 | 80 s | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 12.0 s | numbers, pictures here |
| 0102-strip-125 | 01-02 19:43 | 2 min | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 10.0 s | numbers, pictures here |
| 0102-lip-edge11 | 01-02 19:42 | 2 min | 15/15 ok, JOBS 5, adapter apple/metal-3, render mean 9.5 s | numbers, pictures here |
| 0102-white-weld16 | 01-02 19:42 | 3 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 14.7 s | numbers, pictures here |
| 0102-crater-dropside | 01-02 19:41 | 87 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 9.8 s | numbers, pictures here |
| 0102-veil-crest1 | 01-02 19:41 | 3 min | 27/27 ok, JOBS 5, adapter apple/metal-3, render mean 7.8 s | numbers, pictures here |
| 0102-closeout-heapsoft2 | 01-02 19:40 | 2 min | 18/18 ok, JOBS 5, adapter apple/metal-3, render mean 5.3 s | numbers, pictures here |
| 0102-closeout-pair-veil-stay | 01-02 19:40 | 2 min | 3/3 ok, JOBS 5, adapter apple/metal-3, render mean 20.9 s | numbers, pictures here |
