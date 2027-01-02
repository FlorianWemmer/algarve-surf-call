# Render farm

Written 2027-01-02 19:11 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:11 | 168 GB | 25 %, 28 % | working |

## Running (3)

- **0102-veil-ends4** 14 of 14, shaders, since 19:08, mac-metal-ae13
- **0102-white-mapcheck1** 1 of 1, checks, since 19:08, mac-metal-ae13
- **0102-strip-114** 2 of 6, pictures, since 19:10, mac-metal-ae13

## Waiting (6), in order

1. 000-sealight-cut6: 34 pictures
2. 0102-lip-read7: 6 pictures
3. 0102-smooth-rim3: 6 pictures
4. 0102-camera-body2: 6 pictures
5. 0102-crater-check-0a24559e: check
6. 0102-lip-risk7: 12 pictures

## Pictures going up

- 0102-lip-edge7: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-lip-edge7 | 01-02 19:10 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 9.0 s | not yet |
| 0102-white-weld10 | 01-02 19:10 | 89 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 14.2 s | numbers, pictures here |
| 0102-crater-next6c | 01-02 19:10 | 6 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-one-body-next6 NOT ok | yes |
| 0102-white-weld9 | 01-02 19:08 | 68 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 9.2 s | numbers, pictures here |
| 0102-strip-113 | 01-02 19:08 | 101 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 13.2 s | numbers, pictures here |
| 0102-sealight-ama16 | 01-02 19:08 | 101 s | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 10.2 s | numbers, pictures here |
| 0102-smooth-rim2 | 01-02 19:08 | 92 s | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 10.8 s | numbers, pictures here |
| 0102-white-map1 | 01-02 19:06 | 106 s | 3/3 ok, JOBS 5, adapter apple/metal-3, render mean 8.0 s | numbers, pictures here |
| 0102-lip-edge6 | 01-02 19:06 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 8.6 s | numbers, pictures here |
| 0102-lip-read6 | 01-02 19:06 | 2 min | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 13.1 s | numbers, pictures here |
