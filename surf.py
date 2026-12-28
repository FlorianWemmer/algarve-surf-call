#!/usr/bin/env python3
"""Daily surf call.

  python3 surf.py update                pull fresh data, rebuild web/index.html, print the call
  python3 surf.py rebuild               same without pulling new data
  python3 surf.py show [YYYY-MM-DD]     print the call for a day from the last update
  python3 surf.py log '<json>'          add diary entries (one object or a list), then rebuild
       {"date":"2026-12-28","from":"10:00","to":"12:00","spot":"amado","face_m":1.6,
        "ratings":{"advanced":4},"surfed":true,"notes":"clean, two good peaks, busy"}
       From a webcam: "source":"cam","approx":true and "short":"one line for the recommendation, under 90 characters".
       face_m, or "size":"head high" (see SIZES); "approx":true when the size is only implied. ratings = 1-5 stars per level.
  python3 surf.py serve [--wifi]        open the page with live cams at http://localhost:8765 (--wifi: also for phones on this network)
  python3 surf.py start 2027-03-01 2027-03-10 "Our surf call"
                                        begin your own trip: puts the old diary and journal into trips/ and starts empty;
                                        then set profile.json and trip.json, and run update
  python3 surf.py spots                 list spot ids
"""
import gzip, json, sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "engine"))
import build, fetch, learn, model, trip

SIZES = {"flat": .15, "ankle": .3, "knee": .5, "thigh": .7, "waist": .9, "belly": 1.05, "chest": 1.2, "shoulder": 1.4,
         "head": 1.7, "head high": 1.7, "overhead": 2.1, "well overhead": 2.7, "double overhead": 3.4, "triple overhead": 5.0}


def blind_forecast(o):
    """What we would have told you beforehand: the last pull before the session, corrected by earlier days only."""
    start = datetime.fromisoformat(f"{o['date']}T{o['from']}")
    runs = [p for p in sorted((ROOT / "data/runs").glob("*.json.gz")) if datetime.strptime(p.name[:15], "%Y-%m-%dT%H%M") < start]
    if not runs:
        return None
    raw = json.loads(gzip.open(runs[-1], "rt").read())
    all_, learn.entries = learn.entries(), lambda: [e for e in all_ if e["date"] < o["date"]]
    try:
        out = model.run(raw, learn.corrections(raw, date.fromisoformat(o["date"])))
    finally:
        learn.entries = ENTRIES
    rows = learn.mean_at(out["hours"][o["spot"]], out["times"], o["date"], o["from"], o["to"])
    return round(sum(r["face"] for r in rows) / len(rows), 2)


ENTRIES = learn.entries


def remember(items):
    """Store the plain model size with each entry, so it still teaches once its weather is no longer loaded."""
    if not (ROOT / "data/raw/latest.json").exists():
        return items
    base = model.run(model.load())
    covered = {t[:10] for t in base["times"]}
    for o in items:
        if o["date"] in covered:
            rows = learn.mean_at(base["hours"][o["spot"]], base["times"], o["date"], o["from"], o["to"])
            o["model_m"] = round(sum(r["raw_face"] for r in rows) / len(rows), 2)
    return items


def start(first, last, title=None):
    """Your own trip. Nothing is deleted: the old records move to trips/<first day of the old trip>/."""
    try:
        ok = date.fromisoformat(first) <= date.fromisoformat(last)
    except ValueError:
        raise SystemExit("Write the days like 2027-03-01 2027-03-10.")
    if not ok:
        raise SystemExit("The first day comes after the last.")
    old = trip.settings()
    if learn.entries() or (ROOT / "journal/calls.json").exists():
        box = ROOT / "trips" / (old.get("first") or f"until-{trip.now():%Y-%m-%d-%H%M}")
        n = 2
        while box.exists():
            box = box.with_name(f"{box.name.split('_')[0]}_{n}")
            n += 1
        box.mkdir(parents=True)
        for name in ("journal", "diary", "profile.json", "trip.json"):
            if (ROOT / name).exists():
                (ROOT / name).rename(box / name)
        print("old records are in", box.relative_to(ROOT))
    for name in ("journal", "diary"):
        (ROOT / name).mkdir(exist_ok=True)
    learn.DIARY.write_text("[]\n", encoding="utf-8")
    mine = ROOT / "profile.json"
    if not mine.exists():
        mine.write_text((ROOT / "engine/profile.json").read_text(encoding="utf-8"), encoding="utf-8")
    trip.FILE.write_text(encoding="utf-8", data=json.dumps({"title": title or "Surf call", "first": first, "last": last, "base": old.get("base", "Sagres"), "levels": old.get("levels", list(trip.LEVELS))}, indent=1, ensure_ascii=False) + "\n")
    print("trip set:", trip.FILE.read_text(encoding="utf-8"))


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
        for k in ("from", "to"):
            h, m = o[k].split(":")
            o[k] = f"{int(h):02d}:{int(m):02d}"
        start = datetime.fromisoformat(f"{day}T{o['from']}")
    except ValueError:
        raise SystemExit(f"Not saved. {who}: write dates like 2027-03-02 and times like 09:30.")
    if start > trip.now():
        raise SystemExit(f"Not saved. {who} at {o['from']} is still to come.")
    if "size" in o:
        word = o.pop("size").lower().strip()
        found = SIZES.get(word) or SIZES.get(word.replace(" high", ""))
        if found is None:
            raise SystemExit(f"Not saved. {who}: unknown size '{word}'. Use one of: {', '.join(SIZES)}; or give face_m in metres.")
        o["face_m"] = found
    if o.get("face_m") is not None and (isinstance(o["face_m"], bool) or not isinstance(o["face_m"], (int, float)) or not 0 <= o["face_m"] <= 15):
        raise SystemExit(f"Not saved. {who}: face_m is a number in metres. For words use \"size\", like \"head high\".")
    if not all(lv in model.LEVELS and isinstance(n, (int, float)) and 1 <= n <= 5 for lv, n in learn.ratings(o).items()):
        raise SystemExit(f"Not saved. {who}: ratings are 1 to 5 stars per level, like {{\"advanced\": 4}}.")
    return o


def log(new):
    known = {s["id"] for s in model.load_spots()}
    new = [clean(o, known) for o in (new if isinstance(new, list) else [new])]        # all or nothing
    items = learn.entries()
    for o in new:
        o["predicted_m"] = blind_forecast(o)
        items = [e for e in items if (e["date"], e["spot"], e["from"]) != (o["date"], o["spot"], o["from"])] + [o]
        size = "no size" if o.get("face_m") is None else f"{o['face_m']:g} m"
        print(f"saved: {o['spot']} {o['date']} {o['from']}-{o['to']}, {size}")
    items = remember(items)
    items.sort(key=lambda e: (e["date"], e["from"], e["spot"]))
    learn.DIARY.parent.mkdir(exist_ok=True)
    learn.DIARY.write_text(json.dumps(items, indent=1, ensure_ascii=False), encoding="utf-8")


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
    cmd = args[0] if args else "help"
    fresh = not (ROOT / "data/raw/latest.json").exists()
    if cmd in ("rebuild", "show") and fresh:
        raise SystemExit("No forecast here yet. Run this first: python3 surf.py update")
    if cmd == "update":
        fetch.main()
        build.show(build.main())
    elif cmd == "rebuild":
        build.show(build.main())
    elif cmd == "show":
        build.show(json.loads((ROOT / "data/today.json").read_text(encoding="utf-8")), args[1] if len(args) > 1 else None)
    elif cmd == "log" and len(args) > 1:
        try:
            new = json.loads(args[1])
        except ValueError as e:
            raise SystemExit(f"Not saved. That is not valid JSON: {e}")
        log(new)
        if fresh:
            fetch.main()                                        # a fresh copy has no weather yet
            learn.DIARY.write_text(json.dumps(remember(learn.entries()), indent=1, ensure_ascii=False), encoding="utf-8")
        build.show(build.main())
    elif cmd == "start" and len(args) > 2:
        start(*args[1:4])
        print("Next: set your taste in profile.json and the group in trip.json, then run: python3 surf.py update")
    elif cmd == "serve":
        serve("--wifi" in args)
    elif cmd == "spots":
        for s in model.load_spots():
            print(f"{s['id']:<18}{s['name']}")
    else:
        print(__doc__)


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except fetch.Offline as e:
        raise SystemExit(f"Could not get the forecast: {e}\nCheck the internet connection. Diary entries already saved are safe; run 'python3 surf.py update' later.")
