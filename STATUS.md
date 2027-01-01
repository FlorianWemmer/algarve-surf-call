# Render farm

Written 2027-01-01 18:20 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 17:01 | 18:20 | 191 GB | 6 %, 28 % | working |

## Running (3)

- **007aao2-close-zavial** 7 of 13, pictures, since 18:15, mac-metal-ae13
- **007cj-facets-main** 0 of 31, pictures, since 18:16, mac-metal-ae13
- **000-1820-light-meter** 24 of 50, pictures, since 18:17, mac-metal-ae13

## Waiting (3), in order

1. 000-1818-one-breakstart-2: 30 pictures
2. 007ck-tonel-start: 9 pictures
3. 007fa-foamlook-1: 60 pictures

## Pictures going up

- 000-1804-one-heap: 2 of 7 parts
- 007ca-light-meter: 1 of 12 parts
- 007bz-film-main: 0 of 2 parts
- 007ca-crest-heap: 0 of 1 parts
- 007ca-s8-main: 0 of 3 parts
- 007abs-ww-base-main: 0 of 2 parts
- 007cb-zavial-sheet-parts: 0 of 3 parts
- 007cg-lip-two-films: 0 of 4 parts
- 007cc-face-texture: 0 of 3 parts
- 007abo-foam-r9k2: 0 of 4 parts
- 007abt-ww-heap-main-time: 0 of 7 parts
- mac-metal-ae13 cannot send: git push: error: RPC failed; HTTP 408 curl 22 The requested URL returned error: 408 send-pack: unexpected disconnect while reading sideband packet fatal: the remote end hung up unexpectedly

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 007abt-ww-heap-main-time | 01-01 18:17 | 36 s | 24/24 ok, JOBS 6, adapter apple/metal-3, render mean 4.7 s | not yet |
| 007abo-foam-r9k2 | 01-01 18:16 | 6 min | 32/32 ok, JOBS 6, adapter apple/metal-3, render mean 4.4 s | not yet |
| 007cc-face-texture | 01-01 18:16 | 5 min | 25/25 ok, JOBS 6, adapter apple/metal-3, render mean 4.0 s | not yet |
| 007cg-lip-two-films | 01-01 18:13 | 18 s | 4/4 ok, JOBS 6, adapter apple/metal-3, render mean 5.6 s | not yet |
| 000-1804-one-heap | 01-01 18:13 | 43 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 4.8 s | not yet |
| 007cb-zavial-sheet-parts | 01-01 18:10 | 41 s | 24/24 ok, JOBS 6, adapter apple/metal-3, render mean 3.8 s | not yet |
| 000-1758-one-seafilm | 01-01 18:10 | 50 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 5.1 s | yes |
| 007abs-ww-base-main | 01-01 18:10 | 27 s | 10/10 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | not yet |
| 007ca-s8-main | 01-01 18:05 | 6 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 000-1752-one-breakstart | 01-01 18:00 | 68 s | run.js rc=1 (results.json written; see logs/) | yes |
