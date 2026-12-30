"""How old is the page online? Exit 1 when it is older than the limit (hours), so the scheduled workflow fails and GitHub tells the owner.

    python3 engine/page_age.py https://<owner>.github.io/<repo>/ 3

Reads made.json (written when the page is published, UTC) and the page's own data: built (when the page was made) and
fetched (when the forecast was pulled), both Lisbon time. Plain Python 3.9, no packages."""
import json, re, sys, urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

LISBON = ZoneInfo("Europe/Lisbon")


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "page-age-check", "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def ages(base, now=None):
    """{name: (time, hours old)} for published, built and fetched, as far as the page tells."""
    now, out = now or datetime.now(timezone.utc), {}
    try:
        made = json.loads(get(base + "made.json"))
        t = datetime.fromisoformat(made["published"].replace("Z", "+00:00"))
        out["published"] = (t, (now - t).total_seconds() / 3600, made.get("commit", ""))
    except Exception as e:                                    # pages from before the gate have no made.json
        out["published"] = (None, None, f"no made.json ({e.__class__.__name__})")
    page = get(base)
    m = re.search(r'<script id="data" type="application/json">(.*?)</script>', page, re.S)
    data = json.loads(m.group(1)) if m else {}
    for k in ("built", "fetched"):
        if data.get(k):
            t = datetime.fromisoformat(data[k]).replace(tzinfo=LISBON)
            out[k] = (t, (now - t).total_seconds() / 3600, "")
    return out


def main():
    base = sys.argv[1].rstrip("/") + "/"
    limit = float(sys.argv[2]) if len(sys.argv) > 2 else 3
    a = ages(base)
    for k, (t, h, extra) in a.items():
        print(f"{k:9} {t.astimezone(timezone.utc).strftime('%Y-%m-%d %H:%M UTC') if t else '-':22} {'' if h is None else f'{h:5.1f} h old'}  {extra}")
    page = a.get("published", (None, None))[1]
    if page is None:
        page = a.get("built", (None, None))[1]
    if page is None:
        print("::error title=Page age::the page online tells no time")
        sys.exit(1)
    if (a.get("fetched") or (0, 0))[1] > 6:
        print(f"::warning title=Forecast data old::the page online uses a forecast pulled {a['fetched'][1]:.1f} h ago (feed failing?)")
    if page > limit:
        print(f"::error title=Page age::the page online is {page:.1f} h old (limit {limit:g} h): look at the last runs of the Page workflow")
        sys.exit(1)
    print(f"ok: the page online is {page:.1f} h old (limit {limit:g} h)")


if __name__ == "__main__":
    main()
