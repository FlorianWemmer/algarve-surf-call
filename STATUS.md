# Render farm

Written 2027-01-02 19:13 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:13 | 167 GB | 76 %, 30 % | working |

## Running (5)

- **0102-smooth-rim3** 7 of 7, commit, since 19:11, mac-metal-ae13
- **0102-white-weld11** 5 of 5, pictures, since 19:11, mac-metal-ae13
- **0102-wedge-pass1** 4 of 5, pictures, since 19:12, mac-metal-ae13
- **0102-strip-116** 0 of 6, pictures, since 19:13, mac-metal-ae13
- **0102-lip-risk7** 0 of 12, prepare, since 19:13, mac-metal-ae13

## Waiting (4), in order

1. 0102-crater-check-0a24559e: check
2. 0102-camera-time1: 6 pictures, exclusive
3. 0102-veil-ends5: 12 pictures
4. 0102-veil-stay2: 12 pictures

## Pictures going up

- 0102-camera-body2: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-camera-body2 | 01-02 19:13 | 2 min | 7/7 ok, JOBS 5, adapter apple/metal-3, render mean 14.1 s | not yet |
| 000-sealight-cut6 | 01-02 19:13 | 2 min | 35/35 ok, JOBS 5, adapter apple/metal-3, render mean 5.9 s | numbers, pictures here |
| 0102-lip-read7 | 01-02 19:12 | 116 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 11.9 s | numbers, pictures here |
| 0102-strip-114 | 01-02 19:11 | 57 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 8.4 s | numbers, pictures here |
| 0102-white-mapcheck1 | 01-02 19:11 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-white-map7 NOT ok | yes |
| 0102-veil-ends4 | 01-02 19:11 | 2 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 12.0 s | numbers, pictures here |
| 0102-lip-edge7 | 01-02 19:10 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 9.0 s | numbers, pictures here |
| 0102-white-weld10 | 01-02 19:10 | 89 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 14.2 s | numbers, pictures here |
| 0102-crater-next6c | 01-02 19:10 | 6 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-one-body-next6 NOT ok | yes |
| 0102-white-weld9 | 01-02 19:08 | 68 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 9.2 s | numbers, pictures here |
