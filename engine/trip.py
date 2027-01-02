"""Trip settings (shared/trip.json), our JSON files and the clock: everything runs on Portuguese time, wherever the computer is."""
import gzip, json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHARED = ROOT / "shared"
FILE = SHARED / "trip.json"
LEVELS = ("beginner", "intermediate", "advanced", "expert")      # weakest first
AHEAD = 15                                    # days the wave and wind models reach
COMPACT = {"separators": (",", ":")}


def read(path):
    """A JSON file, by its place in the project. Packed when its name ends in .gz"""
    data = (ROOT / path).read_bytes()
    return json.loads(gzip.decompress(data) if str(path).endswith(".gz") else data)


def write(path, data):
    """JSON that people read too."""
    path = ROOT / path
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


def _summer(t):
    """EU summer time for a UTC time: last Sunday of March to last Sunday of October, 01:00 UTC."""
    def last_sunday(month):
        d = datetime(t.year, month, 31, 1)
        return d - timedelta(days=(d.weekday() + 1) % 7)
    return last_sunday(3) <= t < last_sunday(10)


def to_local(utc):
    return utc + timedelta(hours=_summer(utc))


def to_utc(local):
    return local - timedelta(hours=_summer(local - timedelta(hours=1)))


def now():
    return to_local(datetime.now(timezone.utc).replace(tzinfo=None))


def settings():
    try:
        return read(FILE) if FILE.exists() else {}
    except ValueError as e:
        raise SystemExit(f"trip.json is not valid JSON: {e}")


def levels():
    """The levels in the group, weakest first."""
    mine = settings().get("levels") or LEVELS
    wrong = [lv for lv in mine if lv not in LEVELS]
    if wrong:
        raise SystemExit(f"trip.json: unknown level {', '.join(map(str, wrong))}. Use: {', '.join(LEVELS)}.")
    return [lv for lv in LEVELS if lv in mine]


def main_level():
    """The level the summary follows: the group itself, or the strongest there is."""
    return "advanced" if "advanced" in levels() else levels()[-1]


def window(today=None):
    """(first, last) day to show. A trip that is over, or none at all, gives a rolling view from two days ago."""
    today = today or now().date()
    end, t = today + timedelta(days=AHEAD), settings()
    if not (t.get("first") and t.get("last") and date.fromisoformat(t["last"]) >= today):
        return today - timedelta(days=2), end - timedelta(days=2)
    first, last = date.fromisoformat(t["first"]), date.fromisoformat(t["last"])
    if first <= today:
        return max(first, today - timedelta(days=60)), min(last, end)
    if first > end:
        print(f"Your trip starts on {first}. Forecasts reach {AHEAD} days ahead, so this shows the coming two weeks.")
    return today - timedelta(days=2), min(last, end)
