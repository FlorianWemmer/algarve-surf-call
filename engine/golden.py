"""Has the forecast itself changed? Size, score and close-out risk of twelve stored days, every beach, four hours, against engine/golden.json.

    python3 engine/golden.py            compare (also part of engine/check_engine.py)
    python3 engine/golden.py write      after a change that was meant and that engine/proof.py found good

Whoever changes these numbers talks to the agent that looks after the model first (agents/)."""
import json, sys
from pathlib import Path

import backtest, model

FILE, HOURS = Path(__file__).resolve().parent / "golden.json", (9, 12, 15, 17)
LIMITS = (.021, .11, .11, .11, .021, .11)           # size in m, score of three levels, close-out risk, score of intermediates


def values(row):
    return [round(row["raw_face"], 2), *(round(row["fit"][lv], 1) for lv in ("beginner", "advanced", "expert")), round(row["shape"], 2), round(row["fit"]["intermediate"], 1)]


def now():
    days = sorted(backtest.stored())
    days = days[::max(1, len(days) // 12)][:12]
    return {d: {s: [values(rows[h]) for h in HOURS] for s, rows in model.run(backtest.stored()[d])["hours"].items()} for d in days}


def moved(old, new):
    """[(day, beach, hour, before, after)]"""
    return [(d, s, h, a, b) for d in old for s in old[d] for h, a, b in zip(HOURS, old[d][s], new.get(d, {}).get(s, [[-9] * 6] * 4))
            if any(abs(x - y) > limit for x, y, limit in zip(a, b, LIMITS))]


if __name__ == "__main__":
    if sys.argv[1:] == ["write"]:
        FILE.write_text(json.dumps(now(), separators=(",", ":")) + "\n", encoding="utf-8")
    old = json.loads(FILE.read_text(encoding="utf-8"))
    off = moved(old, now())
    print(f"{len(off)} of {sum(len(day) for day in old.values()) * len(HOURS)} values moved", off[:5])
    sys.exit(bool(off))
