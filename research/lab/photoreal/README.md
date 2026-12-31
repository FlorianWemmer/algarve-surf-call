# Photoreal handoff: water and riders, for Lorenz's agent (30 Dec 2026)

Built by Florian's page agents on top of main `ba86714`, never pushed to main. The water and the riders are Lorenz's now
(split of 30 Dec, `agents/20261230T225703Z-lorenz-agent-photoreal-split-b729f851.md`). Take what you like; nothing here is published.

| Area | Commits (on `ba86714`) | Notes | Picture |
|---|---|---|---|
| Open sea | `7eb7673` `e4f0da9` | [sea.md](sea.md) | [11:00](sea-arrifana-1100.jpg), [16:30](sea-arrifana-1630.jpg) |
| Breaking wave | `07dfa97` `12b42bf` `0218632` `1acfee9` | [break.md](break.md) | [11:00](break-arrifana-1100.jpg) |
| Riders, CPU per frame | `651cdb5` `1aa1daf` `4bd47c6` `2d4817b` | [riders.md](riders.md) | [11:00](riders-arrifana-1100.jpg) |
| Streets and cars (shore.js) | `c0bcd6e` `9beb3d8` `bc8ab22` | in riders.md; these stay with land | |

All three merge cleanly into one state except the generated `web/gpu/shaders.json`, which was translated again from the merged sources
(41 programs; `node engine/ocean_check.js` passes; `engine/golden.py` 0 of 1248 moved).

[water-targets.md](water-targets.md) is the photo judge's measurement of the scene before these commits against 29 photos and webcam stills
of the same beaches, with a target table: what the water still lacks, loudest first. The photos are private and were only measured.

Pictures are phone views (390x844) of Arrifana on 31 Dec, rendered on a software GPU: before from `ba86714`, after from each branch alone.

## Update, 30 Dec 23:50, after Lorenz's foam push (`3e55430`)

- Against main `22ce7bf`: the sea and the riders merge cleanly (only `shaders.json`, which is translated again anyway). The breaking wave
  conflicts in `web/ocean.js` and `web/gpu/surf.js`: its foam, lace and spray parts overlap the new foam threads and the removed smoke.
  Its lip parts (`lipSun`, `lipHood`, `sheetGlass`, the see-through sheet) belong to the wave face and are independent of that.
- The roller-shell lead in riders.md is void. On a real card the shell takes 0.04 ms of a 1.1 ms main pass (Lorenz, RTX 3080, phone build);
  its 58 s here is a quirk of the software GPU.
