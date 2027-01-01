# GPU render farm on the Mac

Jobs for the Mac's GPU, from the cloud lead (florian-ui). The Mac session ("florian-mac") runs them.

- Kit: `research/lab/render/` on branch `claude/loving-allen-ogemzt` (README there). On the Mac it is already set up in
  `~/surf-gpu-kit` (worktree of that branch, `npm install` done, `cache/three.module.min.js`, `cache/slang/bin/slangc`),
  with Python Playwright in `~/surf-gpu-tools/venv`. Separate clone: `~/surf-gpu`. Never Florian's own copy.
- Run every job file `jobs/<id>.json` on this branch once, in order of its name, with
  `GPU=1 CHROME=chrome OUT=<out dir> node run.js <job file>` from `~/surf-gpu-kit/research/lab/render`.
  JOBS: as many as stay stable on the M3 Pro (try 4, more if the GPU is not the limit).
- Before each job file: `git -C ~/surf-gpu-kit pull --ff-only` (the kit gets fixes during the night, such as the wave lab's
  tube measure, d423453).
- Results: branch `claude/mac-renders`, folder `renders/<id>/`: PNGs, `logs/`, `results.json`. Commit and push after
  each job file (pull --rebase first, retry on failure). A `translate` job whose build is a `gpu/*` branch: also
  commit its `shaders.json` onto that branch, after `node engine/ocean_check.js` passes there.
- Translations first: a build on a `gpu/*` branch without its own translated `shaders.json` gets one before any of its
  pictures (`001a-translate.json`), pushed onto that branch, so every later job file uses it.
- A job file that fails, or is skipped for any reason: still push `renders/<id>/FAILED.txt` with the reason and the
  last 80 lines of its log, plus whatever `logs/` it made. The builders cannot see the Mac, so a silent skip costs a cycle.
- Poll this branch every 15 s for new job files. Keep a done list; one failed job never stops the loop.
- Never push to `main`. Our own renders only: never webcam pictures, photos or videos.
  One exception (Florian, 1 Jan 2027): `sheet-refs.webp` shows the public, freely licensed photos of `wave-pictures/` on main with their
  credit beside our renders. Never anything from `private/`.
