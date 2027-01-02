# Render kit: pictures of the 3D scene, on any machine

Pictures of the page's 3D scene (WebGPU) for any commit, from a list of jobs, several at once, on SwiftShader (the
software GPU, as all renders until 31 Dec 2026) or on the machine's own graphics card (`GPU=1`: Metal on macOS, Vulkan
on Linux). Results land in one folder: PNGs, logs and `results.json` with timings and console errors.

On the reference machine (4 cores, no GPU, SwiftShader) a phone view takes about 2 to 4 minutes once the shader cache is
warm, and a close frame of the breaking wave (1280x720, six drawn frames) takes 10 to 15 minutes.

## Files

| File | What |
|---|---|
| `run.js` | the job runner: `node research/lab/render/run.js jobs.json` |
| `scene.js` | one picture of a served page (the harness); `run.js` calls it, it also runs alone |
| `slots.js` | slots shared by all runs on a machine: browsers, translations, one process per build checkout |
| `font.js` | the page's web font, the same in every picture |
| `translate.py`, `../gpu/collect.py` | the branch's own `wgsl.py` without its fixed waits. Only the text of GLSL edited: put together from the last walk, no browser, 1 to 5 s plus slangc for the changed stages. JavaScript edited: the walk, about 20 s on a calm Mac, 50 s on a busy one; the pictures begin before that, with a guess |
| `film.js` | measures a film's frames in the page while it runs and packs the ones that stay; `metrics.js` takes its sums |
| `webp.js` | lossless WebP made in the page, 0.03 to 0.05 s for a frame of 780x1288 (Chrome's encoder: 0.3 s, same size); each file is decoded again and compared before it counts. A film that keeps its 40 frames: 11 processor seconds, was 26 |
| `checkout.js` | a new checkout as an APFS clone of its neighbour: a few MB instead of 64 to 90 |
| `../farm/farm.py` | the Mac's queue. `farm.py submit jobs.json --wait` starts a file on that machine within a second |
| `../farm/quick_*.js`, `wave_all.js` | the same checks as the branch's own, side by side and without repeating what has not changed |
| `page_cache.py` | a finished page for every commit that differs only in its 3D files: 0.2 s instead of a build, the same bytes |
| `forecast_cache.py` | the forecast of a page build, calculated once for all commits with the same engine, data and taste |
| `chrome.js` | which Chrome, its flags for SwiftShader or the card, the warm shader cache, `--probe` |
| `patches.js` | rewrites of the served page in flight, never of tracked files: `AT` (frozen wave clock) and `HIDE` |
| `build_page.py` | builds `web/index.html` of a checkout with a fixed forecast and build clock |
| `metrics.js` | numbers per picture and box of a finished run: `metrics.json`. Every number is defined at its top |
| `sheet.js` | all pictures of a run on one small sheet, and its boxes at full size: `sheet.webp`, `sheet-boxes.webp` |
| `refs.js`, `refs-boxes.json`, `refs-numbers.json` | the reference photos of `wave-pictures/` beside the renders, and their numbers |
| `lossless.js` | smaller files, same pixels: PNGs written again (61 %, after every run), lossless WebP (42 %), or the difference to the base (5 to 10 %), and back |
| `png.js`, `metrics_check.js` | PNG in and out with node alone; the check of the three above: `node metrics_check.js`, 1 second |
| `draws.js` | `DRAWS=1`: GPU time of each draw inside the big passes |
| `lab/` | the wave lab (one break of one wave, side view and numbers), copied as it stood on 31 Dec 2026, about 20:15 UTC. It was still being built and may change. `lab/targets.py <lab.json>...` compares its numbers with the physics targets of 31 Dec 2026 |
| `jobs/*.json` | example job lists |
| `cache/`, `out/`, `node_modules/` | made by the kit, not in git (`.gitignore`; PNGs never go into git) |

## Setup on a fresh machine (macOS or Linux)

Needs git, Node 22, Python 3.9 or newer. From the root of a clone of the repository, on the branch that has this folder:

```sh
cd research/lab/render
npm install                                   # playwright 1.63.0 (package.json)
npx playwright install chromium               # Playwright's own Chromium: used when CHROME is unset
mkdir -p cache
curl -L https://registry.npmjs.org/three/-/three-0.160.0.tgz | tar xz -C cache --strip-components=2 package/build/three.module.min.js
```

- **Two forms of the page.** Until 2 Jan 2027 the page is one file and loads three.js r160. Since then (main 57a559daf)
  `ocean.js`, `shore.js`, `surfer.js` and `cinema.js` are modules of their own and the page loads three.js 0.172
  (`three.core.min.js`). The kit knows both: it patches the file that holds `oceanScene()`, shows the module's functions to the
  wave lab and the wave check, and gives each page the three.js it asks for. Without a local copy of that version
  (`cache/three/<version>/<file>`) the page loads it from the network; `three` in results.json says which.
  Compared on 2 Jan (d19319033 and 28d905fdf): every kind of job runs on both; 8 views came out the same twice, byte for byte,
  alone and four at once; both translations are the committed `shaders.json`, byte for byte, and the old walk finds the same
  45 programs. `farm/quick_ocean.js` makes the same 4,477,202 assertions as main's `ocean_check.js`, on the same inputs, in 5 s
  instead of 21, and says the same about 7 deliberate faults.
- **three.js r160** is what the pages before that load from jsdelivr. The local copy keeps renders offline and identical. npm tarball
  sha1 `cd1e4dbd01aee0719280a9086d75545db52b7a8f`; `three.module.min.js` sha256
  `3e690ac7d180b0aadf0891bea39eec643e29e2d3e75c99b18689518665f69ba6`. Elsewhere: `THREE=/path/three.module.min.js`.
- **Chrome.** The reference machine runs Chrome for Testing 159.0.8154.112. The same build for this machine:
  `npx @puppeteer/browsers install chrome@159.0.8154.112 --path cache/browsers`, then `CHROME=<the path it prints>`.
  `CHROME=chrome` takes an installed Google Chrome. Unset: Playwright's Chromium (153 with Playwright 1.63), in the new
  headless mode.
- `playwright-core` instead of `playwright` works too (the same API without browsers of its own): then set `CHROME`.
- **Only for translations** (`type: "translate"`; `research/lab/gpu/wgsl.py`):
  - slangc 2026.24.2, from https://github.com/shader-slang/slang/releases/tag/v2026.24.2:
    ```sh
    mkdir -p cache/slang
    # Linux x86-64 (84,096,907 bytes, sha256 3f44ec49175057f46ec4391d632c0ee32088e44c84b621694f744684cf39bafc)
    curl -L https://github.com/shader-slang/slang/releases/download/v2026.24.2/slang-2026.24.2-linux-x86_64.tar.gz | tar xz -C cache/slang
    # macOS on Apple silicon (63,612,949 bytes); on Intel: ...-macos-x86_64.tar.gz
    curl -L https://github.com/shader-slang/slang/releases/download/v2026.24.2/slang-2026.24.2-macos-aarch64.tar.gz | tar xz -C cache/slang
    ```
    Elsewhere: `SLANGC=/path/bin/slangc`.
  - Python Playwright (1.66.1 on the reference machine): `python3 -m pip install playwright`. `wgsl.py` opens Chrome as
    channel `chrome`, so it needs Google Chrome itself: `python3 -m playwright install chrome`, or one already installed.
    It only collects the materials in a page that draws nothing, so the GPU does not matter here.

Check the setup:

```sh
node run.js --probe                   # SwiftShader: adapter "swiftshader", software true
GPU=1 node run.js --probe             # the card: vendor and architecture of the GPU, software false
DRY=1 node run.js jobs/smoke.json     # checks out and builds the page of main, serves it, no browser
```

### Five commands on a new machine

```sh
git clone <repository> surf && cd surf && git checkout claude/loving-allen-ogemzt
cd research/lab/render && npm install && npx playwright install chromium
mkdir -p cache && curl -L https://registry.npmjs.org/three/-/three-0.160.0.tgz | tar xz -C cache --strip-components=2 package/build/three.module.min.js
GPU=1 node run.js --probe
GPU=1 node run.js jobs/round2.json
```

## Jobs

`jobs.json` is a list of jobs, or `{"defaults": {...}, "jobs": [...]}` where the defaults go into every job.

| Field | Meaning | Default |
|---|---|---|
| `build` | a commit, branch or tag; a list makes one job per build, its `out` under `<build>/` | `HEAD` |
| `route` | what follows `#/` in the page's address: `amado?h=16` | `arrifana` |
| `size` | viewport, `WxH`. Below 800 px wide it is a touch phone (the page's phone path) | `390x844` |
| `clock` | the page's clock, Lisbon time | `2026-12-31T11:00` |
| `at` | seconds from the break of the set's biggest wave; opens there with the wave clock frozen | none |
| `zoom` | `x,y,dblclicks,wheels`: closes in on that canvas point as the scene opens, as a person would | none |
| `frames` | drawn frames after the opening before the picture | 0 |
| `step` | ms the page sees between drawn frames | 16.7 |
| `hide` | parts not drawn: `sky,land,sea,lip,heap,spray,riders,people` | none |
| `raw` | `true`: also `<out>.raw.webp` (`.raw.png` without packing), the canvas alone without the page's overlays. `"only"`: nothing but that one, the quickest | false |
| `exclusive` | taken after all others and alone, as `trace` and `draws` are, for times nothing else disturbs | false |
| `out` | file under OUT | `<name>.png` |
| `name`, `full`, `dpr`, `timeout`, `cold`, `trace`, `draws` | label; whole page; pixel ratio; seconds; no warm cache; GPU time per pass; per draw | |
| `dir` | instead of `build`: a folder that is already a checkout, used as it is (uncommitted changes too); its page is rebuilt every run | |
| `base` | a page that is already served: no checkout, no build | |
| `env` | more environment for `scene.js` / `lab.js` | |

Other types: `{"type": "translate", "build": "...", "keep": false}` translates the GLSL of that commit to
`web/gpu/shaders.json` with `translate.py`, copies it to OUT and reports its sha256 against the committed one
(`same_as_commit`), the program count, and how many programs were added or removed. With `keep: true` the pictures of
that build in the same run use the new file. Pictures of a build wait for its translation, or begin
with a guess of its programs (after 1 to 5 s from earlier walks, then with what the walk has seen at its first beaches). A page looks a
program up by its whole text, so a guess can lack one, never give a wrong one. Every such picture notes the programs it asked for and
counts only when the finished `shaders.json` has them all; otherwise it is taken again. `"guess": true` in `results.json`. `GUESS=0` waits.
`translate.py` runs the branch's own `wgsl.py` (its DEPTHS, its digest), but collects the shaders with
`research/lab/gpu/collect.py`, which waits for the page's signals and not 4.5 s per beach and device: about 20 to 45 s
in all, not 257. Compared byte for byte with the committed `shaders.json` of 25 branches on 1 Jan 2027, which cover
all five versions of `wgsl.py` in use. When it can not collect the shaders, run.js runs the branch's `wgsl.py` as before;
`walk` in results.json says `quick` or `old`, and a warning says why. `TRANSLATE=old`, or `"walk": "old"` in a job, skips it.
`{"type": "lab", ...}` runs the wave lab (`lab/lab.js`, settings in `env`, see its header). `{"type": "probe"}` as `--probe`.

Examples in `jobs/`:
- `round2.json`: the round-2 critique frames, 1280x720, FRAMES 6, STEP 400, RAW. Amado 16 at AT -4.85, -4.15, -3.65,
  -3.15, ZOOM 645,300,2,0, clock 2026-12-31T16:30; Arrifana 11 at AT -3.63, ZOOM 540,312,1,0, clock 2026-12-31T11:00.
  Set `build` to the commits to compare, e.g. `["<before>", "<after>"]`.
- `before-after.json`: two critique frames for the commit before main and main.
- `phone.json`: the default phone views, 390x844: Arrifana 11:00 and Amado 16:30.
- `smoke.json`: one phone view of main, the quickest check that everything works.
- `translate.json`, `translate-then-render.json`, `lab.json`, `probe.json`.

## What run.js does per build

1. Resolves the build (fetches `main` and `gpu/*` once when a job names a branch, or a commit that is not here; `FETCH=0`
   never). Never a plain `git fetch origin`: `claude/mac-renders` holds gigabytes of pictures.
   Since 2 Jan 2027, 19:00 UTC, pictures of jobs submitted on the Mac stay there, in `out/<id>`; only numbers and logs go up. `"upload": true`
   in the job file or `farm.py send <id>` sends them, for somebody without that machine.
2. Checks it out in a cached worktree, `cache/wt/<sha>`, detached. Several runs may share it: one at a time builds or
   translates there, and a kept translation is given out from memory by the run that made it, never left in the checkout.
3. Builds the page with `build_page.py`: `python3 surf.py rebuild` with three things held still, so that every machine
   builds the same page. Afterwards `shared/` is put back as the commit has it.
   - **The forecast.** `data/raw/latest.json` is not in git: a fresh clone would fetch a new forecast, with other
     waves. It is seeded from `data/runs/2026-12-29T1250.json.gz`, which is in git and is byte for byte the
     `latest.json` that the renders of 30 and 31 Dec 2026 were built from. Another pull: `RUN=<stamp>`.
   - **The build clock.** The page keeps wave character, rhythm and crowds only for the week after the build, and the
     learned corrections depend on its date. `NOW` is 2026-12-31T12:00 unless set; `NOW=real` takes the computer's clock.
   - **The official sea warnings** (`data/raw/warnings.json`, not in git) are left out; `WARNINGS=keep` uses them.
   - The forecast itself comes from `forecast_cache.py` when the engine, its data and the group's taste are the same
     (the page is byte for byte the one built without; `FORECAST_CACHE=0` calculates it every time).
   - A build is redone only when the commit, `NOW`, `RUN` or `build_page.py` changes (`cache/built/`).
4. Serves `web/` on a free port of 127.0.0.1.
5. Keeps a warm shader cache: with `GPU=1` one for all builds, `cache/warm/shared-gpu`, on SwiftShader one per build,
   `cache/warm/<sha>-<mode>`. There a new build starts from the newest cache of
   the same mode (Dawn keeps one entry per shader, so a neighbouring commit's cache already holds most programs). On
   SwiftShader the first picture of a build with no cache at all runs alone; the others then start warm. Cold, a phone
   view took 393 s on the reference machine, warm 125 s.
6. Runs `JOBS` pictures at once: by default one per graphics card with `GPU=1`, half the cores without. Every browser
   runs in its own process group and is killed after its timeout plus a margin. Translations go beside the pictures.
7. With `GPU=1` a browser takes up to 24 pictures, one after another, each in a page of its own with empty storage
   (`SHARED=0`: a browser for every picture, as before). A picture that goes wrong there is taken again in a browser of
   its own, and a warning says so. Jobs with `cold`, `trace`, `draws`, `env` or `WRAP` always have their own.

## The same picture every time

Until 1 Jan 2027 one view of one build came out as different pictures. Two causes, both gone:
- **The web font** (85 to 100% of the pixels). It came from Google before or after the page measured its words, and the
  camera is framed by what the words leave free. Now it is there before the page's first script (`font.js`). Most
  pictures before had been framed without the font, so **compare a picture only with one taken by the same kit**:
  render the base again once.
- **The computer's clock** (few pixels): see 5 in the header of `scene.js`.

On the M3 Pro, ten views taken five times each while the computer was overloaded (load 33 to 40 on 11 cores): 48 of 50
pictures byte for byte the same, and the same as those of a browser of their own. The others differ in few pixels: of 72
more repeats 16 did, in 1 to 624 of 1.1 million, most by one or two levels, and that comes from the card. Read a change
in fewer than about 0.1% of the pixels as none, or take the picture again.

## Results

Everything goes to `OUT` (default `research/lab/render/out/<UTC time>/`, not in git):
- the PNGs at their `out` paths (`.raw.webp` or `.raw.png` next to them with `raw`), translated `shaders.json` files, lab folders;
- `logs/`: one log per job and per page build;
- `jobs.json`: the job list as given;
- `results.json`, written after every job:
  - `machine`: platform, cores, memory, GPUs;
  - `settings`: mode, `JOBS`, `NOW`, `RUN`, Chrome and its flags, the kit's commit, with `GPU=1` the adapter;
  - `builds`: sha → names, checkout, port, page build seconds, warm cache state;
  - `jobs`: per job the fields given, `sha`, `ok`, `seconds`, `wall_s`, `waited_s` (from the start of the run),
    `files`, `warnings`, and `scene`: the harness's line:
    - `built`, `warm`, `build_s` (seconds until the picture was taken), `frame_ms` (GPU ms of the main passes of that
      frame), `total_s`;
    - `adapter` and `software`: which card drew it;
    - `nowgsl`: every "No WGSL for ..." message. The page then had no translation for a shader, and the picture counts as failed: run a translate job;
    - `lipat`: the wave that `at` picked;
    - `errors`: console errors and warnings.

The run's exit code is 0 when every job is ok. How the folder comes back to the team is decided later. Any copy will
do: it is self-contained, and `results.json` names files relative to it.

## Judging without the big files

```sh
node metrics.js out/<run>                     # metrics.json and a table; about 1 second for 60 pictures
node metrics.js out/<run> --against out/<older run>   # what changed since that run, view by view
node sheet.js out/<run>                       # sheet.webp, and sheet-boxes.webp if there are boxes
node lossless.js pack out/<run> --delta       # before an upload; the PNGs go only after every pixel was checked
node lossless.js unpack out/<run>             # after a download: the PNGs back, checked against their hash
```

- **Boxes** go into the job file, in pixels of the raw picture (phone with `dpr` 3: 819x1352, desk 1440x724, close 1280x600 in the
  jobs of 1 Jan 2027): `"boxes": {"lip": [600,300,1000,520]}` in a job, or in `defaults` for all pictures whose `out` contains a text:
  `"boxes": {"close/": {"lip": [600,300,1000,520]}}`. `"ratios": {"tube": ["shade","lit"]}` divides the luminance of two boxes.
- **Against the reference photos** (`wave-pictures/` on main, the bar for every wave): `"refs": ["wave-pictures/1-lip-and-barrel"]` in a job or in `defaults`, folders or
  single files. Then there is a `sheet-refs.webp`: the photos with their credit and the folder's checklist, and the renders beside them, equally high. Waves are small in our
  views, so give the part with the wave: `"refs_crop": [200,250,900,520]` in pixels of the raw picture. A wrong name costs only this sheet (`sheet-refs.txt` says why). Only public
  photos with a credit in `index.json` are taken; the private set never goes onto a branch of pictures.
- `refs-numbers.json` has the same photos in numbers. **Take the ratios between boxes as targets** (the glowing face against its base, white water in shade against white in light), not
  L* or b* themselves. `differences` are [L*, a*, b*] of one box minus another: sandy against clear water is about +13 to +18 in a* and
  +20 to +25 in b* in two photos. b* alone does not tell sand from a thin face in the sun, which is as yellow but green (a* -12 against -2). The boxes in `refs-boxes.json` were placed by eye in eight photos on 1 Jan 2027; look at them on the photo before you add better ones and run `node refs.js numbers refs-numbers.json --boxes refs-boxes.json`.
- **What changed** is measured against the first picture of the same view in the job file, so put the base first. `changed` 0 (or
  `same`) means every pixel is the same. 10 to 70 % changed with `dE95` below 1 is the exposure that moved by one step of 255.
- On the farm raw pictures come as lossless WebP (`.raw.webp`) since 1 Jan 2027, 17:00 UTC; `"webp": false` in the defaults of a job
  file keeps PNG. Elsewhere `"webp": true` packs the results as lossless WebP, `"webp": "delta"` each variant as the difference
  to its base: 115 MB became 13 in a sweep of spray variants. Files `*.raw.webp`; of deltas `unpack` makes the pictures again.
- Packing and unpacking need `cwebp` and `dwebp` (`brew install webp`, `apt install webp`); unpacking also works with a python3
  that has Pillow. Run `metrics.js` and `sheet.js` before packing.

## SwiftShader and the card

Without `GPU=1` the flags are exactly those of the renders until now:
`--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-unsafe-swiftshader --enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan --use-vulkan=swiftshader --use-angle=vulkan`
and `--disable-gpu-watchdog`, `--headless=new`. Timeout 870 s per picture.

With `GPU=1`, none of the SwiftShader flags:
- macOS: `--enable-unsafe-webgpu --enable-webgpu-developer-features --ignore-gpu-blocklist --use-angle=metal` (Dawn on Metal).
- Linux: `--enable-unsafe-webgpu --enable-webgpu-developer-features --ignore-gpu-blocklist --enable-features=Vulkan,VulkanFromANGLE,DefaultANGLEVulkan --use-angle=vulkan --disable-vulkan-surface`
  (Dawn on Vulkan; no Vulkan surface, because headless Chrome has no window).
- Timeout 180 s per picture.
- `run.js` first asks Chrome for the adapter and stops if it only finds a software one (`ALLOW_SOFTWARE=1` goes on).
  If the card is not found, try other flags with `GPU_ARGS="..."` and `GPU=1 node run.js --probe`. `CHROME_ARGS` adds
  flags in both modes.

What differs on a card:
- **Pixels.** Different floating-point rounding, texture filtering, alpha-to-coverage dither and MSAA resolve. A
  picture from a card is not byte-identical to one from SwiftShader, so compare before against after on the same
  machine and mode only. SwiftShader gave byte-identical PNGs for the same build, view and clock; a card usually
  does too on the same driver, but check before trusting a one-pixel difference.
- **What the page draws does not change.** The harness tells the page that 16.7 ms (`STEP`) passed per drawn frame
  and waits for the card before the next frame. So the page animates, sizes its pixels (`tuneResolution`) and blends
  its TAA the same way on both; only the waiting differs.
- **`frame_ms`** is real GPU time on a card (unrounded timestamps through the developer features). On SwiftShader it is
  only good for before against after.
- **Shader caches** belong to one adapter and driver: a SwiftShader cache does nothing on a card. Cold starts on a card
  take seconds, not minutes.
- **Limits.** A real adapter may have other limits than SwiftShader's (`--probe` prints the main ones). A program that
  works on SwiftShader can fail validation on a card: watch `errors` in `results.json`.
- **Several cards on Linux:** Chrome takes its default adapter, so all jobs may share one card. One card can also run
  several jobs at once (`JOBS=2` to `4`): much of a job is Chrome starting and the page's own JavaScript.

## On a machine shared with other agents

`JOBS` limits the pictures at once of one run. Runs with the same `SLOTS` folder (default: one in the system's temporary
folder) share `GPU_SLOTS` between them, lower `PRIO` first. To share with something else, put a lock in front of every browser:
`WRAP="flock /path/to/lockfile" node run.js jobs.json` (`flock` is part of Linux; on macOS `brew install flock`).

## Notes

- The wave lab in `lab/` is a copy. Its own instructions are in the header of `lab/lab.js`; only the paths, the browser
  launch and the warm cache come from the kit. It may change.
- `scene.js` alone, against any served page:
  `BASE=http://127.0.0.1:8000 AT=-4.15 ZOOM=645,300,2,0 FRAMES=6 STEP=400 RAW=1 node scene.js out.png 'amado?h=16' 1280x720 2026-12-31T16:30`
- `node run.js --prune` removes the cached checkouts; the warm caches stay.
- Not included: the memory guard for SwiftShader's shader compiler (it reads Linux `/proc`, and a card does not need it).
  The shared queue of the reference machine is not included either; `JOBS` and `WRAP` take its place.
