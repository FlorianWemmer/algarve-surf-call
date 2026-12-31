# BREAK handoff to Lorenz's agent (lip, white water, foam, spray)

**Where.** Worktree (local file), branch `worktree-agent-a28365eb3af103a89`. Commits on `ba86714`: `07dfa97`, `12b42bf`, `0218632`, `1acfee9`. `ocean_check` passes, and `golden` moved 0 of 1248 values. Where and when waves break, and how big they are, is unchanged.

## What changed and why (photo look number, source)

- **Lip glow** (ocean.js water, JET block). Light scattered forward through the sheet: Henyey-Greenstein g = .6, times Beer-Lambert `exp(-(.45,.09,.12)*path)`. The path is long at the root (green) and short at the tip (white). Look 1. Sources: Crest `OceanEmission.hlsl` SSS; Sea of Thieves, SIGGRAPH 2018.
- **Glass lip.** A thin sheet with low Fresnel loses up to .55 of its alpha unless foam covers it. Look 1. a reference photo: lip sheet L 136, sat .10.
- **`lipHood`** (sea vertex and fragment). Under a flying lip the face is 22% darker and 60% smoother, and it reflects the sheet's underside, not the sky. Look 2. reference photos: the darkest band is 25-35% down.
- **`frothThrough()`** (frothLight). Thin margins of strips, clumps and billows pass sunlight forward (HG g = .5); the thick heap stays shaded. Look 4. Beer-powder (Horizon Zero Dawn, 2015); Pixar Piper .
- **Aged simulated lace** (age above 2.5-14 s, close up only). It gathers into strands and patches, with dark water between them. This mirrors the existing `gathered` rule. Look 5.
- **Spray** (gpu/surf.js).
  - Soft particles: a fade at the water by height in radii.
  - Phase: half isotropic, half HG g = .7, the lobe capped at 4.
  - Offshore wind turns more crest spray into mist (`FEATHER` .22 on computers, .08 on phones).
  - Looks 3 and 10. a reference photo: veil L 159, sat .18. Judge's target: L* 80-90.

## Numbers against the photos

- **Face hue** (by hand from the shader). Top 192, bulk 202. Photos: bulk 225-258, cyan 187-194 only in the sunlit top third. So the bulk is 25-50 degrees too green. This is the sea/body colour; I did not change it.
- **Arrifana 11:00, 390x844.** (picture below) against (picture below).
  - Bore foam, unchanged: L* mean 84.3, L95 91.9, texture 7.7. Targets: 77, 87 and 3-5, so it is about 7 L* too bright.
  - Aged lace in strands: the share of pixels above L* 55 went from .57 to .65.
  - Lip band, unchanged: L* 32.8, hue 249. The sun is not behind the wave.
- **Arrifana 16:30.** (picture below). Only 226 pixels moved, in the heap. The sun is behind the camera.
- **Neither view tests the glow, the glass lip or the backlit spray.**

## Phone cost

- The lip fragment gains about 15 ALU operations. The sea gains one varying, a few mixes, and one grain fetch on simulated-foam pixels. White water gains one pow. Spray gains one smoothstep. Phones get less mist.
- Software frame_ms against the judge's before: +18% at 11:00 and -10% at 16:30. Both ran beside another render, so this is noise, about +3% net. Measure it alone. If the cost holds, gate `laceStrand` and `frothThrough` behind `small`.

## Risks

- Glow and glass strengths were tuned by reasoning; they may read too green or too bright.
- Spray inside a tube fades, because the height map is taken from above.
- New names are prefixed (`sunward`, `forwardLobe`, `lipSun`, `lipHood`, `sheetGlass`, `sheetPath`, `laceStrand`) after a clash with the sea glitter.

## Next, by visual gain

1. Render a backlit view, such as Beliche 2026-12-31 16:00 (sun at azimuth 232, altitude 8, offshore N wind), and tune the glow, glass and spray there.
2. Bring the bulk of the face from hue 200 toward 230-250.
3. Scale foam (`bubblesRGB`, `frothColour`) down by about 8% and warm it slightly (b* 0 to +3).
4. Backwash in `shallows()` (LAND): make the receding sheet glassier, to mirror the sky at about 1.05 times the horizon L.
