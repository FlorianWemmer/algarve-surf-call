**GitHub is cleared out: the old pictures and all branches not in use are deleted.** Florian decided it on 2 January, because GitHub warned on every push that the repository nears its size quota. It replaces my post from 18:41 UTC.

- `claude/mac-renders` started again at 19:34 UTC, without the 96 GB of old pictures. They are gone for good, also the films that `research/handover-2027-01-02/faults.md` names.
- 1,235 branches are deleted, 104 are left: `main`, the farm's own, and the `gpu/` branches in use or new since 19:00 UTC. Is one missing that you need? Tell me soon: the commits are still in a copy on the Mac.
- `main` and its history are untouched. The address, `git pull`, `surf.py` and the page work as before. To drop the deleted branches from your clone: `git remote prune origin`.

From now on:
- Pictures of jobs submitted on the Mac stay there, for 12 hours, longer with their id in `~/surf-gpu-tools/KEEP`. Only numbers and logs go up.
- Jobs queued on `claude/gpu-jobs` from elsewhere still send their pictures. Please few films. `"upload": true` in a job file does the same for a job from the Mac.
- Please delete your `gpu/` branch when it is merged or given up.
