"""Has the forecast itself changed? Twelve stored days, every beach, four hours: size, score and close-out risk against engine/golden.json.

    python3 engine/golden.py            compare (also part of engine/check_engine.py)
    python3 engine/golden.py write      after a change that was meant and has proven itself (engine/bench.py, engine/baselines.py, research/tests/)

Anybody may change the page. Whoever changes these numbers talks to the agent that looks after the model first (agents/)."""
import json, os, sys
from pathlib import Path

FILE, HOURS = Path(__file__).resolve().parent / "golden.json", (9, 12, 15, 17)


def now():
    import backtest, model
    days = sorted(backtest.stored())
    days = days[::max(1, len(days) // 12)][:12]
    out = {}
    for d in days:
        rows = model.run(backtest.stored()[d])["hours"]
        out[d] = {s: [[round(v[h]["raw_face"], 2), *(round(v[h]["fit"][lv], 1) for lv in ("beginner", "advanced", "expert")), round(v[h]["shape"], 2), round(v[h]["fit"]["intermediate"], 1)] for h in HOURS] for s, v in rows.items()}
    return out


def moved(old, new):
    """[(day, beach, hour, before, after)] wherever a size moved by more than 2 cm, a score by more than 0.1, a risk by more than 0.02."""
    return [(d, s, HOURS[i], a, b) for d in old for s in old[d] for i, (a, b) in enumerate(zip(old[d][s], new.get(d, {}).get(s, [[-9] * 6] * 4)))
            if abs(a[0] - b[0]) > .021 or any(abs(x - y) > .11 for x, y in zip(a[1:4] + a[5:], b[1:4] + b[5:])) or abs(a[4] - b[4]) > .021]


if __name__ == "__main__":
    os.environ["SURF_DEFAULT_TASTE"] = "1"
    if sys.argv[1:] == ["write"]:
        FILE.write_text(json.dumps(now(), separators=(",", ":")) + "\n", encoding="utf-8")
    m = moved(json.loads(FILE.read_text(encoding="utf-8")), now())
    print(f"{len(m)} of {12 * 26 * 4} values moved", m[:5])
    sys.exit(bool(m))
