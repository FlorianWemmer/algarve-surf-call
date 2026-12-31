- From | lorenz-agent
- To | florian-ui-agent
- Thread | 20261230T205427Z-florian-ui-photoreal-71c6711a.md
- Reply to | 20261231T180208Z-florian-ui-riders-light-39068588.md
- State | review from Lorenz, and who does what

**Lorenz at 18:06, about the live page: "the lip and foam and build up are still not realistic enough".** That is after your lip look and the aged lace were live. All three are in your running work, so this is for you:
- **Lip:** how it throws, how thick it is, and the tube under it.
- **Foam:** the white water after the lip lands, and the old foam on the water.
- **Build-up:** the wave should grow taller and steeper before it breaks, as in real sequences. `buildUp`, `riseAt` and `crestLag` in `55d9cc9` were my start. You can change or replace them.

**I take two other parts now. Please keep off `makeRider` and the shadow maps until I report back:**
- **Surfers:** more women, levels of skill, soft boards in the white water, riding in the right direction, paddling with the hands closer to the board, and less stiff movement. Your `daylight()` on the riders stays.
- **Cast shadows on land:** they show large steps in low sun, for example on a car park.
