"""One folder per day in shared/days/, readable on GitHub: what was forecast, what we called, what we saw, what we learned.

 call.json    our call. Updated until that day's light is gone, then frozen, so it always shows what we really said
 note.txt     one sentence for the top of the page (optional, written by hand or by the agent)
 learned.txt  what the day taught us (optional)
 README.md    the readable page, written from the above and the sightings; shared/README.md is the index
"""
import json
from datetime import date, datetime
from pathlib import Path

import session, trip

ROOT = Path(__file__).resolve().parent.parent
DIR = ROOT / "shared/days"
LV = trip.LEVELS


def texts(name):
    """{day: text} of the hand-written files."""
    return {f.parent.name: f.read_text(encoding="utf-8").strip() for f in DIR.glob(f"*/{name}.txt")} if DIR.exists() else {}


def record(data, corr, now):
    """Update every day that is not over yet, up to tomorrow. Past days without a record get a reconstruction."""
    DIR.mkdir(parents=True, exist_ok=True)
    calls = {f.parent.name: json.loads(f.read_text(encoding="utf-8")) for f in DIR.glob("*/call.json")}
    for d in data["days"]:
        day = date.fromisoformat(d["d"])
        lead = (day - now.date()).days
        over = lead < 0 or (lead == 0 and sum(h >= now.hour for h in d["light"]) < 2)      # from here on the picks look back over the whole day: that is hindsight, not our call
        if lead > 1 or (over and d["d"] in calls) or calls.get(d["d"], {}).get("data", "") > data["fetched"]:      # never put an older forecast over a newer one
            continue
        at = [data["hours"].index(h) for h in (9, 12, 15)]
        mid = [d["swell"][i] for i in at]
        entry = {"made": now.isoformat(timespec="minutes"), "data": data["fetched"], "kind": "reconstructed afterwards" if over else "forecast", "conf": d["conf"],
                 "swell": mid, "wind": [d["h"]["tonel"][i][1:4] for i in at], "tides": d["tides"], "sun": d["sun"], "out_by": d["surf_light"][1], "water": d["water"],
                 "picks": {lv: [[s, *d["best"][lv][s]] for s in d["picks"][lv]["spots"]] or d["picks"][lv]["why"] for lv in LV},
                 "together": d["picks"]["together"]}
        checks = {lv: d["picks"][lv]["gate"]["lines"] for lv in LV if d["picks"][lv].get("gate")}      # on trial (engine/gate.py): the check from the sand and plan B
        if checks:
            entry["gate"] = checks
        first = calls.get(d["d"], {}).get("first") or {"made": entry["made"], "picks": {lv: (d["picks"][lv]["spots"] or [None])[0] for lv in LV}}
        calls[d["d"]] = entry | {"first": first}
        (DIR / d["d"]).mkdir(exist_ok=True)
        (DIR / d["d"] / "call.json").write_text(json.dumps(calls[d["d"]], indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    calls = dict(sorted(calls.items()))
    write(calls, data, corr)
    return calls


def line(o, name, sign=False):
    model = "no forecast kept from that day" if o["said"] is None else f"{o['said']:.1f} m {'forecast' if o['blind'] else 'by the model afterwards'}"
    size = f"{'flat' if o['face_m'] < .25 else format(o['face_m'], '.1f') + ' m'} seen, {model}" if o["face_m"] is not None else "size not noted"
    stars = ", ".join(f"{n:g}/5 {lv}" for lv, n in o["ratings"].items())
    stars = ", ".join(x for x in ({"open": "open faces", "mixed": "some close-outs", "closing": "total close-out"}.get(o["shape"]), stars) if x)
    sets = " and ".join(x for x in (f"a set every {o['set_gap_min']:g} min" if o.get("set_gap_min") else "", f"{o['set_waves']:g} waves in it" if o.get("set_waves") else "") if x)
    more = (f"lip {o['lip']}" if o.get("lip") else "", sets, f"{o['small_m']:.1f} m in between" if o.get("small_m") else "", f"{o['crowd']:g} surfers" if o.get("crowd") is not None else "")
    stars = "; ".join(x for x in (stars, ", ".join(x for x in more if x)) if x)
    guess = " (estimated)" if o["approx"] and o["face_m"] is not None else ""
    return f"- **{name[o['spot']]}** {o['from']}–{o['to']}{', surfed' if o['surfed'] else ''}: {size}{guess}" + (f"; {stars}" if stars else "") + (f". {o['notes']}" if o["notes"] else "") + (f" ({o['by']})" if sign and o["by"] else "")


def window(call, start, end):
    """Use the cutoff recorded that day. Preserve the original hours on older calls."""
    until = session.ends(end, call.get("out_by", "24:00"))
    if until != f"{end:02d}:00":
        return f"{start:02d}:00–{until}"
    return f"{start:02d}–{end:02d}h"


def write(calls, data, corr):
    name = {s["id"]: s["name"] for s in data["spots"]}
    comp = lambda x: ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][round(x / 45) % 8]
    main = trip.main_level()
    index = ["# Surf log", "", f"| Day | Swell at noon | Wind at noon | Call ({main}) | Seen |", "|---|---|---|---|---|"]
    notes = texts("learned")
    people = {o["by"] for o in corr["log"] if o["by"]}
    for d, c in calls.items():
        seen = [o for o in corr["log"] if o["date"] == d]
        ours = [o for o in seen if o["source"] != "cam"]
        when = f"{date.fromisoformat(d):%A} {date.fromisoformat(d).day} {date.fromisoformat(d):%B %Y}"
        L = [f"# {when}", "", f"Call {c['kind']}, last updated {c['made'].replace('T', ' ')}. Confidence {c['conf']}.", "", "## Conditions", "",
             "| | 09:00 | 12:00 | 15:00 |", "|---|---|---|---|",
             "| Swell offshore | " + " | ".join("no data" if None in (h, t, x) else f"{h} m, {round(t)} s, {comp(x)} ({round(x)}°)" for h, t, x in c["swell"]) + " |",
             "| Wind at Sagres | " + " | ".join("no data" if s is None else f"{s} km/h {comp(x)}, gusts {g}" for s, g, x in c["wind"]) + " |", "",
             "Tide: " + ", ".join(f"{k} {t} ({v} m)" for t, v, k in c["tides"]) + f". Light {c['sun'][0]}–{c['sun'][1]}. Water {'?' if c['water'] is None else c['water']} °C.", "", "## Our call", ""]
        for lv in data["levels"]:
            p = c["picks"].get(lv)
            if p is None:                                         # a call from before this level existed
                continue
            if isinstance(p, str):
                L.append(f"- **{lv.capitalize()}:** no session. {p}")
            else:
                s, a, b, sc, face, txt = p[0]
                alt = ", ".join(f"{name.get(x[0], x[0])} {window(c, x[1], x[2])} ({x[3]})" for x in p[1:])
                L.append(f"- **{lv.capitalize()}:** {name.get(s, s)} {window(c, a, b)}, {sc}/10, {face:.1f} m. {txt}" + (f" Or {alt}." if alt else ""))
                L += [f"  - {x}" for x in c.get("gate", {}).get(lv, [])]
        for title, part in (("What we saw", ours), ("What the webcams showed", [o for o in seen if o["source"] == "cam"])):
            if part or title == "What we saw":
                L += ["", f"## {title}", ""] + ([] if part else ["Nothing logged yet."]) + [line(o, name, len(people) > 1) for o in part]
        if notes.get(d):
            L += ["", "## What we learned", "", notes[d]]
        (DIR / d / "README.md").write_text("\n".join(L) + "\n", encoding="utf-8")
        m, w = c["swell"][1], c["wind"][1]
        p = c["picks"].get(main)                                  # None: a call from before this level existed
        index.append(f"| [{date.fromisoformat(d):%a} {date.fromisoformat(d).day} {date.fromisoformat(d):%b}](days/{d}/README.md) | {'no data' if None in m else f'{m[0]} m {round(m[1])} s {comp(m[2])}'} | {'no data' if None in w else f'{w[0]} km/h {comp(w[2])}'} | "
                     + ("–" if p is None else "no session" if isinstance(p, str) else f"{name.get(p[0][0])} {window(c, p[0][1], p[0][2])}") + " | "
                     + (", ".join(f"{name[o['spot']]} " + ("size?" if o["face_m"] is None else "flat" if o["face_m"] < .25 else f"{o['face_m']:.1f} m") + "".join(f" {n:g}/5" for lv, n in o["ratings"].items() if lv == main) for o in ours) or "–") + " |")
    moved = sorted(((k, v) for k, v in corr["height"].items() if abs(v - 1) >= .03), key=lambda p: -abs(p[1] - 1))
    index += ["", "## Size corrections learned so far", "", "\n".join(f"- {name[k]}: {(v - 1) * 100:+.0f}%" for k, v in moved) or "None yet: no sizes logged."]
    (DIR.parent / "README.md").write_text("\n".join(index) + "\n", encoding="utf-8")
