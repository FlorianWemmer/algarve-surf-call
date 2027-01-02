# Render farm

Written 2027-01-02 19:12 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 18:49 | 19:12 | 167 GB | 59 %, 29 % | working |

## Running (6)

- **000-sealight-cut6** 34 of 35, pictures, since 19:11, mac-metal-ae13
- **0102-lip-read7** 8 of 8, pictures, since 19:11, mac-metal-ae13
- **0102-smooth-rim3** 3 of 7, pictures, since 19:11, mac-metal-ae13
- **0102-camera-body2** 5 of 7, pictures, since 19:11, mac-metal-ae13
- **0102-white-weld11** 1 of 5, pictures, since 19:11, mac-metal-ae13
- **0102-wedge-pass1** 0 of 5, pictures, since 19:12, mac-metal-ae13

## Waiting (6), in order

1. 0102-crater-check-0a24559e: check
2. 0102-veil-ends5: 12 pictures
3. 0102-strip-116: 4 pictures
4. 0102-lip-risk7: 12 pictures
5. 0102-camera-time1: 6 pictures, exclusive
6. 0102-veil-stay2: 12 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-strip-114 | 01-02 19:11 | 57 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 8.4 s | numbers, pictures here |
| 0102-white-mapcheck1 | 01-02 19:11 | 2 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-white-map7 NOT ok | yes |
| 0102-veil-ends4 | 01-02 19:11 | 2 min | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 12.0 s | numbers, pictures here |
| 0102-lip-edge7 | 01-02 19:10 | 2 min | 20/20 ok, JOBS 5, adapter apple/metal-3, render mean 9.0 s | numbers, pictures here |
| 0102-white-weld10 | 01-02 19:10 | 89 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 14.2 s | numbers, pictures here |
| 0102-crater-next6c | 01-02 19:10 | 6 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-one-body-next6 NOT ok | yes |
| 0102-white-weld9 | 01-02 19:08 | 68 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 9.2 s | numbers, pictures here |
| 0102-strip-113 | 01-02 19:08 | 101 s | 8/8 ok, JOBS 5, adapter apple/metal-3, render mean 13.2 s | numbers, pictures here |
| 0102-sealight-ama16 | 01-02 19:08 | 101 s | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 10.2 s | numbers, pictures here |
| 0102-smooth-rim2 | 01-02 19:08 | 92 s | 10/10 ok, JOBS 5, adapter apple/metal-3, render mean 10.8 s | numbers, pictures here |
