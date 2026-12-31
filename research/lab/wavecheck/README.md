# The 3D wave measured against the forecast and physics (31 Dec 2026)

Measurement only: no rendering code was changed. It ran on the Mac's GPU (Apple M3 Pro, Metal, Chrome), at seven beach-hours of the page built from `main` `0b34e42` (forecast pull 2026-12-29T1250, clock 2026-12-31T12:00).

- **Heights:** the page's own wave shader, sampled through 5 cm cross-shore strips at x = 0 and ±15 m, every 0.1 s, from 40 s before the break of the biggest set wave to 25 s after. The clock is frozen at that break.
- **Set timing:** one full cycle of the set plan, 45 m outside the bank.
- **Peel, foam, lip thickness:** the page's own maps and simulations, stepped as the page steps them.
- **Lip shape:** the render kit's wave lab, desktop and phone builds. They agree within about 0.05 H.

The references are generic physics from `research/realism_targets.md`, not observations of the same hours.

## Results

**What matches:**
- The period is exactly the forecast period.
- The set interval is within 0 to 13% on 5 cases.
- Waves per set, the size of the smaller waves (within 0.06 m) and the biggest wave of the hour (within ±12%) agree.
- Height ÷ depth at the peak is 0.70 to 0.88 on the west beaches, inside 0.6 to 1.2.
- The biggest set wave is designed at 1.22 × the forecast face; the biggest wave of each set averages 1.03 × face.

**The five largest departures, with where they come from:**

1. **The breaking face is never steep or hollow.**
   - While the lip flies, the face at mid-height is 41 to 51°, where a plunger stands near vertical or overhangs.
   - The air under the lip is 0.014 to 0.044 H², a thin sliver with an ellipse of 3.6 to 11.6 : 1. A barrel of ratio 1.5 to 3 would hold about 0.15 to 0.25 H². There is no tube at all at 1.7 m.
   - The thrown sheet itself lands as designed, 0.75 to 0.77 H ahead.
   - *Where:* `web/ocean.js` `unfolded()` (the `approach`/`shape` block and the curl: `nose`, `wall`); `receiverAt()` (`cavity()`, `jetDepthScale`); `web/gpu/lip.js` `fly()`.
2. **The waves between sets are too big, too regular and too slow.**
   - All of them are 0.52 to 0.84 of the set face, none under half; the forecast has 45 to 50% under half.
   - All come at the peak period, 16 to 43% slower than the forecast's mean interval.
   - At Praia da Rocha the in-between height hits its 0.84 cap and the sets merge (19 waves per set).
   - At Amado on 4 Jan, half the sets fall below the 0.85 set line once drawn.
   - *Where:* `groupHeight()` (JS and the GLSL in `setShader`); `lull` and `beat` in `crestGroup()` and `unfolded()`; `setTrains()` (`between=min(cap,small/face)`, cap .84); `setHeights()`; `show()` (`period=h[5]`).
3. **White water starts late.** On 5 of 7 cases the face peaks first and goes white 2.5 to 8.5 s (9 to 29 m) later, by then at 63 to 86% of its peak.
   - *Where:* `peeling()`/`peelDrive()` and `peelGain` in `setTrains()`; `breaks` in the `waveMaps()` fragment shader.
4. **The bore decays too fast.** It halves within 0.33 to 0.70 local wavelengths (13 to 56 m), against 1 to 2.
   - *Where:* `propagate()` (decay `.15`, stable height `.4*h`), into `loss` in `unfolded()`.
5. **Breaker type is a hard switch on a face-only chance.**
   - `pitching = smoothstep(chance, .25, .59)` gives every set wave the same throw.
   - The bed slope plays no part: Zavial at 1.17 m on a 1:15 bed (ξ0 about 0.9) spills, while west beaches with ξ0 0.23 to 0.45 plunge from 1.7 m. Sandbars may justify the west-coast plunges.
   - *Where:* `setTrains()`, the `face<=1.` cut in `jetSection()`, `engine/character.py` `throws(face)`.

**Also:**
- On small days the rendered face is 12 to 28% above the scene's own target. The `crossSea` terms and the wind sea (`lifted`) are added on top in `unfolded()`.
- Every case breaks from 2 to 6 separate starts per 120 m, the Zavial point included. The cause is the fixed bands in `peelDrive()` and the `spread` pass in `waveMaps()`.
- Fresh foam behind a bore halves in 0.6 to 2.3 s.

All numbers per case are in `summary_20261231.json`.

**Not measured:**
- Truth for the same hours.
- On-screen whiteness: the foam field was read, not the shaded colour.
- Peel faster than about 20 m/s.
- Sandbars in the Iribarren number; Praia da Rocha is ambiguous.

## Rerun

All seven cases of any checkout in one go (page build, server, measurement, wave lab, comparison; about 4 min):

```
research/lab/wavecheck/run_all.sh <checkout> <workdir>
```

On the GPU farm: a job file `{"type":"wavecheck","build":"origin/gpu/<branch>"}` on `claude/gpu-jobs` runs it and pushes
`renders/<id>/wc/summary.json` and `summary.txt`. By hand, per case:

```
python3 ~/surf-gpu-kit/research/lab/render/build_page.py .
(cd web && python3 -m http.server 8931 --bind 127.0.0.1 &)
GPU=1 CHROME=chrome node research/lab/wavecheck/wavecheck.js ~/surf-gpu-work/wavecheck/amado-0101-10 amado 2027-01-01 10
python3 research/lab/wavecheck/analyse.py
```

`plot.py` draws side profiles of the biggest wave. Outputs stay outside git.
