# Render farm

Written 2027-01-02 18:55 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 18:55 | 167 GB | 23 %, 33 % | working |

## Running (4)

- **000-sealight-shade4** 22 of 22, pictures, since 18:53, mac-metal-ae13
- **0102-lip-read3** 4 of 8, pictures, since 18:53, mac-metal-ae13
- **0102-veil-ends1** 8 of 18, pictures, since 18:53, mac-metal-ae13
- **0102-white-all3** 3 of 12, pictures, since 18:53, mac-metal-ae13

## Waiting (4), in order

1. 0102-strip-holes16: 23 pictures
2. 0102-curve-foot2: 7 pictures
3. 0102-strip-110: 9 pictures
4. 0102-lip-edge4: 16 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-strip-108 | 01-02 18:53 | 2 min | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 11.8 s | numbers, pictures here |
| 0102-crater-dark1 | 01-02 18:53 | 4 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 8.9 s; check: gpu/0102-one-body-next6 ok | numbers, pictures here |
| 0102-curve-foot1 | 01-02 18:53 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-lip-edge3 | 01-02 18:53 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-veil-set1 | 01-02 18:53 | 2 min | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 4.3 s | numbers, pictures here |
| 000-sealight-shade3 | 01-02 18:51 | 106 s | 22/22 ok, JOBS 5, adapter apple/metal-3, render mean 6.4 s | numbers, pictures here |
| 000-0102-strip-109 | 01-02 18:51 | 104 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 12.3 s | numbers, pictures here |
| 0102-camera-under13 | 01-02 18:50 | 91 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 15.5 s | numbers, pictures here |
| 0102-strip-99 | 01-02 18:48 | 2 min | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-white-rim2 | 01-02 18:48 | 95 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 8.2 s | numbers, pictures here |
