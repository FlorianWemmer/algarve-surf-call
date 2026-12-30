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
import json, os, sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "engine"))
import share, trip

CMD = sys.argv[1] if len(sys.argv) > 1 else "help"
if __name__ == "__main__" and CMD in ("update", "log", "sync"):
    share.pull()                                  # before the rest is loaded, so new code from the others is used right away
import build, fetch, learn, model, recommend

SIZES = {"flat": .15, "ankle": .3, "knee": .5, "thigh": .7, "waist": .9, "belly": 1.05, "chest": 1.2, "shoulder": 1.4,
         "head": 1.7, "head high": 1.7, "overhead": 2.1, "well overhead": 2.7, "double overhead": 3.4, "triple overhead": 5.0}


def blind_forecast(o):
    """What we said beforehand: the newest forecast anyone here made before the session started."""
    files = (json.loads(f.read_text(encoding="utf-8")) for f in (ROOT / "shared/forecasts").glob("*.json"))
    said = learn.prior_forecast(o, files, "faces")
    return round(said[0], 2) if said else None


def start(first, last, title=None):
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
    trip.SHARED.mkdir()
    new = {"title": title or "Surf call", "first": first, "last": last, "base": old.get("base", "Sagres"), "levels": old.get("levels", list(trip.LEVELS))}
    trip.FILE.write_text(json.dumps(new, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    (trip.SHARED / "profile.json").write_text((ROOT / "engine/profile.json").read_text(encoding="utf-8"), encoding="utf-8")
    print("Now set shared/trip.json (base, levels) and shared/profile.json (your taste), then: python3 surf.py update")


def clean(o, known):
    """Check one entry and put times and sizes into one form. Stops with a plain sentence if something is off."""
    who = f"{o.get('spot', '?')} {o.get('date', '?')}"
    missing = [k for k in ("date", "from", "to", "spot") if not o.get(k)]
    if missing:
        raise SystemExit(f"Not saved. {who}: please add {', '.join(missing)}.")
    if o["spot"] not in known:
        raise SystemExit(f"Not saved. Unknown spot '{o['spot']}'. Choose one of: {', '.join(sorted(known))}")
    try:
        day = date.fromisoformat(o["date"])
        o["date"] = day.isoformat()                                # "20270302" is a date too, but nothing would ever match it
        for k in ("from", "to"):
            h, m = o[k].split(":")
            o[k] = f"{int(h):02d}:{int(m):02d}"
        start = datetime.fromisoformat(f"{day}T{o['from']}")
        end = datetime.fromisoformat(f"{day}T{o['to']}") if o["to"] != "24:00" else start
    except (ValueError, AttributeError, TypeError):
        raise SystemExit(f"Not saved. {who}: write dates like 2027-03-02 and times like 09:30.")
    if end < start:
        raise SystemExit(f"Not saved. {who}: it ends at {o['to']}, before it starts at {o['from']}.")
    if start > trip.now():
        raise SystemExit(f"Not saved. {who} at {o['from']} is still to come.")
    if (trip.now() - start).days > 300:
        raise SystemExit(f"Not saved. {who} is almost a year ago or more. Is the year right?")
    if "size" in o:
        word = str(o.pop("size")).lower().strip()
        found = SIZES.get(word) or SIZES.get(word.replace(" high", ""))
        if found is None:
            raise SystemExit(f"Not saved. {who}: unknown size '{word}'. Use one of: {', '.join(SIZES)}; or give face_m in metres.")
        o["face_m"] = found
    if o.get("face_m") is not None and (isinstance(o["face_m"], bool) or not isinstance(o["face_m"], (int, float)) or not 0 <= o["face_m"] <= 15):
        raise SystemExit(f"Not saved. {who}: face_m is a number in metres. For words use \"size\", like \"head high\".")
    if o.get("shape") not in (None, *learn.SHAPES):
        raise SystemExit(f"Not saved. {who}: shape is one of: {', '.join(learn.SHAPES)}.")
    if o.get("source") not in (None, "cam", "video"):
        raise SystemExit(f"Not saved. {who}: source is \"cam\" for a webcam, \"video\" for sizes measured on a video; leave it out for what you saw yourself.")
    if (o.get("ratings") is not None and not isinstance(o["ratings"], dict)) or (
            o.get("stars") is not None and not o.get("level") and not o.get("ratings")):
        raise SystemExit(f"Not saved. {who}: say whose stars they are, like \"ratings\": {{\"advanced\": 4}}.")
    if o.get("lip") not in (None, *learn.LIPS):
        raise SystemExit(f"Not saved. {who}: lip is one of: {', '.join(learn.LIPS)}.")
    if o.get("live") not in (None, True, False) or o.get("live") and o.get("source") != "cam":
        raise SystemExit(f"Not saved. {who}: \"live\": true goes with \"source\": \"cam\", for a webcam watched in moving video.")
    for k, most in (("set_gap_min", 60), ("set_waves", 20), ("small_m", 15), ("crowd", 500), ("wave_s", 30), ("waves_seen", 200), ("waves_closed", 200), ("waves_open", 200)):
        if o.get(k) is not None and (isinstance(o[k], bool) or not isinstance(o[k], (int, float)) or not 0 <= o[k] <= most):
            raise SystemExit(f"Not saved. {who}: {k} is a number from 0 to {most}.")
    if (o.get("waves_closed") or 0) + (o.get("waves_open") or 0) > (o.get("waves_seen") or 0):
        raise SystemExit(f"Not saved. {who}: more waves closed and open than seen.")
    if o.get("reader") not in (None, "blind"):
        raise SystemExit(f"Not saved. {who}: \"reader\" is \"blind\" when whoever read the size did not know the forecast.")
    if o.get("dumps") not in (None, True, False):
        raise SystemExit(f"Not saved. {who}: \"dumps\" is true when the waves only break straight onto the sand.")
    if o.get("look") not in (None, "arrival"):                    # the check from the sand of engine/gate.py: was it done, and did they move?
        raise SystemExit(f"Not saved. {who}: \"look\" is \"arrival\" for the check from the sand before paddling out.")
    if o.get("moved_to") is not None and (o["moved_to"] not in known or o["moved_to"] == o["spot"]):
        raise SystemExit(f"Not saved. {who}: \"moved_to\" is the beach they drove on to after the check, another one of: {', '.join(sorted(known))}")
    def valid_stars(n):
        return not isinstance(n, bool) and isinstance(n, (int, float)) and 1 <= n <= 5

    if (o.get("stars") is not None and not valid_stars(o["stars"])) or not all(
            lv in model.LEVELS and valid_stars(n) for lv, n in learn.ratings(o).items()):
        raise SystemExit(f"Not saved. {who}: ratings are 1 to 5 stars per level, like {{\"advanced\": 4}}.")
    return o


def remember(o, base):
    """Store the plain model size with a sighting, so it still teaches once its weather is no longer loaded."""
    if o["date"] in {t[:10] for t in base["times"]}:
        rows = learn.mean_at(base["hours"][o["spot"]], base["times"], o["date"], o["from"], o["to"])
        o["model_m"] = None if rows[0]["gone"] else round(sum(r["raw_face"] for r in rows) / len(rows), 2)


def log(new):
    known = {s["id"] for s in model.load_spots()}
    new = [clean(o, known) for o in (new if isinstance(new, list) else [new])]        # all or nothing
    if not (ROOT / "data/raw/latest.json").exists():
        fetch.main()
    base = model.run(model.load())
    for o in new:
        o.setdefault("by", share.me())
        o["predicted_m"] = blind_forecast(o)
        remember(o, base)
        learn.save(o)
        print(f"saved: {o['spot']} {o['date']} {o['from']}-{o['to']}, {'no size' if o.get('face_m') is None else format(o['face_m'], 'g') + ' m'}")
    return ", ".join(dict.fromkeys(o["spot"] for o in new))


def serve(wifi):
    import functools, http.server, socket
    if not (ROOT / "web/index.html").exists():
        fetch.main()
        build.main()
    host = "0.0.0.0" if wifi else "127.0.0.1"
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "web"))
    for port in range(8765, 8785):
        with socket.socket() as probe:                          # something already answers here: leave it alone
            if probe.connect_ex(("127.0.0.1", port)) == 0:
                continue
        try:
            server = http.server.ThreadingHTTPServer((host, port), handler)
            break
        except OSError:                                         # taken by something else: try the next one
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
        build.show(json.loads((ROOT / "data/today.json").read_text(encoding="utf-8")), args[1] if len(args) > 1 else None)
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
