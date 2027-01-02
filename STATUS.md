# Render farm

Written 2027-01-02 00:24 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 22:57 | 00:24 | 139 GB | 82 %, 70 % | working |

## Running (6)

- **000-2236-cinema-barrels-m2235** 12 of 12, pictures, since 00:08, mac-metal-ae13
- **000-0-1-0018-early-g** 78 of 78 LARGE, shaders, since 00:17, mac-metal-ae13
- **000-0-1-0020-lip-hang-early** 14 of 14, shaders, since 00:20, mac-metal-ae13
- **000-0-1-0022-foamlook-t37diag** 7 of 9, pictures, since 00:22, mac-metal-ae13
- **000-0-1-0003-tube-slabdbg2** 0 of 2, pictures, since 00:24, mac-metal-ae13
- **000-0-1-0025-field-rhythm** 0 of 78 LARGE, pictures, since 00:24, mac-metal-ae13

## Waiting (11), in order

1. 000-0-1-0025-lip-state: 3 pictures
2. 000-0010-rise-main-gate: 60 pictures
3. 000-0026-aerial-ship: 84 pictures LARGE
4. 000-2237-cinema-film-m2235: 21 pictures
5. 000-2310-barrel-ref-fine: other
6. 000-2325-aerial-v2-film: 12 pictures
7. 000-2331-aerial-refs: 16 pictures
8. 000-2335-peel-sections-gate: 64 pictures LARGE
9. 000-2338-aerial-v2-gate: 90 pictures LARGE
10. 000-2345-rise-f2: 18 pictures
11. 007dn-holes-proof: 42 pictures

## Pictures going up

- 000-2227-foamlook-8: 0 of 5 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-2227-foamlook-8 | 01-02 00:24 | 16 min | 135/135 ok, JOBS 6, adapter apple/metal-3, render mean 5.1 s | not yet |
| 000-0-2300-shoulder-cuts2 | 01-02 00:23 | 20 min | run.js rc=1 (results.json written; see logs/) | yes |
| 000-0-0-001533-xl-peel-c-ship | 01-02 00:22 | 5 min | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 000-0-1-0002-tube-slabdbg | 01-02 00:20 | 3 min | 2/2 ok, JOBS 6, adapter apple/metal-3, render mean 46.6 s | yes |
| 000-2221-lcol-g | 01-02 00:17 | 12 min | 94/94 ok, JOBS 6, adapter apple/metal-3, render mean 3.2 s | yes |
| 000-0-1-0010-sand4 | 01-02 00:17 | 5 min | 14/14 ok, JOBS 6, adapter apple/metal-3, render mean 3.0 s | yes |
| 000-0-1-0015-ride-films-hold | 01-02 00:16 | 109 s | 5/5 ok, JOBS 6, adapter apple/metal-3, render mean 19.6 s | yes |
| 000-2226-grey-meas | 01-02 00:15 | 9 min | 30/30 ok, JOBS 6, adapter apple/metal-3, render mean 3.1 s | yes |
| 000-0-0-000925-xl-reform | 01-02 00:11 | 64 s | 1/1 ok, JOBS 6, adapter ?/? | yes |
| 000-0-1-0001-tube-underdbg | 01-02 00:10 | 2 min | 6/6 ok, JOBS 6, adapter apple/metal-3, render mean 13.7 s | yes |
