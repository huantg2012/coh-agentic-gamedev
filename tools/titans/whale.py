"""负舟鲸. Anatomy, harness and wreck cut to titan-whale-views-02 (1983 by 793)."""

from itertools import pairwise
from math import cos, pi, sin, tau
from random import Random

from sculpt import Model, V, X, Y, Z, lin, ramp, span, spline

BLUE = 0x173344
GREY = 0xBEAEA1
LIP = 0x402233
PEARL = 0xF4E2C4
BLOOD = 0x661929
BONE = 0xBEB9A2
GILT = 0xB28754
OAK = 0x533C31
CORD = 0x685038
SIDES = ((-1, ".R"), (1, ".L"))


def shape(title):
    m = Model("whale", title, 390, 865, 0.181, 198, 1779)
    rng = Random(426)
    rand = rng.uniform
    m.bone("Jaw", (0, 440, 709), (0, 421, 442))
    m.bone("Peduncle", (0, 391, 1112), (0, 337, 1308))
    m.bone("Tail", (0, 337, 1308), (0, 245, 1463), "Peduncle")
    m.bone("Flukes", (0, 245, 1463), (0, 221, 1540), "Tail")
    m.bone("Trawl", (0, 473, 765), (0, 618, 931))
    m.bone("TrawlRear", (0, 424, 1114), (0, 549, 1305), "Peduncle")
    for s, k in SIDES:
        m.bone("Shoulder" + k, (s * 116, 419, 740), (s * 167, 559, 949))
        m.bone("Flipper" + k, (s * 167, 559, 949), (s * 135, 716, 1098), "Shoulder" + k)

    def tail(p):
        if p.z < 1235:
            return span("Root", "Peduncle", ramp(p.z, 1068, 1235))
        if p.z < 1395:
            return span("Peduncle", "Tail", ramp(p.z, 1235, 1395))
        return span("Tail", "Flukes", ramp(p.z, 1395, 1483))

    def throat(p):
        return span("Jaw", "Root", ramp(p.z, 568, 786))

    skin = m.part("01 · Sea hide", "skin", tail)
    belly = m.part("02 · Ventral pleats", "skin", throat)
    mouth = m.part("03 · Baleen", "ivory")
    shells = m.part("04 · Salt and barnacles", "ivory", tail)
    eyes = m.part("05 · Milk glass", "pearl")
    fins = m.part("06 · Fins and flukes", "skin")
    bands = m.part("07 · Rib plates", "ivory", tail)
    reins = m.part("08 · Sinew", "skin")
    ship = m.part("09 · Keel and lapstrakes", "wood")
    brass = m.part("10 · Figurehead and bulwarks", "bronze")
    rope = m.part("11 · Running rigging", "wood")
    sails = m.part("12 · Torn pennants", "cloth")

    # Lop-sided elliptical sections begin at the mouth cut, so the upper
    # jaw can carry its own baleen and the throat can hinge independently.
    # Columns are longitudinal station, waistline, breadth, crown and belly.
    body = [
        (396, 352, 6, 7, 6),
        (410, 364, 56, 34, 11),
        (446, 363, 86, 49, 8),
        (504, 357, 108, 57, 14),
        (566, 367, 123, 73, 18),
        (637, 385, 134, 102, 31),
        (699, 405, 141, 121, 48),
        (756, 414, 136, 129, 81),
        (837, 412, 124, 113, 125),
        (938, 411, 118, 111, 111),
        (1045, 398, 106, 95, 89),
        (1150, 381, 91, 79, 76),
        (1232, 361, 74, 56, 60),
        (1303, 338, 48, 37, 48),
        (1361, 312, 34, 17, 40),
        (1410, 282, 23, 24, 32),
        (1454, 248, 21, 19, 24),
        (1491, 237, 17, 17, 14),
        (1531, 232, 0.8, 1, 2),
    ]

    def hide(a, u, depth=0):
        z, y, w, top, bottom = a
        return V(((w + depth) * cos(u), y + ((top if sin(u) < 0 else bottom) + depth) * sin(u), z))

    def at(z):
        for j, b in enumerate(body[1:]):
            if b[0] >= z:
                a = body[j]
                return [x + (y - x) * (z - a[0]) / (b[0] - a[0]) for x, y in zip(a, b)]
        return body[-1]

    def tint(p, u):
        waves = sin(p.z * 0.12 + p.x * 0.06 + sin(u * 21) * 1.9) + sin(u * 41 + p.z * 0.035)
        salt = ramp(waves, 0.64, 1.9)
        color = lin(0x152F41).lerp(lin(0x638986), salt * 0.37)
        if p.z > 785:
            pale = ramp(sin(u) + 0.037 * waves, 0.53, 0.94) * ramp(p.z, 785, 864)
            color = color.lerp(lin(0xABABA5), pale)
        return color * rand(0.82, 1.18)

    rows = []
    for a in spline(body, 6):
        row = []
        for i in range(60):
            u = i * tau / 60
            p = hide(a, u, rand(-0.6, 0.76))
            row.append(skin.point(p, tint(p, u)))
        rows.append(row)
    skin.rings(rows)
    # A longitudinal fan of pleated cream throat tissue, following the
    # open lower lip into the blue-grey belly without crossing the teeth.
    jaw = [
        (421, 420, 3, 2, 3),
        (437, 417, 52, 6, 20),
        (479, 409, 84, 6, 48),
        (542, 405, 103, 6, 91),
        (603, 418, 119, 8, 105),
        (682, 444, 129, 21, 98),
        (761, 462, 121, 42, 90),
        (845, 470, 102, 56, 77),
        (942, 465, 83, 47, 54),
        (1028, 437, 55, 43, 40),
    ]

    def jaw_pt(a, u, extra=0):
        relief = (0.63 + 0.37 * sin(u)) * ramp(a[0], 424, 468) * (1 - ramp(a[0], 807, 953))
        return hide(a, u, extra + relief * 3.1 * cos(u * 34))

    rows = []
    for a in spline(jaw, 4):
        row = []
        for j in range(136):
            u = j * tau / 136
            c = lin(0x979D99) * (0.8 + 0.33 * cos(u * 34)) if j <= 68 else lin(LIP)
            row.append(belly.point(jaw_pt(a, u), c, rand(0.89, 1.1)))
        rows.append(row)
    belly.rings(rows)
    for i in range(1, 17):
        u = i * pi / 17
        belly.tube(
            [(*jaw_pt(a, u, 0), w) for a, w in zip(jaw[1:], [1, 3, 4.5, 5, 5, 3.8, 3, 1, 0.1])],
            0xACA89A,
            7,
            3,
            grain=0.26,
        )
    mouth.ellipsoid_loft(
        [
            (442, 392, 12, 12),
            (505, 389, 83, 24),
            (571, 401, 91, 25),
            (658, 418, 111, 24),
            (705, 430, 118, 25),
        ],
        0x351D29,
        n=26,
    )
    # Dense dark keratin behind the pale strands stops the opening from
    # looking like a row of isolated teeth, especially from the front.
    for s, _ in SIDES:
        palisade = []
        for i in range(46):
            z = 396 + (i / 45) ** 1.54 * 271
            a = at(z)
            p = V((s * (a[2] * 0.912 - 2), a[1], z + 3))
            h = (37 - 18 * ramp(z, 490, 655)) * (0.85 + 0.14 * cos(i * 2.61))
            c = lin(0x705847) * (0.7 + 0.26 * cos(i * 3.12))
            palisade.append(
                [
                    mouth.point(p - Y * 3, c * 0.38),
                    mouth.point(p + Y * (0.63 * h) + Z * 6, c),
                    mouth.point(p + Y * h + Z * 11, c * 0.42),
                ]
            )
        mouth.rings(palisade, True, s < 0, seal=False, close=False)
    for x in range(-10, 11, 2):
        p = V((x, 356, 397 + abs(x) * 0.1))
        mouth.tube(
            [(*p, 1.6), (*(p + V((0, 28, 5))), 1.6), (*(p + V((0, rand(43, 51), 17))), 0.08)],
            0xE5CDA5,
            5,
            1,
            tint=lambda t, u, c: c * (0.45 + 0.69 * t),
        )
    for s, k in SIDES:
        line = [(s * w, y, z, r) for (z, y, w, _, _), r in zip(jaw[:6], [2, 3, 3, 4, 4, 1])]
        belly.tube(line, LIP, 8, 3)
        lip = [(s * w, y + 3, z, r) for (z, y, w, _, _), r in zip(body[:8], [1, 4, 5, 5, 6, 5, 3, 0.4])]
        skin.tube(lip, 0x182638, 9, 4)
        # More densely packed, paler keratin at the rostrum.
        for j in range(82):
            z = 397 + (j / 82) ** 1.42 * 268
            a = at(z)
            p = V((s * (a[2] * 0.951 + rand(-2, 2)), a[1], z))
            h = (46 - 18 * ramp(z, 512, 635)) * rand(0.84, 1.06)
            mouth.tube(
                [(*p, 2.4), (*(p + V((s * 1.1, h * 0.6, 6))), 1.7), (*(p + V((-s * 2, h, 12))), 0.17)],
                rng.choice((0xC8AD88, 0xF8E2BE, 0xA99279, 0xE6D3B6)),
                5,
                1,
                tint=lambda t, u, c: c * (0.32 + 0.76 * t),
            )
        pos = V((s * 133, 361, 669))
        facing = V((s * 0.77, -0.08, -0.64)).normalized()
        along = V((s * 0.64, 0, 0.77))
        skin.oval(pos, (22, 18, 9), 0x172531, 14, dirs=(along, Y, facing))
        eyes.oval(pos + facing * 8, (10.5, 9.5, 7.4), 0xF7F5E6, 14, dirs=(along, Y, facing))
        for d in [-1, 1]:
            path = [
                (s * x, 361 + d * y, z, w)
                for x, y, z, w in [
                    (123, 3, 642, 1),
                    (131, 7, 658, 3.4),
                    (137, 14, 674, 3.5),
                    (138, 6, 694, 3.3),
                    (136, 0, 714, 0.3),
                ]
            ]
            skin.tube(path, 0x3C5A6D, 8, 3)
        # Raised scars follow the tension of the jaw into the eye. Both
        # banks touch the hide at their ends. Stagger each side separately.
        for i in range(5):
            lines = []
            for j in range(9):
                z = 567 + i * 19 + j * 15 + s * 7
                a = at(z)
                u = -0.3 + 0.075 * i - 0.42 * sin(j * 0.32 + i * 0.26)
                p = hide(a, u, 1.89 * sin(pi * j / 8))
                p.x *= s
                lines.append(p)
            skin.leaf(
                lines,
                [0.04, 1, 2, 2.7, 3.2, 3, 2, 1, 0.04],
                Y,
                0x627674 if i % 2 else 0x324C55,
                thickness=0.53,
                steps=1,
            )
        for i in range(9):
            u = -0.44 + i * 0.084
            pts = []
            for z in range(463 + i * 7, 770, 38):
                p = hide(at(z), u + 0.06 * sin(z * 0.064 + i), 0.32)
                p.x *= s
                pts.append((*p, rand(0.35, 1.81)))
            skin.tube(pts, 0x486164 if i % 2 == 0 else 0x172E37, 5, 2)

    def barnacle(p, n, size, joint=tail):
        normal = n.normalized()
        shells.tube(
            [
                (*p, size * 1.21),
                (*(p + normal * size * 0.69), size * 0.91),
                (*(p + normal * size * 0.93), size * 0.6),
                (*(p + normal * size * 0.47), size * 0.48),
            ],
            rng.choice((0xE8D8BE, 0xCEBAA0, 0xB6895D, 0xBAB8B1)),
            7,
            1,
            joint=joint,
            smooth=False,
            grain=0.43,
            facets=0.36,
            tint=lambda t, u, c: c * (0.98 + 0.22 * cos(u * 3) - 0.81 * ramp(t, 0.62, 1)),
        )

    for j in range(45):
        z = 398 + rand(4, 174) ** 0.96
        u = rand(pi * 0.99, 2 * pi)
        for n in range(rng.randint(1, 6)):
            v = u + rand(-0.08, 0.08)
            a = at(max(398, z + rand(-8, 8)))
            p = hide(a, v, -0.94)
            barnacle(p, V((cos(v), sin(v), -0.23)), rand(1.8, 6.7) * (1 - 0.085 * n))
    for s, k in SIDES:

        def mirrored(path, s=s):
            return [(x * s, y, z, *r) for x, y, z, *r in path]

        def flipper(p, side=k):
            if p.z < 799:
                return span("Root", "Shoulder" + side, ramp(p.z, 693, 799))
            return span("Shoulder" + side, "Flipper" + side, ramp(p.z, 897, 1029))

        # Broad, flat blades. The leading edge carries a row of tubercles.
        path = mirrored(
            [
                (114, 412, 708, 23, 24),
                (132, 429, 770, 27, 39),
                (151, 468, 856, 24, 45),
                (173, 538, 960, 17, 47),
                (177, 607, 1041, 12, 38),
                (157, 674, 1081, 9, 23),
                (135, 716, 1099, 1.6, 3),
            ]
        )
        fins.tube(
            path,
            BLUE,
            28,
            6,
            joint=flipper,
            up=X,
            grain=0.35,
            facets=0.052,
            twist=0.18 * s,
            tint=lambda t, u, c: c.lerp(lin(0x849492), 0.29 * ramp(sin(7 * t + 5 * u), 0.27, 0.95)),
        )
        for j, key in enumerate(spline(path, 8)[4:-3]):
            x, y, z, w, h = key
            f = 0.84 * ramp(j, 0, 38)
            a = rand(0.21, 0.64)
            p = V((x + s * w * a, y + h * (0.74 - f * 0.48), z - h * (0.3 + f * 0.58)))
            if j % 4 == 0:
                fins.oval(p, (w * 0.4, h * 0.163, h * 0.21), 0x405C66, 8, joint=flipper, facets=0.31)
            if j in (3, 4, 5, 13, 14, 20, 21, 22, 25, 32, 34, 35) or rng.random() < 0.18:
                size = rand(2.7, 6.8)
                for i in range(rng.randint(2, 6)):
                    p += V((s * rand(-2, 2), rand(-2, 4), rand(-3, 3)))
                    barnacle(p, V((s * 0.78, 0.47, -0.65)), size * (1 - i * 0.14), flipper)
        for strand in (-1, 1):
            scar = []
            for j, (x, y, z, w, h) in enumerate(spline(path, 4)[2:-1]):
                v = 0.28 * sin(0.6 * j + strand) + strand * 0.32
                p = V((x + s * w * (1 - 0.5 * v * v), y + h * v * 0.69, z - h * v * 0.68))
                scar.append((*p, rand(0.49, 1.86)))
            fins.tube(scar, 0x96A39C if strand == 1 else 0x152939, 5, 1, joint=flipper)
        for i in range(4):
            p = V((s * 131, 424, 759))
            fins.torus(
                p + Z * i * 7 + Y * i * 2, X * 24, V((0, 24, -33)), 3.2, 0x516476, 20, 5, joint=flipper
            )
        # The long transverse flukes are one smooth lifting surface per side.
        path = mirrored(
            [
                (0, 243, 1462, 11, 27),
                (39, 241, 1461, 23, 57),
                (91, 234, 1468, 24, 71),
                (146, 223, 1519, 14, 46),
                (172, 207, 1551, 9, 25),
                (188, 190, 1570, 0.54, 1),
            ]
        )
        fins.tube(
            path,
            BLUE,
            26,
            6,
            joint="Flukes",
            up=Y,
            facets=0.09,
            grain=0.31,
            tint=lambda t, u, c: c.lerp(lin(0x90A2AA), 0.35 * ramp(cos(7 * u + 17 * t), 0.3, 1)),
        )
        for x, y, z, w, h in spline(path, 6)[4:-3]:
            p = V((x, y + w * 0.78, z - h * 0.45))
            barnacle(p, V((0, 0.9, -0.39)), rand(1, 4), "Flukes")
    # Alternating crimson and ivory arcs run from the rail, around the
    # flanks to a free tip. Dark stays lace adjacent ribs together.
    for s, k in SIDES:
        previous = None
        for i, z in enumerate([806, 881, 965, 1040, 1101, 1167, 1213, 1258]):
            scale = 1 - (i / 9) ** 2 * 0.55
            path = []
            for j in range(12):
                t = j / 11
                u = -1.49 + 2.54 * t
                a = at(z + scale * (sin(pi * t) * 54 - 13 * t))
                p = hide(a, u, 7.2 * scale)
                p.x *= s
                width = (0.2 if j == 11 else (12.7 - 8.6 * t * t + 1.73 * cos(t * 18 + i * 1.63))) * scale
                path.append((*p, width, width * 0.63))
            bands.tube(
                path,
                BLOOD if i % 2 else BONE,
                10,
                2,
                up=Z,
                grain=0.28,
                facets=0.19,
                tint=lambda t, u, c: c * (0.79 + 0.36 * cos(u * 3) + 0.23 * sin(t * 15)),
            )
            for d in [-1, 1]:
                bands.tube(
                    [(x + s * r * 0.36, y, z + d * r * 0.68, max(0.1, r * 0.138)) for x, y, z, r, _ in path],
                    0xA84D47 if i % 2 else 0xD3C6B2,
                    5,
                    2,
                )
            # Frayed harness. Lash each stay to its neighbour through
            # copper rings, keeping the lower end free to overlap the net.
            for j in (2, 6):
                x, y, z0, w, _ = path[j]
                pos = V((x + s * w * 0.71, y, z0))
                bands.torus(pos, Y * 5.1, Z * 6.2, 1.44, 0xAE8351, n=11, sides=4, joint=tail)
                if previous:
                    prev = V(previous[j - 1][:3]) + X * s * 5
                    mid = pos.lerp(prev, 0.56) + V((s * 16, 15, 1))
                    bands.tube([(*prev, 2.16), (*mid, 1.9), (*pos, 2.08)], 0x35272A, 6, 3)
            if i % 2:
                for n in (-1, 0, 1):
                    tangle = []
                    for j, (x, y, z0, w, d) in enumerate(path):
                        d = n * (w * 1.12 + sin(j * 2.72 + i) * 6)
                        p = V((x + s * w * 0.49, y + rand(-3, 1), z0 + d))
                        tangle.append((*p, rand(1.83, 3.8)))
                    p = V(tangle[-1][:3])
                    tangle.extend([(*(p + V((s * 7, 22, 25))), 1.62), (*(p + V((s * 4, 43, 68))), 0.09)])
                    bands.tube(tangle, 0x6D2630, 5, 2)
            for j in [3, 6, 8]:
                x, y, z0, w, _ = path[j]
                bands.oval((x + s * w * 0.61, y, z0), (2.6, 2.6, 2.6), GILT, 7)
            if previous is not None:
                for j in [4, 6]:
                    p = V(path[j][:3])
                    q = V(previous[j - 2][:3])
                    bands.tube(
                        [(*p, 1.7), (*((p + q) * 0.5 + V((s * 8, 19, 2))), 1.4), (*q, 1.69)], CORD, 5, 3
                    )
            previous = path
        for i in range(57):
            group = i % 4
            z = [565, 757, 951, 1117][group] + rand(-37, 63)
            a = at(z)
            d = rand(0.18, 1)
            if group == 0:
                p = V((s * rand(5, 48), 460 + rand(-6, 4), z))
            else:
                p = hide(a, d, rand(-21, -14))
                p.x *= s
            length = rand(115, 334)
            depth = rand(93, 243) if not group else rand(59, 188)
            q = V((s * rand(-19, 52), min(728, p.y + depth), z + length))
            if i % 9 == 0:
                q.y -= 103
            root = "TrawlRear" if group == 3 else "Trawl"
            attach = "Peduncle" if group == 3 else "Root"

            def drift(v, attach=attach, root=root, z=z, end=q.z):
                return span(attach, root, ramp(v.z, z + 6, end - 30))

            path = []
            for j in range(8):
                t = j / 7
                pos = p.lerp(q, t)
                pos.x += s * 34 * sin(pi * t) + rand(-3, 3)
                pos.y += sin(pi * t) * (42 + 7 * sin(t * 4 + i)) + sin(t * 11 + i) * 5
                width = (0.49 if i % 5 == 0 else 1) * rand(2.6, 5.3) * ((1 - t) ** 1.18) + 0.13
                path.append((*pos, width, width * 0.63))
            reins.tube(
                path,
                rng.choice((BLOOD, 0xA32535, 0x741A2A, 0x9E1A2F, 0x87B7BD, 0xA3CCCA)),
                5,
                2,
                up=Y,
                joint=drift,
                grain=0.35,
                twist=3.8,
            )
    for i in range(18):
        z = 1094 + i * 18
        p = hide(at(z), -pi / 2, -2)
        height = rand(7, 25)
        skin.leaf(
            [p, p + V((0, -height * 0.64, 9)), p + V((0, -height, 24))],
            [5, 6, 0.02],
            Y,
            0x812331 if i % 4 else 0x553435,
            thickness=0.56,
        )

    # Lapstrake hull. Every course wraps around the same continuous keel.
    # Columns give station, rail, beam, total moulded depth.
    hull = [
        (500, 212, 0.12, 1),
        (513, 221, 14, 35),
        (545, 241, 47, 65),
        (592, 249, 72, 69),
        (681, 255, 90, 68),
        (782, 259, 95, 69),
        (883, 270, 96, 63),
        (986, 283, 88, 56),
        (1084, 288, 70, 50),
        (1137, 282, 42, 52),
        (1157, 273, 11, 40),
    ]
    line = spline(hull, 4)

    def plank(a, s, t):
        z, y, w, h = a
        return V((s * w * (1 - t * t * 0.94), y + t * h, z + (20 if z < 650 else -16 if z > 1100 else 0) * t))

    for s, k in SIDES:
        for j in range(6):
            t = (j + 0.5) / 6
            planks = [(*plank(a, s, t), max(0.5, a[3] * 0.119), 3 + 3 * t) for a in line]
            ship.tube(
                planks,
                0x493329 if j % 2 else 0x644639,
                8,
                1,
                up=Y,
                grain=0.38,
                twist=0.13,
                tint=lambda t, u, c: c * (0.93 + 0.39 * cos(3 * u)),
            )
            ship.tube([(*(plank(a, s, t + 0.058) + X * s * 3.9), 1.5) for a in line], 0x301F21, 5, 1)
        for y, w, c in [(-11, 2.25, GILT), (-1, 4.48, OAK), (4, 1.87, 0xDEAF71), (18, 2.5, GILT)]:
            brass.tube([(*(plank(a, s, 0) + Y * y), w) for a in line], c, 7, 1, grain=0.28)
        for j, a in enumerate(line[2:-1]):
            p = plank(a, s, 0)
            if j % 2 == 0:
                ship.rod(p + Y * 13, p - Y * (17 if j % 4 else 24), 3.25, OAK, 2.36, 7)
                brass.oval(p - Y * 17, (2.8, 3.7, 2.8), GILT, 7)
            if j % 3 == 0:
                ship.tube(
                    [
                        (*(plank(a, s, t) + X * s * 5), 3.4 if t < 0.6 else 2)
                        for t in [0, 0.25, 0.57, 0.83, 1]
                    ],
                    0x352722,
                    6,
                    2,
                    up=Z,
                )
                for t in [0.13, 0.37]:
                    brass.oval(plank(a, s, t) + X * s * 9, (1.7, 2.2, 2.2), GILT, 7)
        prev = None
        for z in [540, 611, 712, 765, 846, 913, 990, 1061, 1136]:
            station = min(line, key=lambda a: abs(a[0] - z))
            p = plank(station, s, 0.05)
            q = hide(at(z + 71), -0.39, 8)
            q.x *= s
            rope.tube([(*p, 2.4), (*(p + V((s * 21, 53, 15))), 1.92), (*q, 1.64)], CORD, 5, 4)
            if prev is not None:
                rope.tube(
                    [(*p, 1.8), (*((p + prev) * 0.5 + V((s * 23, rand(29, 71), 8))), 1.42), (*prev, 1.8)],
                    CORD,
                    5,
                    4,
                )
            prev = p
    for a, b in pairwise(line):
        ship.panel([plank(a, 1, 0), plank(b, 1, 0), plank(b, -1, 0), plank(a, -1, 0)], 0x4A352B)
    ship.tube(
        [
            (0, 294, 538, 6),
            (0, 244, 511, 9),
            (0, 213, 501, 8),
            (0, 199, 512, 7),
            (0, 199, 530, 6),
            (0, 205, 544, 2),
        ],
        OAK,
        10,
        3,
        grain=0.31,
    )
    brass.tube(
        [(0, 283, 530, 2), (0, 243, 504, 3), (0, 212, 495, 3), (0, 194, 510, 2.5), (0, 195, 533, 1.1)],
        GILT,
        7,
        2,
    )
    for s, k in SIDES:
        brass.oval((s * 6, 199, 513), (3, 3, 3), 0xF3C571, 8)
    for idx, (z, h, f) in enumerate([(794, 201, 1), (1069, 149, 0.72)]):
        a = min(line, key=lambda a: abs(a[0] - z))
        base = V((0, a[1] + 11, z))
        top = base + V((0, -h, h * 0.31))
        mast = "Pennant" + str(idx)
        end = "Ribbon" + str(idx)
        m.bone(mast, top + Y * 46, top + Z * 128 + Y * 46)
        m.bone(end, top + Z * 128 + Y * 46, top + Z * 256 + Y * 46, mast)
        ship.rod(base, top, 7.85 * f, OAK, 2.67 * f, 10)
        for j in range(6):
            pos = base.lerp(top, 0.11 + j * 0.157)
            brass.torus(pos, X * (7.3 - j * 0.79) * f, Z * (7.3 - j * 0.79) * f, 1.65, GILT, n=12, sides=5)
        for s, k in SIDES:
            for step in [-12, -5, -3, 6, 12]:
                index = line.index(a) + step
                if index < 1 or index >= len(line):
                    continue
                p = plank(line[index], s, 0)
                q = base.lerp(top, 0.71 if abs(step) < 5 else 0.88)
                rope.tube(
                    [(*p, 1.43), (*(p.lerp(q, 0.5) + Y * 12 + X * s * 6), 1.06), (*q, 1.42)], CORD, 5, 3
                )

        # A ragged banner made of billowing strips with real holes in
        # the trailing edge. The first column stays secured to the mast.
        def flag(p, top=top, f=f, mast=mast, end=end):
            d = (p.z - top.z) / f
            return span("Root", mast, ramp(d, 0, 64)) if d < 73 else span(mast, end, ramp(d, 73, 182))

        lengths = (
            [271, 186, 146, 201, 118, 105, 167, 142, 101, 85, 148, 123, 212]
            if not idx
            else [223, 174, 192, 129, 158, 94, 111, 87, 155, 167, 135, 204, 251]
        )

        def cloth(j, i, top=top, f=f, lengths=lengths):
            v = j / len(lengths)
            z = i * 6.1
            flutter = sin(i * 0.412 + j * 0.33 + idx * 1.8) * min(1, i / 7)
            return (
                top
                + V(
                    (
                        (sin(z * 0.039 - v * 3) * 13 + flutter * 5) * min(1, i / 3),
                        45
                        + v * 93
                        - v * 24 * ramp(i, 0, 15)
                        + flutter * (5 + i * 0.19)
                        + 9 * sin(0.15 * i + idx) * ramp(i, 7, 24),
                        z - (45 + v * 93) * 0.31,
                    )
                )
                * f
            )

        for s, k in SIDES:
            # Small triangular headsails flank the first stay. Their corners
            # are still tied to the shrouds when the rest of the cloth tears.
            rows = []
            for j in range(13):
                v = j / 12
                row = []
                for i in range(15):
                    u = i / 14
                    p = (
                        top
                        + V(
                            (
                                s * (4 + u * (54 + 34 * v)),
                                44 + 66 * v + 21 * u * v - 5 * u,
                                12 + 124 * u - 37 * v + sin(v * 6.12 + u * 2) * 9,
                            )
                        )
                        * f
                    )
                    if i > 11:
                        p.x += s * rand(-14, 12) * f
                    row.append(sails.point(p, 0x84182C, rand(0.54, 1.32), flag))
                rows.append(row)
            sails.rings(rows, True, seal=False, close=False)
        for j, length in enumerate(lengths):
            prev = None
            for i in range(round(length / 6)):
                row = []
                for v in [j, j + 0.5, j + 1]:
                    p = cloth(v, i)
                    row.append(
                        sails.point(
                            p, rng.choice((0xB02F3E, 0x94223A, 0x8A172A, 0x741D2C)), rand(0.67, 1.29), flag
                        )
                    )
                torn = (i - 13) ** 2 / (7 if idx else 12) + (j - (6 if idx else 4)) ** 2 / 3.3 < 1 or (
                    i - 18
                ) ** 2 + (j - 9) ** 2 < 2.8
                if (
                    prev
                    and not torn
                    and (
                        i < 5
                        or i * 6 > length - 34
                        or j in (0, 12)
                        or 6 * i > min(lengths[j - 1], lengths[j + 1]) - 10
                        or rand(0, 1) > 0.056
                    )
                ):
                    sails.join(prev, row, True, close=False)
                prev = row
            if j % 3 == 0 or j == 11:
                border = [
                    (*cloth(j + 0.22, i), max(0.07, 1.23 - 0.026 * i))
                    for i in range(1, round(length / 6) + 9)
                ]
                sails.tube(border, 0x9E5141, 4, 1, joint=flag)
            if j % 2 == 0:
                sails.tube(
                    [(*cloth(j, i), max(0.1, 1.5 - 0.04 * i)) for i in range(round(length / 6) + 6)],
                    0x70142A,
                    5,
                    1,
                    joint=flag,
                )
        ship.rod(cloth(0, 0) - Z * 12, cloth(0, 17), 3.8, OAK, 1.7, 7, joint=flag)
    return m


def motion(a, t, charge, hit):
    a.move("Root", 0, 7.5 * sin(t) + 7 * charge + 9 * hit, 0)
    a.bend("Root", 2.1 * sin(t - 0.4) + 2 * charge + 2 * hit, 1.73 * cos(t), 1.96 * sin(t))
    a.bend("Jaw", 1.6 + 1.6 * cos(2 * t) + 12 * charge + 5 * hit)
    a.bend("Peduncle", 5.6 * sin(2 * t) + 12 * charge - 23 * hit, 4.8 * sin(t - 0.6))
    a.bend("Tail", 10.2 * sin(2 * t - 0.96) + 16 * charge - 36 * hit, 5.9 * sin(t - 1.2))
    a.bend("Flukes", 11 * sin(2 * t - 1.84) + 9 * charge - 24 * hit, 2 * sin(t), 6 * cos(t))
    a.bend("Trawl", 6.4 * sin(2 * t - 1.3) + 14 * hit, 0, 4 * sin(t - 0.4))
    a.bend("TrawlRear", 7 * sin(2 * t - 1.9) - 4 * charge + 14 * hit, 0, 4.5 * cos(t - 0.7))
    for s, k in SIDES:
        a.bend(
            "Shoulder" + k,
            5.6 * sin(t + s * 0.42) - 7 * charge + 13 * hit,
            s * (1.6 * sin(t) + 3 * charge),
            s * (-7 * sin(t - 0.45) - 11 * charge + 16 * hit),
        )
        a.bend(
            "Flipper" + k,
            6.3 * sin(t - 1) - 6 * charge + 9 * hit,
            0,
            s * (-9 * sin(t - 1.2) - 14 * charge + 19 * hit),
        )
    for i in range(2):
        a.bend("Pennant" + str(i), 3 * sin(4 * t + i) - 4 * hit, 7.3 * sin(3 * t + i))
        a.bend("Ribbon" + str(i), 5.7 * sin(4 * t + i - 1.8) + 5 * hit, 13.4 * sin(3 * t + i - 1.9))
