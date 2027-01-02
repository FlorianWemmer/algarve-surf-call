# Render farm

Written 2027-01-02 00:06 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 22:57 | 00:06 | 148 GB | 29 %, 50 % | working |

## Running (6)

- **000-0-1-2355-early-approach** 90 of 90 LARGE, shaders, since 23:58, mac-metal-ae13
- **000-0-1-2358-early-gather** 9 of 9, shaders, since 00:01, mac-metal-ae13
- **000-0-2300-shoulder-cuts2** 10 of 31, pictures, since 00:03, mac-metal-ae13
- **000-0005-barrel-ref-main00** 19 of 20, pictures, since 00:04, mac-metal-ae13
- **000-2221-lcol-g** 0 of 94 LARGE, pictures, since 00:05, mac-metal-ae13
- **000-2226-grey-meas** 0 of 30, pictures, since 00:05, mac-metal-ae13

## Waiting (14), in order

1. 000-0-1-0001-tube-underdbg: 4 pictures
2. 000-2227-foamlook-8: 132 pictures LARGE
3. 000-2236-cinema-barrels-m2235: 12 pictures
4. 000-2237-cinema-film-m2235: 21 pictures
5. 000-2310-barrel-ref-fine: other
6. 000-2325-aerial-v2-film: 12 pictures
7. 000-2327-lcol-shoulder: 54 pictures
8. 000-2331-aerial-refs: 16 pictures
9. 000-2335-peel-sections-gate: 64 pictures LARGE
10. 000-2338-aerial-v2-gate: 90 pictures LARGE
11. 000-2338-shoulder-rx-film: 1 pictures
12. 000-2345-rise-f2: 18 pictures
13. 007dn-holes-proof: 42 pictures
14. 009-2217-shoulder-ids: 83 pictures LARGE

## Pictures going up

- 000-0-1-0005-lip-arc2: 0 of 6 parts
- 000-0-1-2350-shoulder-rise: 20 of 24 parts
- 000-0-1-2351-ride-films-after: 1 of 5 parts
- 000-0-0-235600-xl-lip-colour-m: 0 of 1 parts
- 000-0-1-2357-cinema-eyes5: 0 of 10 parts

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 000-0-1-0005-lip-arc2 | 01-02 00:05 | 2 min | 41/41 ok, JOBS 6, adapter apple/metal-3, render mean 5.8 s | not yet |
| 000-0-1-2350-shoulder-rise | 01-02 00:05 | 11 min | 42/42 ok, JOBS 6, adapter apple/metal-3, render mean 10.1 s | not yet |
| 000-0-1-2357-cinema-eyes5 | 01-02 00:04 | 2 min | 10/10 ok, JOBS 6, adapter apple/metal-3, render mean 23.5 s | not yet |
| 000-0-0-235600-xl-lip-colour-m | 01-02 00:03 | 6 min | 1/1 ok, JOBS 6, adapter ?/? | not yet |
| 000-0-1-2346-reform-zavial | 01-02 00:03 | 11 min | 37/37 ok, JOBS 6, adapter apple/metal-3, render mean 6.9 s | yes |
| 000-0-1-0000-tube-under | 01-02 00:01 | 8 min | 37/37 ok, JOBS 6, adapter apple/metal-3, render mean 14.0 s | yes |
| 000-0-1-2350-sand3 | 01-02 00:01 | 9 min | 20/20 ok, JOBS 6, adapter apple/metal-3, render mean 9.3 s | yes |
| 000-0-1-2351-ride-films-after | 01-01 23:58 | 2 min | 5/5 ok, JOBS 6, adapter apple/metal-3, render mean 47.0 s | not yet |
| 000-0-1-2331-foamlook-grazing | 01-01 23:56 | 16 min | 99/99 ok, JOBS 6, adapter apple/metal-3, render mean 6.2 s | yes |
| 000-0-1-2350-lip-curtain | 01-01 23:55 | 3 min | 34/34 ok, JOBS 6, adapter apple/metal-3, render mean 6.4 s | yes |
