# Motion and smoothness: handoff

Worktree (local file), branch `worktree-agent-a740ecd7353a94a66`, based on `ba86714`. No shader strings or top-level `const` lines changed, so no translation is needed. `node engine/ocean_check.js` passes, `engine/golden.py` reports 0 of 1248 moved. The scene opens through `render.sh` at 390x844 with 0 errors.

## Riders and performance (web/ocean.js), for Lorenz's agent
- `651cdb5` waitForSet: a seated surfer sits lower (`perch`) and the nose rises about 17 degrees, turned about the seat. Both fade out on grip or prone. In a reference photo the top of the head is 0.45 to 0.6 m above the water. It was 0.87 m before and is 0.67 m now (`1aa1daf` lowers it another 5 cm).
  ride: the bank comes from the turn itself, `atan(0.8*v*yawRate/g)`, capped at 0.9 rad. The old cap was 0.38 rad, and reference photos show 30 to 40 degrees. Strokes on the way back are slower: 0.69 became 0.52, about 60 a minute.
- `4bd47c6` Faster posing with the same output. The sections a waiting surfer meets and the takeoff shoulders (`priority`) are kept until the sea state changes (`noteSea()` signature: uniforms, profile texture versions, set plan). `crestRise` and `profileAt` no longer use closures. A node replay showed every instance matrix identical (max diff 0).
- `2d4817b` Waiting surfers more than 1.6x outside the frame, or behind the eye, are counted in `people` (shot framing) but not posed (`unseen()`). The mirror sees 1.45x.
- Posing CPU per frame (`paddle()`, node replay of a busy line-up, 31 seats, 60 s at 60 Hz, median): 1.35-1.45 ms before, 0.85 ms with the memo, 0.60 ms phone / 0.65 ms desktop frame with culling. p99 dropped from about 3 ms to about 1 ms. Harness: `motion/rh/make.py`.

## Street and cars (web/shore.js), for land
- `c0bcd6e` `paceWay()`: speed limited to 2 m/s² across in bends (radius from the circle through points 4 m before and after), braking ahead at 2 m/s² and speeding up after. Stop lamps are lit while braking. Passing cars run at 9.5-12 m/s, and collision checks use the same timing.
- `9beb3d8` The group's own cars do the same on the way in and out of the car park (8.5 m/s, start and stop at rest). Drive times change by -4% to +16%.
- `bc8ab22` Paces are built in `settle` every 2 m. Before this, building them lazily made the first frame 22-33 ms slower.
- Cost: traffic 0.035-0.049 ms a frame (p99.9 0.23 ms), with no periodic spikes (`motion/streetcost.mjs`).

## Per-pass GPU cost
- After, 390x844 (arrifana 2026-12-31 11:00, 0 errors, build 207 s): frame_ms 111912. Main paint 390x644 x4 MSAA 98.6 s, castShadows 512² 5.2 s, reflectCoast 339x560 1.3 s (678x1120 5.2 s in another frame), finish passes under 0.4 s together. Another render shared the cores during this run, so only compare it with a before taken under the same load. Log: `motion/shots/after-390x844.log`, picture: `motion/shots/after-arrifana-1100-390x844.png`. The judge renders the before from 8770.
- None of these commits changes the GPU work, apart from fewer waiting-surfer instances when line-up peaks lie off-frame. The gain is on the CPU, as listed above.

## Risks
- Culling: a surfer coming back into the frame is posed again in the same picture. Poses depend only on clock and seat, so nothing pops. Wakes and board-contact cells of culled surfers are not written. They lie off-frame.
- Memo: if a new uniform starts to steer `sectionAt`, it has to be added to `noteSea()`, or sections go stale.
- The stronger bank has not been checked in a close-up render. It needs one look at a fast rider (bench.js has CLOSE picks).

## Next steps, by expected gain
1. Roller shell (`whitewater()`, ocean.js:1321), about 58 s of a 93.6 s main pass on desktop (render engineer). Leads for geometry and draw setup only:
   - Order the index front to back. Rows now run from behind the crest toward the shore, which is back to front for a shore camera. Reversing them lets early-Z reject the hidden back rows on Mali and Adreno. SwiftShader probably does no early-Z with discard or alpha-to-coverage, so it will not show there.
   - Add `g.cells` with `shifted` (as the sea grid does: column chunks, pad by excursion and bend) so off-frame columns are skipped. A phone portrait shows about 30% of the ±112 m strip, and the vertex shader is heavy.
   - Fewer rows for small faces: rows are 4 cm apart at a 0.6 m face on desktop. At the default views (at least 24 px/m on desktop, 15 px/m on phone) quads are 2.5-4 px, so density by distance helps less than the first two.
2. Swash phase tied to bore arrival, and bores slowing to √(g·h) inside. Both need land-shader uniforms and translation.
3. The `show` pass in `finish()` is a plain full-resolution copy before the renderer's own present blit, so one of the two can go (SKY area).
4. Inside hand dragging in hard bottom turns (a reference photo). Check the sign in a close-up first.
