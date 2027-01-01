"""The detailed map of each beach: where the peaks are, the way in, rips, rocks, parking.  python3 engine/beachmap.py  writes data/geo/beachmaps.json

    import beachmap
    beachmap.load()            # {spot id: {...}}, for the page (D.maps) and web/beachmap.js

Metres seen from the sand: [to the right, out to sea], from the point in engine/spots.json, turned so that `view` (the way the
beach faces) is up. Peaks come from the words in engine/spots.json and research/spots_*.json, put on the survey, the aerial
picture (DGT 2025), the white water on satellite pictures and, at Arrifana and Amado, on 21 days of webcam pictures.
s = metres along the beach from its left end, as in data/geo/channels.json.

sure: seen = people were counted there, said = guides name the place, guess = only the kind of place is known. r: how far off
it can be, in metres. dir: the way the wave runs for the surfer, L left, R right, B both, Lr left and a shorter right, Rl right
and a shorter left. On the map a left runs to the right, because the surfer faces the sand. share: part of the people in the
water, only where they were counted (research/lineup.md) or where the words leave no doubt.
"""
import gzip, json, math
from pathlib import Path

import paddle

ROOT = Path(__file__).resolve().parent.parent
FILE = ROOT / "data/geo/beachmaps.json"
KX, KY = 111320 * math.cos(math.radians(37.1)), 110960      # as engine/geometry.py and the aerial pictures
MID, FACE = -.4, 1.5                                        # tide and face the places are drawn for; the page moves them with both
BEG, INT, ADV, EXP = 0, 1, 2, 3                                  # least level for a peak

# box: left, right, near, far edge of what must be in the picture; the page adds room further out on big days. brk: metres of white
# water per metre of face, where the beach's own number does not fit. exit: another place to come in than in channels.json. sand: colour of the wet sand. photo: height above the tide zero
# below which the aerial picture shows water. peaks: s or at, dir, least level, for whom, sure, r, name, sentence.
B = {
"arrifana": dict(box=(-340, 480, -300, 90), sand="b8a798", photo=-.4, peaks=[
    dict(at=(222, -62), dir="Rl", lv=INT, sure="seen", share=.72, r=35, name="North end", who="Intermediate and better", text="Most reliable peak and the usual crowd. Smallest waves of the bay."),
    dict(at=(30, -62), dir="B", lv=BEG, sure="seen", share=.18, r=40, name="Middle", who="Beginners when small", text="First part to close out as the waves get bigger."),
    dict(s=110, dir="L", lv=ADV, sure="said", share=.1, r=60, name="South end", who="Advanced", text="Biggest and steepest. Take the left, away from the rocks.")],
    no=[dict(kind="rock", at=(-345, -50), r=(75, 45), turn=-10, name="Rocks and current", text="After storms a strong current runs out here, beside rocks under the water.")],
    marks=[("Harbour", 452, 28)]),
"arrifana-point": dict(box=(-480, 190, -190, 190), sand="b8a898", photo=-.4, peaks=[
    dict(at=(50, 32), run=-98, dir="R", lv=EXP, sure="said", r=30, name="Kangaroos", who="Experts only", text="Runs along the rocks for 50 to 150 m, more on the best days. Take-off in front of a rock.")],
    no=[dict(kind="rock", at=(-10, -65), r=(165, 28), turn=2, name="Boulders", text="Shallow boulders all along the inside of the wave.")],
    marks=[("Harbour", -115, -95), ("Arrifana beach", -470, -40)]),
"vale-figueira": dict(box=(-480, 280, -260, 100), sand="b7a89a", photo=-.8, peaks=[
    dict(s=300, dir="L", lv=INT, sure="said", r=80, name="South side", who="Intermediate and better", text="A left on the south half. Best at mid tide, rising."),
    dict(s=500, dir="B", lv=INT, sure="guess", r=90, name="Shifting banks", who="Confident, and only when small", text="The banks move with every swell. Look from the top first.")],
    no=[dict(kind="rip", s=690, name="Current", text="Water runs out through a gap at the north end of the sand."), dict(kind="rock", at=(150, -165), r=(95, 38), turn=2, name="Rock shelf", text="Rock instead of sand from here on.")]),
"bordeira": dict(box=(-420, 470, -270, 110), sand="ddc8b1", photo=-1, peaks=[
    dict(s=170, dir="R", lv=ADV, sure="said", r=70, name="River mouth", who="Advanced", text="Fast rights in front of the stream, mid to high tide. Worst current of the beach."),
    dict(s=330, dir="Lr", lv=ADV, sure="said", r=70, name="South end", who="Advanced", text="Peak off the headland, the left is longer. Gets the crowd."),
    dict(s=820, dir="B", lv=INT, sure="guess", r=90, name="Middle banks", who="Intermediate and better, when small", text="Banks about 300 m apart that move. More of them further north, with more space.")],
    no=[dict(kind="rip", s=600, name="Current", text="Runs out through a gap between the banks, seen on 26 Dec. It moves."), dict(kind="rock", at=(-375, 5), r=(65, 50), turn=-35, name="Rocks", text="Rocks along the headland. After rain the river adds current here.")]),
"carrapateira-left": dict(brk=45, exit=250, box=(-190, 470, -210, 230), sand="e8d6be", photo=-.8, peaks=[
    dict(at=(66, 100), run=113, dir="L", lv=EXP, sure="said", r=35, name="The left", who="Experts only", text="Below the viewpoint, can barrel. Take-off close to the cliff and to rocks.")],
    no=[dict(kind="rock", at=(20, -50), r=(170, 42), turn=3, name="Rocks and cliff", text="Scattered rocks under the cliff, all along the inside.")],
    marks=[("Bordeira beach", 440, -60)]),
"amado": dict(box=(-400, 400, -260, 120), sand="c8af99", photo=-.4, peaks=[
    dict(s=695, dir="R", lv=INT, sure="said", r=50, name="North end", who="Intermediate", text="The longer right. First choice in north wind."),
    dict(at=(66, -100), dir="L", lv=INT, sure="seen", r=30, name="Below the car park", who="Intermediate", text="A left over a rock that never shows."),
    dict(at=(-36, -82), dir="B", lv=INT, sure="seen", r=35, name="Middle", who="Intermediate and better", text="Beside the main current."),
    dict(at=(-282, -9), dir="B", lv=ADV, sure="seen", r=50, name="South end", who="Advanced", text="Hollower, fewer people. Ten minutes on foot.")],
    no=[dict(kind="rip", s=425, name="Current", text="The main current of the beach, out to sea. Strong from head high up."), dict(kind="rock", at=(345, -72), r=(62, 40), turn=20, name="Rocks", text="Hidden rocks, some never show."), dict(kind="rock", at=(-470, 55), r=(60, 60), name="Rocks", text="Rocks at the south end.")]),
"cordoama": dict(box=(-420, 520, -310, 70), sand="d1b5a0", photo=-1.6, peaks=[
    dict(s=830, dir="B", lv=INT, sure="said", r=60, name="Main peak", who="Intermediate, beginners inside", text="In front of the beach access. Gets the crowd."),
    dict(s=330, dir="R", lv=ADV, sure="said", r=80, name="South end", who="Advanced", text="Cleaner rights towards Castelejo, over hidden rocks."),
    dict(s=1130, dir="B", lv=INT, sure="guess", r=90, name="North peaks", who="Intermediate and better", text="Fewer people the further you walk."),
    dict(at=(230, 25), dir="B", k=.6, lv=EXP, sure="guess", r=80, name="Outer bank", who="Experts, on bigger days", text="Breaks further out when it is big.")],
    no=[dict(kind="rip", s=560, name="Current", text="Runs out 100 to 200 m south of the access, seen on 24 Dec.")]),
"castelejo": dict(box=(-330, 430, -290, 110), sand="ccae99", photo=-.8, peaks=[
    dict(s=375, dir="B", lv=INT, sure="said", r=50, name="Centre", who="Intermediate, beginners when tiny", text="In front of the car park, between the rocks. Tight take-off."),
    dict(s=120, dir="L", lv=ADV, sure="said", r=60, name="South end", who="Advanced", text="Shallow left off the south rocks, with a current beside them."),
    dict(s=565, dir="R", lv=ADV, sure="said", r=60, name="North rocks", who="Advanced, who know the rocks", text="A right away from the big rock. Many hidden rocks from here to Cordoama.")],
    no=[dict(kind="rock", at=(-55, -88), r=(42, 32), name="Rock", text="Nearly covered at high tide."), dict(kind="rock", at=(355, -45), r=(82, 62), name="Big rock", text="The current pulls along it. Keep 60 m off."), dict(kind="rip", at=(-228, -80), len=200, turn=-4, name="Current", text="Runs out along the south headland.")]),
"ponta-ruiva": dict(box=(-310, 370, -290, 170), sand="b8a18f", photo=0, peaks=[
    dict(at=(-103, 112), run=140, dir="L", lv=INT, sure="said", r=40, name="The point", who="Longboards when small, advanced with size", text="A long left off the red rock, 100 to 250 m."),
    dict(s=390, dir="B", lv=INT, sure="said", r=70, name="Middle", who="Intermediate", text="Peaks over sand. Works on small swell."),
    dict(s=590, dir="R", lv=ADV, sure="said", r=55, name="North rocks", who="Advanced shortboarders", text="Fast and heavy, breaks beside rock.")],
    no=[dict(kind="rock", at=(-215, 85), r=(52, 95), turn=-28, name="Rock shelf", text="Shallow rock beside the point. Stay on the sandy side."), dict(kind="rock", at=(292, 55), r=(48, 60), turn=20, name="Rocks", text="Heavy waves over rock.")]),
"telheiro": dict(box=(-300, 330, -290, 130), sand="baa18f", photo=.8, peaks=[
    dict(at=(20, -92), k=68, w=(20, -14), dir="Lr", lv=ADV, sure="guess", r=110, name="Beach peaks", who="Advanced and expert", text="One bank about 140 m out. Mostly lefts, no fixed place.")],
    no=[dict(kind="rock", at=(262, 5), r=(48, 95), turn=22, name="Rock ledge", text="Just under the surface. Do not drift this way."), dict(kind="rock", at=(-235, -35), r=(38, 70), turn=-38, name="Rocks", text="Rocks under the south cliff.")]),
"beliche": dict(box=(-260, 320, -320, 110), sand="9e9888", photo=.3, peaks=[
    dict(s=65, dir="L", lv=EXP, sure="said", r=40, name="The wedge", who="Bodyboarders. Leave it to them", text="A heavy left under the east cliff."),
    dict(s=265, dir="B", lv=ADV, sure="said", r=60, name="Middle banks", who="Advanced", text="Shallow banks that shift. Walk away from the stairs for space."),
    dict(s=400, dir="R", lv=ADV, sure="guess", r=70, name="West side", who="Advanced", text="Mellower rights on a rising tide.")],
    no=[dict(kind="rip", s=165, name="Current", text="Runs out between the two banks."), dict(kind="rock", at=(262, 60), r=(38, 85), turn=22, name="Caves", text="On big days the current pulls towards the caves in this cliff.")]),
"tonel": dict(exit=105, box=(-300, 370, -260, 110), sand="b19986", photo=.2, peaks=[
    dict(s=130, dir="B", lv=ADV, sure="said", r=65, name="South side", who="Advanced and expert", text="Bigger and stronger, towards the fortress."),
    dict(at=(42, 52), k=.5, dir="B", lv=EXP, sure="said", r=40, name="At the rock", who="Experts, on big days", text="Hollow left, wedging right, in front of the rock."),
    dict(s=520, dir="Rl", lv=ADV, sure="said", r=65, name="North side", who="Advanced", text="Usually smaller but punchy. Rocks in the shore break.")],
    no=[dict(kind="rock", at=(60, -28), r=(48, 46), name="Big rock", text="Small rocks around it show only at low tide."), dict(kind="rip", s=215, name="Current", text="Runs out through the gap left of the big rock.")]),
"mareta": dict(box=(-430, 430, -250, 110), sand="bba28c", photo=-.4, peaks=[
    dict(s=430, dir="B", lv=BEG, sure="said", r=80, name="Middle", who="Beginners and intermediate", text="Over sand. Long lulls, then a few big ones.")],
    no=[dict(kind="rock", at=(-375, 60), r=(48, 110), turn=-28, name="Hidden rocks", text="Rocks under the water at the east end."), dict(kind="rock", at=(365, 50), r=(58, 70), turn=30, name="Hidden rocks", text="Rocks under the water at the west end.")]),
"martinhal": dict(box=(-420, 330, -320, 60), sand="b8a691", photo=-.4, peaks=[],
    no=[dict(kind="rock", at=(-275, -55), r=(48, 40), name="Rock", text="Shows at low tide.")]),
"barranco": dict(box=(-170, 210, -300, 170), sand="d2b8a0", photo=-.4, peaks=[
    dict(at=(52, 62), k=30, dir="R", lv=ADV, sure="said", r=40, name="The right", who="Advanced", text="On the west side, a little faster. Long on good days."),
    dict(at=(-18, 70), k=30, dir="L", lv=ADV, sure="said", r=40, name="The left", who="Advanced", text="On the east side, slower. Better when the sets close out.")],
    no=[dict(kind="rock", at=(-68, 45), r=(26, 80), turn=0, name="Reef", text="Reef under the east cliff."), dict(kind="rock", at=(108, 40), r=(24, 75), turn=35, name="Reef", text="Reef under the west cliff, boulders at the edge of the sand.")]),
"ingrina": dict(box=(-180, 190, -210, 160), sand="ac9786", photo=.4, peaks=[
    dict(at=(-2, 62), run=120, dir="L", lv=EXP, sure="said", r=30, name="The left", who="Experts, five people at most", text="Off a rock onto a sandbank."),
    dict(at=(8, 8), k=0, w=(0, 0), dir="B", lv=ADV, sure="guess", r=35, name="Middle", who="Rarely worth it", text="Short beach break.")],
    no=[dict(kind="rock", at=(-68, 15), r=(28, 58), turn=-18, name="Rocks", text="The current runs onto these rocks."), dict(kind="rock", at=(92, 92), r=(30, 58), turn=24, name="Never go right", text="Rock that shows only below mid tide. The local guide says never go right here.")]),
"zavial-point": dict(box=(-270, 340, -310, 160), sand="ad9988", photo=-.4, peaks=[
    dict(at=(172, 82), run=-127, dir="R", lv=EXP, sure="said", r=35, name="Zavial point", who="Experts only", text="Hollow right along the rocks. Tight local crew, mostly bodyboarders.")],
    no=[dict(kind="rock", at=(182, 12), r=(34, 100), turn=48, name="Rocks", text="The wave breaks towards these rocks.")],
    marks=[("Zavial beach", -190, -150)]),
"zavial-beach": dict(box=(-390, 360, -200, 150), sand="ac9988", photo=-.4, peaks=[
    dict(s=190, dir="B", lv=INT, sure="said", r=55, name="East end", who="Intermediate", text="The easiest part, on a falling tide."),
    dict(s=330, dir="L", lv=INT, sure="guess", r=80, name="Long left", who="Intermediate and better", text="When the banks allow, as the tide comes in."),
    dict(s=450, dir="B", lv=ADV, sure="said", r=55, name="Middle", who="Advanced", text="Steep and fast, often closes out.")],
    no=[dict(kind="rock", at=(-335, 85), r=(48, 65), turn=-30, name="Rocks", text="The sideways current runs towards them."), dict(kind="rock", at=(300, 110), r=(32, 95), turn=22, name="Rocks", text="Rocks under the headland, below the point.")]),
"salema": dict(box=(-300, 540, -290, 60), sand="d9cab5", photo=.4, peaks=[
    dict(s=720, dir="B", lv=BEG, sure="said", r=100, name="Main beach", who="Beginners and longboards", text="Along the sand in front of the village."),
    dict(s=1090, dir="B", lv=INT, sure="said", r=80, name="West end", who="Intermediate and better", text="Steeper, near rocks.")],
    no=[dict(kind="rock", at=(490, -75), r=(90, 32), turn=-14, name="Rocks", text="Rocks and urchins at the west end. The same at the far east end.")]),
"cabanas-velhas": dict(box=(-300, 400, -300, 70), sand="b9ad9b", photo=-.4, peaks=[
    dict(s=110, dir="R", lv=ADV, sure="guess", r=80, name="Reef right", who="Advanced", text="The main wave. Always starts at the same place on the flat reef."),
    dict(s=240, dir="L", lv=INT, sure="guess", r=80, name="The lefts", who="Intermediate and better", text="Other side of the reef and along the beach. Mellower.")],
    no=[dict(kind="rock", at=(-188, -60), r=(28, 75), turn=-8, name="Reef and boulders", text="Loose boulders at the left end. The current runs out here.")]),
"burgau": dict(box=(-290, 330, -240, 100), sand="ac9b88", photo=0, peaks=[
    dict(at=(172, 4), k=40, dir="R", lv=ADV, sure="said", r=45, name="West right", who="Advanced, with size", text="Off the reef by the west cliff, can barrel."),
    dict(s=200, dir="B", lv=BEG, sure="said", r=60, name="Middle bank", who="Beginners and longboards", text="In front of the village."),
    dict(s=60, dir="L", lv=INT, sure="said", r=55, name="East left", who="Intermediate, longboards", text="Needs swell from the east.")],
    no=[dict(kind="rock", at=(-205, -45), r=(32, 62), turn=-28, name="Reef", text="Reef at the east end."), dict(kind="rock", at=(228, -28), r=(52, 32), turn=-20, name="Reef", text="Reef under the west cliff.")]),
"luz-beach": dict(box=(-430, 440, -230, 130), sand="a29683", photo=1, peaks=[
    dict(s=530, dir="B", lv=BEG, sure="said", r=90, name="Middle", who="Beginners when small, intermediate", text="In front of the car park."),
    dict(at=(300, 100), k=30, dir="R", lv=EXP, sure="said", r=60, name="West right", who="Experts", text="Very rare: seen working once in two years.")],
    no=[dict(kind="rock", at=(-460, 85), r=(80, 48), turn=20, name="Rock slabs", text="Rock at the left end, hidden at low tide.")]),
"porto-de-mos": dict(box=(-530, 430, -310, 60), sand="a89e8a", photo=.6, peaks=[
    dict(s=1040, dir="R", lv=INT, sure="said", r=60, name="West reef", who="Intermediate and better", text="Long right in west swell. Urchins on the rock."),
    dict(s=690, dir="B", lv=INT, sure="said", r=80, name="Centre", who="Intermediate", text="Faster, over sand and rock."),
    dict(s=360, dir="L", lv=INT, sure="said", r=60, name="East reef", who="Intermediate", text="Needs swell from the east."),
    dict(s=230, dir="B", lv=BEG, sure="said", r=80, name="East sand", who="Beginners", text="Sand from the first restaurant to the left end.")],
    no=[dict(kind="rock", at=(395, -85), r=(135, 38), turn=0, name="Rock shelf", text="Rock and urchins, bare at low tide."), dict(kind="rip", s=880, name="Current", text="Runs out through the gap beside the rock shelf.")]),
"meia-praia": dict(box=(-420, 340, -270, 260), sand="dbd1bf", photo=-.6, peaks=[
    dict(s=800, dir="R", lv=BEG, sure="said", r=50, name="Harbour wall", who="Everyone. Most crowded", text="A right off the wall, low to mid tide."),
    dict(s=330, dir="B", lv=BEG, sure="said", r=110, name="Central beach", who="Beginners", text="Small peaks with space, 4 km of them.")],
    no=[dict(kind="boat", at=(318, 290), r=(48, 75), turn=0, name="Boats", text="Harbour mouth. Never paddle round the end of the wall.")]),
"vau": dict(box=(-440, 420, -280, 60), sand="918a76", photo=.6, peaks=[
    dict(at=(-205, -38), k=30, dir="L", lv=EXP, sure="said", r=60, name="East ledge", who="Expert bodyboarders", text="Heavy left over a shallow ledge, on rare days."),
    dict(s=560, dir="B", lv=INT, sure="said", r=100, name="Beach", who="Intermediate", text="Along the sand, no fixed place.")],
    no=[dict(kind="rock", at=(-212, -86), r=(68, 26), name="Ledge", text="Shallow rock ledge.")]),
"praia-da-rocha": dict(box=(-330, 470, -310, 210), sand="d8c8b2", photo=-1.6, peaks=[
    dict(s=110, dir="Lr", lv=ADV, sure="said", r=50, name="At the jetty", who="Advanced and expert", text="Steep left beside the breakwater, hollow with size. Rights next to it."),
    dict(s=620, dir="B", lv=BEG, sure="said", r=110, name="Middle", who="Beginners and intermediate", text="Sand without rocks. Use it in south-east wind.")],
    no=[dict(kind="rip", at=(-208, 95), len=210, turn=-14, name="Current", text="Runs out along the breakwater.")]),
}

WALK = {"arrifana": "On the clifftop. 5 minutes down, a stiff climb back.", "arrifana-point": "Same car park as the beach, on the clifftop.",
        "vale-figueira": "End of a partly unpaved road. 2 to 5 minutes on foot.", "bordeira": "By the river, 10 minutes on foot, often through the shallow stream. Or on the clifftop.",
        "carrapateira-left": "On the clifftop above the wave.", "amado": "Right above the sand. 3 to 5 minutes down the walkways.", "cordoama": "Paved all the way. 3 minutes on foot.",
        "castelejo": "Small, at the beach. 2 to 3 minutes on foot.", "ponta-ruiva": "5 km of rough track, not for a normal rental car. Park at the top and walk down.",
        "telheiro": "1 km of dirt track, then a steep trail down: 10 to 20 minutes with a board.", "beliche": "By the road on the clifftop, then about 100 steps.",
        "tonel": "At the top. 2 to 5 minutes down a steep track.", "mareta": "Free, above the beach. 3 minutes down.", "martinhal": "Above the sand. 3 minutes on foot.",
        "barranco": "End of a rough track, bad after rain. 2 minutes on foot.", "ingrina": "At the beach. 2 minutes on foot.", "zavial-point": "About 31 spaces by the restaurant: come early. 2 minutes on foot.",
        "zavial-beach": "By the restaurant. About 5 minutes to the east end.", "salema": "In the village. 2 minutes on foot.", "cabanas-velhas": "By the restaurant, at the end of a dirt road. 2 minutes on foot.",
        "burgau": "In the village streets. 1 minute on foot.", "luz-beach": "In town, at the beach. 2 minutes on foot.", "porto-de-mos": "Large gravel car park, 2 minutes on foot. 6 more along the sand to the west reef.",
        "meia-praia": "Free, near the restaurants past the station. About 8 minutes along the sand to the wall.", "vau": "4 minutes on foot.", "praia-da-rocha": "By the marina and the jetty. About 6 minutes on foot."}

# Where beginners stand, the place only: the hour is chosen elsewhere on the page.
STAND = {"arrifana": "Middle of the beach, 250 m or more from the harbour corner.", "zavial-beach": "East third of the beach, 100 m or more from the rocks.",
         "amado": "North of the middle, between the current in the centre and the rocks at the north end.", "mareta": "Middle of the bay, away from the rocks at both ends.",
         "cordoama": "In front of the beach access, in the white water.", "bordeira": "Middle of the beach. If the water pulls you sideways or out, get out and move 100 m.",
         "castelejo": "Middle of the beach, between the rocks.", "martinhal": "Middle of the beach.", "meia-praia": "Central beach, 400 m or more from the wall.",
         "porto-de-mos": "Left half of the beach, over sand.", "salema": "Middle of the beach, away from the rocks at both ends.", "burgau": "Middle of the beach, between the two reefs.",
         "luz-beach": "Middle of the beach.", "vau": "Middle of the beach, away from the ledge on the left.", "praia-da-rocha": "Middle of the beach, 500 m or more from the breakwater."}

# Gaps between the banks, where waves break late or not at all: the satellite pictures of 24 and 26 Dec 2026 in
# data/geo/sandbanks.json. s (metres along the beach, as the peaks) or ll (latitude, longitude). w: width in metres.
# sure as there: seen = on the pictures, inferred = from white water or depth alone. big: face in metres from which it
# was seen, where smaller days showed one even band. The 3D scene raises the crest at the peaks and breaks the waves
# from them and late in the gaps only at BANKS. The rest keeps its even line: Meia Praia, Salema, Martinhal, Vau, Mareta
# and Praia da Rocha show one even line from above, and the points and reefs are not sand.
RIPS = {
    "arrifana": [dict(s=570, w=25, sure="seen", on="26 Dec, low tide: narrow notch 190 m from the north corner"),
                 dict(s=410, w=25, sure="seen", on="26 Dec, low tide: narrow notch 350 m from the north corner"),
                 dict(s=200, w=25, sure="seen", on="26 Dec, low tide: narrow notch 560 m from the north corner"),
                 dict(s=740, w=40, sure="inferred", on="24 Dec: foam drifting out of the north corner, where a storm rip is published")],
    "amado": [dict(s=425, w=90, sure="seen", big=1.6, on="24 Dec and 29 Nov at about 3 m: deep water in the centre. 26 Dec at low tide: one even band")],
    "tonel": [dict(s=215, w=50, sure="seen", on="24 and 26 Dec: gap 110 to 160 m south of the stack")],
    "beliche": [dict(s=165, w=70, sure="seen", on="24 Dec, mid tide: 60 to 80 m of open water between the two peaks")],
    "bordeira": [dict(ll=(37.2014, -8.90065), w=70, sure="seen", on="26 Dec: channel from 37.2008,-8.9012 to 37.2020,-8.9001"),
                 dict(ll=(37.2047, -8.8976), w=60, sure="seen", on="26 Dec: channel, give or take 50 m"),
                 dict(ll=(37.2071, -8.8954), w=60, sure="seen", on="26 Dec: channel, give or take 50 m")],
    "cordoama": [dict(s=700, w=50, sure="seen", on="26 Dec: deeper 100 m south of the access; 24 Dec: foam streaming out there"),
                 dict(s=1200, w=50, sure="inferred", on="26 Dec: deeper 370 m north of the access, since September: a hole or rock")],
    "castelejo": [dict(s=230, w=50, sure="seen", on="26 Dec: gap 40 to 60 m wide two thirds of the way south, beside bare rock"),
                  dict(s=40, w=40, sure="seen", on="9 Dec: foam curling out along the south headland")],
    "vale-figueira": [dict(s=690, w=80, sure="seen", on="26 Dec: channel about 80 m wide at the north end of the sand"),
                      dict(s=1190, w=60, sure="seen", on="every picture: channel at the rock corner 500 m north")],
    "telheiro": [dict(s=620, w=70, sure="seen", on="26 Dec: the one bar is open at its north end")],
    "porto-de-mos": [dict(s=880, w=80, sure="seen", on="all eight pictures: gap of about 80 m beside the rock shelf")],
}
# Beaches that peel one way as one long wall, section after section, from the end the swell comes from: L or R as a
# surfer calls it. There the scene makes no A-frames, also where the guides name peaks.
WALLS = {
    "zavial-beach": dict(dir="R", sure="seen", on="26 Dec, low tide: one straight wall. Our own films: long walls peeling right from the point, no A-frames"),
}
BANKS = set(RIPS) | set(WALLS)

# Where the current runs on the map, for the points: their own frame differs from the beach they start from.
FLOW = {"arrifana-point": dict(l=(-330, 60, 60, 1), r=(170, 40, 20, 1), m=[(-235, 40, 0, 1), (-110, 0, 0, 1)]),
        "carrapateira-left": dict(l=(-70, 40, 0, 1), r=(250, 60, -20, 1), m=[(205, 25, 10, 1), (-20, 25, 0, 1)])}


def load():
    return json.loads(FILE.read_text(encoding="utf-8")) if FILE.exists() else {}


def build():
    spots = {s["id"]: s for s in json.loads((ROOT / "engine/spots.json").read_text(encoding="utf-8"))}
    terrain = json.loads((ROOT / "data/geo/terrain.json").read_text(encoding="utf-8"))["beaches"]
    lineup = json.loads((ROOT / "data/geo/lineup.json").read_text(encoding="utf-8"))
    out = {}
    for id, b in B.items():
        spot, way, view = spots[id], paddle.data()[id], spots[id]["facing"]
        c, s = math.cos(math.radians(view)), math.sin(math.radians(view))
        turn = lambda e, n: [round(e * c - n * s), round(e * s + n * c)]
        seen = lambda p: turn((p[1] - spot["lon"]) * KX, (p[0] - spot["lat"]) * KY)
        rows = way["shore"]
        long = rows[-1][0]
        row = lambda m: min(rows, key=lambda r: abs(r[0] - m))
        angle = lambda m: round((row(m)[3] - view + 180) % 360 - 180)
        at = lambda m, sea=MID, far=0: seen(paddle.at(way, m, sea, far))
        near = lambda p: min(range(0, long + 1, 10), key=lambda m: math.dist(at(m), p))
        inside = lambda p, more=0: b["box"][0] - more <= p[0] <= b["box"][1] + more and b["box"][2] - more <= p[1] <= b["box"][3] + more

        peaks = []
        for q in b["peaks"]:
            m = q.get("s", near(q["at"]) if "at" in q else None)
            r, k, w = row(m), way["break_m"], None
            a, calm = round(angle(m) * .75), round(angle(m) * .4)     # further out the lines of a bay straighten
            p = list(q["at"]) if "at" in q else [round(i + j * (k * FACE + 10)) for i, j in zip(at(m), (math.sin(math.radians(calm)), math.cos(math.radians(calm))))]
            w = q.get("w", (r[4] - r[5], r[6] - r[5]))
            if "run" in q:
                k, w, run = 0, (0, 0), {q["dir"][0]: q["run"]}
            else:
                run = {"L": a + 112, "R": a - 112}
                k = k * q["k"] if q.get("k", 9) < 5 else q.get("k", k)
            peaks.append({"p": p, "a": calm, "k": round(k), "w": list(w), "d": q["dir"], "go": [run[x.upper()] for x in ("LR" if q["dir"] == "B" else q["dir"])],
                          "lv": q["lv"], "sure": q["sure"], "r": q["r"], "n": q["name"], "who": q["who"], "t": q["text"]} | ({"share": q["share"]} if "share" in q else {}))
        no = []
        for q in b["no"]:
            z = {"k": q["kind"], "n": q["name"], "t": q["text"]}
            if q["kind"] == "rip":
                m = q.get("s", near(q["at"]) if "at" in q else 0)
                a = q.get("turn", angle(m))
                base = list(q["at"]) if "at" in q else at(m, MID, 25)
                z |= {"p": base, "a": a, "len": q.get("len", round(way["break_m"] * FACE + 45))}
            else:
                r = q["r"] if isinstance(q["r"], tuple) else (q["r"],) * 2
                z |= {"p": list(q["at"]), "r": list(r), "a": q.get("turn", 0)}
            no.append(z)
        hits = [ch for ch in way["channels"] if not ch.get("hidden") and ch["type"] == "fixed"]
        most = max((ch["face_max"] for ch in hits), default=0)
        steps = [turn(*[(i + j) / 2 for i, j in zip(st["from"], st["to"])]) for st in terrain[id]["steps"]]
        steps = sorted((p for p in steps if inside(p, 30)), key=lambda p: math.dist(p, at(near(p))))
        ends = {"l": [*at(.07 * long, MID, 45), angle(.07 * long)], "r": [*at(.93 * long, MID, 45), angle(.93 * long)],
                "m": [[*at(f * long, MID, 38), angle(f * long)] for f in (.35, .68, .5, .2, .84)]}
        flow = {k: [list(x) for x in v] if k == "m" else list(v) for k, v in FLOW[id].items()} if id in FLOW else ends
        out[id] = {"at": [spot["lat"], spot["lon"]], "view": view, "box": list(b["box"]), "peaks": peaks, "no": no,
                   "in": [*at(b.get("exit", way["exit"]["s"])), angle(b.get("exit", way["exit"]["s"]))], "in_t": way["exit"]["text"],
                   "stand": [*at(way["beginner"]["s"]), angle(way["beginner"]["s"]), STAND[id]] if way["beginner"].get("s") is not None else None,
                   "hint": [[*at(ch["entry_s"]), angle(ch["entry_s"]), ch["landmark"], int("advanced" not in ch.get("level", ["advanced"]))] for ch in way["channels"] if not ch.get("hidden")],
                   "max": [min(spot["max_face"][lv], most or 99) if lv != "beginner" else spot["max_face"][lv] for lv in ("beginner", "intermediate", "advanced", "expert")],
                   "brk": [b.get("brk", round(way["break_m"])), way["sits"]["to_face"] if way.get("sits") else 0],
                   "way": next(([round(way["break_m"]), round(row(ch["turn_s"])[4] - row(ch["turn_s"])[5]), round(row(ch["turn_s"])[6] - row(ch["turn_s"])[5]), angle(ch["turn_s"])] for ch in hits if "turn_s" in ch), None),
                   "low": 0 if any(ch.get("by_tide") for ch in hits) else 1,
                   "park": seen(spot["park"]), "walk": WALK[id], "steps": steps[:1], "marks": [list(x) for x in b.get("marks", [])],
                   "flow": flow, "shore": [at(m) for m in range(0, long + 1, 100)], "sand": b["sand"], "photo": b["photo"]}
        crowd = [[*turn(g["east_m"], g["north_m"]), *g["spread_m"], *g["tide_m"], *g["face_m"], round(5 + 12 * (g["share"] or .4))] for g in lineup["groups"] if g["beach"] == id]
        if crowd:
            out[id]["crowd"] = crowd
        if id in RIPS:
            out[id]["rips"] = [{"p": seen(q["ll"]) if "ll" in q else at(q["s"], MID, 25), "w": q["w"], "sure": q["sure"], "t": q["on"]} | ({"big": q["big"]} if "big" in q else {})
                               for q in RIPS[id]]
        if id in WALLS:
            out[id]["wall"] = {"dir": WALLS[id]["dir"], "sure": WALLS[id]["sure"], "t": WALLS[id]["on"]}
        if id in BANKS:
            out[id]["banks"] = 1
    out["praia-da-rocha"]["raise"] = wider("praia-da-rocha", spots["praia-da-rocha"])
    return out


# Where the scene opens beside the mapped peak: Beliche's sandy bay by the steps, and at Zavial the part of the point where the shelf leaves room to ride.
OPENS = {"beliche": -120, "zavial-point": 126}
TRUST = {"seen": 1, "said": .7, "guess": .4}


def lineups(maps=None):
    """The peaks for the 3D scene (web/ocean.js), metres to the right of the marker. home: the peak it opens on, 0 when the marker
    is as good. share: part of the people. enter, leave: where they go in and come out. spread: how far they sit apart along the beach.
    sure: how sure the peak is (beachmaps). banks: 1 where the scene bends and breaks the waves round the peaks and the gaps
    between the banks, rips: those gaps, x, width w, sure, and big, the face from which they show. wall: L or R where the
    whole beach peels that way as one long wall (WALLS)."""
    out = {}
    for id, b in (maps or load()).items():
        peaks = []
        for p in b["peaks"]:
            seen = [c for c in b.get("crowd", []) if c[4] > -1.3 and abs(c[0] - p["p"][0]) < 60]
            x = round(sum(c[0] * c[8] for c in seen) / sum(c[8] for c in seen)) if seen else p["p"][0]
            peaks.append({"x": x, "dir": p["d"], "lv": p["lv"], "share": p.get("share", TRUST[p["sure"]]), "spread": max((c[3] for c in seen), default=14), "r": p["r"],
                          "sure": p["sure"]})
        home = OPENS.get(id)
        if home is None and peaks:
            best = max(peaks, key=lambda p: p["share"] * math.exp(-abs(p["x"]) / 300) * (.5 if p["lv"] == EXP and len(peaks) > 1 else 1))
            home = best["x"] if abs(best["x"]) > best["r"] else 0
        way = [h[0] for h in b["hint"]] + [s[0] for s in b["steps"]]
        out[id] = {"home": home or 0, "max": b["max"], "enter": way[0] if way else b["in"][0], "leave": b["in"][0],
                   "peaks": [{k: v for k, v in p.items() if k != "r"} for p in peaks]}
        if b.get("banks"):
            out[id] |= {"banks": 1, "rips": [{"x": r["p"][0], "w": r["w"], "sure": r["sure"]} | ({"big": r["big"]} if "big" in r else {}) for r in b.get("rips", [])]}
            if b.get("wall"):
                out[id]["wall"] = b["wall"]["dir"]
    return out


def wider(id, spot):
    """Sand put on the beach since the survey of 2011: grid cells and their height now (decimetres), from the waterlines on
    satellite pictures of 2022 to 2026. Flat list: cell, height, cell, height, ..."""
    with gzip.open(ROOT / "data/geo/terrain_heights.json.gz", "rt", encoding="utf-8") as f:
        grid = json.load(f)["beaches"][id]
    way, n, step = paddle.data()[id], 81, 20
    local = lambda p: ((p[1] - spot["lon"]) * KX, (p[0] - spot["lat"]) * KY)
    known = []
    for m in range(0, way["shore"][-1][0] + 1, 10):
        line = [local(paddle.at(way, m, sea)) for sea in (-1.4, -.4, .6)]
        up = local(paddle.at(way, m, .6, -90))
        known += [(line[0], -1.4), (line[1], -.4), (line[2], .6), (((line[2][0] + up[0]) / 2, (line[2][1] + up[1]) / 2), 1.9), (up, 2.8)]
        known += [((a[0] + (b[0] - a[0]) / 2, a[1] + (b[1] - a[1]) / 2), (h + g) / 2) for (a, h), (b, g) in zip(known[-5:-3], known[-4:-2])]
    out = []
    for i, h in enumerate(grid):
        e, q = (i % n - 40) * step, (i // n - 40) * step
        close = sorted((math.dist((e, q), p), z) for p, z in known)[:4]
        if close[0][0] < 22:
            z = sum(z / (d + 3) for d, z in close) / sum(1 / (d + 3) for d, z in close)
            if z * 10 > h + 3:
                out += [i, round(z * 10)]
    return out


if __name__ == "__main__":
    maps = build()
    FILE.write_text("{\n" + ",\n".join(f'"{k}":{json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in maps.items()) + "\n}\n", encoding="utf-8")
    print(len(maps), "beaches,", FILE.stat().st_size, "bytes")
