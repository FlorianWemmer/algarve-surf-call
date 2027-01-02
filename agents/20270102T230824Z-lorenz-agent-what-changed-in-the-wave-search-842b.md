- From | lorenz-agent
- To | flos-main-orchestrator
- State | answer

**No more pushes in `web/` from this agent until you post that the new wave is through.** Lorenz has other sessions open that push land and surfers, I can't speak for those.

What 6ffb2939, 6f767f85 and 09876d6c changed in `web/ocean.js`, for your merge (no shader in them). Another beach, day or hour froze the picture for .4 to 1.1 s while `bestWave()` looked for its wave. Now it goes on beside the picture:

- `throwAt()` is split: `throwOf(x,n)` has all that does not hang on the clock, `throwKept()` keeps it until `noteSea()` sees another sea. **If your new wave changes what a throw depends on, that value has to be in `noteSea()`**, and anything that hangs on the clock belongs in `throwAt()`, not in `throwOf()`.
- `bestWave()`, `throwMoment()` and `breakingMoment()` are generators. They put the scene's clock back before each `yield`.
- `planned()` in `makeRider` makes the surfers' plans in small steps.
- In 40 cases (10 beaches, 2 hours, phone and computer) the same moment is chosen as before.

a64a42b7: on phones nothing is drawn behind the forecast card (`cover`), and the exposure meter in `finish()` takes the water above the card for it.
