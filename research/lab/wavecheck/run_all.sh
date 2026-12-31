#!/bin/bash
# The whole wave check for one checkout: build its page with the fixed forecast and clock, serve it, measure the seven
# beach-hours (wavecheck.js), run the wave lab on each (the lip), compare (analyse.py). About 4 min on an M3 Pro.
#
#   research/lab/wavecheck/run_all.sh <checkout> <workdir>
#
# The checkout gets these scripts copied into research/lab/wavecheck/ when it has none (untracked, never committed),
# because analyse.py reads that checkout's engine/ and web/index.html. Needs the render kit (env KIT, default
# ~/surf-gpu-kit/research/lab/render) and a forecast pull in git (build_page.py, RUN=2026-12-29T1250).
# Writes <workdir>/<case>/wavecheck.json, <workdir>/lab/<case>-fine/, <workdir>/summary.json and summary.txt.
set -u
CO=$(cd "$1" && pwd); WORK=$(mkdir -p "$2" && cd "$2" && pwd)
HERE=$(cd "$(dirname "$0")" && pwd); KIT=${KIT:-$HOME/surf-gpu-kit/research/lab/render}
CASES="arrifana:2027-01-05:9 arrifana:2027-01-01:11 amado:2027-01-01:10 amado:2027-01-04:15 zavial-point:2027-01-02:12 zavial-point:2027-01-05:15 praia-da-rocha:2027-01-03:12"
TN=-0.6,-0.3,0,0.25,0.5,0.75,1,1.15,1.3,1.5,1.7,2,2.3

if [ "$CO/research/lab/wavecheck" != "$HERE" ]; then
  mkdir -p "$CO/research/lab/wavecheck"
  for f in wavecheck.js analyse.py plot.py; do [ -f "$CO/research/lab/wavecheck/$f" ] || cp "$HERE/$f" "$CO/research/lab/wavecheck/"; done
fi
(cd "$CO" && python3 "$KIT/build_page.py" .) > "$WORK/build.log" 2>&1 || { echo "page build failed: $(tail -3 "$WORK/build.log")"; exit 2; }
PORT=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
(cd "$CO/web" && exec python3 -m http.server "$PORT" --bind 127.0.0.1) > "$WORK/serve.log" 2>&1 & SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
sleep 1
export BASE=http://127.0.0.1:$PORT GPU=1 CHROME=chrome KIT PROFILES=$WORK/profiles
rc=0
for c in $CASES; do IFS=: read -r spot day hour <<< "$c"; name="$spot-${day:5:2}${day:8:2}-$hour"
  node "$CO/research/lab/wavecheck/wavecheck.js" "$WORK/$name" "$spot" "$day" "$hour" > "$WORK/$name.log" 2>&1 || { echo "$name: wavecheck failed: $(tail -2 "$WORK/$name.log" | tr '\n' ' ')"; rc=1; }
  (cd "$KIT" && BUILD=fine WARM=$WORK/warm/lab-fine TN=$TN node lab/lab.js "$WORK/lab/$name-fine" "$spot?d=$day&h=$hour" 2026-12-31T12:00) > "$WORK/lab-$name.log" 2>&1 || { echo "$name: wave lab failed: $(tail -2 "$WORK/lab-$name.log" | tr '\n' ' ')"; rc=1; }
done
rm -f "$WORK/pagedata.json"
(cd "$CO" && python3 research/lab/wavecheck/analyse.py "$WORK") > "$WORK/summary.txt" 2>&1 || { echo "analyse failed: $(tail -3 "$WORK/summary.txt")"; exit 3; }
echo "wavecheck done: $WORK/summary.json"
exit $rc
