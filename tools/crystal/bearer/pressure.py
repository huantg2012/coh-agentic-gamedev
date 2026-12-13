"""Drawn diving bell, riveted six-course salvage tank and its rope harness."""

from math import acos, cos, pi, sin, tau

from anatomy import sides
from casting import Cast, P, U, X, Y, Z, cable, catmull, frame, mix, ramp, rng
from mathutils import Vector as V

BELL = P(276, 735, 246)
VIEW = V((0.04, -1, -0.093)).normalized()
LID = P(412, 986, 146)
FOOT = P(346, 1048, 382)
SPAN = (LID - FOOT).length
DX, DY, AXIS = frame(LID - FOOT)
DR = "Drum"
HE = "Mask"


def drip(m, path, size, wt):
    path = catmull(path, 2)
    m.tube(
        path,
        [size * U(0.54, 1.4) * (1 - 0.8 * j / (len(path) - 1)) for j in range(len(path))],
        4,
        wt=wt,
        paint=lambda t: 0.42 + 0.34 * t,
        ripple=0.21,
    )
    if size > 0.86:
        i = len(path) // 3
        p = path[i]
        m.tube(
            [p, p + V((U(-2, 2), U(-2, 2), -5)), p + V((U(-3, 3), 1, -U(8, 16)))], [size, 0.54, 0.1], 4, wt=wt
        )


def braiding(m, points, size, wt=None, steps=4, strands=2):
    path = catmull(points, steps)
    # Continuous winding. A coarse central warp carries the silhouette at a distance.
    m.tube(path, size * 0.79, 5, wt=wt, ripple=0.135, twist=len(path) * 0.86, paint=0.66, tile=43)
    centre = []
    last = x = None
    for i, p in enumerate(path):
        axis = (path[min(len(path) - 1, i + 1)] - path[max(i - 1, 0)]).normalized()
        x, y, last = frame(axis, last.rotation_difference(axis) @ x if last is not None else None)
        centre.append((x, y))
    for j in range(strands):
        cord = []
        for i, (p, (x, y)) in enumerate(zip(path, centre)):
            angle = tau * j / strands + 0.98 * i
            cord.append(p + (x * cos(angle) + y * sin(angle)) * (size * U(0.64, 0.82)))
        m.tube(cord, size * 0.46, 3, wt=wt, tile=38, paint=U(0.58, 1))


def helmet():
    shell = Cast("Bell shell", "Helm", HE)
    copper = Cast("Bell courses", "Copper", HE)
    bolts = Cast("Clockwork", "Rivet", HE, smooth=False)
    blind = Cast("Bell void", "Tar", HE)
    teeth = Cast("Straining comb", "Ivory", HE)
    glass = Cast("Oculus", "Lens", HE)
    light = Cast("Candle", "Lumen", "Eye")
    fringe = Cast("Bell tassels", "Rope", HE)

    def around(a):
        return X * sin(a) - Y * cos(a)

    def casting(a, h, r):
        return (
            r
            + 0.61 * sin(8 * a + h * 0.044)
            + 0.57 * sin(15 * a - h * 0.024)
            + 0.36 * cos(25 * a + h * 0.172)
        )

    section = [
        (-55, 20, 0.19),
        (-51, 33, 0.29),
        (-44, 43, 0.47),
        (-28, 55.3, 0.61),
        (-15, 60.8, 0.7),
        (1, 62.1, 0.76),
        (17, 59.3, 0.87),
        (34, 51.7, 0.91),
        (46, 41, 0.96),
        (55, 28.1, 1),
        (59, 19, 1),
        (61, 8, 0.81),
    ]
    shell.lathe(BELL, Z, section, 56, cap=True, warp=casting, repeat=3)
    # The curved neck rests inside a recessed, corrugated flange.
    neck = Cast("Seal folds", "Tar", "Nape")
    sleeve0 = P(278, 769, 246)
    axis = (P(292, 837, 239) - sleeve0).normalized()
    collar = [
        (0, 37, 0.31),
        (14, 38, 0.37),
        (17, 39, 0.61),
        (21, 41, 0.46),
        (25, 38, 0.29),
        (31, 41, 0.73),
        (38, 39, 0.31),
        (47, 42, 0.67),
        (59, 43, 0.44),
        (79, 42, 0.39),
    ]
    neck.lathe(sleeve0, axis, collar, 32, warp=casting)
    for h, r in [(18, 39), (31, 41), (46, 42)]:
        copper.torus(sleeve0 + axis * h, axis, r, 1.64, n=30, sides=5, wt="Nape", tone=0.48)
    neck.build()
    # Edge lap and two narrow ribs cross the cast dome.
    for i in range(8):
        a = pi * i / 4 + 0.026
        seam = around(a)
        line = [BELL + seam * (r + 0.43) + Z * h for h, r, _ in section[1:]]
        shell.tube(line, 0.81, 5, paint=0.68)
        for j in (2, 5, 6, 7, 8):
            p = line[j]
            n = (p - BELL).normalized()
            bolts.rivet(p, n, 1.34 + U(-0.13, 0.13), n=6, tone=0.77)
    for height, r, metal in [(44.7, 42.3, shell), (56, 26, copper), (-43, 45.1, shell)]:
        metal.torus(BELL + Z * height, Z, r, 0.92, n=40, sides=4, tone=0.59)
    for i in range(8):
        a = pi * (i + 0.5) / 4
        n = around(a)
        for h, r in [(-22, 58.6), (22, 57.9)]:
            p = BELL + r * n + Z * h
            bolts.rivet(p, (p - BELL).normalized(), 1.38, n=6, tone=0.62)
    for j in range(2):
        # Riveted repair plates follow the same cast shell instead of standing proud.
        a0 = -2.78 + j * 3.72
        patch = [(h, r + 1.24, tone * 0.81) for h, r, tone in section[6:10]]
        copper.lathe(BELL, Z, patch, 8, repeat=0.51, start=a0, arc=0.46, warp=casting)
        for a in (a0 + 0.051, a0 + 0.41):
            for h, r in [(20, 59.14), (50, 36.11)]:
                p = BELL + (X * cos(a) + Y * sin(a)) * r + Z * h
                bolts.rivet(p, (p - BELL).normalized(), 1.72, tone=0.72)
    for i in range(3):
        direction = (
            Z if i == 0 else (Z * 0.66 + around(-1.95) * 0.81).normalized() if i == 1 else around(pi / 2)
        )
        o = BELL + direction * 59
        rad = 10.2 if i == 0 else 8.4
        copper.lathe(
            o,
            direction,
            [
                (-4, rad * 1.45, 0.36),
                (2, rad * 1.37, 0.54),
                (3, rad * 1.30, 0.81),
                (4, rad * 0.81, 0.53),
                (10, rad * 0.82, 0.57),
                (10.3, rad * 1.2, 0.83),
                (14, rad * 1.19, 0.94),
                (15, rad, 1),
            ],
            16,
            cap=True,
        )
        shell.rivet(o + direction * 15, direction, rad * 0.64, n=9, tone=0.73)
    belt0 = BELL - Z * 6.4
    shell.lathe(belt0, Z, [(-8, 61, 0.33), (-7, 63, 0.42), (6, 64, 0.51), (8, 60, 0.31)], 48)
    copper.lathe(belt0, Z, [(-6.2, 63, 0.52), (-5.6, 64.6, 0.78), (5.6, 64.9, 0.84), (6.2, 63.5, 0.64)], 52)
    for j in range(16):
        a = tau * j / 16
        n = around(a)
        if abs(j) > 1 and j != 15:
            p = belt0 + n * 64.7
            bolts.rivet(p, n, 2.2, n=7)
        if j in (2, 4, 12, 14):
            p = belt0 + n * 65
            shell.lathe(
                p,
                n,
                [(-2, 8.1, 0.36), (2, 9.3, 0.53), (4, 8.8, 0.7), (4.5, 4.1, 0.54), (8, 4.1, 0.83)],
                16,
                cap=True,
            )
            copper.torus(p + n * 4, n, 8, 0.94, n=16, sides=4)
            bolts.rivet(p + n * 8, n, 4.7, n=8)
    # Deep porthole. Nested retaining plates, polar lens facets and the wick.
    centre = BELL + VIEW * 57
    x, y, f = frame(VIEW)
    copper.lathe(
        centre,
        f,
        [
            (-4, 31.7, 0.39),
            (3, 31.6, 0.67),
            (5.6, 30, 0.91),
            (6, 23.7, 0.81),
            (9.1, 23.6, 0.73),
            (10.3, 22.8, 1),
            (10.3, 20, 0.75),
            (8.5, 18.3, 0.37),
        ],
        48,
    )
    for h, r, d in [(6, 29.95, 0.81), (10, 21.1, 0.82)]:
        bolts.torus(centre + f * h, f, r, d, n=40, sides=4, tone=0.81)
    for j in range(16):
        a = tau * j / 16
        n = x * cos(a) + y * sin(a)
        bolts.rivet(centre + f * 6.1 + n * 26.52, f, 1.69, n=7)
    blind.lathe(centre, f, [(5.0, 20), (8.7, 19.8), (9.3, 18.64), (8.0, 17.8)], 40, cap=True)
    # The glass itself curves across the aperture, with a bevel at the lip.
    before = None
    for j, (r, h, tone) in enumerate(
        [
            (18.23, 9.02, 0.21),
            (17.7, 10.71, 0.36),
            (15, 13.6, 0.48),
            (12, 15.4, 0.65),
            (9, 16.8, 0.71),
            (7.1, 17.52, 0.89),
            (4, 18.4, 1),
            (1.43, 18.8, 1),
        ]
    ):
        ring = []
        for i in range(40):
            a = tau * i / 40
            p = centre + (x * cos(a) + y * sin(a)) * r + f * h
            lum = tone * (0.74 + 0.19 * sin(a * 9 + j * 0.39) + 0.15 * sin(a * 15) + 0.11 * cos(a * 18.4))
            ring.append(glass.v(p, (0.5 + 0.496 * r / 18.3 * cos(a), 0.5 + 0.496 * r / 18.3 * sin(a)), lum))
        if before:
            glass.link(before, ring, 0)
        before = ring
    glass.face(*before)
    light.lathe(centre, f, [(18.41, 2.67), (19.33, 1.52), (20, 0.71)], 12, cap=True)
    for i in range(8):
        a = i * pi / 4
        d = x * cos(a) + y * sin(a)
        cross = f.cross(d)
        star = centre + f * 19
        reach = [6.87, 4.24, 8.73, 3.28, 5.13, 2.87, 10.37, 3.51][i]
        root = light.v(star - cross * 0.81)
        end = light.v(star + cross * 0.81)
        tip = light.v(star + d * reach - f * 0.13)
        light.face(root, tip, end)
    # Underside opens over a recessed, almost black cavity; long uneven strainers hang from a gum.
    centre = BELL - Y * 43 - Z * 39
    d = V((0, -0.72, -0.69)).normalized()
    x, y, d = frame(d)
    blind.tube(
        [centre - d * 14, centre - d * 7, centre + d * 6, centre + d * 14],
        [20, 30, 30.5, 24],
        22,
        hint=x,
        flat=0.49,
    )
    arch = []
    for i in range(21):
        a = i / 20 * pi
        arch.append(centre + d * 12 + x * cos(a) * 30 + y * sin(a) * 13)
    copper.tube(arch, 3.87, 8, paint=0.74)
    for i in range(1, len(arch), 2):
        bolts.rivet(arch[i] + d * 3, d, 1.6, n=6)
    for i in range(-5, 6):
        u = i / 5.5
        a = acos(u)
        p = centre + d * 12 + x * cos(a) * 29 + y * sin(a) * 8
        end = P(
            p.x + 315 + 1.5 - 2.7 * u, 715 + 3.4 * abs(u) + U(-2, 2), 345 - 37 * abs(u) ** 1.28 + U(-4, 4)
        )
        path = [p - d * 6, p, p.lerp(end, 0.19) - Y * 4.3, p.lerp(end, 0.64) - Y * 3.81, end]
        teeth.tube(
            path,
            [2.78, 2.45, 2.11, 1.41, 0.143],
            7,
            ripple=0.075,
            paint=lambda t: 0.24 + 0.56 * sin(t * 2.02),
        )
    for side, s in sides:
        bone = "Drip" + side
        p = belt0 + X * (s * 60) - Y * 21
        for i in range(6):
            q = p + X * U(-5, 4) + Y * U(-5, 7)
            l = [123, 176, 71, 106, 56, 91][i] * (1 if s > 0 else 0.81)
            path = [
                q,
                q + X * (s * 2.5) - Z * 19,
                q + V((3, 3, -l * 0.48)),
                q + V((-0.3, 6, -l * 0.79)),
                q + V((U(-3, 3), 5, -l)),
            ]
            drip(fringe, path, (1.64 if i == 0 else 1.09) * U(0.59, 1.12), bone)
        for a in [0.22, 0.33, 0.46, 0.56]:
            p = BELL + (X * (s * sin(a)) - Y * cos(a)) * 31 - Z * 46
            j = U(29, 89)
            drip(fringe, [p, p - Y * 4 - Z * 11, p - Y * 5 - Z * (j * 0.52), p - Z * j], U(0.56, 0.96), bone)
    for ob in (shell, copper, bolts, blind, teeth, glass, light, fringe):
        ob.build()


def tank():
    vessel = Cast("Boiler wall", "Tank", DR)
    hoop = Cast("Flanges", "Copper", DR)
    tin = Cast("Flange edge", "Helm", DR)
    bolts = Cast("Tank fasteners", "Rivet", DR, smooth=False)
    opening = Cast("Tank bore", "Tar", DR)
    threads = Cast("Tank fray", "Rope", "Wake")

    def around(a):
        return DX * cos(a) + DY * sin(a)

    def warp(a, h, r):
        return (
            r + 0.51 * sin(13 * a - 0.012 * h) + 0.49 * cos(7 * a - 0.021 * h) + 0.68 * sin(4 * a + h * 0.034)
        )

    sec = [
        (0, 45, 0.72),
        (3, 53, 0.4),
        (15, 54, 0.72),
        (38, 54.5, 0.5),
        (54, 54, 0.81),
        (94, 54.5, 1),
        (135, 55.1, 0.91),
        (179, 54.6, 0.96),
        (SPAN - 30, 54, 0.51),
        (SPAN - 6, 53, 0.72),
        (SPAN, 53, 0.96),
    ]
    vessel.lathe(FOOT, AXIS, sec, 56, warp=warp, repeat=3, canvas=181)
    opening.lathe(LID, AXIS, [(-27, 46, 0.41), (-18, 47, 0.56), (-3, 48, 0.76)], 40, reverse=True)
    opening.lathe(LID - AXIS * 24, AXIS, [(0, 47), (1, 47)], 40, cap=True)
    tin.lathe(FOOT, AXIS, [(-4, 44, 0.69), (-5, 46, 0.74), (-1, 51, 0.81), (6, 51, 0.51)], 40, cap=True)
    for r in (15, 27, 35):
        hoop.torus(FOOT - AXIS * 4, AXIS, r, 1.76, n=24, sides=4, tone=0.42)
    for i in range(6):
        n = around(tau * i / 6 + 0.22)
        cable(
            vessel,
            [FOOT + AXIS * h + n * (warp(tau * i / 6 + 0.22, h, r) + 0.27) for h, r, tone in sec],
            0.94,
            4,
            steps=1,
        )
        for h in (63, 92, 121, 156, 193):
            p = FOOT + AXIS * h + n * (warp(tau * i / 6 + 0.22, h, 54.5) + 0.4)
            bolts.rivet(p, n, 1.23, n=5, tone=0.66)
    for loc, sign, width in [(FOOT, -1, 37), (LID, 1, 29)]:
        p = loc - AXIS * width * sign
        d = AXIS * sign
        hoop.lathe(
            p,
            d,
            [
                (-2, 54, 0.36),
                (0, 56.6, 0.79),
                (3, 57.8, 0.81),
                (6, 56.6, 0.77),
                (width - 4, 56.7, 0.84),
                (width - 2, 58, 0.93),
                (width + 2, 57.6, 0.91),
                (width + 3, 54.3, 1),
                (width + 2, 49, 0.71),
                (width, 48, 0.41),
                (width - 6, 47, 0.27),
            ],
            48,
            repeat=3,
            canvas=109,
        )
        for h in (1.3, width):
            tin.torus(p + d * h, d, 57.7, 1.38, n=44, sides=5, tone=0.93)
            for i in range(21):
                n = around(i * tau / 21 + 0.1)
                bolts.rivet(
                    p + d * (h + (5.4 if h < 3 else -5.4)) + n * 56.65,
                    n,
                    U(1.57, 2.51),
                    n=7,
                    tone=U(0.46, 0.92),
                )
        if sign < 0:
            tin.torus(p - d * 4, d, 54.7, 1.64, n=48, sides=5, tone=0.76)
    for h in (59, SPAN - 58):
        p = FOOT + AXIS * h
        tin.lathe(
            p,
            AXIS,
            [(-4.1, 54.5, 0.43), (-3.2, 56.6, 0.73), (2.3, 56.7, 0.68), (3.78, 54.3, 0.31)],
            n=46,
            repeat=3,
        )
        hoop.torus(p + AXIS * 2.5, AXIS, 56.37, 0.74, n=40, sides=4, tone=0.61)
        for i in range(16):
            radial = around(i * tau / 16 + 0.17)
            bolts.rivet(p + radial * 56.3, radial, 1.78, n=6, tone=0.69)
    for i in range(18):
        a = tau * i / 18
        p = FOOT + around(a) * 56.4 + AXIS * 4.1
        t = U(19, 113)
        drip(
            threads,
            [p, p - Z * 11 + DX, p - Z * t * 0.56 + DX * 2, p - Z * t + DY * U(-4, 4)],
            U(0.69, 1.47),
            "Wake",
        )
    for i in range(7):
        a = -0.23 + U(-0.67, 0.51)
        p = LID + around(a) * 56 - AXIS * 15
        t = U(29, 116)
        drip(threads, [p, p + DX * 2 - Z * (t * 0.32), p + DX * 1.7 - Z * t], U(0.67, 1.5), "Lashing")
    # Loose cast-iron links sag from the last heavy hoop.
    for a, count in [(0, 13), (1.34, 8), (-1.46, 9)]:
        p = FOOT + around(a) * 57 + AXIS * 2
        tin.torus(p, around(a), 5.83, 1.31, n=12, sides=4, tone=0.6)
        for j in range(count):
            q = p - Z * (6.42 * j + 6) + DX * sin(0.41 * j)
            normal = around(a + 0.16 + pi / 2 * (j % 2))
            tin.torus(q, normal, 4.04, 0.95, n=9, sides=4, wt="Wake", tone=0.58)
    for ob in (vessel, hoop, tin, bolts, opening, threads):
        ob.build()


def mantle():
    hide = Cast("Migrating growth", "Skin", "Thorax")
    crust = Cast("Slipping mantle", "Scrim", "Thorax")
    shell = Cast("Oyster colonies", "Shell", "Thorax")
    dark = Cast("Shell interiors", "Tar", "Thorax")
    # Bent dorsal mantle rises over the compressed shoulders to meet the iron stand.
    sections = [
        (310, 871, 305, 41, 48),
        (300, 866, 265, 75, 81),
        (298, 873, 224, 83, 79),
        (299, 881, 198, 73, 76),
        (304, 893, 175, 63, 63),
        (316, 913, 149, 50, 49),
        (321, 927, 133, 37, 32),
        (320, 935, 125, 20, 14),
        (321, 939, 123, 8, 5),
    ]
    for k, m in enumerate([hide, crust]):
        last = None
        for j, (x, y, h, rx, ry) in enumerate(sections[k * 2 :]):
            ring = []
            for i in range(48):
                a = tau * i / 48
                inc = sin(a * 7 - 0.38 * j) + 0.58 * cos(a * 13 + 0.69 * j)
                dr = inc * (3.23 if not k else 4.1) + 2.1 * sin(18 * a + j * 0.43)
                u = 3.73 * k
                edge = (14 * cos(a * 4) + 16 * sin(a * 7 + 0.83) + 12 * sin(a * 13)) if k and j == 0 else 0
                p = P(x + (rx + dr + u) * sin(a), y - (ry + dr + u) * cos(a), h + edge)
                if k and j == 0:
                    p += V((-3 * sin(a), 3 * cos(a), -6))
                ring.append(m.v(p, (i / 16, j * 0.14), 0.63 + 0.15 * inc + 0.21 * j / 8))
            if last:
                m.link(last, ring, 3)
            last = ring
        m.face(*last)
    hide.build()
    crust_ob = crust.build()
    from relief import Surface

    skin = Surface(crust_ob)

    # Open, asymmetric limestone shells: growth has a lip, a throat and a displaced cap.
    def bloom(p, normal, r, wt):
        x, y, d = frame(normal)
        asym = U(0, tau)
        last = None
        for radius, height, bend, tone in [
            (0.38, -0.71, 0, 0.42),
            (0.79, -0.17, 0.31, 0.48),
            (1, 0.26, 0.44, 0.69),
            (0.87, 0.41, 0.33, 0.89),
            (0.71, 0.34, 0.18, 0.78),
            (0.39, 0.77, 0.09, 1),
            (0.31, 0.73, 0, 0.42),
        ]:
            ring = []
            for i in range(8):
                a = i * tau / 8
                w = (0.83 + 0.12 * cos(4 * a - asym) + 0.06 * sin(7 * a + asym) + 0.09 * U(0, 1)) * r
                q = (
                    p
                    + x * (cos(a) * w * radius + bend * r * 0.62)
                    + y * sin(a) * w * radius * 0.91
                    + d * (r * height + w * bend * sin(a))
                )
                ring.append(shell.v(q, (i / 8, height * 0.54), tone * U(0.62, 1), wt))
            if last:
                shell.link(last, ring)
            last = ring
        dark.tube([p + d * r * 0.36, p + d * r * 0.58], [r * 0.45, r * 0.35], 7, wt=wt)

    for a in range(37):
        x, y, h, rx, ry = sections[rng.randrange(3, 7)]
        angle = U(-2.76, 0.71)
        n = V((sin(angle), -cos(angle), 0.45)).normalized()
        p, f, _w = skin.sample(P(x, y, h + 3), n, max(rx, ry) + 18)
        bloom(p - f * 0.88, (f + n).normalized(), U(5.5, 14.2), "Thorax")
    for j in range(10):
        a = U(-1.3, -0.32)
        f = DX * cos(a) + DY * sin(a)
        p = FOOT + AXIS * U(61, 93) + f * 56
        bloom(p, (f + Z * U(-0.29, 0.13)).normalized(), U(7.2, 15.8), DR)
    for m in (shell, dark):
        m.build()
    fray = Cast("Sloughed shell", "Hem", "Thorax")
    slips = Cast("Shoulder scales", "Scrim", "Thorax")
    ties = Cast("Saddle fibres", "Rope", "Thorax")
    for j in range(20):
        a = j * tau / 20
        width = 0.269 + U(0.03, 0.19)
        tilt = U(-0.22, 0.29)
        extent = U(-41, 8)
        paths = []
        for k in range(7):
            t = k / 6
            x, y, h, rx, ry = sections[7 - k]
            row = []
            path = []
            for i in range(6):
                u = i / 5
                b = a + width * (u - 0.5) + tilt * t + 0.127 * sin(t * pi + j * 0.38)
                n = X * sin(b) - Y * cos(b)
                dr = 2.1 * sin(7 * b - 0.38 * (5 - k)) + 1.5 * cos(13 * b + 0.69 * (5 - k))
                extra = 3.13 * cos(3 * pi * u + 0.86 * t) + 3.07 * t + 3.1
                if k == 6:
                    extra -= 1
                    h0 = h + U(-20, 9) + extent
                else:
                    h0 = h + U(-3, 3) + extent * t * t * 0.71
                p = P(x, y, h0) + n * (rx + (ry - rx) * cos(b) ** 2 + dr + extra)
                path.append(p)
                row.append(slips.v(p, (j * 0.114 + u * 0.24, t * 0.81), U(0.59, 0.91)))
            if k:
                for i in range(5):
                    if k > 3 and rng.random() < 0.051:
                        continue
                    slips.face(last[i], row[i], row[i + 1], last[i + 1])
            last = row
            paths.append(path)
        for i in (0, 5):
            run = [p[i] for p in paths]
            fray.tube(run, 0.86, 4, ripple=0.21, paint=0.58)
        for i in range(2):
            p = paths[-2][rng.randrange(6)]
            end = U(18, 84)
            drip(
                ties,
                [p, p - Z * 11 + Y * 1.5, p - Z * end * 0.63, p - Z * end + X * 1.51],
                U(0.57, 1.3),
                "Thorax",
            )
    for m in (fray, slips, ties):
        m.build()


def rigging():
    hemp = Cast("Hawser", "Rope", "Harness")
    loose = Cast("Loose netting", "Rope", "Harness")
    iron = Cast("Lash eyes", "Helm", "Harness")

    def lift(a, h, r=58):
        return FOOT + AXIS * h + (DX * cos(a) + DY * sin(a)) * r

    # Two diagonal cinches pull into the back, with shorter lengths between them.
    for j in range(2):
        line = []
        for i in range(17):
            a = -pi * 0.61 + tau * i / 16
            h = 138 + (1 - 2 * j) * 71 * sin(a + 0.35) + 7 * cos(a * 2)
            line.append(lift(a, h, 57.46))
        braiding(hemp, line, 3.93, DR, 4)
        cable(loose, [p + AXIS * U(4, 7.6) for p in line], 1.48, 5, steps=2, wt=DR)
    for i in range(10):
        a = -pi * 0.68 + tau * i / 10
        path = []
        for j in range(7):
            t = j / 6
            b = a + 0.19 * sin(t * pi) + 0.16 * t
            h = 40 + t * (SPAN - 69)
            path.append(lift(b, h, 56.5 + U(0.25, 3.2)))
        cable(loose, path, U(0.74, 1.31), 4, steps=2, wt=DR, paint=0.59, ripple=0.14)
        path = [
            lift(a, 175),
            lift(a + 0.12, 134, 62),
            lift(a + 0.32, 122, 62),
            lift(a + 0.51, 134, 60),
            lift(a + 0.63, 177),
        ]
        cable(loose, path, 1.22, 4, steps=2, wt=DR, ripple=0.22)

    def bridge(p):
        h = 850 - p.z
        if h > 299:
            if p.y > 21:
                return mix("Pelvis", "Drum", ramp(p.y, 21, 50))
            return mix("Thorax", "Pelvis", ramp(h, 306, 379))
        return mix("Thorax", "Drum", ramp(p.y, -41, 17))

    from math import atan2

    from panels import waist

    for track in [
        [
            (255, 849, 174),
            (288, 851, 151),
            (325, 836, 173),
            (381, 853, 203),
            (420, 914, 247),
            (434, 978, 268),
            (409, 995, 313),
            (393, 980, 341),
            (371, 916, 361),
            (331, 850, 377),
        ],
        [
            (240, 882, 184),
            (257, 884, 163),
            (280, 914, 142),
            (304, 951, 131),
            (327, 979, 161),
            (333, 1013, 178),
            (343, 1057, 223),
            (366, 1091, 277),
            (414, 1046, 326),
            (412, 996, 339),
            (373, 918, 377),
        ],
        [
            (412, 1034, 298),
            (399, 991, 327),
            (376, 941, 339),
            (367, 904, 359),
            (352, 857, 375),
            (318, 840, 380),
            (291, 843, 384),
            (263, 858, 375),
            (247, 903, 359),
            (250, 959, 272),
            (252, 950, 211),
            (271, 941, 169),
            (300, 857, 150),
        ],
    ]:
        p = []
        for x, y, h in track:
            q = P(x, y, h)
            if h > 354 and y < 950:
                q = waist(atan2(x - 308, 918 - y), h, 2.83)
            p.append(q)
        braiding(hemp, p, 3.19, bridge, 5)
        p2 = [q + V((U(-2, 4), -2, U(-12, 4))) for q in p]
        cable(loose, p2, 1.62, 5, steps=3, wt=bridge, ripple=0.12)
        p3 = [q + V((U(-3, 5), -2, U(-6, 8))) for q in p]
        cable(loose, p3, 1.17, 5, steps=4, wt=bridge, ripple=0.19)
    for p, d in [(P(406, 989, 307), X), (P(306, 849, 158), -Y), (P(265, 944, 199), Y)]:
        iron.torus(p, d, 6.2, 2, n=15, sides=6)
    for i in range(9):
        p = P(U(399, 418), U(983, 1007), U(295, 320))
        l = U(54, 149)
        drip(
            loose,
            [p, p + V((5, 6, -18)), p + V((9, 9, -l * 0.47)), p + V((4, 4, -l))],
            U(0.76, 1.47),
            "Lashing",
        )
    # Heavy lashing at the lower right catches the thin ends into the loaded waist ring.
    for j in range(3):
        p = P(377 + U(-2, 2), 927 + U(-5, 5), 365 + U(-6, 5))
        iron.torus(p, X, 5.8 + j * 0.97, 1.51, n=13, sides=4, wt="Pelvis")
        end = P(368, 948 + j * 5, 383)
        braiding(
            hemp,
            [
                P(397, 990, 324),
                P(391, 969, 347),
                p,
                end,
                P(366, 958, 368),
                P(385, 977, 338),
                P(399, 997, 302),
            ],
            2.17,
            bridge,
            3,
        )
    for m in (hemp, loose, iron):
        m.build()


def build():
    helmet()
    tank()
    mantle()
    saddle()
    rigging()


def saddle():
    """Compressed pack saddle, ground into the back, bound to the lower ribs and mask."""

    from casting import parts
    from panels import waist
    from relief import Surface

    skin = Surface(next(m for m in parts if m.name == "Continuous body"))
    pad = Cast("Compressed saddle", "Scrim", "Thorax")
    vines = Cast("Binding roots", "Rope", "Thorax")
    brass = Cast("Harness keepers", "Copper", "Thorax")
    edge = Cast("Clasped ribs", "Hem", "Thorax")

    def harness(p):
        h = 850 - p.z
        q = ramp(p.y, -4, 64)
        f = ramp(h, 286, 371)
        return {"Thorax": (1 - q) * (1 - f), "Drum": q, "Pelvis": f * (1 - q)}

    course = [
        (318, 930, 160, 37, 35),
        (325, 932, 173, 52, 47),
        (322, 942, 194, 62, 51),
        (325, 951, 228, 67, 56),
        (326, 960, 256, 61, 52),
        (325, 964, 281, 59, 49),
        (324, 968, 314, 58, 47),
        (321, 970, 327, 53, 43),
        (322, 964, 346, 49, 37),
        (322, 961, 359, 36, 34),
        (325, 959, 368, 25, 27),
    ]
    guides = []
    last = []
    for j, (x, y, h, rx, ry) in enumerate(course):
        row = []
        path = []
        for i in range(34):
            a = tau * i / 34
            slope = sin(8 * a + 0.72 * j) + 0.48 * cos(12 * a - 0.46 * j)
            thick = slope * 3.52 + U(-1.8, 1.8)
            line = h + 2.6 * slope + 3.4 * sin(a * 3)
            p = P(x + sin(a) * (rx + thick), y - cos(a) * (ry + thick), line)
            row.append(pad.v(p, (i / 17, j * 0.094), 0.46 + 0.21 * slope, harness))
            path.append(p)
        if j:
            pad.link(last, row, 2, True)
        last = row
        guides.append(path)
    pad.face(*reversed(last))
    for i in (7, 9, 11, 23, 25, 28):
        p = [row[i] for row in guides]
        edge.tube(p, [U(1.61, 3.63) for _ in p], 6, wt=harness, ripple=0.21, paint=0.53)
    for side, s in sides:
        # Two twisted roots frame the corroded neck socket from the bell to the clavicles.
        def weld(p):
            return mix("Nape", "Thorax", ramp(p.y, -170, -91))

        for k in range(3):
            p = [
                P(276 + s * (47 + 4 * k), 754, 260 - 13 * k),
                P(281 + s * (55 + 2 * k), 773, 246 - 11 * k),
                P(289 + s * (52 + 3 * k), 790, 225 - 8 * k),
                P(294 + s * (49 + 4 * k), 802, 207 - 7 * k),
                P(305 + s * (57 + 3 * k), 843, 189 - 4 * k),
                P(303 + s * 41, 871, 177),
            ]
            guide = catmull(p, 3)
            edge.tube(guide, [U(2.49, 4.88) for _ in guide], 6, wt=weld, ripple=0.24, paint=0.59)
            if k == 0:
                braiding(vines, p, 1.86, weld, 3)
        p = P(279 + s * 54, 775, 237)
        brass.torus(p, X * s, 7.47, 1.64, n=13, sides=5, wt="Nape", tone=0.56)
        for k in range(2):
            run = []
            for i in range(11):
                t = i / 10
                h = 327 + 14 * k - 48 * t + 4.8 * sin(t * 3.61 + 0.43 * k)
                a = s * (0.18 + 1.79 * t)
                radial = X * sin(a) - Y * cos(a)
                q, n, _w = skin.sample(P(298, 885 + 0.4 * (h - 303), h), radial, 89)
                run.append(q + n * 1.26)
            run.extend(
                [
                    P(307 + s * 66, 937, 282 + k * 13),
                    P(318 + s * 59, 968, 263 + k * 21),
                    P(324 + s * 44, 997, 247 + k * 23),
                ]
            )
            cable(vines, run, 1.83, 5, steps=2, wt=harness, ripple=0.17, paint=0.54)
            cable(
                edge,
                [q + Z * U(-3.7, 2.1) + X * s * 1.71 for q in run],
                1.17,
                4,
                steps=2,
                wt=harness,
                ripple=0.22,
                paint=0.31,
            )
        for k in range(3):
            root = guides[2 + k][9 if s > 0 else 25]
            tip = waist(s * (1.69 + 0.16 * k), 369 - k * 2, 1.1)
            path = [root, root.lerp(tip, 0.31) + X * (5 * s), root.lerp(tip, 0.62) + X * (2 * s), tip]
            cable(vines, path, U(1.2, 2.3), 5, wt=harness, ripple=0.18, paint=0.59)
    for m in (pad, vines, brass, edge):
        m.build()
