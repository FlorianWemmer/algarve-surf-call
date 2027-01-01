# Render farm

Written 2027-01-01 22:48 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 21:46 | 22:48 | 163 GB | 40 %, 71 % | working |

## Running (6)

- **000-2216-barrel-ref** 33 of 33, shaders, since 22:35, mac-metal-ae13
- **000-0-2231-peel-wavecheck** wavecheck, since 22:38, mac-metal-ae13
- **000-0-2233-peel-chase** 10 of 10, pictures, since 22:40, mac-metal-ae13
- **000-0-2239-shoulder-cuts** 37 of 37, shaders, since 22:44, mac-metal-ae13
- **000-2217-shoulder-ids** 0 of 85 LARGE, pictures, since 22:47, mac-metal-ae13
- **000-2219-lip-shoulder-gate** 0 of 90 LARGE, pictures, since 22:48, mac-metal-ae13

## Waiting (15), in order

1. 000-2221-lcol-g: 90 pictures LARGE
2. 000-2223-lcol-sea: 180 pictures LARGE
3. 000-2226-grey-meas: 30 pictures
4. 000-2227-foamlook-8: 137 pictures LARGE
5. 000-2235-peel-beliche: 5 pictures
6. 000-2236-cinema-barrels-m2235: 12 pictures
7. 000-2237-cinema-film-m2235: 21 pictures
8. 000-2245-cinema-arrbarrel: 2 pictures
9. 000-2250-cinema-frame2: 28 pictures
10. 000-2300-foam-front: 42 pictures
11. 000-2302-cinema-shore3: 6 pictures
12. 007cz-aerial-lines: 210 pictures LARGE
13. 007da-aerial-film: 8 pictures
14. 007db-aerial-beliche: 112 pictures LARGE
15. 007dn-holes-proof: 42 pictures

## Pictures going up

- 000-0-2235-peel-beliche: 12 of 16 parts
- 000-0-2300-foam-front: 0 of 5 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-0-2300-foam-front | 01-01 22:48 | 53 s | 42/42 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | not yet |
| 000-0-2235-peel-beliche | 01-01 22:47 | 2 min | 5/5 ok, JOBS 6, adapter apple/metal-3, render mean 39.9 s | not yet |
| 000-0-2234-peel-films | 01-01 22:47 | 8 min | 100/100 ok, JOBS 6, adapter apple/metal-3, render mean 3.4 s | yes |
| 000-0-2238-foam-as-debug | 01-01 22:45 | 6 min | 12/12 ok, JOBS 6, adapter apple/metal-3, render mean 5.8 s | yes |
| 000-0-223850-xl-back-main2 | 01-01 22:44 | 2 min | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 000-0-2232-peel-gate | 01-01 22:42 | 3 min | 150/150 ok, JOBS 6, adapter apple/metal-3, render mean 3.8 s | yes |
| 000-2215-lip-shoulder | 01-01 22:40 | 5 min | 48/48 ok, JOBS 6, adapter apple/metal-3, render mean 11.6 s | yes |
| 000-0-2234-translate-aerial | 01-01 22:38 | 4 min | 3/3 ok, JOBS 6, adapter ?/? | yes |
| 000-2214-lipcolour2 | 01-01 22:35 | 3 min | 27/27 ok, JOBS 6, adapter apple/metal-3, render mean 7.1 s | yes |
| 000-0-2230-translate-peel | 01-01 22:35 | 4 min | 4/4 ok, JOBS 6, adapter ?/? | yes |
