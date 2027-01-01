# Render farm

Written 2027-01-01 22:41 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 21:46 | 22:41 | 174 GB | 68 %, 48 % | working |

## Running (6)

- **000-2216-barrel-ref** 29 of 33, pictures, since 22:35, mac-metal-ae13
- **000-0-2231-peel-wavecheck** wavecheck, since 22:38, mac-metal-ae13
- **000-0-2232-peel-gate** 150 of 150 LARGE, pictures, since 22:38, mac-metal-ae13
- **000-0-2234-peel-films** 27 of 100 LARGE, pictures, since 22:38, mac-metal-ae13
- **000-0-2238-foam-as-debug** 2 of 12, pictures, since 22:39, mac-metal-ae13
- **000-0-2233-peel-chase** 0 of 10, pictures, since 22:40, mac-metal-ae13

## Waiting (13), in order

1. 000-0-223850-xl-back-main2: other
2. 000-0-2239-shoulder-cuts: other
3. 000-2217-shoulder-ids: 83 pictures LARGE
4. 000-2219-lip-shoulder-gate: 90 pictures LARGE
5. 000-2221-lcol-g: 90 pictures LARGE
6. 000-2223-lcol-sea: 180 pictures LARGE
7. 000-2226-grey-meas: 30 pictures
8. 000-2227-foamlook-8: 132 pictures LARGE
9. 000-2236-cinema-barrels-m2235: 12 pictures
10. 000-2237-cinema-film-m2235: 21 pictures
11. 000-2250-cinema-frame2: 28 pictures
12. 007cz-aerial-lines: 210 pictures LARGE
13. 007dn-holes-proof: 42 pictures

## Pictures going up

- 000-2215-lip-shoulder: 20 of 23 parts
- 000-2206-cinema-film-base: 106 of 148 parts
- 000-0-222403-xl-tube-s5m: 0 of 1 parts
- 000-0-2234-translate-aerial: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-2215-lip-shoulder | 01-01 22:40 | 5 min | 48/48 ok, JOBS 6, adapter apple/metal-3, render mean 11.6 s | not yet |
| 000-0-2234-translate-aerial | 01-01 22:38 | 4 min | 3/3 ok, JOBS 6, adapter ?/? | not yet |
| 000-2214-lipcolour2 | 01-01 22:35 | 3 min | 27/27 ok, JOBS 6, adapter apple/metal-3, render mean 7.1 s | yes |
| 000-0-2230-translate-peel | 01-01 22:35 | 4 min | 4/4 ok, JOBS 6, adapter ?/? | yes |
| 000-0-222403-xl-tube-s5m | 01-01 22:34 | 3 min | 1/1 ok, JOBS 6, adapter ?/? | not yet |
| 000-2206-cinema-film-base | 01-01 22:32 | 19 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 000-2210-cinema-barrels-base | 01-01 22:30 | 17 min | run.js rc=1 (results.json written; see logs/) | yes |
| 000-2212-cinema-frame | 01-01 22:30 | 17 min | 28/28 ok, JOBS 6, adapter apple/metal-3, render mean 23.3 s | yes |
| 000-0-220908-xl-foamlook-c | 01-01 22:13 | 83 s | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 007cy-aerial-diag | 01-01 22:12 | 8 min | 257/257 ok, JOBS 6, adapter apple/metal-3, render mean 4.2 s | yes |
