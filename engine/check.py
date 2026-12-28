"""Second opinions, for our own eyes only: webcam stills, surf-forecast.com and shouldigo.surf. Nothing here goes on the page."""
import html, json, re, time, urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CAMS = {"arrifana": "27747-current-webcam-Aljezur", "luz": "27748-current-webcam-Praia-da-Luz", "alvor": "27750-current-webcam-Alvor-Algarve",
        "praia-da-rocha": "27751-current-webcam-Portimao"}
SLUGS = {"arrifana": "Arrifana", "amado": "Praiado-Amado", "castelejo": "Castelejo", "beliche": "Beliche", "tonel": "Tonel", "zavial": "Zavial", "meia-praia": "Meia-Praia"}


def fetch(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "personal-surf-diary/1.0"}), timeout=40).read()


def cams():
    out = ROOT / "data/cams" / datetime.now().strftime("%Y-%m-%dT%H%M")
    out.mkdir(parents=True, exist_ok=True)
    for spot, name in CAMS.items():
        try:
            (out / f"{spot}.jpg").write_bytes(fetch(f"https://images.webcamgalore.com/{name}.jpg"))
            print("cam  ", out / f"{spot}.jpg")
        except Exception as e:
            print("cam  ", spot, "failed:", e)


def rows(page):
    """{row label: [cells]} from the forecast table."""
    out = {}
    for r in re.findall(r"<tr[^>]*forecast-table__row[^>]*>(.*?)</tr>", page, re.S):
        cells = [re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", c))).strip() for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S)]
        if len(cells) > 3:
            out.setdefault(cells[0] or f"row{len(out)}", cells[1:])
    return out


def others():
    for spot, slug in SLUGS.items():
        try:
            t = rows(fetch(f"https://www.surf-forecast.com/breaks/{slug}/forecasts/latest/six_day").decode("utf-8", "replace"))
            print(f"{spot:<12}", {k[:14]: v[:7] for k, v in t.items() if re.match(r"(Rating|Energy|Wind State|Wave Height)", k, re.I)})
        except Exception as e:
            print(spot, "failed:", e)
        time.sleep(1)


def should_i_go():
    import model
    for s in model.load_spots():
        if s["id"] not in SLUGS:
            continue
        try:
            d = json.loads(fetch(f"https://api.shouldigo.surf/api/v1/nearest?lat={s['lat']}&lon={s['lon']}&radiusKm=3&include=wind,waves"))
            print("sig  ", f"{s['id']:<12}", json.dumps({k: d.get(k) for k in ("verdict", "score", "confidence", "bestWindow", "waves")})[:330], (d.get("spot") or {}).get("name"))
        except Exception as e:
            print("sig  ", s["id"], "failed:", e)
        time.sleep(.5)


if __name__ == "__main__":
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as ex:                # different hosts, each still asked one page at a time
        list(ex.map(lambda f: f(), (cams, others, should_i_go)))
