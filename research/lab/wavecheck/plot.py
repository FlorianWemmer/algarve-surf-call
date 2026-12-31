"""Side profiles of the highest wave at x=0 from wavecheck.json, as a PNG (no packages): one panel per 0.5 s.

    python3 research/lab/wavecheck/plot.py <wavecheck.json> <out.png> [t0 t1]

Metres: z shoreward to the right, y up, equal scales. The forecast face is drawn as a bar at the left of each panel.
"""
import json, struct, sys, zlib


def png(path, w, h, px):
    raw = b"".join(b"\x00" + bytes(px[y * w * 3:(y + 1) * w * 3]) for y in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def main(src, out, t0=-4.0, t1=4.0):
    d = json.load(open(src))
    face = d["info"]["face"]
    prof = [p for p in d["profiles"] if t0 <= p["t"] <= t1]
    scale = 12                                   # px per metre
    zspan, ylo, yhi = 70, -2.5, 6.0              # m of the panel round the break
    pw, ph = int(zspan * scale), int((yhi - ylo) * scale)
    cols = 2
    rows = (len(prof) + cols - 1) // cols
    W, H = cols * (pw + 6), rows * (ph + 6)
    px = bytearray([235] * (W * H * 3))
    def put(x, y, c):
        if 0 <= x < W and 0 <= y < H:
            px[3 * (y * W + x):3 * (y * W + x) + 3] = bytes(c)
    tops = [p for p in d["topTracks"][0]]
    for i, p in enumerate(prof):
        ox, oy = (i % cols) * (pw + 6), (i // cols) * (ph + 6)
        for x in range(pw):
            for y in range(ph):
                put(ox + x, oy + y, (250, 250, 250))
        # the crest of the highest wave at this moment, from its track
        near = min(tops, key=lambda r: abs(r[0] - p["t"])) if tops else None
        zc = near[1] + d["waves"][0]["bank"] if near else d["waves"][0]["bank"]
        z0 = zc - 30
        Y = lambda y: oy + int((yhi - y) * scale)
        for y in range(ph):                       # still water and metres
            pass
        for gx in range(0, zspan + 1, 5):
            for y in range(ph):
                put(ox + gx * scale, oy + y, (225, 225, 225))
        for gy in range(int(ylo), int(yhi) + 1):
            for x in range(pw):
                put(ox + x, Y(gy), (200, 200, 200) if gy else (150, 150, 150))
        for y in range(Y(face), Y(0)):           # the forecast face
            for x in range(4):
                put(ox + 2 + x, y, (200, 40, 40))
        pts = [(p["z0"] + j * p["dz"], v) for j, v in enumerate(p["y"]) if v is not None]
        for (za, ya), (zb, yb) in zip(pts, pts[1:]):
            if not (z0 <= za <= z0 + zspan):
                continue
            xa, xb = ox + int((za - z0) * scale), ox + int((zb - z0) * scale)
            ya_, yb_ = Y(ya), Y(yb)
            for s in range(max(abs(xb - xa), abs(yb_ - ya_)) + 1):
                f = s / max(1, max(abs(xb - xa), abs(yb_ - ya_)))
                x, y = round(xa + f * (xb - xa)), round(ya_ + f * (yb_ - ya_))
                for yy in range(y, oy + ph):
                    put(x, yy, (70, 120, 150))
                put(x, y, (10, 40, 60))
        # time label as a row of ticks: one tick per half second after -4
        k = int(round((p["t"] - t0) * 2))
        for j in range(k + 1):
            for y in range(4):
                put(ox + 8 + 4 * j, oy + 4 + y, (0, 0, 0))
    png(out, W, H, px)
    print(out, len(prof), "panels", W, "x", H)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], *map(float, sys.argv[3:5]))
