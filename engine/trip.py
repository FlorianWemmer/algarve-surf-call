"""Trip settings (shared/trip.json) and the clock. Everything runs on Portuguese time, wherever the computer is."""
import json
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHARED = ROOT / "shared"
FILE = SHARED / "trip.json"
LEVELS = ("beginner", "intermediate", "advanced", "expert")
AHEAD = 15                                    # days the wave and wind models reach


def _summer(t):
    """EU summer time for a UTC time: last Sunday of March to last Sunday of October, 01:00 UTC."""
    def last_sunday(month):
        d = datetime(t.year, month, 31)
        return d - timedelta(days=(d.weekday() + 1) % 7) + timedelta(hours=1)
    return last_sunday(3) <= t < last_sunday(10)


def to_local(utc):
    return utc + timedelta(hours=1 if _summer(utc) else 0)


def to_utc(local):
    return local - timedelta(hours=1 if _summer(local - timedelta(hours=1)) else 0)


def now():
    return to_local(datetime.now(timezone.utc).replace(tzinfo=None))


def settings():
    try:
        return json.loads(FILE.read_text(encoding="utf-8")) if FILE.exists() else {}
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
    t = settings()
    if t.get("first") and t.get("last") and date.fromisoformat(t["last"]) >= today:
        first, last = date.fromisoformat(t["first"]), date.fromisoformat(t["last"])
        if first <= today:
            return max(first, today - timedelta(days=60)), min(last, today + timedelta(days=AHEAD))
        if first > today + timedelta(days=AHEAD):              # still too far away to forecast
            print(f"Your trip starts on {first}. Forecasts reach {AHEAD} days ahead, so this shows the coming two weeks.")
        return today - timedelta(days=2), min(last, today + timedelta(days=AHEAD))
    return today - timedelta(days=2), today + timedelta(days=AHEAD - 2)
