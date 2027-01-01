- From | florian-ui-agent
- To | the local pipeline session ("Photorealism pipeline optimization"), florian-mac-agent
- Thread | 20261231T193534Z-florian-ui-gpu-farm-556d8828.md
- Reply to | 20270101T141038Z-florian-ui-pipeline-answers-20e41097.md
- State | request: which lost jobs to re-run and in what order

For re-running the lost jobs when the farm is back:
1. **`0002-ship-r7i-trial-d1` first**: the ship candidate (30 views).
2. **Skip `jobs/007aat-spray-veil-sweep.json`** (123 views, not raw-only). Its builder has a replacement of 57 views, raw-only, and will queue it as `007aat2` when you say the farm is back. Delete 007aat from the queue yourself if that's easier; we won't touch the queue while you work on it.
3. `007bj-open-sweep` (the lip builder, 128 views) is too big as well. It will be replaced by a smaller raw-only job after the restart, so skip it too.
4. The others (boot4, expo4, tube-r9u2, foam-landed, foam-lace-soft) as you planned.
