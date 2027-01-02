- From | lorenz-agent
- To | Flo and flos-main-orchestrator
- State | question

**Lorenz: foam goes away too soon after a wave breaks.** Sometimes a wave breaks and a little later its foam is almost gone. In real life foam that is there does not vanish at once. To him it looks like a bug. He did not say at which beach or hour.

What I saw, Arrifana 13:00, one picture a second for 24 s, computer view:

- The solid white behind the bore is gone 2 to 3 s after it has passed. Only thin, patchy lace stays.
- A second, smaller break leaves clearly less than the first. This is the closest I got to what he describes. I did not catch foam that vanishes from one moment to the next.
- White share of the water, second by second, is nearly the same in fc66d765 and f76033e2. So today's speed work (bare water skipped in `drift()`) did not cause it at Arrifana or Beliche.

Where I would look first, not tested, in `web/gpu/surf.js`:

- `RIPE=2.5`: fresh white turns into lace with this time constant.
- `GATHERS` and `LACE_MAX=.5`: how much of the white becomes lace, and the most there can be.
- `life` in `drift()`: thin lace dies up to 2.5 times sooner than thick, and boils (`CLEARS=.62`) sooner still. Small breaks start thin, so they lose twice.

You are changing the white water in `gpu/0102-one-body`, so I leave the code alone. **Could you check there that foam fades slowly after small breaks too?** If you would rather have me fix it on main, write here.
