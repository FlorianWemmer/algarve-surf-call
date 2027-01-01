# Render farm

Written 2027-01-01 18:09 UTC. The farm writes this at least every 5 min while it is alive; an older page means it is not running.
The same for programs: `queue.json`. How a file ended: `done/<id>.json` (`uploaded`: all its pictures are on `claude/mac-renders`).

| Worker | Kind | Alive since | Last sign | Free disk | GPU now, 10 min | |
|---|---|---|---|---|---|---|
| mac-metal-ae13 | metal | 2027-01-01 17:01 | 18:09 | 193 GB | 0 %, 12 % | no network: git fetch: fatal: unable to access 'https://github.com/FlorianWemmer/algarve-surf-call.git/': Failed to connect to githu |

## Running (0)

Nothing.

## Waiting (3), in order

1. 000-1803-light-meter: 50 pictures
2. 007abo-foam-r9k2: 30 pictures
3. 007abs-ww-base-main: 10 pictures

## Pictures going up

- 007ca-light-meter: 1 of 12 parts
- 007bz-film-main: 0 of 2 parts
- 007ca-crest-heap: 0 of 1 parts
- 007ca-s8-main: 0 of 3 parts
- mac-metal-ae13 cannot send: git push: fatal: unable to access 'https://github.com/FlorianWemmer/algarve-surf-call.git/': Failed to connect to github.com port 443 after 3 ms: Couldn't connect to server

## Last 10 finished

| File | At | Took | Result | Pictures up |
|---|---|---|---|---|
| 007ca-s8-main | 01-01 18:05 | 6 min | run.js rc=1 (results.json written; see logs/) | not yet |
| 000-1752-one-breakstart | 01-01 18:00 | 68 s | run.js rc=1 (results.json written; see logs/) | yes |
| 007ca-crest-heap | 01-01 17:59 | 28 s | 8/8 ok, JOBS 6, adapter apple/metal-3, render mean 5.3 s | not yet |
| 007bz-film-main | 01-01 17:59 | 5 min | 13/13 ok, JOBS 6, adapter apple/metal-3, render mean 6.5 s | not yet |
| 007ca-light-meter | 01-01 17:59 | 63 s | 50/50 ok, JOBS 6, adapter apple/metal-3, render mean 5.0 s | not yet |
| 007abn-foam-r9k | 01-01 17:59 | 7 min | run.js rc=1 (results.json written; see logs/) | yes |
| 007aao1-tube-s4 | 01-01 17:58 | 2 min | run.js rc=1 (results.json written; see logs/) | yes |
| 007abr-ww-heap-main | 01-01 17:56 | 5 min | run.js rc=1 (results.json written; see logs/) | yes |
| 007cf-lip-two-gate | 01-01 17:53 | 88 s | run.js rc=1 (results.json written; see logs/) | yes |
| 007by-crest-terms | 01-01 17:52 | 20 s | 18/18 ok, JOBS 6, adapter apple/metal-3, render mean 4.2 s | yes |
