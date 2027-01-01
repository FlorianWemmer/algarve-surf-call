# Render farm

Written 2027-01-01 23:15 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 22:57 | 23:15 | 170 GB | 74 %, 62 % | working |

## Running (6)

- **000-0-2231-peel-wavecheck** wavecheck, since 22:57, mac-metal-ae13
- **000-0-1-2248-lip-crater** 40 of 40, pictures, since 23:08, mac-metal-ae13
- **000-0-1-2249-lip-cavity** 35 of 35, pictures, since 23:08, mac-metal-ae13
- **000-0-1-2308-reform-track** 4 of 4, commit, since 23:09, mac-metal-ae13
- **000-0-1-2312-lip-cav2** 35 of 35, pictures, since 23:09, mac-metal-ae13
- **000-0-2258-aerial-v2** 41 of 133 LARGE, pictures, since 23:11, mac-metal-ae13

## Waiting (17), in order

1. 000-0-0-231500-xl-foamlook-c3m: other
2. 000-0-1-2315-sand: 29 pictures
3. 000-0-2258-t37-holes: 5 pictures
4. 000-0-2259-shoulder-ease: 78 pictures LARGE
5. 000-0-2300-shoulder-cuts2: other
6. 000-2217-shoulder-ids: 83 pictures LARGE
7. 000-2221-lcol-g: 90 pictures LARGE
8. 000-2226-grey-meas: 30 pictures
9. 000-2227-foamlook-8: 132 pictures LARGE
10. 000-2236-cinema-barrels-m2235: 12 pictures
11. 000-2237-cinema-film-m2235: 21 pictures
12. 000-2247-aerial-beliche: 112 pictures LARGE
13. 000-2250-cinema-frame2: 28 pictures
14. 000-2302-cinema-shore3: 6 pictures
15. 000-2310-barrel-ref-fine: other
16. 000-2318-peel-c-gate: 64 pictures LARGE
17. 007dn-holes-proof: 42 pictures

## Pictures going up

- 000-0-2252-shoulder-gate: 4 of 6 parts
- 000-0-2246-aerial-film: 13 of 15 parts
- 000-0-225757-xl-sea-seethrough: 0 of 1 parts
- 000-0-0-225757-xl-sea-seethrough: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-0-2252-shoulder-gate | 01-01 23:11 | 6 min | 61/61 ok, JOBS 6, adapter apple/metal-3, render mean 6.7 s | not yet |
| 000-0-0-225757-xl-sea-seethrough | 01-01 23:09 | 2 min | 1/1 ok, JOBS 6, adapter ?/? | not yet |
| 000-0-225757-xl-sea-seethrough | 01-01 23:09 | 4 min | 1/1 ok, JOBS 6, adapter ?/? | not yet |
| 000-0-2250-shoulder-film | 01-01 23:08 | 10 min | 6/6 ok, JOBS 6, adapter apple/metal-3, render mean 40.3 s | yes |
| 000-0-2233-peel-chase | 01-01 23:08 | 10 min | run.js rc=1 (results.json written; see logs/) | yes |
| 000-0-2246-aerial-film | 01-01 23:07 | 2 min | 8/8 ok, JOBS 6, adapter apple/metal-3, render mean 34.6 s | not yet |
| 000-0-2249-lcol-sea | 01-01 23:04 | 7 min | 184/184 ok, JOBS 6, adapter apple/metal-3, render mean 5.4 s | yes |
| 000-0-2230-aerial-lines | 01-01 23:04 | 5 min | 210/210 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | yes |
| 000-0-2239-shoulder-cuts | 01-01 23:04 | 7 min | 37/37 ok, JOBS 6, adapter apple/metal-3 | yes |
| 000-0-2245-cinema-arrbarrel | 01-01 22:59 | 2 min | 2/2 ok, JOBS 6, adapter apple/metal-3, render mean 26.6 s | yes |
