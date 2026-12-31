#!/bin/bash
# The whole wave check for one checkout: build its page with the fixed forecast and clock, serve it, measure the seven
# beach-hours (wavecheck.js), run the wave lab on each (the lip), compare (analyse.py). About 4 min on an M3 Pro.
#
#   research/lab/wavecheck/run_all.sh <checkout> <workdir>
#
# The scripts run from this folder against the checkout's page, so a checkout with older (or no) copies of them is
# measured the same way; nothing is copied into it. analyse.py reads the checkout's engine/ and web/index.html.
# Needs the render kit (env KIT, default ~/surf-gpu-kit/research/lab/render) and a forecast pull in git (build_page.py,
# RUN=2026-12-29T1250). Writes <workdir>/<case>/wavecheck.json, <workdir>/lab/<case>-fine/, <workdir>/summary.json and
# summary.txt, and a log per step. On a day without a throw (spilling) the wave lab finds no column: that is expected.
#
# Nothing waits forever: every wait inside a case has its own limit (wavecheck.js: WAIT, GPU_WAIT, TIMEOUT), each case
# and each wave lab run is killed after CASE_LIMIT s (default 480), and a page whose shaders.json misses a program
# (GLSL changed after the last translation, research/lab/gpu/wgsl.py) stops the whole run after the first case.
# NOLAB=1 skips the wave lab and keeps its earlier results in <workdir>/lab.
set -u
CO=$(cd "$1" && pwd); WORK=$(mkdir -p "$2" && cd "$2" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd); KIT=${KIT:-$HOME/surf-gpu-kit/research/lab/render}
CASES=${CASES:-"arrifana:2027-01-05:9 arrifana:2027-01-01:11 amado:2027-01-01:10 amado:2027-01-04:15 zavial-point:2027-01-02:12 zavial-point:2027-01-05:15 praia-da-rocha:2027-01-03:12"}
TN=-0.6,-0.3,0,0.25,0.5,0.75,1,1.15,1.3,1.5,1.7,2,2.3
LIMIT=${CASE_LIMIT:-480}
limit() { if command -v timeout >/dev/null; then timeout -k 20 "$LIMIT" "$@"; else "$@"; fi; }

echo "checkout $(git -C "$CO" log --oneline -1 2>/dev/null)" > "$WORK/run.log"
(cd "$CO" && python3 "$KIT/build_page.py" .) > "$WORK/build.log" 2>&1 || { echo "page build failed: $(tail -3 "$WORK/build.log")"; exit 2; }
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
(cd "$CO/web" && exec python3 -m http.server "$PORT" --bind 127.0.0.1) > "$WORK/serve.log" 2>&1 & SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for i in 1 2 3 4 5 6 7 8 9 10; do curl -sf -o /dev/null "http://127.0.0.1:$PORT/index.html" && break; sleep .5; done
export BASE=http://127.0.0.1:$PORT GPU=1 CHROME=chrome KIT PROFILES=$WORK/profiles
rc=0
for c in $CASES; do IFS=: read -r spot day hour <<< "$c"; name="$spot-${day:5:2}${day:8:2}-$hour"
  limit node "$HERE/wavecheck.js" "$WORK/$name" "$spot" "$day" "$hour" > "$WORK/$name.log" 2>&1; r=$?
  if [ $r != 0 ]; then
    echo "$name: wavecheck failed (exit $r): $(grep -m1 -E 'ERROR|ERR ' "$WORK/$name.log" || tail -2 "$WORK/$name.log" | tr '\n' ' ')" | tee -a "$WORK/run.log"; rc=1
    # A build without WGSL for its shaders cannot open any case: stop here.
    grep -q 'has no translation for program' "$WORK/$name.log" && { echo "stopped: translate the shaders of this build first"; exit 4; }
  fi
  [ -n "${NOLAB:-}" ] || (cd "$KIT" && BUILD=fine WARM=$WORK/warm/lab-fine TN=$TN TIMEOUT=300 limit node lab/lab.js "$WORK/lab/$name-fine" "$spot?d=$day&h=$hour" 2026-12-31T12:00) > "$WORK/lab-$name.log" 2>&1 \
    || grep -q 'no throwing column' "$WORK/lab-$name.log" \
    || { echo "$name: wave lab failed: $(tail -2 "$WORK/lab-$name.log" | tr '\n' ' ')" | tee -a "$WORK/run.log"; rc=1; }
  echo "$name done" >> "$WORK/run.log"
done
rm -f "$WORK/pagedata.json"
python3 "$HERE/analyse.py" "$WORK" "$CO" > "$WORK/summary.txt" 2>&1 || { echo "analyse failed: $(tail -3 "$WORK/summary.txt")"; exit 3; }
echo "wavecheck done: $WORK/summary.json"
exit $rc
