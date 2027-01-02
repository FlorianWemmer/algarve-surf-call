"""Second opinions, for our own eyes only: webcam stills, surf-forecast.com and shouldigo.surf. Nothing here goes on the page."""
import html, json, re, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

from trip import ROOT, now, read

CAMS = {"arrifana": "27747-current-webcam-Aljezur", "luz": "27748-current-webcam-Praia-da-Luz", "alvor": "27750-current-webcam-Alvor-Algarve",
        "praia-da-rocha": "27751-current-webcam-Portimao"}
SLUGS = {"arrifana": "Arrifana", "amado": "Praiado-Amado", "castelejo": "Castelejo", "beliche": "Beliche", "tonel": "Tonel", "zavial": "Zavial", "meia-praia": "Meia-Praia"}


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "personal-surf-diary/1.0"}), timeout=40).read()


def cam(spot, name):
    file = ROOT / f"data/cams/{now():%Y-%m-%dT%H%M}/{spot}.jpg"
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(fetch(f"https://images.webcamgalore.com/{name}.jpg"))
    return file


def surf_forecast(spot, slug):
    """The rows of the forecast table that matter."""
    page, out = fetch(f"https://www.surf-forecast.com/breaks/{slug}/forecasts/latest/six_day").decode("utf-8", "replace"), {}
    for row in re.findall(r"<tr[^>]*forecast-table__row[^>]*>(.*?)</tr>", page, re.S):
        label, *cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", row, re.S)] or [""]
        if len(cells) > 2 and re.match(r"(Rating|Energy|Wind State|Wave Height)", label, re.I):
            out.setdefault(label[:14], cells[:7])
    return out


def should_i_go(spot, where):
    d = json.loads(fetch(f"https://api.shouldigo.surf/api/v1/nearest?lat={where[0]}&lon={where[1]}&radiusKm=3&include=wind,waves"))
    return json.dumps({k: d.get(k) for k in ("verdict", "score", "confidence", "bestWindow", "waves")})[:330], (d.get("spot") or {}).get("name")


def ask(job):
    source, jobs, pause = job
    for spot, x in jobs.items():
        try:
            print(f"{source.__name__:<14}{spot:<16}", source(spot, x))
        except Exception as e:
            print(f"{source.__name__:<14}{spot:<16} failed:", e)
        time.sleep(pause)


if __name__ == "__main__":
    places = {s["id"]: (s["lat"], s["lon"]) for s in read("engine/spots.json") if s["id"] in SLUGS}
    with ThreadPoolExecutor(3) as ex:                # different hosts, each still asked one page at a time
        list(ex.map(ask, ((cam, CAMS, 0), (surf_forecast, SLUGS, 1), (should_i_go, places, .5))))
