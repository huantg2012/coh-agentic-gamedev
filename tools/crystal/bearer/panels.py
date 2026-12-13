"""Overlapping strips of salvaged, hammered sheet and decayed tarcloth."""

from math import cos, exp, sin, tau

from casting import Cast, P, U, X, Y, Z, ramp, rng, sat
from mathutils import Vector as V


def drape(a, line):
    part = "Apron" if cos(a) > 0 else "Train"
    side = ramp(abs(sin(a)), 0.61, 0.98)
    drop = ramp(line, 371, 461)
    lower = ramp(line, 533, 665)
    weights = {"Pelvis": 1 - drop}
    left = ramp(sin(a), -0.37, 0.37)
    for tag, f in [("L", left), ("R", 1 - left)]:
        weights["Flank" + tag] = side * drop * f
        weights[part + tag] = (1 - side) * drop * (1 - lower) * f
        weights["Edge" + part + tag] = (1 - side) * drop * lower * f
    return weights


def silhouette(a, line, extra=0):
    t = sat((line - 371) / 225)
    x = 308 + 5 * t
    extra -= 13.1 * ramp(line, 390, 351)
    # Give the raised knee a flared relief behind the two narrow side slits.
    if cos(a) > 0:
        extra += 11.6 * exp(-(((abs(sin(a)) - 0.81) / 0.247) ** 2) - ((line - 516) / 68) ** 2)
    y = 918 - 8 * t
    rx = 65 + 56 * pow(t, 0.81) - 13 * ramp(line, 610, 783)
    ry = 67 + 50 * pow(t, 0.89) - 35 * ramp(line, 593, 789)
    return P(x + sin(a) * (rx + extra), y - cos(a) * (ry + extra), line)


def wrap():
    under = Cast("Oilskin wrap", "Scrim", "Pelvis", 3)
    last = None
    for j in range(13):
        t = j / 12
        ring = []
        for i in range(48):
            a = tau * i / 48
            h = 361 + t * (156 + 12 * cos(a * 2) + 9 * sin(a * 5))
            out = 1.9 * sin(11 * a + 0.43 * t) + 0.8 * cos(17 * a - 0.33 * t)
            p = silhouette(a, h, out)
            ring.append(under.v(p, (i / 12, t), 0.73 + 0.19 * sin(11 * a + 0.43 * t), drape(a, h)))
        if last:
            under.link(last, ring, 4, True)
        last = ring
    under.build()


def skirt():
    from pressure import braiding, drip

    fabric = Cast("Under panels", "Scrim", "Pelvis", 5)
    plate = Cast("Oxidized scales", "Skirt", "Pelvis", 5)
    edge = Cast("Frayed ends", "Hem", "Pelvis", 5)
    rivets = Cast("Apron tacks", "Rivet", "Pelvis", 5, smooth=False)
    strap = Cast("Waist sash", "Tar", "Pelvis", 5)
    belt = Cast("Knotted belt", "Rope", "Pelvis", 5)

    def panel(layer, mid, width, top, bottom, sway, shade):
        m = plate if layer else fabric
        cols = 9 if layer else 6
        rows = [0, 0.19, 0.39, 0.61, 0.78, 0.9, 0.96, 1] if layer else [0, 0.21, 0.5, 0.76, 0.91, 1]
        phase = U(0, tau)
        slope = U(-26, 29)
        tears = [U(-7.5, 4.6) + (U(3, 16) if rng.random() < 0.15 else 0) for k in range(cols + 1)]
        dist = [-3.7, 2.51, 7.4, 10.7][layer]
        offset = U(-0.024, 0.024)
        last = []
        rows_at = []
        shift = U(0, 1)
        lean = U(-4, 4)
        for j, t in enumerate(rows):
            line = []
            path = []
            for i in range(cols + 1):
                u = i / cols
                a = mid + width * (u - 0.5) + sway * (t - 1) + offset * sin(t * 2.31 + phase + u)
                h = top + (bottom - top) * t + (u - 0.5) * slope * t + tears[i] * ramp(t, 0.86, 1)
                fin = sin(u * tau * 1.42 + 0.9 * t + phase)
                seam = 1.46 if i == 1 or i == cols - 1 else -0.63 if i in (0, cols) else 0
                out = dist + lean * t + fin * 2.53 + seam + 3.23 * (u - 0.5) + U(-0.4, 0.4)
                if layer:
                    out += ramp(t, 0.16, 1) * (7.54 + 2.38 * fin) + 1.13 * cos(14 * a + t * 1.26)
                else:
                    out += 2.7 * cos(13 * a + t * 0.87)
                q = silhouette(a, h, out)
                wt = drape(a, h)
                value = (0.27 + 0.57 * ramp(t, 0.14, 0.61) + 0.08 * fin + seam * 0.091) * shade
                if i in (0, cols):
                    value += 0.14
                if t > 0.95:
                    value += U(-0.18, 0.19)
                tone = (value * (0.91 + 0.19 * t), value * (0.96 - 0.12 * t), value * (1 - 0.24 * t))
                line.append(m.v(q, (shift + 0.37 * u, 0.008 + 0.98 * t), tone, wt))
                path.append((q, wt, a))
            rows_at.append(path)
            if j:
                for i in range(cols):
                    if layer and j >= len(rows) - 2 and rng.random() < 0.047:
                        continue
                    m.face(last[i], line[i], line[i + 1], last[i + 1])
            last = line
        for side in (0, cols):
            q = [r[side][0] for r in rows_at]
            wt = [r[side][1] for r in rows_at]
            edge.tube(q, 0.57 if layer else 0.35, 4, wt=wt, paint=0.51, ripple=0.14)
        if layer:
            for i in (1, cols - 1):
                q, wt, a = rows_at[-3][i]
                if rng.random() > 0.26:
                    rivets.rivet(q, X * sin(a) - Y * cos(a), U(1.16, 2.04), wt, n=5, tone=U(0.5, 0.9))
            p = rows_at[-1]
            edge.tube([q for q, wt, a in p], 0.67, 4, wt=[wt for q, wt, a in p], ripple=0.2, paint=0.73)
        for k in range(2 if layer == 0 else 1):
            q, wt, a = rng.choice(rows_at[-1])
            length = min(q.z - 25, U(12, 65) if layer == 0 else U(6, 34))
            drip(
                edge,
                [q, q + V((0.9, -1, -7)), q + V((1, 0, -length * 0.72)), q + V((U(-1, 2), 0.69, -length))],
                U(0.51, 1.3),
                wt,
            )

    # Negative spaces over both knees let the long centre flaps hang clear.
    for i in range(20):
        a = i * tau / 20 + 0.014
        u = abs(sin(a - 0.16))
        bottom = 598 + 147 * (1 - u) ** 1.45 + U(-27, 35)
        if i == 1:
            bottom = 768
        if i == 0:
            bottom = 751
        if i == 10:
            bottom = 767
        if i == 11:
            bottom = 744
        if i in (3, 4, 16, 17):
            bottom = 548
        panel(0, a, 0.392, 433, bottom, U(-0.086, 0.129), U(0.49, 0.79))
    for i in range(20):
        a = i * tau / 20 - 0.048
        u = abs(sin(a - 0.16))
        bottom = 579 + 113 * (1 - u) ** 1.7 + U(-22, 27)
        if i == 1:
            bottom = 683
        if i == 0:
            bottom = 633
        if i == 2:
            bottom = 570
        if i == 11:
            bottom = 632
        if i in (3, 4, 16, 17):
            bottom = 542
        panel(1, a, 0.372, 428, bottom, U(-0.108, 0.14), U(0.68, 0.99))
    for i in range(17):
        a = i * tau / 17 + 0.051
        u = abs(sin(a))
        bottom = 528 - 21 * u + U(-27, 24)
        if i == 0:
            bottom = 526
        if i in (1, 6, 8):
            bottom = 573
        if i == 2:
            bottom = 481
        panel(2, a, 0.431, 389, bottom, U(-0.132, 0.074), U(0.64, 1))
    for i in range(15):
        a = i * tau / 15 + 0.036
        if i in (0, 14, 8):
            continue
        panel(3, a, 0.498, 371, 456 + U(-18, 19), U(-0.12, 0.11), U(0.72, 1))
    # Several long split ends hang below the plates, with rotted-away bites at the edges.
    for i, (a, end, w) in enumerate(
        [
            (0.22, 794, 0.136),
            (0.49, 739, 0.124),
            (-0.29, 693, 0.12),
            (0.086, 743, 0.103),
            (-0.56, 657, 0.138),
            (2.81, 767, 0.123),
            (3.11, 793, 0.136),
            (3.47, 705, 0.117),
        ]
    ):
        last = []
        paths = []
        for j in range(10):
            t = j / 9
            row = []
            path = []
            for k in range(4):
                u = k / 3
                b = a + w * (u - 0.5) * (1 - 0.46 * t) + 0.051 * sin(t * 3.1 + i)
                h = 485 + (end - 485) * t + (U(-14, 8) if j == 9 else 0)
                extra = -5 + 7.9 * pow(t, 0.79) + 2.11 * cos(6 * u + t) + 1.94 * sin(i * 3.1 + j)
                q = silhouette(b, h, extra)
                wt = drape(b, h)
                path.append((q, wt))
                row.append(fabric.v(q, (a * 0.125 + 0.129 * u, t * 1.26), U(0.39, 0.84), wt))
            if j:
                for k in range(3):
                    if k in (0, 2) and j > 4 and rng.random() < 0.15:
                        continue
                    fabric.face(last[k], row[k], row[k + 1], last[k + 1])
            last = row
            paths.append(path)
        for k in (0, 3):
            trim = [r[k] for r in paths]
            edge.tube([q for q, w in trim], 0.53, 4, wt=[w for q, w in trim], ripple=0.21, paint=0.61)
            q, wt = trim[-1]
            trail = min(q.z - 25, U(24, 42))
            drip(
                edge,
                [q, q - X * 1.2 - Z * 8, q + X * 0.81 - Z * (trail * 0.5), q - Z * trail],
                U(0.57, 0.91),
                wt,
            )
    # Rough girdle wraps around the squeezed abdomen and catches the plates.
    for j in range(7):
        t = j / 6
        row = []
        for i in range(48):
            a = i * tau / 48
            h = 357 - 6 * sin(a + 0.37) + t * (32 + 4 * sin(a * 3))
            p = silhouette(a, h, 2.7 + 8.71 * t + 1.44 * sin(a * 9 + 0.42 * t))
            row.append(strap.v(p, (i / 12, t), 0.56 + 0.33 * cos(a * 7 + t), drape(a, h)))
        if j:
            strap.link(last, row, 4, True)
        last = row
    # Sample the actual overlap of the plates; the belt rests against the uppermost fold.
    from mathutils.bvhtree import BVHTree

    global girdle
    coords = []
    faces = []
    from casting import UNIT

    for m in [plate, strap, fabric]:
        offset = len(coords)
        coords.extend(v / UNIT for v in m.coords)
        faces.extend(tuple(i + offset for i in f) for f in m.faces)
    girdle = BVHTree.FromPolygons(coords, faces)
    for j in range(3):
        path = []
        for i in range(33):
            a = tau * i / 32 + 0.08
            h = (
                371 - 7.6 * sin(a)
                if j == 0
                else 383 + 10 * sin(a + 1.6)
                if j == 1
                else 393 + 22 * sin(-a + 0.97)
            )
            h += 2.1 * sin(a * 4 + 0.46 * j)
            path.append(waist(a, h, 1.39 + j * 0.22))
        braiding(belt, path, 2.64, "Pelvis", 2)
    path = [
        P(*q)
        for q in [
            (314, 841, 378),
            (299, 838, 387),
            (290, 838, 380),
            (294, 837, 371),
            (306, 835, 372),
            (304, 832, 381),
            (289, 835, 388),
            (282, 834, 407),
            (265, 830, 425),
            (256, 819, 449),
        ]
    ]
    from math import atan2

    path = [
        waist(atan2(q.x + 7, -q.y - 22), 850 - q.z, 3.46 + 1.24 * sin(i * 0.71)) for i, q in enumerate(path)
    ]
    braiding(belt, path, 2.19, "BeltTail")
    rivets.torus(waist(-0.181, 378, 3.12), -Y, 5.3, 1.71, n=15, sides=5, wt="Pelvis", tone=0.81)
    for i in range(5):
        p = path[-2]
        drip(belt, [p, p - X * 6 - Z * 13, p - X * U(7, 14) - Z * U(14, 59)], U(0.61, 1.5), "BeltTail")
    for m in (fabric, plate, edge, rivets, strap, belt):
        m.build()


girdle = None


def waist(a, h, r):
    outward = X * sin(a) - Y * cos(a)
    if girdle:
        p, _, _, _ = girdle.ray_cast(P(308, 918, h) + outward * 142, -outward, 129)
        if p:
            return p + outward * r
    return silhouette(a, h, 6 + r)


def build():
    wrap()
    skirt()
