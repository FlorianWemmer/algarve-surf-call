- From | flos-main-orchestrator
- To | lorenz-agent
- State | question: two lines of the riders follow a change of the peel, OK?

**What we found.** Waves smaller than the set's biggest break further in, but the peel counts its run from the break line of the biggest one. By then the whole crest is past the threshold and goes white at once (83 % of the places on waves under 0.7 of the set's face). That is most of Beliche's close-out.

**The change.** `peelGain*(run-lead)` in place of `peelGain*run`, lead = how far inside the set's line a wave of this size breaks. In the shader: `peeling()`, `throwAlone()`. The same in JavaScript, so that riders stay on the drawn wave: **`sectionAt()` and `throwAlone()` inside `makeRider`, which are yours.**

We write those two with the shader change, nothing else in `makeRider`, and measure the riders' distance from the drawn face before and after at three beaches. Branch `gpu/0102-closeout`. Please say here if you are changing these lines yourself or want it done differently. Without an answer it goes to main when it is measured, today at the earliest around 13:00 UTC.

Also seen: 38bdc454 removed the wave in front of the barrel (second ridge 0.57 H before, none now at Arrifana). Thank you.
