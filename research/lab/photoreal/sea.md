# Sea handoff (SEA builder, 30 Dec 2026)

Worktree (local file), branch `worktree-agent-af1d97eabe9968707`, on top of `ba86714`.
- `7eb7673`: shaders and spectrum. Translated; `node engine/ocean_check.js` passes; `engine/golden.py` shows 0 of 1248 values moved.
- `e4f0da9`: `research/sea_preview.md` updated.

## What changed and why

In `web/ocean.js`, inside `water` (which the lip shares through `JET`):
1. **Sun glitter** is a normalised Cox–Munk microfacet BRDF, with facet Fresnel and Smith masking and shadowing (Bruneton, Neyret & Holzschuch 2010, eq. 14–17). The new `smithLambda()` follows Walter et al. 2007.
   - Variance is the unresolved share of Cox–Munk, using the existing LEAN split (Olano & Baker 2010).
   - Close by the peak is narrow, about 1.4× the old one. Toward a low sun the far path is wide and saturates; the old one peaked at .67. The Arrifana webcam path measures 229/226/223.
   - It is added as energy, capped at 9. The free scale is `.3`.
2. **Depth colour** uses per-channel Beer–Lambert K = (.55, .33, .44)/m, about Jerlov coastal type 7, with the same mean of .44. The bed is plain wet sand that fades by transmission (Maritorena, Morel & Gentili 1994). The hand-painted teal bed is gone.
3. **Crest glow** follows Atlas, GDC 2019: height × max(0,−v·L)⁴ × (.5−.5 L·N)³, sunlit only, dark sea-green. It is not used in `JET`.

In `web/gpu/sea.js`, `energy()`:

4. **Short waves** follow Elfouhaily et al. 1997: α_m from the friction velocity (Wu 1982), c_m = .23, k_m = 370, and their spreading.
   - Mean-square slope at 5, 8 and 12 m/s goes from .020, .022 and .024 to .026, .038 and .053. Cox–Munk gives .029, .044 and .064.
   - Wind-sea Hs is unchanged.
   - It compiles in Chrome WebGPU with 0 messages.

Not touched: `swellLight`, `staticShadow`, the mirror pass, the sky-reflection strength, and the far-sea colour, which my estimate already put at .55–.6 of the horizon sky, as the webcams show.

## Against the photo targets

Measured with the judge's `meas.py`, phone 390x844, 2026-12-31. Values are L/a/b and hue.

| View, box | Before (judge, :8770) | After (:8781) | Target |
|---|---|---|---|
| 11:00 near sea, right | 31.9/−5.2/−17.4, 253 | 33.9/−7.9/−13.6, 240 | 27/−3/−8, hue 248–256 |
| 11:00 near sea, left | 29.7/−1.1/−23.2, 267 | 31.2/−4.2/−20.1, 258 | same |
| 11:00 face | 30.5/−2.1/−20.5, 264 | 32.0/−4.9/−17.2, 254 | 38, hue 225–258 |
| 16:30 far sea | 41.6/−2.1/−18.1, 263 | 42.2/−3.2/−17.1, 260 | 33/−2/−11 |
| 16:30 mid sea | 27.3/−0.1/−22.1, 270 | 28.8/−3.0/−19.2, 261 | |
| 16:30 near sea | 27.6/−4.0/−16.5, 256 | 28.6/−6.0/−14.7, 248 | 27/−3/−8 |

- The net effect is small: +0.5 to 2 L*, and 3 to 13° greener, but still blue (231–261), never cyan.
  - Two purple outliers (267, 270) move into the target range.
  - The 11:00 right box moves out of it (253 to 240).
  - The source is the per-colour Beer–Lambert: green now carries more sand light at 3–10 m of path.
- Neither phone view looks toward the sun, so the glitter path is untested in a render. Only the sparkles around the boards show it.
- Pictures:
  - (local file)
  - (local file)
  - The diff is `after-arrifana-1100-390x844-diff.png`.

## Phone cost

- About +40 ALU operations per sea pixel and no texture reads. The spectrum adds about 25 operations per texel per frame, about 0.1% of the FFT. Expected: under +3%.
- SwiftShader `frame_ms` at 11:00 went from 89293 to 89594 (+0.3%).
- At 16:30 it went from 107960 to 123043, but the two ran under different load from parallel renders. That one is inconclusive; check it on a real phone.

## Risks

- **Low-sun glitter at distance is much brighter.** With bloom it may read as one glowing ellipse. If so, lower `.3` or raise the `s2` floor `.0005`.
- **Near-sea greening.** If it is too green for Lorenz, set K = (.55, .44, .40), which is within 5% of the old teal at 4 m. Or revert to scalar .44 with the teal bed.
- **More resolved slope from the ripples** makes the near sea busier, and the lip shares the normals. Target Lsd is 4–8; if it is over, scale `ripples` by .5.
- **Name clash.** The lead says the break builder used `lobe` and `toward` in the same function. Merge `water` by hand.

## Next, by visual gain

1. Render a view into a low sun and tune the glitter scale against the Arrifana webcam path.
2. Blur the reflected sky with roughness. This needs a level-of-detail argument in `sky()`, which is SKY's.
3. Anisotropic slope variance, up-wind about 1.5× cross-wind. This needs a fifth moment from `sea.js`.
4. Test the physical sky-reflection strength for rough water (Lorenz halved it) against far-sea L* 33 and the horizon step of 24.
5. Donelan–Banner spreading and TMA depth: small gain.
