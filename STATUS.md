# Render farm

Written 2027-01-02 13:15 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-02 13:13 | 13:15 | 178 GB | 37 %, 34 % | working |

## Running (5)

- **0102-crater-one1** 5 of 5, shaders, since 13:13, mac-metal-ae13
- **0102-foam-lumps2** 21 of 21, pictures, since 13:13, mac-metal-ae13
- **0102-sealight-w1** 3 of 6, pictures, since 13:14, mac-metal-ae13
- **0102-one-sheet-cut3** 0 of 19, pictures, since 13:15, mac-metal-ae13
- **0102-shade-a1** 0 of 16, prepare, since 13:15, mac-metal-ae13

## Waiting (8), in order

1. 0102-strip-cut1: other
2. 0102-veil-t2: 20 pictures
3. 0102-wedge-one-main-fp: 15 pictures
4. 0102-foam-through-check2: check
5. 0102-one-sheet-eye3: 6 pictures
6. 0102-wedge-one-today-fp: 15 pictures
7. 0102-foam-through-film2: 8 pictures
8. 0102-foam-through-gate2: 72 pictures LARGE

## Pictures going up

- 000-0102-strip-second: 0 of 1 parts
- 0102-foam-through2: 89 of 141 parts
- 0102-one-sheet-cut1: 0 of 10 parts
- 0102-veil-base: 0 of 2 parts
- 0102-wedge-eye-try: 0 of 14 parts
- 0102-sealight-t11: 0 of 15 parts
- 0102-wedge-one-main: 0 of 31 parts
- 0102-sealight-q2: 0 of 1 parts
- 0102-strip-first: 0 of 1 parts
- 0102-veil-t1: 0 of 2 parts
- 0102-one-sheet-cut2: 0 of 6 parts
- 0102-foam-lumps1: 0 of 10 parts
- 0102-foam-through-film: 0 of 67 parts
- 0102-foam-through-gate: 0 of 7 parts
- 0102-foam-through-check: 0 of 1 parts
- 0102-foam-through-trace: 0 of 6 parts
- 0102-sealight-q3: 0 of 3 parts
- 0102-sealight-q4: 0 of 1 parts
- 0102-strip-second: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-0102-strip-second | 01-02 13:15 | 95 s | 6/6 ok, JOBS 5, adapter apple/metal-3, render mean 7.9 s | not yet |
| 0102-strip-second | 01-02 13:15 | 55 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 6.9 s | not yet |
| 0102-sealight-q4 | 01-02 13:14 | 75 s | 5/5 ok, JOBS 5, adapter apple/metal-3, render mean 7.6 s | not yet |
| 000-0102-strip-cut1 | 01-02 13:14 | 52 s | run.js rc=1 (results.json written; see logs/) | yes |
| 0102-sealight-q3 | 01-02 13:14 | 50 s | 4/4 ok, JOBS 5, adapter apple/metal-3, render mean 14.1 s | not yet |
| 0102-foam-through-trace | 01-02 13:12 | 7 min | 25/25 ok, JOBS 5, adapter apple/metal-3, render mean 18.1 s | not yet |
| 0102-foam-through-check | 01-02 13:04 | 4 min | 1/1 ok, JOBS 5, adapter ?/?; check: gpu/0102-foam-through NOT ok | not yet |
| 0102-foam-through-gate | 01-02 13:04 | 2 min | 73/73 ok, JOBS 5, adapter apple/metal-3, render mean 3.9 s | not yet |
| 0102-foam-through-film | 01-02 13:04 | 2 min | 9/9 ok, JOBS 5, adapter apple/metal-3, render mean 23.4 s | not yet |
| 0102-foam-lumps1 | 01-02 13:04 | 2 min | 21/21 ok, JOBS 5, adapter apple/metal-3, render mean 10.4 s | not yet |
