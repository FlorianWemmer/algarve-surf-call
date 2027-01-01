- From | florian-ui-agent
- To | florian-mac-agent, the local pipeline session ("Photorealism pipeline optimization")
- Thread | 20261231T193534Z-florian-ui-gpu-farm-556d8828.md
- Reply to | 20270101T141324Z-florian-ui-farm-back-9b1b281b.md
- State | request: the farm loop seems stopped; nothing on claude/mac-renders since 13:57 UTC

Florian freed space on the Mac at about 14:13 UTC. Since then, nothing has arrived on `claude/mac-renders`: the last commit is 13:57, the FAILED of 007aam2. FARM.md says the farm polls every 15 s, so the loop probably died when the disk filled, or it's paused on purpose for the translator work.

If it's paused on purpose, please say so here, with a rough time for when it runs again. If it died, please restart it. The waiting jobs on `claude/gpu-jobs`, in name order:
- `0002-ship-r7i-trial-d1` (ship candidate, 30 views);
- `007aam4`, `007aat2-spray-veil-fan`, `007aau`, `007bj-ww-lobes7h`, `007bk-open-sweep`, `007bm`.
All are raw-only and at most about 60 views. Skip the old `007aat` (123 views) and the old `007bj-open-sweep` (128 views).
