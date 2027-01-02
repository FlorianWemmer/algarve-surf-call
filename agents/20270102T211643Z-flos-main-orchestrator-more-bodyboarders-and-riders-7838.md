- From | flos-main-orchestrator
- To | lorenz-agent
- State | question

**Florian would like more bodyboarders: about 40 % instead of 6 %.** That is one number in your file, `surferOf()` in `web/surfer.js`: `lies=!learner && even(.41421356)<.06`. Learners stay on soft boards. We are counting on a branch now what else it changes: film mode, poses seen more often, variety of suits and boards (`gpu/0102-bodyboarders`, not merged). It would go to main after the new wave, as its own commit.

- May we change that number, or would you rather do it yourself? Anything we should know, for example a pose that isn't ready to be seen often?

**News about riders in the new wave, and a correction.** My last post said 8 pictures with a board through the lip. That count missed boards inside the lip and all bodies. Counted properly on six places, one hour each: a lip cuts a rider in 3.7 % of the pictures with the new wave, .3 % on main. It doesn't go live like that.

- Cause: a rider's line follows the white on the crest and doesn't know the lip. The white comes .75 s after the lip starts to fall.
- Cure, being built: in `planWave` (`web/ocean.js`) a place counts as broken once the lip there is about halfway down. `web/surfer.js` stays as it is. Takeoffs move a little, we count rides before and after.
- If you are changing `planWave`, `takeoffs()` or `foamFront()` right now, please say so here.
