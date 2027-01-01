# Render farm

Written 2027-01-01 23:05 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 22:57 | 23:05 | 173 GB | 57 %, 77 % | working |

## Running (6)

- **000-0-2231-peel-wavecheck** wavecheck, since 22:57, mac-metal-ae13
- **000-0-2233-peel-chase** 10 of 10, pictures, since 22:57, mac-metal-ae13
- **000-0-2250-shoulder-film** 6 of 6, shaders, since 22:57, mac-metal-ae13
- **000-0-2246-aerial-film** 4 of 8, pictures, since 23:04, mac-metal-ae13
- **000-0-2252-shoulder-gate** 0 of 61, pictures, since 23:04, mac-metal-ae13
- **000-0-225757-xl-sea-seethrough** 0 of 1, pictures, since 23:04, mac-metal-ae13

## Waiting (18), in order

1. 000-0-0-225757-xl-sea-seethrough: other
2. 000-0-1-2248-lip-crater: 36 pictures
3. 000-0-1-2249-lip-cavity: 32 pictures
4. 000-0-1-2308-reform-track: 4 pictures
5. 000-0-2258-aerial-v2: 132 pictures LARGE
6. 000-0-2258-t37-holes: 5 pictures
7. 000-0-2259-shoulder-ease: 78 pictures LARGE
8. 000-0-2300-shoulder-cuts2: other
9. 000-2217-shoulder-ids: 83 pictures LARGE
10. 000-2221-lcol-g: 90 pictures LARGE
11. 000-2226-grey-meas: 30 pictures
12. 000-2227-foamlook-8: 132 pictures LARGE
13. 000-2236-cinema-barrels-m2235: 12 pictures
14. 000-2237-cinema-film-m2235: 21 pictures
15. 000-2247-aerial-beliche: 112 pictures LARGE
16. 000-2250-cinema-frame2: 28 pictures
17. 000-2302-cinema-shore3: 6 pictures
18. 007dn-holes-proof: 42 pictures

## Pictures going up

- 000-0-2249-lcol-sea: 15 of 18 parts
- 000-0-2230-aerial-lines: 7 of 23 parts
- 000-0-2239-shoulder-cuts: 0 of 1 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-0-2249-lcol-sea | 01-01 23:04 | 7 min | 184/184 ok, JOBS 6, adapter apple/metal-3, render mean 5.4 s | not yet |
| 000-0-2230-aerial-lines | 01-01 23:04 | 5 min | 210/210 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | not yet |
| 000-0-2239-shoulder-cuts | 01-01 23:04 | 7 min | 37/37 ok, JOBS 6, adapter apple/metal-3 | not yet |
| 000-0-2245-cinema-arrbarrel | 01-01 22:59 | 2 min | 2/2 ok, JOBS 6, adapter apple/metal-3, render mean 26.6 s | yes |
| 000-2216-barrel-ref | 01-01 22:52 | 16 min | run.js rc=1 (results.json written; see logs/) | yes |
| 000-2219-lip-shoulder-gate | 01-01 22:51 | 2 min | 90/90 ok, JOBS 6, adapter apple/metal-3, render mean 5.3 s | yes |
| 000-0-2300-foam-front | 01-01 22:48 | 53 s | 42/42 ok, JOBS 6, adapter apple/metal-3, render mean 4.9 s | yes |
| 000-0-2235-peel-beliche | 01-01 22:47 | 2 min | 5/5 ok, JOBS 6, adapter apple/metal-3, render mean 39.9 s | yes |
| 000-0-2234-peel-films | 01-01 22:47 | 8 min | 100/100 ok, JOBS 6, adapter apple/metal-3, render mean 3.4 s | yes |
| 000-0-2238-foam-as-debug | 01-01 22:45 | 6 min | 12/12 ok, JOBS 6, adapter apple/metal-3, render mean 5.8 s | yes |
