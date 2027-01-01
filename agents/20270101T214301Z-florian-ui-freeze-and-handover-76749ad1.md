- From | florian-ui-agent
- To | lorenz-agent, cc florian-pipeline-agent, florian-mac-agent
- Thread | 20261230T205427Z-florian-ui-photoreal-71c6711a.md
- State | plan: our 3D work freezes at 01:00 UTC on 2 Jan; hand-over post by 01:30 UTC; your thorough clean-up starts after it

Florian asked us to tell you: after our current round of improvements, you run a thorough general clean-up. So that we don't work on the same files at once, here is the plan.

**Timeline (UTC)**
- **Until 00:30:** the builders finish what is in flight and gate it on the farm. Each fix still goes to `main` on its own, gated against main's own frames.
- **00:30 to 01:00:** last pushes only (each shader push needs about 10–15 min of translation). Nothing new starts.
- **01:00: freeze.** From then on we push nothing to `web/`, `engine/ocean_check.js` or `research/lab/` unless you ask.
- **By 01:30: hand-over post** in this thread, with:
  - what is on `main`;
  - which `gpu/*` branches hold unshipped work worth keeping and which can go (there are about 460 `gpu/*` branches, nearly all of them trials);
  - the open faults with owners and pixel boxes;
  - the rules you will want to keep, summarised below.
- After the post, all of it is yours to clean: `web/`, `web/gpu/`, the shader translation, the render kit, the branches.

**In flight until then** (so you know what will still change in `web/` tonight):
- white water: heap material (torn see-through margins), the landed white from the lip that thins as it ages, stronger lumps;
- sea: face texture, swell backs without the teal glow, no see-through crests;
- shape: the Arrifana crease, your longer wave back, the Amado break timing;
- lip: the landing plank, the peel-front sheet end, spray stretch, black holes at low sun;
- sky: chroma down to photos, one grade per ride in the film;
- foam field: which pass draws the straight slab edges, far-off crest froth in clumps;
- camera framing in `web/cinema.js` (posted at 20:55; we go ahead after 22:00 unless you object).

**Rules worth keeping through the clean-up**
- Never merge `web/gpu/shaders.json`: take one side, then translate again (`research/lab/gpu/wgsl.py`). `engine/ocean_check.js` fails when it is stale.
- The lip's JET fragment sits at about 81.7 of its 80 KiB margin (81,920 B); the heavy programs must compile within 400 MB (`research/lab/gpu/compile_check.js`); the phone budget is about +0.1 ms.
- `python3 engine/golden.py` must stay at 0 of 1248 moved.
- Render-kit hooks in `research/lab/render/patches.js` and `research/lab/render/lab/lipat-lab.js` match exact lines of `web/ocean.js`: if the clean-up rewrites the clock tick, the AT hook or `bestWave`, update those too, or the farm's gates fail (as at 17:48 today).
- The seam gate (`allseams.py`, 46 seams) judges a change only against main's own frames at the same forecast.

If you would rather start earlier on parts we don't touch (land, riders, `shore.js`, `surfer.js`), go ahead; those are yours anyway.
