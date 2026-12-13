"""Fabricated pieces of the keeper's storm lamp. All dimensions are millimetres."""

from math import cos, hypot, pi, sin, tau

from form import (
    AXLE,
    DOWN,
    FLAME_BASE,
    GLASS_CENTRE,
    Atlas,
    Part,
    V,
    X,
    Y,
    Z,
    at,
    cubic,
    empty,
    row,
)


def chimney(iron, brass):
    # The cap is hollow. Two short straps support it clear of the chimney.
    iron.spin(
        [
            (1, 77.16),
            (5.2, 77.44),
            (8.5, 78.35),
            (10.9, 79.92, 0.63),
            (11.5, 81, 0.91),
            (11.5, 81.86),
            (10.92, 82.34, 0.66),
            (9.7, 82.36),
            (8.66, 81.17),
            (6.72, 80.58),
            (1, 79.55),
        ],
        n=42,
        caps=True,
    )
    brass.rim(11.25, 81.7, 0.38, n=44)
    for s in (-1, 1):
        iron.cable(
            [at(8.91 * s, 0, 81.67), at(8.68 * s, 0, 83.02), at(6.37 * s, 0, 87.91), at(6.15 * s, 0, 89.26)],
            1.5,
            n=8,
            squash=1.99,
            k=0.53,
        )
    iron.spin(
        [
            (1, 87.91),
            (7.2, 88.04),
            (12.53, 88.48),
            (18.18, 89.12),
            (22.68, 90.07, 0.33),
            (24.1, 90.93, 0.47),
            (24.58, 91.86, -0.67),
            (26.65, 92.04, 0.33),
            (38.45, 97.21, 0.28),
            (39.96, 97.63, 0.67),
            (40.88, 98.41, 0.86),
            (41.01, 99.49, 0.61),
            (40.54, 100.33, 0.41),
            (39.21, 100.76, -0.41),
            (38.1, 99.96),
            (28.83, 98.49),
            (1.03, 92.28),
        ],
        n=68,
        caps=True,
    )
    brass.rim(40.82, 98.66, 0.34, n=70)
    iron.spin(
        [
            (29.09, 98.21),
            (30.25, 99.1),
            (30.56, 100.79, 0.7),
            (30.23, 101.56, 0.3),
            (28.76, 101.56),
            (28, 100.15),
        ],
        closed=True,
        n=56,
    )
    # The first row is elongated. Every vent passes through the metal.
    iron.eyelets(29.86, 100.46, 113.61, 13, 11.32, 7.24, phase=0.235)
    # Leave an open annulus between the pierced cap and the inner flue.
    # A head-on view should read as a deep bore, even against a bright sky.
    iron.spin(
        [
            (18.6, 97.1),
            (19.31, 97.4),
            (19.41, 106.45, -0.9),
            (19.62, 115.48),
            (18.43, 115.56),
            (18.35, 100.31),
        ],
        n=36,
        closed=True,
    )
    iron.spin(
        [
            (28.06, 113.19),
            (29.93, 112.96, 0.43),
            (30.58, 113.77),
            (36.54, 115.71, 0.89),
            (37.38, 116.63, 0.49),
            (37.36, 117.32),
            (36.05, 118.1, -0.73),
            (35.97, 138.41),
            (36.4, 140.44),
            (36.53, 141.64, 0.48),
            (35.9, 142, -0.62),
            (36.75, 142.73),
            (43.36, 145.59, 0.72),
            (44.11, 146.52, 0.75),
            (44.06, 147.82, 0.75),
            (43.62, 148.44),
            (42.2, 148.61),
            (33.42, 147.28),
            (31.73, 142.24),
            (32.59, 117.72),
            (28.06, 115.4),
        ],
        closed=True,
        n=72,
    )
    brass.rim(37.18, 116.28, 0.36, n=64)
    brass.rim(43.8, 147.79, 0.43, n=70)
    row(brass, 8, 30.61, 93.79, 1.88, 1.14, 0.13, 11)
    row(brass, 9, 36, 122.4, 1.96, 0, 0.44, 12)
    row(brass, 12, 36.04, 138.6, 1.78, 0.05, 0.24, 11)
    iron.eyelets(32.63, 148.08, 161.56, 16, 7.2, 6.25, phase=0.174, alternate=True)
    iron.spin(
        [
            (30.93, 161.65),
            (32.54, 161.12, 0.71),
            (33.85, 161.78),
            (35.7, 162.63, 0.42),
            (36.47, 163.9, 0.81),
            (36.36, 164.87),
            (35.5, 165.54, 0.65),
            (33.69, 165.72, -0.72),
            (32.14, 166.85),
            (30.55, 166.65),
            (29.81, 165.24),
            (29.69, 159.72),
        ],
        closed=True,
        n=64,
    )
    brass.rim(36.41, 164.14, 0.38, n=64)


def fount(iron, brass):
    # A cupped gallery under the glass, kept dark behind the light.
    iron.spin(
        [
            (2, 238.58),
            (12, 238.64),
            (19.74, 239.92),
            (31.71, 239.18),
            (38.41, 238.1, 0.16),
            (42.96, 238.83, 0.65),
            (43.14, 239.48, 0.52),
            (40.67, 240.54),
            (36.26, 242.86),
            (33.55, 244.47, 0.52),
            (32.1, 245.17, 0.37),
            (30.2, 244.67),
            (2, 242.7),
        ],
        n=76,
        caps=True,
    )
    brass.rim(42.73, 239.29, 0.48, n=68)
    iron.eyelets(32.15, 244.1, 253, 16, 5.91, 3.79, 1.18, 0.117, True)
    iron.spin(
        [
            (30.61, 252.28),
            (32.64, 251.86, 0.4),
            (34.35, 252.64),
            (35.74, 252.93, 0.86),
            (35.58, 253.85, -0.57),
            (38.83, 254.29),
            (44.21, 255.74),
            (50.31, 258.92),
            (55.92, 262.38),
            (58.44, 265.57, 0.52),
            (59.27, 266.09, 0.74),
            (59.03, 267.13, 0.18),
            (58.68, 267.48, -0.6),
            (58.6, 283.08),
            (58.3, 285.05, 0.45),
            (57.67, 286.39, -0.68),
            (54.06, 286.25),
            (54.37, 268.32),
            (41.38, 258.03),
            (30.01, 255.33),
        ],
        closed=True,
        n=80,
    )
    row(brass, 10, 48.8, 258.23, 4.2, 1.035, -0.28, 18, seat=iron)
    brass.rim(59.01, 266.16, 0.38, n=74)
    # The rolled lower foot has sufficient depth to read from below.
    iron.spin(
        [
            (29, 284.9),
            (57.31, 284.93),
            (59.5, 286.43, -0.4),
            (61.71, 286.79),
            (66.4, 288.43, 0.68),
            (67.49, 289.36, 0.77),
            (67.9, 290.71, 0.37),
            (67.92, 308.58),
            (67.76, 310.86, 0.52),
            (66.41, 312.78, 0.53),
            (63.42, 313.7, 0.63),
            (57.53, 314),
            (55.81, 313.23),
            (54.08, 311.4, 0.41),
            (51.61, 309.07),
            (30, 309.15),
            (28.47, 306.72),
            (1.02, 306.53),
        ],
        n=88,
        caps=True,
    )
    iron.rim(52.02, 308.48, 1.28, n=68)
    brass.rim(67.46, 289.8, 0.43, n=84)
    brass.rim(66.99, 311.82, 0.34, n=80)
    # Wick cup and blackened crown, visible through the globe.
    brass.spin(
        [
            (2, 232.27),
            (8.4, 232.28),
            (9.68, 232.81),
            (10.13, 234.16),
            (10.76, 234.63),
            (11.15, 238.35),
            (10.44, 239.36),
            (2, 239.45),
        ],
        caps=True,
        n=36,
    )
    brass.rim(10.16, 233.8, 0.56, n=40)
    iron.spin(
        [
            (1.03, 229.42),
            (4.78, 229.66),
            (6.97, 230.02, 0.48),
            (7.61, 231.33),
            (7.19, 232.64),
            (2.57, 232.86),
        ],
        n=28,
        caps=True,
    )
    for j in range(3):
        brass.rim(10.44 + j * 0.17, 235.17 + 1.16 * j, 0.31, n=32)


def pipes(iron, brass):
    for s in (-1, 1):

        def point(x, h, depth=0, side=s):
            return (side * x, depth, h)

        # Stamped pressed-metal side arms, curled over at both ends.
        pts = cubic(
            point(32.68, 127.43),
            [
                (point(45.13, 126.21), point(53.86, 126.77), point(56.1, 140.74), 14),
                (point(58.72, 156.55), point(64.84, 202.86), point(66.93, 225.26), 22),
                (point(68.13, 238.44), point(63.73, 246.42), point(55.33, 251.11), 9),
                (point(52.44, 252.73), point(47.63, 254.57), point(43.91, 256.06), 4),
            ],
        )
        shoulder = len(iron.points)
        piping = len(brass.points)
        iron.cable(pts, 9.12, n=18, squash=0.865, k=0.71, u0=0.62 if s == 1 else 0.1)
        # Rolled longitudinal seams on both faces of the pressed pipe.
        for side in (-1, 1):
            rail = []
            for j, p in enumerate(pts):
                axis = (pts[min(len(pts) - 1, j + 1)] - pts[max(0, j - 1)]).normalized()
                rail.append(p + Y * (side * 6.49) + axis.cross(Y) * (s * 5.78))
            brass.cable(rail, 0.43, n=5)
        # Press a shallow seat into the outer wall of each elbow. The eye
        # must swing freely around the pin without cutting into the tube.
        for p in iron.points[shoulder:] + brass.points[piping:]:
            d = hypot(p.z + AXLE, p.y)
            x = s * p.x - 48.75
            if d < 24.1 and x > 0:
                t = min(1.0, (24.1 - d) / 16.6)
                p.x -= s * (x - x / hypot(1.0, x / 5.96)) * t * t * (3 - 2 * t)
        # Flared sockets meet the drum and top of the fount.
        for pt, axis in [
            (pts[0], (pts[1] - pts[0]).normalized()),
            (pts[-1], (pts[-2] - pts[-1]).normalized()),
        ]:
            iron.spin(
                [
                    (9.5, -3.23),
                    (11.45, -0.96, 0.46),
                    (11.91, 0.33, 0.73),
                    (11.82, 2.11),
                    (10.96, 2.81, 0.41),
                    (9.77, 3.39),
                    (9.25, 4.26),
                    (8.26, 4.23),
                    (8.08, -0.94),
                ],
                pt,
                axis,
                n=26,
                closed=True,
            )
            brass.rim(11.58, 1.93, 0.43, pt, axis, n=24)
        # A lug on the shoulder shares a true X axle with the bail's two eyes.
        lug = at(s * 51.32, 0, AXLE)
        iron.spin(
            [
                (4.2, -3.12),
                (6.82, -2.46, 0.63),
                (7.12, 0.42),
                (6.31, 2.76, 0.41),
                (4.21, 3.12),
                (3.42, 2.98),
                (3.42, -3.24),
            ],
            lug,
            s * X,
            24,
            True,
        )
        bolt = at(58 * s, 0, AXLE)
        brass.spin(
            [
                (3.24, -7.65),
                (3.24, 3.64),
                (6.89, 4.06),
                (7.34, 4.63),
                (7.39, 5.53),
                (6.93, 6.28),
                (4.44, 6.56),
                (4.34, 7.49),
                (3.1, 8.48),
                (1.23, 8.68),
            ],
            bolt,
            s * X,
            n=26,
            caps=True,
        )
        brass.spin([(3.74, 6.42), (3.93, 7.23), (3.86, 8.29), (3.07, 8.64)], bolt, s * X, n=6, caps=True)
        # Keeper hoops return into the lower crossing wires.
        collar = at(s * 66.7, 0, 225.4)
        brass.rim(10.04, 0, 1.07, collar, V((s * 0.07, 0, -1)), 28, 7)
        for front in (-1, 1):
            brass.cable(
                cubic(
                    point(57.05, 225.34, front * 1.07),
                    [
                        (
                            point(54.62, 225.6, front * 2.3),
                            point(53.12, 226.41, front * 2.74),
                            point(51.94, 231.6, front * 1.74),
                            5,
                        ),
                        (
                            point(50.68, 236.83, front * 1.19),
                            point(47.64, 236.97, front * 0.54),
                            point(44.81, 236.76, 0),
                            5,
                        ),
                    ],
                ),
                1.05,
                8,
                guide=Z,
            )
            brass.cable(
                cubic(
                    point(56.46, 193.47, front * 3.63),
                    [
                        (
                            point(52.91, 193.68, front * 1.61),
                            point(50.31, 197.87, front * 0.39),
                            point(48.88, 198.0, 0),
                            5,
                        )
                    ],
                ),
                0.86,
                7,
            )
    # Two continuous copper stays go all the way around the globe. At their
    # crossing the forward one clears the other by a full wire diameter.
    for i, s in enumerate((-1, 1)):
        path = []
        for j in range(65):
            a = tau * j / 64
            h = 217.39 + 19.36 * s * sin(a)
            radius = 50.82 + 0.12 * cos(a * 2) - 0.0094 * (h - 211.9) ** 2 + i * 2.21 * cos(a) ** 2
            path.append(at(radius * sin(a), radius * cos(a), h))
        brass.cable(path, 1.02, 8, cap=False, guide=Z)


# The keeper grips the ascending left side of the bow, just below the
# crown. Store the actual socket on the object so the rig can read it.
CONTACT_X = -54.0
CONTACT_H = 51.0
CONTACT_SLOPE = 1.345


def socket(x, front=0.0, sag=0.0):
    # x follows the straight part of the bail. The compressed leather has
    # the same shallow arc as the four cupped fingers of the fitted hand.
    c, s = cos(CONTACT_SLOPE), sin(CONTACT_SLOPE)
    return at(CONTACT_X + c * x + s * sag, front, CONTACT_H - s * x + c * sag)


def carry(grip, wire):
    def droop(x):
        return 4.14 * (x / 52) ** 2

    for s in (-1, 1):
        wire.rim(7.09, 0, 2.72, at(s * 58.07, 0, AXLE), s * X, n=28, section=10)
        wire.spin(
            [(2.38, 0), (3.07, 0.32), (3.44, 1.85), (3.41, 3.35), (3.14, 4.83), (2.31, 5.12)],
            at(58.07 * s, 0, 113.74),
            DOWN,
            14,
            caps=True,
        )
        axis = (socket(40 * s, 0, droop(40)) - socket(38 * s, 0, droop(38))).normalized()
        wire.spin(
            [
                (7.84, -0.38),
                (8.11, 0.13),
                (8.22, 1.31),
                (7.98, 2.11),
                (6.04, 2.42),
                (4.13, 3.22),
                (3.05, 3.44),
            ],
            socket(39.13 * s, 0, droop(39.13)),
            axis,
            n=24,
            caps=True,
        )
    a = socket(-44, 0, droop(44))
    b = socket(44, 0, droop(44))
    left = cubic(
        (-58.07, 0, 116.52),
        [
            ((-58.07, 0, 107.2), (a.x - 0.9, 0, -a.z + 8.4), (a.x, 0, -a.z), 14),
        ],
    )
    top = cubic(
        (b.x, 0, -b.z),
        [
            ((b.x + 6.1, 0, -b.z - 15.87), (-22.5, 0, -21.21), (-0.92, 0, -21.21), 16),
            ((36.42, 0, -21.21), (58.09, 0, 7.7), (58.09, 0, 50.24), 20),
            ((58.09, 0, 68.51), (58.07, 0, 95.4), (58.07, 0, 116.52), 12),
        ],
    )
    bar = [socket(x, 0, droop(x)) for x in range(-42, 44, 2)]
    wire.cable(left + bar + top, 3.05, n=16)

    xs = [-40, -39.66, -38.41] + [i * 3.1 for i in range(-12, 13)] + [38.41, 39.66, 40]
    radii = [min(9, 7.31 + (40 - abs(x)) * 0.72) for x in xs]
    grip.cable([socket(x, 0, droop(x)) for x in xs], radii, n=24, along=True)
    for s in (-1, 1):
        pts = [socket(s * x, 0, droop(x)) for x in (33.82, 34.38, 35.81, 36.5)]
        grip.cable(pts, [8.98, 9.28, 9.27, 8.91], 22, cap=False)
    grip.cable([socket(x, 7.96, droop(x) + 4.15) for x in xs[2:-2]], 0.64, n=6)
    for j in range(19):
        x = -35.1 + j * 3.77
        wire.cable(
            [
                socket(x, 8.21, droop(x) + 3.02),
                socket(x + 0.69, 8.82, droop(x) + 4.17),
                socket(x + 1.11, 7.29, droop(x) + 5.5),
            ],
            0.244,
            n=5,
        )


def glasswork(glass):
    # Curved, overlapping sections of the illuminated air. Each faces the
    # burner from the opposite side of the wick. The feathered falloff is
    # part of the glass texture so the mesh remains one transparent draw.
    for i in range(19):
        angle = tau * i / 19 + 0.119
        direction = at(cos(angle), sin(angle))
        across = at(-sin(angle), cos(angle))
        previous = []
        for j in range(8):
            t = j / 7
            ring = []
            for k in range(9):
                u = (k - 4) / 4
                # The glow must fit inside the throat and bottom bulge even
                # when inspected in an untextured clay render.
                radius = (33.1, 38.5, 41.47, 43.08, 44.4, 44.43, 41.64, 31.12)[j]
                bend = 0.24 + 5.8 * u * u + 0.21 * sin(8 * t + angle)
                ring.append(glass.vert(across * radius * u - direction * bend + DOWN * (171 + 67.41 * t)))
            if j:
                uv = lambda k, t: (0.003 + 0.994 * k / 8, 0.675 + 0.319 * t / 7)
                for k in range(8):
                    glass.face(
                        [previous[k], previous[k + 1], ring[k + 1], ring[k]],
                        [uv(k, j - 1), uv(k + 1, j - 1), uv(k + 1, j), uv(k, j)],
                    )
            previous = ring

    outer = [
        (31.01, 164.51),
        (32.95, 166.86),
        (35.77, 169.43),
        (38.97, 173.4),
        (41.46, 177.95),
        (43.38, 182.97),
        (45.04, 188.93),
        (46.46, 195.72),
        (47.43, 203.07),
        (47.77, 209.47),
        (47.74, 215.51),
        (46.98, 221.41),
        (45.6, 226.53),
        (43.39, 230.71),
        (40.27, 234.47),
        (37.46, 237.12),
        (34.12, 239.3),
        (30.28, 240.02),
    ]
    inner = [(r - 1.63, h) for r, h in reversed(outer)]
    section = outer + [(29.4, 240.53)] + inner + [(29.89, 164.15)]
    glass.spin(
        section, closed=True, n=80, vmap=[(h - 163) / 78 * (320 / 480) for _, h in section + [section[0]]]
    )


def flame(wick):
    # The tip bows away from the small secondary tongues; all skins taper
    # continuously into the burner rather than facing the camera.
    rings = []
    for offset, radius, peak, drift, n in [
        (0, 6.89, 178.91, 1.38, 22),
        (4.7, 3.56, 197.9, -0.88, 12),
        (-4.8, 3.71, 201.23, -1.42, 12),
    ]:
        rings.clear()
        for k in range(21):
            t = k / 20
            h = peak + (232.97 - peak) * t
            r = radius * (0.004 + 0.57 * sin(pi * t**2.11) ** 1.94 + 0.36 * t + 0.27 * sin(pi * t) ** 1.98)
            c = at(
                offset * (1.33 - 0.68 * t) + drift * sin(7.11 * t + 0.43) * (0.93 - 0.31 * t),
                0.97 * sin(7.93 * t + 2.21) + offset * 0.42,
                h,
            )
            rings.append(
                [
                    wick.vert(
                        c
                        + at(
                            cos(j * tau / n) * r * (1 + 0.21 * sin(3 * j * tau / n + 7 * t)),
                            sin(j * tau / n) * r * 0.76,
                        )
                    )
                    for j in range(n)
                ]
            )
            if k:
                wick.bridge(rings[-2], rings[-1], lambda j, u, k=k, n=n: (j / n, (k - 1 + u) / 20))
        wick.disk(rings[0], True, 0.01)
        wick.disk(rings[-1], False, 0.977)


def construct():
    atlas = Atlas()
    parts = [
        Part("Iron", "Iron", atlas),
        Part("Brass", "Brass"),
        Part("Grip", "Grip"),
        Part("BailMetal", "Brass"),
        Part("Glass", "Glass"),
        Part("Wick", "Wick"),
    ]
    iron, brass, grip, wire, glass, wick = parts
    chimney(iron, brass)
    fount(iron, brass)
    pipes(iron, brass)
    carry(grip, wire)
    glasswork(glass)
    flame(wick)
    return atlas, parts


def mount(parts, materials):
    root = empty("Lantern")
    root["hold_x_mm"] = CONTACT_X
    root["hold_y_mm"] = -CONTACT_H
    root["hold_angle"] = CONTACT_SLOPE
    bail = empty("Bail", root)
    cage = empty("Cage", root, at(h=AXLE))
    for part in parts:
        held = part.name in ["Grip", "BailMetal"]
        h = {"Wick": FLAME_BASE, "Glass": GLASS_CENTRE}.get(part.name, 0 if held else AXLE)
        part.bake(bail if held else cage, at(h=h), materials)
    return root
