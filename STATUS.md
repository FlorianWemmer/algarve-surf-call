# Render farm

Written 2027-01-02 20:31 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: its results are on `claude/mac-renders`; `here`: all but the pictures, which are on the machine that made them, see PICTURES.txt there).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 19:35 | 20:31 | 165 GB | 62 %, 19 % | working |

## Running (4)

- **000-sealight-power** 4 of 5, pictures, since 20:29, mac-metal-ae13
- **0102-lip-edge19** 10 of 22, pictures, since 20:29, mac-metal-ae13
- **0102-white-sheets** 1 of 12, pictures, since 20:29, mac-metal-ae13
- **0102-white-gap22** 0 of 8, pictures, since 20:30, mac-metal-ae13

## Waiting (1), in order

1. 0102-veil-crest19: 24 pictures

## Pictures going up

All up.

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 0102-crater-which | 01-02 20:30 | 88 s | 12/12 ok, JOBS 5, adapter apple/metal-3, render mean 7.7 s | numbers, pictures here |
| 0102-veil-crest18 | 01-02 20:29 | 54 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.7 s | numbers, pictures here |
| 0102-crater-check-4f16c8da | 01-02 20:29 | 72 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-4f16c8da ok | yes |
| 0102-crater-wait | 01-02 20:28 | 50 s | 13/13 ok, JOBS 5, adapter apple/metal-3, render mean 4.5 s | numbers, pictures here |
| 0102-veil-crest17 | 01-02 20:28 | 67 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 8.7 s | numbers, pictures here |
| 0102-power-wait8 | 01-02 20:27 | 44 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.3 s | numbers, pictures here |
| 0102-crater-check-eccca2c0 | 01-02 20:27 | 94 s | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-crater-check-eccca2c0 ok | yes |
| 0102-veil-crest16 | 01-02 20:27 | 58 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 4.7 s | numbers, pictures here |
| 0102-lip-edge18 | 01-02 20:26 | 61 s | run.js rc=1 (results.json written; see logs/) | numbers, pictures here |
| 0102-veil-crest15 | 01-02 20:25 | 32 s | 14/14 ok, JOBS 5, adapter apple/metal-3, render mean 5.2 s | numbers, pictures here |
