"""The forecast is the same for everybody, the recommendation is not. Twin of recommend.js: same rules, same numbers, same words.

    R = Recommend(data)                          data: the page data, see data()
    R.best(person, day)                          None or {"spot", "from", "to", "until", "score", "reason"}
    R.together(people, day)                      None or {"area", "from", "to", "until", "people": [{"spot", "score", "reason"}, ...]}
    R.score(person, day, spot, clock_hour)       None or {"score", "forecast", "personal", "reason"}

person: {"level": beginner / intermediate / advanced / expert, "stance": regular / goofy, "board": fish / shortboard / hybrid / longboard / foam,
         "paddle": building / normal / strong}. Whatever is missing or None is unknown and changes nothing.

score = the rating of the level from the forecast + what the person adds. That second part is our preference rules (engine/people.json),
never a change of the forecast. A person who adds nothing gets exactly the call of the day for that level.
Hard limits stay hard: a beach or an hour with 0 for the level stays 0, whatever the board or the arms.

    python3 engine/recommend.py '[{"level":"advanced","stance":"goofy"},{"level":"beginner"}]' [2026-12-29]
"""
import json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RULES = ROOT / "engine/people.json"
SIDES = ROOT / "engine/sides.json"


# ---------- what the page data needs, once ----------
def constants(spots, corr, unseen, least):
    """data["people"]: rules, tables and beaches for both twins."""
    import model
    rules, sides = (json.loads(f.read_text(encoding="utf-8")) for f in (RULES, SIDES))
    mine, L = model.PROFILE, rules["levels"]
    L["advanced"] |= {"size": model.MY_SIZE, "period": model.PERIOD["advanced"], "closing": model.CLOSING["advanced"], "current": mine["current_weight"], "hollow": mine["hollow_weight"],
                      "power_ok": {k: mine["power_ok"] * v for k, v in L["advanced"].pop("power").items()}}
    half = model.TASTE["intermediate"]
    L["intermediate"] |= {"size": model.SIZE["intermediate"], "period": model.PERIOD["intermediate"], "closing": model.CLOSING["intermediate"], "current": half["current_weight"], "hollow": half["hollow_weight"],
                          "power_ok": {k: half["power_ok"] * v for k, v in L["intermediate"].pop("power").items()}}
    for lv, loss in model.PULL.items():
        L[lv]["pull"] = loss
    L["expert"] |= {"size": model.SIZE["expert"], "period": model.PERIOD["expert"], "closing": model.CLOSING["expert"], "hollow": 0}
    for lv in L:
        L[lv]["least"] = least[lv]
    bias = lambda lv, id: round(corr.get("quality", {}).get(lv, {}).get(id, 0), 3)
    grown = ("intermediate", "advanced", "expert")
    return {"levels": L, "boards": rules["boards"], "paddle": rules["paddle"], "group": rules["group"],
            "power": [[x / model.MY_POWER[0][0], y] for x, y in model.MY_POWER], "cap": model.CAP, "usual": model.USUAL, "crowd_cost": CROWD,
            "spots": {s["id"]: {"area": s["area"], "unseen": unseen[s["id"]], "current": s["current"], "hollow": s["hollow"], "min_face": s.get("min_face"),
                                "quality": {lv: s["quality"][lv] for lv in grown}, "max_face": {lv: s["max_face"][lv] for lv in grown}, "bias": {lv: bias(lv, s["id"]) for lv in grown},
                                "left": sides["spots"][s["id"]]["left"], "sure": sides["spots"][s["id"]]["sure"], "sources": sides["spots"][s["id"]]["n"], "parts": sides["spots"][s["id"]]["parts"]} for s in spots}}


CROWD = [[1, 1.2], [3, .6], [6, 0]]              # session.crowd_cost(): waves an hour each -> points off the ranking


def hourly(spots, hours, at, light, crowded):
    """day["personal"], what the page does not have yet. at: index of every hour of the page, light: of those with daylight. crowded(id, i) -> [n, low, high] or None.

    Beaches in the order of data["spots"], without their names to keep the page small.
    clean[beach][hour]  wind and tide in 1/1000. left[beach]: share of lefts that day in %. waves[beach][hour]: see offer().
    closed: {beach: one digit per hour of the page}, only beaches with such an hour: 1 closed for beginners and intermediates (official orange warning), 2 for everybody (red, thunder).
    pull: the same with 1 where the current is too strong for beginners, in hours they would get a score for, without the zeros at the end. No window of theirs contains one, the score stays."""
    shut = {s["id"]: "".join(str(closed(hours[s["id"]][i])) for i in at) for s in spots}
    pull = {s["id"]: "".join(str(int(pulls(r) and r["fit"]["beginner"] > 0)) for r in (hours[s["id"]][i] for i in at)) for s in spots}
    return {"closed": {k: v for k, v in shut.items() if v.strip("0")}, "pull": {k: v.rstrip("0") for k, v in pull.items() if v.strip("0")},
            "clean": [[clean(s, hours[s["id"]][i]) for i in at] for s in spots],
            "left": [left(s, [hours[s["id"]][i] for i in light]) for s in spots],
            "waves": [[offer(s, hours[s["id"]][i], crowded(s["id"], i)) for i in at] for s in spots]}


def closed(r):
    """The same rule as build.available()"""
    import session
    who = r.get("closed", ())
    return 2 if "expert" in who or r["storm"] >= session.STORMY else 1 if "beginner" in who else 0


def pulls(r):
    """A current too strong for somebody who is learning: from .5 m/s, faster than tired arms, what a surfer calls noticeable. Their hours at Mareta that got four stars (27 and 28 Dec 2026) stayed under it."""
    import currents
    return currents.WORDS.index((r.get("current") or {}).get("word", "weak")) >= currents.LEARN


def clean(spot, r):
    """Wind and tide for this beach in 1/1000, as in model.fit(). 0 in a gap of the data or when nobody may go in."""
    import model
    if r["gone"] or closed(r) == 2:
        return 0
    t = model.lerp(r["tide"], [(0.1, spot["tide"][0]), (0.5, spot["tide"][1]), (0.9, spot["tide"][2])]) * (1 if r["trend"] > 0 else spot.get("falling", 1))
    return round(1000 * r["ws"] * t)


_sides = {}


def left(spot, rows):
    """Share of waves going left that day, in %. Banks follow the swell a little: from the right (seen from the sand) it makes more rights."""
    import currents
    if not _sides:
        _sides.update(json.loads(SIDES.read_text(encoding="utf-8"))["spots"])
    s, bay = _sides[spot["id"]], currents.BAYS[spot["id"]]
    angle = lambda d, t: math.sin(currents._towards(spot["id"], bay["view"], spot["facing"], d, t)[0])
    parts = [p for r in rows for p in r["parts"]]
    flux = sum(h * h * t for h, t, _ in parts)
    turned = sum(h * h * t * angle(d, t) for h, t, d in parts) / flux - angle(USUAL_SWELL, 12) if flux else 0
    return round(100 * max(0, min(1, s["left"] - s["turn"] * turned)))


USUAL_SWELL = 305                                # degrees: the swell the shares in sides.json stand for


def offer(spot, r, people):
    """The makings of session.waves() in one number: 100 x tenths of a wave an hour for an average surfer in this crowd, if nobody got tired, + minutes to paddle out"""
    import crowd, session, sets
    if not people or r["gone"] or r["face"] <= 0:
        return None
    x = sets.rhythm(r["parts"], r["face"])
    if not x["wave_every"] or not x["worth"]:
        return 0
    each = max(1.0, (people[0] + 1) * session.PER_PEAK / crowd.SPOTS[spot["id"]][1])
    out = session.way_out(spot, "advanced", r["face"], r["tide_m"], x["wave_every"])[1]
    return 100 * round(36000 / x["wave_every"] * x["worth"] * (1 - r["shape"]) * session.TAKE / each) + min(99, round(out))


# ---------- the twin ----------
def lerp(x, pts):
    if x <= pts[0][0]:
        return pts[0][1]
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if x <= x2:
            return y1 + (y2 - y1) * (x - x1) / (x2 - x1)
    return pts[-1][1]


def total(v):
    """Added one by one: newer versions of sum() add more exactly, JavaScript does not."""
    t = 0.0
    for x in v:
        t += x
    return t


def one(x):
    """One decimal, halves to the even one, like build.window(). The first rounding takes the dust off sums."""
    return round(round(x, 6), 1)


NAME = {"fish": "a fish", "shortboard": "a shortboard", "hybrid": "a hybrid", "longboard": "a longboard", "foam": "a foam board"}
SHUT = "Stay out: official warning or thunder."
LEVEL = {"beginner": 6, "advanced": 7, "expert": 8, "intermediate": 10}      # place in a row of day["h"], see build.cell()
LEARNING = ("beginner", "intermediate")      # out of the water at an orange warning, as in build.py


class Recommend:
    def __init__(self, data):
        self.D, self.P = data, data["people"]
        self.at = {s["id"]: k for k, s in enumerate(data["spots"])}

    def person(self, p):
        """Everything filled in. plain: nothing known, or only what is usual for the level, so the call of the day is the answer."""
        p, L = p or {}, self.P["levels"]
        lv = p.get("level") if p.get("level") in L else "advanced" if "advanced" in self.D["levels"] else self.D["levels"][-1]
        board = p.get("board") if p.get("board") in self.P["boards"] else L[lv]["board"]
        paddle = p.get("paddle") if p.get("paddle") in self.P["paddle"] else L[lv]["paddle"]
        stance = p.get("stance") if p.get("stance") in ("regular", "goofy") else None
        q = {"level": lv, "board": board, "paddle": paddle, "stance": stance, "said": bool(p.get("board") in self.P["boards"])}
        q["plain"] = L[lv]["learn"][board] == 1 if lv == "beginner" else board == L[lv]["board"] and paddle == L[lv]["paddle"] and stance is None      # arms and stance hardly matter in white water
        return q

    def _parts(self, q, spot, face, period, closing, clean, left, force=0):
        """model.fit() again, with this person's board, arms and stance. Preference rules, except what is marked."""
        P, B, L = self.P, self.P["spots"][spot], self.P["levels"][q["level"]]
        b, u, lv = P["boards"][q["board"]], P["boards"][L["board"]], q["level"]
        top = lambda x: 1 if x["big"] is None else min(1, x["big"] * L["slack"] / L["size"][4][0])
        low, high = max(L.get("low", 0), b["small"] / u["small"]), top(b) / top(u)
        range_ = [[min(x * low, L["size"][4][0] * high) if n < 4 else x * high, y] for n, (x, y) in enumerate(L["size"])]
        size = lerp(face, range_)
        beach = min(lerp(face / B["max_face"][lv], P["cap"]), 1 - L["closing"] * max(0, closing - P["usual"]) / (1 - P["usual"]))                     # evidence: what the beach holds
        ok = L["power_ok"][q["paddle"]]
        load = face * face * period * (1 + L["current"] * P["paddle"][q["paddle"]]["current"] / P["paddle"][L["paddle"]]["current"] * (B["current"] - 1))
        arms = 1 if ok is None else lerp(load / (ok * b["dive"] / u["dive"]), P["power"])
        throw = B["hollow"] * (L["hollow"] * lerp(face, [[1.2, .6], [1.8, 1], [2.5, 2]]) + (b["steep"] - u["steep"]) * lerp(face, [[.8, 0], [1.3, 1], [2.5, 2]]))
        steep = max(0, 1 - max(0, throw))
        soft = max(0, 1 - B["hollow"]) * lerp(face, [[1.3, 1], [2.2, 0]])
        weak = (1 + b["soft"] * soft) / (1 + u["soft"] * soft)
        front = .5 if q["stance"] is None else .5 + B["sure"] * ((left if q["stance"] == "goofy" else 100 - left) / 100 - .5)
        side = 1 + L["side"] * (2 * front - 1) * (1 + .5 * min(1, B["hollow"] / 2)) * lerp(face, [[.6, .5], [1.4, 1]])
        needs = lerp(face / B["min_face"], [[.7, 0], [.95, .8], [1.1, 1]]) if B["min_face"] else 1                                                    # evidence
        s = 10 * B["quality"][lv] * size * beach * arms * steep * weak * side * needs * clean / 1000 * lerp(period, L["period"])
        s = max(0, min(10, s + B["bias"][lv] * min(1, s / 2.5)))
        if L.get("pull"):                                       # model.pulled(): little with weak arms, a quarter of that with normal ones, nothing with strong ones
            s *= 1 - L["pull"][force] * P["paddle"][q["paddle"]]["pull"]
        return {"raw": s, "size": size, "small": face < range_[3][0], "arms": arms, "steep": steep, "weak": weak, "front": front, "side": side}

    def _open(self, q, day, spot, n):
        """False in a gap of the forecast and when the sea is closed for this level. No window may contain such an hour, however good the others are."""
        r, shut = day["h"][spot][n], day["personal"]["closed"].get(spot)
        return r[0] is not None and r[1] is not None and not (shut and int(shut[n]) >= (1 if q["level"] in LEARNING else 2))

    def _barred(self, q, day, spot, n):
        """The current is too strong for a beginner. The hour keeps its score, but no window may contain it."""
        return q["level"] == "beginner" and day["personal"].get("pull", {}).get(spot, "")[n:n + 1] == "1"

    def _hour(self, q, day, spot, n):
        """(score, rating of the level) at place n of the page's hours, or None when it is not open."""
        if not self._open(q, day, spot, n):
            return None
        r = day["h"][spot][n]
        base = r[LEVEL[q["level"]]]
        if q["plain"]:
            return base, base
        if q["level"] == "beginner":
            return base * self.P["levels"]["beginner"]["learn"][q["board"]], base
        clean = day["personal"]["clean"][self.at[spot]][n]
        if not clean or not self.P["spots"][spot]["quality"][q["level"]]:
            return 0, base
        flow = (day.get("current") or {}).get(spot)
        sea = (spot, r[0], r[5], r[9], clean, day["personal"]["left"][self.at[spot]], flow[n][2] if flow and flow[n] else 0)
        return max(0, min(10, base + (self._parts(q, *sea)["raw"] - self._parts(self.person({"level": q["level"]}), *sea)["raw"]))), base

    def _light(self, day):
        """Places of the hours that count: daylight, and from now on if it is today."""
        H, built = self.D["hours"], self.D["built"]
        left = [h for h in day["light"] if h >= int(built[11:13])] if day["d"] == built[:10] else day["light"]
        return [H.index(h) for h in (left if len(left) >= 2 else day["light"])]

    def _window(self, fit, at):
        """build.window(): the best two hours, stretched while it stays nearly as good, five at most. fit: per place in at, None for a gap."""
        H = self.D["hours"]
        joined = [fit[i] is not None and fit[i + 1] is not None and H[at[i + 1]] == H[at[i]] + 1 for i in range(len(at) - 1)]
        if not any(joined):
            return None
        a = max((i for i, ok in enumerate(joined) if ok), key=lambda i: fit[i] + fit[i + 1])
        b, core = a + 2, (fit[a] + fit[a + 1]) / 2
        while b - a < 5:
            before, after = fit[a - 1] if a and joined[a - 1] else -1, fit[b] if b < len(fit) and joined[b - 1] else -1
            if max(before, after) < .86 * core:
                break
            a, b = (a - 1, b) if before > after else (a, b + 1)
        return a, b

    def _wait(self, q, day, spot, n):
        """Points off the ranking, not off the score, when the crowd leaves few waves."""
        w = day["personal"]["waves"][self.at[spot]][n]
        if w is None or q["level"] == "beginner":
            return 0
        P, L = self.P, self.P["levels"][q["level"]]
        skill = L["skill"] * P["paddle"][q["paddle"]]["skill"] / P["paddle"][L["paddle"]]["skill"] * P["boards"][q["board"]]["catch"] / P["boards"][L["board"]]["catch"]
        each = 1 / ((103 + 30 * (w % 100)) / 3600 + 10 / (w // 100 * skill)) if w >= 100 else 0
        return lerp(each, P["crowd_cost"])

    def _until(self, day, to):
        return min(f"{to:02d}:00", day["surf_light"][1])

    def _all(self, q, day):
        """Every beach worth it for this person: [value, spot, first place, last place + 1, score], best first."""
        at, out, risky = self._light(day), [], {}
        for s in self.D["spots"]:
            id = s["id"]
            hours = [self._hour(q, day, id, n) for n in at]
            fit = [None if x is None or self._barred(q, day, id, n) else x[0] for x, n in zip(hours, at)]
            w = self._window(fit, at)
            if not w:
                continue
            score = one(total(fit[w[0]:w[1]]) / (w[1] - w[0]))
            if score < self.P["levels"][q["level"]]["least"]:
                continue
            cost = self.P["spots"][id]["unseen"] + self._wait(q, day, id, at[w[0] + (w[1] - w[0]) // 2])
            flow = (day.get("current") or {}).get(id) or []
            risky[id] = any(n < len(flow) and flow[n] and flow[n][2] == 3 for n in at[w[0]:w[1]])
            out.append([score - cost, id, at[w[0]], at[w[1] - 1] + 1, score])
        out.sort(key=lambda x: (risky[x[1]], -x[4], -x[0]))   # a dangerous current last, then the score; a full line-up or an unseen beach only breaks ties. No drive time (Florian, 30 Dec 2026)
        return out

    def best(self, person, day):
        q, H = self.person(person), self.D["hours"]
        if q["plain"]:                                          # the call of the day itself
            p = day["picks"][q["level"]]["spots"]
            if not p:
                return None
            a, b, score = day["best"][q["level"]][p[0]][:3]
            return {"spot": p[0], "from": a, "to": b, "until": self._until(day, b), "score": score, "reason": self._reason(q, day, p[0], H.index(a), H.index(b - 1) + 1)}
        found = self._all(q, day)
        if not found:
            return None
        _, id, a, b, score = found[0]
        return {"spot": id, "from": H[a], "to": H[b - 1] + 1, "until": self._until(day, H[b - 1] + 1), "score": score, "reason": self._reason(q, day, id, a, b)}

    def together(self, people, day):
        """One area, one window. The weakest score counts most, then the average; nobody gets less than the group's minimum (4) or their level's."""
        G, H, at = self.P["group"], self.D["hours"], self._light(day)
        Q = [self.person(p) for p in people]
        alone = [self.best(p, day) for p in people]
        go = [i for i, x in enumerate(alone) if x]
        if not go:
            return None
        ids = [s["id"] for s in self.D["spots"]]
        got = [{id: [0 if self._barred(Q[i], day, id, n) else (self._hour(Q[i], day, id, n) or (0,))[0] for n in at] for id in ids} for i in go]
        areas = {}
        for id in ids:
            areas.setdefault(self.P["spots"][id]["area"] or id, []).append(id)
        best = None
        for size in G["hours"]:
            for area, S in areas.items():
                for a in range(len(at) - size + 1):
                    if H[at[a + size - 1]] != H[at[a]] + size - 1:
                        continue
                    def mean(k, id):                            # 0 as soon as one hour is closed, missing or unsafe for this person: the others must not make up for it
                        v = got[k][id][a:a + size]
                        return total(v) / size if min(v) > 0 else 0
                    for same in (True, False):
                        plans = [[id] * len(go) for id in S] if same else [[max(S, key=lambda id: mean(k, id)) for k in range(len(go))]]
                        for who in plans:
                            v = [mean(k, id) for k, id in enumerate(who)]
                            if any(x < max(G["least"], self.P["levels"][Q[i]["level"]]["least"]) for x, i in zip(v, go)):
                                continue
                            low = min(v)
                            cost = max(self.P["spots"][id]["unseen"] for id in who)
                            value = low + G["mean"] * total(v) / len(v) - G["short"] * max(0, G["want"] - low) - cost + (G["same_beach"] if len(set(who)) == 1 else 0)
                            if best is None or value > best[0] + 1e-9:
                                best = (value, area, a, size, who, v)
            if best:
                break
        if not best:
            return None
        _, area, a, size, who, v = best
        out = [{"spot": None, "score": None, "reason": self._why(Q[i], day)} for i in range(len(people))]
        for k, i in enumerate(go):
            out[i] = {"spot": who[k], "score": one(v[k]), "reason": self._reason(Q[i], day, who[k], at[a], at[a + size - 1] + 1)}
        names = {s["id"]: s["name"] for s in self.D["spots"]}
        end = H[at[a + size - 1]] + 1
        return {"area": names.get(area, area), "from": H[at[a]], "to": end, "until": self._until(day, end), "people": out}

    def score(self, person, day, spot, clock_hour):
        q = self.person(person)
        if clock_hour not in self.D["hours"]:
            return None
        n = self.D["hours"].index(clock_hour)
        x = self._hour(q, day, spot, n)
        if x is None:                                           # closed: say so. A gap: nothing to say
            return {"score": 0, "forecast": 0, "personal": 0, "reason": SHUT} if day["h"][spot][n][0] is not None and day["h"][spot][n][1] is not None else None
        return {"score": one(x[0]), "forecast": x[1], "personal": one(x[0] - x[1]), "reason": self._reason(q, day, spot, n, n + 1)}

    # ---------- words ----------
    def _why(self, q, day):
        said = day["picks"][q["level"]].get("why")
        return said if said else f"Nothing worth it for {NAME[q['board']]} at your level today."

    def _reason(self, q, day, spot, a, b):
        """One short sentence about this person here: the size, then what matters most."""
        rows = [day["h"][spot][n] for n in range(a, b)]
        face, per, closing = (total(r[k] for r in rows) / len(rows) for k in (0, 5, 9))
        sets = f"Sets of {one(face):.1f} m"
        B, lv = self.P["spots"][spot], q["level"]
        if lv == "beginner":
            if not any(r[6] for r in rows):
                return f"{sets}: not a beach for beginners now."
            return f"{sets}, " + ("white water where you can stand." if self.P["levels"][lv]["learn"][q["board"]] >= .9 else f"but {NAME[q['board']]} makes learning hard: take foam.")
        if not B["quality"][lv]:
            return "Not a beach for your level."
        if "1" in day["personal"]["closed"].get(spot, "")[a:b]:                          # closed for beginners, open for the others: not without a word
            sets = f"Official orange warning, look first: {sets[0].lower()}{sets[1:]}"
        clean, left_ = total(day["personal"]["clean"][self.at[spot]][a:b]) / (b - a), day["personal"]["left"][self.at[spot]]
        if not clean:
            return f"{sets}: blown out."
        x, y = (self._parts(p, spot, face, per, closing, clean, left_) for p in (q, self.person({"level": lv})))
        ours = q["said"] and abs(x["size"] - y["size"]) >= .1   # the board is what makes the size right or wrong
        board = NAME[q["board"]]
        it, found = "it" if ours else board, []                                              # [how much it matters, words]
        if q["stance"] and abs(2 * x["front"] - 1) >= .15:
            share = left_ if left_ >= 50 else 100 - left_
            way = ("only " if share >= 95 else "mostly " if share >= 65 else "more ") + ("lefts" if left_ >= 50 else "rights")
            found.append([abs(x["side"] - 1), f"{way}, {'front' if x['front'] > .5 else 'back'} side for you"])
        if q["said"]:
            gain, risk = x["weak"] / y["weak"] - 1, 1 - x["steep"] / y["steep"] if y["steep"] else 0
            if abs(gain) >= .03:
                found.append([abs(gain), f"{'soft enough for' if gain > 0 else 'too soft for'} {it}"])
            if abs(risk) >= .08:
                found.append([abs(risk), f"steep, {'hard on' if risk > 0 else 'good for'} {it}"])
        if x["arms"] < .9:
            found.append([1 - x["arms"], "a lot of power and paddling for you"])
        elif y["arms"] < .9:
            found.append([1 - y["arms"], "powerful, and you have the arms for it"])
        word = (f"a good size for {board}" if ours and x["size"] > y["size"] else "your size") if x["size"] >= .8 else f"{'small' if x['small'] else 'big'} for {board if ours else 'you'}"
        found.sort(key=lambda f: -f[0])
        return f"{sets}, {word}" + (f"; {found[0][1]}" if found else "") + "."


def main(args):
    data = json.loads((ROOT / "data/today.json").read_text(encoding="utf-8"))
    people = json.loads(args[0]) if args else [{"level": lv} for lv in data["levels"]]
    people = people if isinstance(people, list) else [people]
    built = data["built"]
    day = next((d for d in data["days"] if d["d"] == (args[1] if len(args) > 1 else built[:10])), None)
    if day is None:
        raise SystemExit(f"No forecast for {args[1]}. Loaded: {data['days'][0]['d']} to {data['days'][-1]['d']}.")
    R, name = Recommend(data), {s["id"]: s["name"] for s in data["spots"]}
    who = lambda p: " ".join(str(p[k]) for k in ("level", "stance", "board", "paddle") if p.get(k)) or "anybody"
    print(day["d"])
    for p in people:
        x = R.best(p, day)
        print(f"{who(p)}: " + (f"{name[x['spot']]} {x['from']:02d}:00 to {x['until']}, {x['score']:g}/10. {x['reason']}" if x else f"no session. {R._why(R.person(p), day)}"))
    if len(people) > 1:
        t = R.together(people, day)
        print("\nTogether: " + (f"around {t['area']} {t['from']:02d}:00 to {t['until']}" if t else "nothing works for everybody. Split up, see above."))
        for p, x in zip(people, t["people"] if t else []):
            print(f"  {who(p)}: " + (f"{name[x['spot']]}, {x['score']:g}/10. {x['reason']}" if x["spot"] else f"stays out. {x['reason']}"))


if __name__ == "__main__":
    main(sys.argv[1:])
