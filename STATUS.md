# Render farm

Written 2027-01-01 18:49 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 18:46 | 18:49 | 189 GB | 70 %, 16 % | working |

## Running (3)

- **000-1848-light-v1** 31 of 31, shaders, since 18:47, mac-metal-ae13
- **007abx-foam-memory** 2 of 15, pictures, since 18:48, mac-metal-ae13
- **007cd-parts-hidden** 14 of 30, pictures, since 18:49, mac-metal-ae13

## Waiting (4), in order

1. 000-1850-light-v1m: 2 pictures, try 2, after: Net: git fetch: error: RPC failed; curl 28 Operation too slow. Less than 1000 bytes/sec transferred the last 90 seconds 
2. 007ce-face-ribs: 24 pictures
3. 007ch-lip-two-b: 32 pictures
4. 007co-arrifana-dbg: 8 pictures

## Pictures going up

- 007cn-s8-at: 1 of 5 parts
- 007aao3-zoom-probe: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 007aao3-zoom-probe | 01-01 18:49 | 106 s | 4/4 ok, JOBS 6, adapter apple/metal-3, render mean 4.5 s | not yet |
| 007cn-s8-at | 01-01 18:45 | 5 min | 41/41 ok, JOBS 6, adapter apple/metal-3, render mean 4.7 s | not yet |
| 007cm-taper-main | 01-01 18:36 | 5 min | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 4.1 s | yes |
| 000-1832-base-43f06bb521bd | 01-01 18:32 | 34 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 4.6 s | yes |
| 007ck-tonel-start | 01-01 18:27 | 5 min | 11/11 ok, JOBS 6, adapter apple/metal-3, render mean 4.4 s | yes |
| 007cj-facets-main | 01-01 18:24 | 8 min | 31/31 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | yes |
| 000-1822-base-c8df9f0a093b | 01-01 18:24 | 62 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | yes |
| 007fa-foamlook-1 | 01-01 18:23 | 99 s | 60/60 ok, JOBS 6, adapter apple/metal-3, render mean 3.4 s | yes |
| 000-1820-light-meter | 01-01 18:21 | 4 min | 50/50 ok, JOBS 6, adapter apple/metal-3, render mean 5.9 s | yes |
| 000-1818-one-breakstart-2 | 01-01 18:21 | 73 s | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 4.4 s | yes |
