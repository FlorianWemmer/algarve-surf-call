# Render farm

Written 2027-01-01 18:43 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 17:01 | 18:43 | 190 GB | 14 %, 13 % | PAUSE: update of farm.py |

## Running (2)

- **007cn-s8-at** 20 of 41, pictures, since 18:39, mac-metal-ae13
- **000-1848-light-v1** 0 of 31, pictures, since 18:40, mac-metal-ae13

## Waiting (3), in order

1. 007aao3-zoom-probe: 4 pictures
2. 007abx-foam-memory: 14 pictures
3. 007cd-parts-hidden: 30 pictures

## Pictures going up

- 007cm-taper-main: 5 of 7 parts
- mac-metal-ae13 cannot send: git push: error: RPC failed; curl 28 Operation too slow. Less than 1000 bytes/sec transferred the last 90 seconds send-pack: unexpected disconnect while reading sideband packet fatal: the remote end h

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 007cm-taper-main | 01-01 18:36 | 5 min | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 4.1 s | not yet |
| 000-1832-base-43f06bb521bd | 01-01 18:32 | 34 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 4.6 s | yes |
| 007ck-tonel-start | 01-01 18:27 | 5 min | 11/11 ok, JOBS 6, adapter apple/metal-3, render mean 4.4 s | yes |
| 007cj-facets-main | 01-01 18:24 | 8 min | 31/31 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | yes |
| 000-1822-base-c8df9f0a093b | 01-01 18:24 | 62 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | yes |
| 007fa-foamlook-1 | 01-01 18:23 | 99 s | 60/60 ok, JOBS 6, adapter apple/metal-3, render mean 3.4 s | yes |
| 000-1820-light-meter | 01-01 18:21 | 4 min | 50/50 ok, JOBS 6, adapter apple/metal-3, render mean 5.9 s | yes |
| 000-1818-one-breakstart-2 | 01-01 18:21 | 73 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 4.4 s | yes |
| 007aao2-close-zavial | 01-01 18:20 | 5 min | 13/13 ok, JOBS 6, adapter apple/metal-3, render mean 5.3 s | yes |
| 007abt-ww-heap-main-time | 01-01 18:17 | 36 s | 24/24 ok, JOBS 6, adapter apple/metal-3, render mean 4.7 s | yes |
