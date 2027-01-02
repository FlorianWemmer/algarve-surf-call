"""The weather of past days with sightings, in the form model.run() takes. For golden.py, proof.py, crowd.py and the checks."""
import functools, gzip, json, os
from pathlib import Path

os.environ["SURF_DEFAULT_TASTE"] = "1"             # judged with the default taste, whoever runs it
import fetch

ROOT = Path(__file__).resolve().parent.parent


def local(raw):
    """The days are stored in UTC, also in summer. Sightings are in clock time."""
    time, offset = raw["waves"]["W3"]["time"], raw.get("offset", 0)
    raw["waves"] = {k: fetch.clock(c, offset) for k, c in raw["waves"].items()}
    raw["wind"] = {k: {v: x for v, x in fetch.clock({"time": time, **w}, offset).items() if v != "time"} for k, w in raw["wind"].items()}
    return raw


@functools.cache
def stored():
    """{date: waves and wind of that day}"""
    days, others = (json.loads(gzip.open(ROOT / f"data/backtest_{name}.json.gz", "rt").read()) for name in ("days", "partitions"))
    for day, cells in others.items():              # the trains of the other wave models, on file since autumn 2024
        for cell in days.get(day, {"waves": {}})["waves"].keys() & cells.keys():
            days[day]["waves"][cell] |= {k: v for k, v in cells[cell].items() if not k.endswith("meteofrance_wave")}
    return {day: local(raw) for day, raw in days.items()}
