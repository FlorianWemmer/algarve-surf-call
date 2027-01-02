"""One folder per day in shared/days/, readable on GitHub: what was forecast, what we called, what we saw, what we learned.

 call.json    our call. Updated until that day's light is gone, then frozen, so it always shows what we really said
 note.txt     one sentence for the top of the page (optional, written by hand or by the agent)
 learned.txt  what the day taught us (optional)
 README.md    the readable page, written from the above and the sightings; shared/README.md is the index
"""
from datetime import date

import session, trip
from trip import LEVELS, ROOT, read

DIR = ROOT / "shared/days"


def texts(name):
    """{day: text} of the hand-written files."""
    return {f.parent.name: f.read_text(encoding="utf-8").strip() for f in DIR.glob(f"*/{name}.txt")}


def record(data, corr, now):
    """Update every day that is not over yet, up to tomorrow. Past days without a record get a reconstruction."""
    DIR.mkdir(parents=True, exist_ok=True)
    calls = {f.parent.name: read(f) for f in DIR.glob("*/call.json")}
    for d in data["days"]:
        key, picks = d["d"], d["picks"]
        lead = (date.fromisoformat(key) - now.date()).days
        over = lead < 0 or (lead == 0 and sum(h >= now.hour for h in d["light"]) < 2)      # from here on the picks look back over the whole day: that is hindsight, not our call
        if lead > 1 or (over and key in calls) or calls.get(key, {}).get("data", "") > data["fetched"]:      # never put an older forecast over a newer one
            continue
        at, made = [data["hours"].index(h) for h in (9, 12, 15)], now.isoformat(timespec="minutes")
        gates = {lv: picks[lv]["gate"]["lines"] for lv in LEVELS if picks[lv].get("gate")}
        calls[key] = {"made": made, "data": data["fetched"], "kind": "reconstructed afterwards" if over else "forecast", "conf": d["conf"],
                      "swell": [d["swell"][i] for i in at], "wind": [d["h"]["tonel"][i][1:4] for i in at], "tides": d["tides"], "sun": d["sun"], "out_by": d["surf_light"][1], "water": d["water"],
                      "picks": {lv: [[s, *d["best"][lv][s]] for s in picks[lv]["spots"]] or picks[lv]["why"] for lv in LEVELS}, "together": picks["together"],
                      **({"gate": gates} if gates else {}),
                      "first": calls.get(key, {}).get("first") or {"made": made, "picks": {lv: (picks[lv]["spots"] or [None])[0] for lv in LEVELS}}}
        trip.write(DIR / key / "call.json", calls[key])
    calls = dict(sorted(calls.items()))
    write(calls, data, corr)
    return calls


def joined(sep, *parts):
    return sep.join(filter(None, parts))


def said(o, key, text):
    """text, filled with what the diary says about key; empty when it says nothing."""
    return text.format(o[key]) if o.get(key) else ""


def metres(x):
    return "flat" if x < .25 else f"{x:.1f} m"


def line(o, name, sign=False):
    size = "size not noted"
    if o["face_m"] is not None:
        model = "no forecast kept from that day" if o["said"] is None else f"{o['said']:.1f} m {'forecast' if o['blind'] else 'by the model afterwards'}"
        size = f"{metres(o['face_m'])} seen, {model}" + " (estimated)" * bool(o["approx"])
    judged = joined(", ", {"open": "open faces", "mixed": "some close-outs", "closing": "total close-out"}.get(o["shape"]), *(f"{n:g}/5 {lv}" for lv, n in o["ratings"].items()))
    more = joined(", ", said(o, "lip", "lip {}"), joined(" and ", said(o, "set_gap_min", "a set every {:g} min"), said(o, "set_waves", "{:g} waves in it")),
                  said(o, "small_m", "{:.1f} m in between"), "" if o.get("crowd") is None else f"{o['crowd']:g} surfers")
    text = joined("; ", f"- **{name[o['spot']]}** {o['from']}–{o['to']}{', surfed' if o['surfed'] else ''}: {size}", judged, more)
    return text + said(o, "notes", ". {}") + (f" ({o['by']})" if sign and o["by"] else "")


def window(call, start, end):
    """Use the cutoff recorded that day. Preserve the original hours on older calls."""
    until = session.ends(end, call.get("out_by", "24:00"))
    return f"{start:02d}–{end:02d}h" if until == f"{end:02d}:00" else f"{start:02d}:00–{until}"


def compass(x):
    return ("N", "NE", "E", "SE", "S", "SW", "W", "NW")[round(x / 45) % 8]


def day_page(d, c, seen, data, name, learned, sign):
    day = date.fromisoformat(d)
    swell = ("no data" if None in (h, t, x) else f"{h} m, {round(t)} s, {compass(x)} ({round(x)}°)" for h, t, x in c["swell"])
    wind = ("no data" if s is None else f"{s} km/h {compass(x)}, gusts {g}" for s, g, x in c["wind"])
    L = [f"# {day:%A} {day.day} {day:%B %Y}", "", f"Call {c['kind']}, last updated {c['made'].replace('T', ' ')}. Confidence {c['conf']}.", "", "## Conditions", "",
         "| | 09:00 | 12:00 | 15:00 |", "|---|---|---|---|", f"| Swell offshore | {' | '.join(swell)} |", f"| Wind at Sagres | {' | '.join(wind)} |", "",
         f"Tide: {', '.join(f'{k} {t} ({v} m)' for t, v, k in c['tides'])}. Light {c['sun'][0]}–{c['sun'][1]}. Water {'?' if c['water'] is None else c['water']} °C.", "", "## Our call", ""]
    for lv in data["levels"]:
        p = c["picks"].get(lv)                                    # None: a call from before this level existed
        if isinstance(p, str):
            L.append(f"- **{lv.capitalize()}:** no session. {p}")
        elif p:
            s, a, b, score, face, text = p[0]
            others = ", ".join(f"{name.get(x[0], x[0])} {window(c, x[1], x[2])} ({x[3]})" for x in p[1:])
            L.append(f"- **{lv.capitalize()}:** {name.get(s, s)} {window(c, a, b)}, {score}/10, {face:.1f} m. {text}" + (f" Or {others}." if others else ""))
            L += [f"  - {x}" for x in c.get("gate", {}).get(lv, [])]
    ours, cams = ([line(o, name, sign) for o in seen if (o["source"] == "cam") == cam] for cam in (False, True))
    L += ["", "## What we saw", "", *(ours or ["Nothing logged yet."])]
    if cams:
        L += ["", "## What the webcams showed", "", *cams]
    if learned:
        L += ["", "## What we learned", "", learned]
    return "\n".join(L) + "\n"


def index_row(d, c, seen, name, main):
    day, (h, t, x), (s, _, w), p = date.fromisoformat(d), c["swell"][1], c["wind"][1], c["picks"].get(main)
    saw = ", ".join(f"{name[o['spot']]} {'size?' if o['face_m'] is None else metres(o['face_m'])}" + (f" {o['ratings'][main]:g}/5" if main in o["ratings"] else "") for o in seen if o["source"] != "cam")
    return " | ".join((f"| [{day:%a} {day.day} {day:%b}](days/{d}/README.md)", "no data" if None in (h, t, x) else f"{h} m {round(t)} s {compass(x)}", "no data" if None in (s, w) else f"{s} km/h {compass(w)}",
                       "–" if p is None else "no session" if isinstance(p, str) else f"{name.get(p[0][0])} {window(c, p[0][1], p[0][2])}", saw or "–")) + " |"


def write(calls, data, corr):
    name, main, learned = {s["id"]: s["name"] for s in data["spots"]}, trip.main_level(), texts("learned")
    sign = len({o["by"] for o in corr["log"] if o["by"]}) > 1
    index = ["# Surf log", "", f"| Day | Swell at noon | Wind at noon | Call ({main}) | Seen |", "|---|---|---|---|---|"]
    for d, c in calls.items():
        seen = [o for o in corr["log"] if o["date"] == d]
        (DIR / d / "README.md").write_text(day_page(d, c, seen, data, name, learned.get(d), sign), encoding="utf-8")
        index.append(index_row(d, c, seen, name, main))
    moved = sorted(((k, v) for k, v in corr["height"].items() if abs(v - 1) >= .03), key=lambda p: -abs(p[1] - 1))
    index += ["", "## Size corrections learned so far", "", *([f"- {name[k]}: {(v - 1) * 100:+.0f}%" for k, v in moved] or ["None yet: no sizes logged."])]
    (DIR.parent / "README.md").write_text("\n".join(index) + "\n", encoding="utf-8")
