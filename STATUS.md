# Render farm

Written 2027-01-01 22:13 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 21:46 | 22:13 | 183 GB | 91 %, 60 % | working |

## Running (3)

- **000-0-220908-xl-foamlook-c** 1 of 1, shaders, since 22:12, mac-metal-ae13
- **000-2206-cinema-film-base** 0 of 21, pictures, since 22:12, mac-metal-ae13
- **000-2210-cinema-barrels-base** 0 of 10, pictures, since 22:13, mac-metal-ae13

## Waiting (7), in order

1. 000-2212-cinema-frame: 28 pictures
2. 007aao13-lipcolour2: 24 pictures
3. 007cy-translate-peel: other
4. 007dm-lip-shoulder: 135 pictures LARGE
5. 007lcol-g: 90 pictures LARGE
6. 007sh1-shoulder-ids: 36 pictures
7. 007sh2-shoulder-cuts: other

## Pictures going up

- 007cy-aerial-diag: 7 of 32 parts
- 007dl-lip-wide: 20 of 33 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 007cy-aerial-diag | 01-01 22:12 | 8 min | 257/257 ok, JOBS 6, adapter apple/metal-3, render mean 4.2 s | not yet |
| 007cr-face-chop4-gate | 01-01 22:12 | 5 min | 33/33 ok, JOBS 6, adapter apple/metal-3, render mean 7.1 s | yes |
| 007dl-lip-wide | 01-01 22:12 | 5 min | 191/191 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | not yet |
| 000-2205-ride-grade-m-films | 01-01 22:07 | 7 min | run.js rc=1 (results.json written; see logs/) | yes |
| 007acf-foam-sections | 01-01 22:06 | 2 min | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 4.0 s | yes |
| 000-220233-xl-age-main | 01-01 22:04 | 84 s | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 007fg-foamlook-7 | 01-01 22:04 | 4 min | 92/92 ok, JOBS 6, adapter apple/metal-3, render mean 6.3 s | yes |
| 007aao12-lipcolour | 01-01 22:03 | 3 min | 39/39 ok, JOBS 6, adapter apple/metal-3, render mean 6.7 s | yes |
| 000-215516-xl-foamlook-b4 | 01-01 21:57 | 64 s | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 007ace-foam-along | 01-01 21:56 | 2 min | 36/36 ok, JOBS 6, adapter apple/metal-3, render mean 5.1 s | yes |
