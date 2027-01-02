#!/usr/bin/env python3
"""Daily surf call. Everything is shared: each command below pulls first and pushes at the end.

  python3 surf.py update                fresh forecast, new call, new page
  python3 surf.py log '<json>'          add what you saw (one object or a list), then the same
       {"date":"2026-12-28","from":"10:00","to":"12:00","spot":"amado","face_m":1.6,
        "ratings":{"advanced":4},"surfed":true,"notes":"clean, two good peaks, busy"}
       "shape":"open", "mixed" (many close-outs, still open sections) or "closing" (total close-out, nothing to surf).
       "lip":"crumbling", "soft", "throwing" or "barrelling". "set_gap_min":7 minutes between main sets, "set_waves":3 waves in a set,
       "small_m":0.9 face of the smaller waves in between, "crowd":15 surfers in the water. All optional.
       face_m, or "size":"head high" (see SIZES); "approx":true when the size is only implied. ratings = 1-5 stars per level.
       From a webcam: "source":"cam","approx":true and "short":"one line for the recommendation, under 90 characters".
  python3 surf.py sync                  pull, rebuild with the last forecast, push (after editing anything by hand)

  python3 surf.py rebuild               rebuild here only
  python3 surf.py show [YYYY-MM-DD]     print the call for a day
  python3 surf.py people '[{"level":"advanced","stance":"goofy","board":"fish","paddle":"normal"}]' [YYYY-MM-DD]
                                        the best beach for these people, alone and together (engine/recommend.py)
  python3 surf.py serve [--wifi]        open the page from this computer (--wifi: also for phones on this network)
  python3 surf.py start 2027-03-01 2027-03-10 "Our surf call"
                                        a new trip for everyone here; the old one moves to trips/
  python3 surf.py spots                 list spot ids
"""
import json, os, subprocess, sys
from datetime import date, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "engine"))
import share, trip

CMD = sys.argv[1] if len(sys.argv) > 1 else "help"
if __name__ == "__main__" and CMD in ("update", "log", "sync"):
    if not os.environ.pop("SURF_PULLED", None):
        old = share.git("rev-parse", "HEAD")
        share.pull()
        if share.git("rev-parse", "HEAD") != old:     # start again: new code from the others is used right away, never half of it
            sys.exit(subprocess.call([sys.executable, *sys.argv], env={**os.environ, "SURF_PULLED": "1"}))
import build, fetch, learn, model, recommend
from trip import ROOT

SIZES = {"flat": .15, "ankle": .3, "knee": .5, "thigh": .7, "waist": .9, "belly": 1.05, "chest": 1.2, "shoulder": 1.4,
         "head": 1.7, "overhead": 2.1, "well overhead": 2.7, "double overhead": 3.4, "triple overhead": 5.0}
# What a field may be, None is always fine: (values, what to say otherwise)
WORDS = {"shape": (learn.SHAPES, f"shape is one of: {', '.join(learn.SHAPES)}."), "lip": (learn.LIPS, f"lip is one of: {', '.join(learn.LIPS)}."),
         "source": (("cam", "video"), "source is \"cam\" for a webcam, \"video\" for sizes measured on a video; leave it out for what you saw yourself."),
         "live": ((True, False), "\"live\": true goes with \"source\": \"cam\", for a webcam watched in moving video."),
         "reader": (("blind",), "\"reader\" is \"blind\" when whoever read the size did not know the forecast."),
         "dumps": ((True, False), "\"dumps\" is true when the waves only break straight onto the sand."),
         "look": (("arrival",), "\"look\" is \"arrival\" for the check from the sand before paddling out.")}
MOST = {"face_m": 15, "small_m": 15, "set_gap_min": 60, "set_waves": 20, "crowd": 500, "wave_s": 30, "waves_seen": 200, "waves_closed": 200, "waves_open": 200}


def number(x, low, high):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and low <= x <= high


def start(first, last, title="Surf call"):
    """A new trip for everyone who shares this folder. The old one moves to trips/<its first day>/."""
    try:
        ok = date.fromisoformat(first) <= date.fromisoformat(last)
    except ValueError:
        raise SystemExit("Write the days like 2027-03-01 2027-03-10.")
    if not ok:
        raise SystemExit("The first day comes after the last.")
    old = trip.settings()
    if trip.SHARED.exists():
        box = ROOT / "trips" / (old.get("first") or f"{trip.now():%Y-%m-%d}")
        while box.exists():
            box = box.with_name(box.name + "_")
        box.parent.mkdir(exist_ok=True)
        trip.SHARED.rename(box)
        print("the old trip is in", box.relative_to(ROOT))
    trip.write(trip.FILE, {"title": title, "first": first, "last": last, "base": old.get("base", "Sagres"), "levels": old.get("levels", list(trip.LEVELS))})
    trip.write("shared/profile.json", trip.read("engine/profile.json"))
    print("Now set shared/trip.json (base, levels) and shared/profile.json (your taste), then: python3 surf.py update")


def clean(o, known):
    """Check one entry and put times and sizes into one form. Stops with a plain sentence if something is off."""
    who = f"{o.get('spot', '?')} {o.get('date', '?')}"

    def need(ok, text):
        if not ok:
            raise SystemExit(f"Not saved. {text}")

    absent = [k for k in ("date", "from", "to", "spot") if not o.get(k)]
    need(not absent, f"{who}: please add {', '.join(absent)}.")
    need(o["spot"] in known, f"Unknown spot '{o['spot']}'. Choose one of: {', '.join(sorted(known))}")
    try:
        o["date"] = date.fromisoformat(o["date"]).isoformat()          # "20270302" is a date too, but nothing would ever match it
        for k in ("from", "to"):
            h, m = o[k].split(":")
            o[k] = f"{int(h):02d}:{int(m):02d}"
        begin = datetime.fromisoformat(f"{o['date']}T{o['from']}")
        end = datetime.fromisoformat(f"{o['date']}T{o['to']}") if o["to"] != "24:00" else begin
    except (ValueError, AttributeError, TypeError):
        need(False, f"{who}: write dates like 2027-03-02 and times like 09:30.")
    need(end >= begin, f"{who}: it ends at {o['to']}, before it starts at {o['from']}.")
    need(begin <= trip.now(), f"{who} at {o['from']} is still to come.")
    need((trip.now() - begin).days <= 300, f"{who} is almost a year ago or more. Is the year right?")
    if "size" in o:
        word = str(o.pop("size")).lower().strip()
        o["face_m"] = SIZES.get(word.replace(" high", ""))
        need(o["face_m"], f"{who}: unknown size '{word}'. Use one of: {', '.join(SIZES)}; or give face_m in metres.")
    for k, (values, text) in WORDS.items():
        need(o.get(k) is None or o[k] in values, f"{who}: {text}")
    need(not o.get("live") or o.get("source") == "cam", f"{who}: {WORDS['live'][1]}")
    for k, most in MOST.items():
        need(o.get(k) is None or number(o[k], 0, most), f"{who}: {k} is a number from 0 to {most}." + " In metres; for words use \"size\", like \"head high\"." * (k == "face_m"))
    need((o.get("waves_closed") or 0) + (o.get("waves_open") or 0) <= (o.get("waves_seen") or 0), f"{who}: more waves closed and open than seen.")
    need(o.get("moved_to") is None or o["moved_to"] in known and o["moved_to"] != o["spot"],
         f"{who}: \"moved_to\" is the beach they drove on to after the check, another one of: {', '.join(sorted(known))}")
    need((o.get("ratings") is None or isinstance(o["ratings"], dict)) and (o.get("stars") is None or o.get("level") or o.get("ratings")),
         f"{who}: say whose stars they are, like \"ratings\": {{\"advanced\": 4}}.")
    need((o.get("stars") is None or number(o["stars"], 1, 5)) and all(lv in trip.LEVELS and number(n, 1, 5) for lv, n in learn.ratings(o).items()),
         f"{who}: ratings are 1 to 5 stars per level, like {{\"advanced\": 4}}.")
    return o


def log(new):
    known = {s["id"] for s in model.load_spots()}
    new = [clean(o, known) for o in (new if isinstance(new, list) else [new])]        # all or nothing
    if not (ROOT / "data/raw/latest.json").exists():
        fetch.main()
    base = model.run()
    said = [trip.read(f) for f in (ROOT / "shared/forecasts").glob("*.json")]
    for o in new:
        o.setdefault("by", share.me())
        before = learn.prior_forecast(o, said)                      # the newest forecast anyone here made before the session started
        o["predicted_m"] = None if before is None else round(before, 2)
        if o["date"] in {t[:10] for t in base["times"]}:            # the plain model size, so it still teaches once its weather is no longer loaded
            rows = learn.during(o, base)
            o["model_m"] = None if rows[0]["gone"] else round(learn.average(rows, "raw_face"), 2)
        learn.save(o)
        print(f"saved: {o['spot']} {o['date']} {o['from']}-{o['to']}, {'no size' if o.get('face_m') is None else format(o['face_m'], 'g') + ' m'}")
    return ", ".join(dict.fromkeys(o["spot"] for o in new))


def serve(wifi):
    import functools, http.server, socket
    if not all((ROOT / "web" / f).exists() for f in ("index.html", "survey.json")):
        fetch.main()
        build.main()
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "web"))
    for port in range(8765, 8785):
        with socket.socket() as probe:
            if probe.connect_ex(("127.0.0.1", port)) == 0:          # something already answers here
                continue
        try:
            server = http.server.ThreadingHTTPServer(("0.0.0.0" if wifi else "127.0.0.1", port), handler)
            break
        except OSError:
            continue
    else:
        raise SystemExit("No free port between 8765 and 8784.")
    print(f"http://localhost:{port}   (stop with Ctrl+C)", flush=True)
    if wifi:
        print(f"on this network: http://<this computer's address>:{port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


def main(args):
    if CMD in ("rebuild", "show", "sync") and not (ROOT / "data/raw/latest.json").exists():
        fetch.main()                                            # a fresh copy has no forecast yet
        build.main(keep=True)
    if CMD == "update":
        fetch.main()
        build.show(build.main(keep=True))
        share.push(f"Forecast by {share.me()}")
    elif CMD == "log" and len(args) > 1:
        try:
            new = json.loads(args[1])
        except ValueError as e:
            raise SystemExit(f"Not saved. That is not valid JSON: {e}")
        what = log(new)
        build.show(build.main())
        share.push(f"{share.me()}: {what}")
    elif CMD == "sync":
        build.main()
        print("in sync" if share.push(f"Changes by {share.me()}") else "not in sync yet")
    elif CMD == "rebuild":
        build.show(build.main())
    elif CMD == "show":
        build.show(trip.read("data/today.json"), args[1] if len(args) > 1 else None)
    elif CMD == "people":
        recommend.main(args[1:])
    elif CMD == "start" and len(args) > 2:
        start(*args[1:4])
    elif CMD == "serve":
        serve("--wifi" in args)
    elif CMD == "spots":
        for s in model.load_spots():
            print(f"{s['id']:<18}{s['name']}")
    else:
        print(__doc__)


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except fetch.Offline as e:
        raise SystemExit(f"Could not get the forecast: {e}\nCheck the internet connection. Everything saved so far is safe; try 'python3 surf.py update' later.")
