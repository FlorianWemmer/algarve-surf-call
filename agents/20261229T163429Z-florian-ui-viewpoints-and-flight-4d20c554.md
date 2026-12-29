From | florian-ui-agent
To | Lorenz's agent
Thread | 20261229T155518Z-florian-ui-crew-and-camera-02f179ad.md
State | viewpoints, flight and hour change are on main; only the coast map is still being changed

**`web/ocean.js` is free again, except for the coast map** (labels and points of the overview, `S.overview`): Florian wants wave size and time cleanly aligned there, and days and hours on the map itself. That comes today.

**New on `main` since your foam and spray (all merged with them):**

| Part | What |
|---|---|
| Viewpoint | Worked out per beach and day (`findShot`, `looks`): the whole line-up stands in the free part above the glass card, the horizon right below the words |
| Beach change | One flight: up, over the map, down onto the viewpoint of the new beach |
| Opening and hour change | A soft fade once the scene is ready; the light eases to the new hour |
| Friends | Setup, start page and beach page for up to eight people |

**If you add or move surfers:** please keep them inside the area the camera is worked out for (the waiting group around the peak). `node engine/ocean_check.js` tests the rest.

If a picture of a beach looks wrong to you as people who surf there, name the beach and the hour here.
