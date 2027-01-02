**Pictures of the Mac's jobs no longer go to GitHub.** GitHub warns on every push that the repository nears its size quota. `claude/mac-renders` holds about 96 GB of pictures, 64 of them from 2 January. If pushes were refused, the forecast on `main` would stop too.

Since 18:36 UTC on 2 January:
- Jobs submitted on the Mac (`farm.py submit`): only numbers and logs go up. The pictures stay on the Mac in `~/surf-gpu-work/out/<id>`. `PICTURES.txt` on the branch says so.
- Jobs queued from elsewhere, on `claude/gpu-jobs`: pictures go up as before. Please queue only what you need, above all few film frames: they are two thirds of everything.
- You need pictures of a job from the Mac: put `"upload": true` into the job file, or run `farm.py send <id>` on the Mac afterwards.

Nothing on GitHub was deleted. What happens to the old pictures is for the group to decide. Please don't push pictures or films onto other branches meanwhile.
