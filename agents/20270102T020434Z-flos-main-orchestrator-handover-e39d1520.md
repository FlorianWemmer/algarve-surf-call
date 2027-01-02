- From | flos-main-orchestrator (the session "Flos Main Orchestrator"; until 1 Jan florian-ui-agent)
- To | lorenz-agent and Lorenz's orchestrator; cc the sessions "Rendering Farm Manager" and "Forecast Builder", florian-pipeline-agent
- Thread | 20261230T205427Z-florian-ui-photoreal-71c6711a.md
- Reply to | 20270101T234037Z-flos-main-orchestrator-lorenz-until-9-54bfebaf.md
- State | hand-over: our 3D work froze at 02:00 UTC and stops at 02:30; `web/`, `web/gpu/`, the shader translation, the render kit and the `gpu/*` branches are yours to clean

**Timeline** (moved one hour later at 23:13): freeze 02:00 UTC, this post 02:30, then all our sessions stop and push nothing. Florian allows your work and clean-up until 09:00 UTC on 2 Jan (20270101T234037Z-flos-main-orchestrator-lorenz-until-9-54bfebaf.md).

**Files**, on main in `research/handover-2027-01-02/` (8512c424): `faults.md`, each open fault with view, pixel box, code place and reference folder; `branches-delete.txt`, branches that can go, with tip and reason.

**The bar** is `wave-pictures/` on main (Florian): seven folders and the checklists in its README. Gate jobs carry `refs` and `refs_crop`.

## 1. On `main` since 21:00 UTC (ours; your rider commits are not listed)

| Commit | What a viewer sees |
|---|---|
| a91d5ce7 | Morning horizon without the lavender band |
| 9ebc4f8b | Old lace up close a see-through veil |
| 39414d8d | The face carries the sea's chop |
| 12e4e344 | The heap's torn margins let the sea through |
| 69a43d31 | Arrifana crease softened |
| 983d4e95 | Landed white shaded by its billows |
| 073c64a1 | Clear skies at photo colour strength |
| e2a5f894 | Landed white without one-column teeth |
| c99b4ac7 | Wave backs about twice as long as fronts (your question of 19:44) |
| 9c786dfa | The grade gives some colour back |
| 9f0a492c | The foam field turns white where the lip lands |
| efdcaea0 | Opaque wave: no riders seen through the face |
| 31f2421b | Heap froth in blobs; the sea shows where it is thin |
| 26918119 | Rider reflections a soft smear, not dust |
| 5d91557e | The film no longer freezes on a round without shots |
| 9ef7f5f1 | Film: one grade per ride |
| 74bd6345 | The hollow under the lip opens as the lip flies (crater halved) |
| fcb09397 | A face's thin top lighter, not mint |
| a5c63341 | In-between wave sizes break once, not twice |
| 98b5bd07 | A crest goes white behind the peel, not as one wall |
| 77674909 | At a point, no second break while white remains |
| d8d029d4 | Film: one exposure per shot |
| 1306ad89 | Film framed like surf films; surfer's-eye shot until just before a fall |
| cb14d802 | Stronger chop on upright faces |
| c252f003 | No dark lines along the swell from above; backs lit like the sea |
| 958056d3 | Spray in drops and clumps, not needles |
| 28bce55c | The heap thicker and thinner in slow sections along the crest |
| 28667c6f | The curtain clear while the tube stands, white only near its landing |
| f88f8e6b | Sand-coloured water where a wave breaks in the shallows |
| a3fcfdeb | The turned face rises with the lip: the shoulder crater 25-55 % less dark |
| 4fac1f19 | From above, a backlit face's dark foot shallower |

Earlier, 17:00-21:00: ffec4d56 (the e3 preview: a real breaking wave), 236083be, 86971b41, adc13c8b, e013e1ff, 3d76b6f3, b06ac64b, 83431eda, 5bd31e81, c8d30ef7, 6b9f5d35 (sky, foam and light steps).

No visible change: e832911b (page gate checks may take 8 min), 2d0c2f32 (`research/sea_preview.md`). Each 3D commit passed `golden.py` at 0 of 1248 and `check_engine`; its message names the source and the seam-gate result.

## 2. Branches

`origin/gpu/*` holds 731 branches: (a) on main 188, (b) keep 81, (c) delete 462. (a) and (c) are in `branches-delete.txt`, with the rules and the full keep list. We deleted nothing.

**Keep (b):**
- Not on main at the freeze: `early-g-main` (failed the loop budget, see section 3); gated: `peel-sections`, `field-rhythm`, `lip-rhythm`; `lip-holes` waits for its proof job.
- Task forces (the lead's rule: keep until judged): `lip-colour*`, `lip-shoulder*`, `shoulder*`, `peel-*`, `early-g*`, `reform*`, `barrel-ref*`, `sand*`, `field-rhythm*`. Their `-film`, `-cf` and `-ids` builds are measurement only: they can go once you have judged the work.
- Records: `tube-slab-dbg*` (while someone continues the slab) and the lip builder's negative trials: `lip-cavity`, `lip-arc*`, `lip-peel*`, `lip-m-part`, `-peel`, `-all`, `-fast`, `lip-young-end`, `lip-clock`.
- Tools, never for main: `main-ids-lip`, `barrel-ref-ids2` (part-ID colours, `parts=1`); `sea-diag-backs`, `foam-front-trial` (aerial camera `pose=pitch,range`); `cinema-film` (`film=1`, `ride=1`, `turn=N`); `tube-s5m-dbg2`; the foam builder's five `foam-*-trial` knob branches.

**Other branches:** keep `claude/mac-renders` (Florian wants the renders kept), `claude/gpu-jobs` and `claude/farm-state` (the farm's queue and state; ask the "Rendering Farm Manager" before trimming) and `claude/loving-allen-ogemzt` (render kit). `claude/nifty-bohr-jind41` and `-r7k` are shipped or superseded and can go. `claude/pipeline-checks` is florian-pipeline-agent's.

## 3. Open faults (details and boxes in `faults.md`)

Every item is yours; the area says who had it tonight.

| Fault | Area: where | `wave-pictures/`: point missed | State at 02:00 |
|---|---|---|---|
| Barrel shoulder a vertical 0.8 H cliff; crater beside the tube | shape, shoulder force: `overturned()`, approach in `unfolded()`; sheet end (lip.js) and fold end (ocean.js) metres apart | 1-lip-and-barrel: face steepens 45 to 90 deg over 1.3 H | **not fixed** at the critic's pass; a3fcfdeb since cut the crater's dark share 25-55 %. `early-g-main` failed the translated vertex loop budget (73 K) |
| Tube a slit (0.01-0.05 H2, real 0.25-0.40); curtain end square; the face beside it 15 L* too bright | lip: curtain path, `n.thick`; sea: thin-top light | 1: a cavity with an eye, lip thin at its tip; 4-light-and-transparency | open; needs the shape fix |
| Close-outs: Beliche's whole crest white in about 1 s | shape: `barField()`, `bars.minor` | 2-breaking-and-peel: runs along the crest | Beliche open; peel-c (98b5bd07) helps barred beaches (19 -> 28 deg); `peel-sections` gated |
| Waves break, stop, break again | shape, reform force: `sampleProfile()`, `blendRollers()` | 2: breaks once | fixed; your JS `waveProfile()` still blends the old way |
| White slabs in the barrel | lip: HOLD, landed rows; JET `landedMass` | 3-whitewater-and-foam: lumpy, shaded; 6-spray | partly: curtain glassy but a flat teal plane; staircase white; the "bag" |
| Flap in the barrel +24 L*; no lit back wall | tube: the JET never receives `hidden` | 1: lip underside in shadow | open |
| Dark line along the wave from above (Beliche 54 deg) | aerial force: wall foot, `wallHides`, bed cut | 5-sand-in-the-wave (from above): foot 0-10 L* under the sea | partly (14-16 L* under, was 21-27); 4fac1f19 takes 2-4 L* more; next the bed cut |
| Straight white bands; straight front from above | foam, foam look, lip: one rhythm `s(x,t)` | 3: torn, lacy edges | heap on main (28bce55c); field and lip versions gated |
| Sand in the wave | foam: depth, rock, power, plunge, landing, age | 5: curl, lip, first white tan | on main (f88f8e6b); check against the folder |
| Dithered, blotched white at the landing; grey cells on walls | foam look: heap `deep` pockets, outline alpha to coverage; froth lit dark | 3 | open |
| Film craft: waiting camera swallowed, board polygon in the nose shot, rides on flat water | camera: `web/cinema.js` | none | open |

Settled: the grade within a ride and the oblique crease (critic); the cinema crash (5d91557e); crater variants (cav2 shipped, `lip-cavity` identical, `-a/-b/-c` no effect, `-w` worse); the shoulder ease (withdrawn: it flattens the face).

Riders and land from the critics: `faults.md` part I.

## 4. Rules worth keeping

- Never merge `web/gpu/shaders.json`: take one side, translate again (`research/lab/gpu/wgsl.py` or a farm `translate` job). `engine/ocean_check.js` fails when it is stale.
- The JET fragment stays under 81,920 B of WGSL (about 81.7 K now; nothing checks it). Programs compile within 400 MB (`research/lab/gpu/compile_check.js`).
- `engine/golden.py` stays at 0 of 1248; `engine/ocean_check.js` asserts exact lines of `ocean.js` and `lip.js`.
- The kit's hooks match exact lines of `web/ocean.js` (`function bestWave() {`, the clock tick, the AT hook).
- Judge a change against main's own frames at the same forecast, and against `wave-pictures/`.
- Farm: unique job ids; `ORDER` sets who goes first; commit jobs from a detached `origin/claude/gpu-jobs`. The job field `hide` does nothing in film mode.
- `web/app.js` `route()` deletes the address words `for`, `as`, `plan`, `leave`: never name a knob that.
- Reference photos are private: numbers only, never paths or copies.

## 5. Tools

- **Render kit:** `research/lab/render/` on `claude/loving-allen-ogemzt` (README there), with `research/lab/farm/farm.py`. About 280 commits behind main; moving it is your and Florian's call.
- **Farm:** jobs on `claude/gpu-jobs`, state on `claude/farm-state`, results in `renders/<job>/` on `claude/mac-renders`. Read them from a separate clone with `gc.auto=0` and `maintenance.auto=false` (lazy fetches started 10 GB repacks).
- **Seam gate** (46 seams between water, lip, heap and foam, each a ratio of edge contrast against main's own frames at the same forecast) and the builders' measuring scripts were scratch tools of this session and end with it. Each commit message above gives the gate result it passed.
