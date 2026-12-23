"""缄声冠鹿. Measured from titan-stag-views-02/design.png, 1774 by 887."""

from math import cos, pi, sin
from random import Random

from sculpt import Model, V, X, Y, Z, lin, ramp, span, spline

BARK = 0x423036
IVORY = 0xE3C9AA
BONE = 0xA78471
ONYX = 0x261E32
MOSS = 0x77703A
AMBER = 0xCB994D
LILAC = 0xAE6EE4
SIDES = ((-1, ".R"), (1, ".L"))


def shape(title):
    m = Model("stag", title, 470, 821, 0.19, 230, 1548)
    rng = Random(118)
    rand = rng.uniform
    m.bone("Neck", (0, 465, 689), (0, 420, 545))
    m.bone("Visor", (0, 420, 545), (0, 526, 465), "Neck")
    m.bone("Crown", (0, 391, 519), (0, 281, 776), "Visor")
    m.bone("Crest", (0, 281, 776), (0, 206, 1044), "Crown")
    m.bone("Spine", (0, 477, 924), (0, 460, 1123))
    m.bone("Spire", (0, 460, 1123), (0, 450, 1375), "Spine")
    m.bone("Beard", (0, 538, 851), (0, 724, 866))
    for s, k in SIDES:
        m.bone("Ear" + k, (s * 32, 432, 514), (s * 104, 356, 618), "Visor")
        m.bone("Upper" + k, (s * 66, 505, 717), (s * 34, 554, 601))
        m.bone("Pastern" + k, (s * 34, 554, 601), (s * 25, 605, 646), "Upper" + k)
        m.bone("Hoof" + k, (s * 25, 605, 646), (s * 18, 653, 669), "Pastern" + k)
        m.bone("Tassel" + k, (s * 151, 255, 963), (s * 166, 356, 962), "Crest")

    def spine(p):
        if p.z < 1040:
            return span("Root", "Spine", ramp(p.z, 824, 1040))
        return span("Spine", "Spire", ramp(p.z, 1040, 1215))

    def mane(p):
        return span("Neck", "Root", ramp(p.z, 568, 726))

    def horn(p):
        return span("Crown", "Crest", ramp(p.z, 705, 874))

    core = m.part("01 · Hollow trunk", "wood", spine)
    jewel = m.part("02 · Open amethyst", "crystal", spine)
    rib = m.part("03 · Vertebrae and ribs", "ivory", spine)
    ivy = m.part("04 · Lichen and splinters", "skin", spine)
    root = m.part("05 · Hanging roots", "wood", spine)
    skull = m.part("06 · Carved visor", "ivory", "Visor")
    brow = m.part("07 · Ossified antlers", "ivory", horn)
    gem = m.part("08 · Crown vein", "crystal", horn)
    brass = m.part("09 · Solar dial", "bronze", "Visor")
    tear = m.part("10 · Dew glass", "jade")
    hooves = m.part("11 · Cloven feet", "skin")
    eye = m.part("12 · Amber pupils", "glass", "Visor")

    # Irregular triangular facets lie directly on the void between ribs.
    sections = [
        (592, 470, 8, 12),
        (651, 471, 69, 74),
        (741, 475, 95, 108),
        (815, 477, 105, 115),
        (910, 477, 99, 109),
        (1003, 471, 81, 92),
        (1092, 465, 61, 72),
        (1194, 456, 37, 44),
        (1311, 453, 13, 15),
        (1375, 450, 0.35, 0.6),
    ]

    def surface(a, theta, off=0):
        y, w, h = a[1:]
        return V(((w + off) * cos(theta), y + (h + off) * sin(theta), a[0]))

    def palette(p, t, u):
        light = 0.5 + 0.5 * sin(p.z * 0.093 + cos(6.4 * u + t * 14) * 2.1)
        if p.z < 736 or p.z > 1090 or sin(u) < -0.79 or sin(u) > 0.88:
            return lin(BARK) * (0.57 + 0.7 * light)
        return lin(0x2A1E37).lerp(lin(0x612579), light * 0.57)

    core.ellipsoid_loft(
        sections,
        0,
        n=32,
        steps=5,
        tone=palette,
        contour=lambda p, t, u: p + V((cos(u), sin(u), 0)) * rand(-2.5, 1.1),
    )
    samples = spline(sections, 6)
    for side in (0, pi):
        prev = None
        for j, sec in enumerate(samples[12:34]):
            row = []
            for i in range(12):
                theta = side + (-0.98 + i * 0.185 + rand(-0.069, 0.069)) * (1 if side == 0 else -1)
                p = surface(sec, theta, rand(1.1, 7))
                p.z += rand(-6.4, 6.4)
                shade = rng.choice((0x382638, 0x452751, 0x9447B7, 0x8846A2, 0x582676, 0x301938, 0x622C75))
                row.append(jewel.point(p, shade, rand(0.6, 1.23)))
            if prev:
                for i in range(11):
                    a, b, c, d = prev[i], prev[i + 1], row[i + 1], row[i]
                    jewel.face((a, b, c), reverse=side != 0)
                    jewel.face((a, c, d), reverse=side != 0)
            prev = row
        # Dark ledges break the void into two beds of crystal. Use broad
        # rough shelves at the extremities and a finer seam at the centre.
        lode = Random(34 if side == 0 else 845)
        for bank in (-0.93, -0.07, 0.92):
            picks = samples[11:36]
            strip = []
            vein = []
            for i, sec in enumerate(picks):
                a = bank + 0.1 * sin(i * 0.73 + bank) + lode.uniform(-0.06, 0.06)
                u = a if side == 0 else pi - a
                radius = lode.uniform(2.1, 6.6) * (0.71 if abs(bank) < 0.1 else 1.4)
                p = surface(sec, u, 6)
                strip.append((*p, radius, radius * 0.8))
                vein.append((*surface(sec, u + 0.052, 7.3), radius * 0.28))
                if i % 2 == 0:
                    pt = surface(sec, u + (0.22 if i % 4 else -0.23), 8)
                    core.leaf(
                        [p, p.lerp(pt, 0.56) + Z * 13, pt + Z * 33], [4, 6, 0.07], Y, 0x392437, thickness=0.8
                    )
            core.tube(strip, 0x382733, 6, 1, up=Y, facets=0.61, grain=0.37)
            jewel.tube(vein, 0xB27AE1, 5, 1, up=Y, facets=0.83, smooth=False)
        for _ in range(69):
            sec = rng.choice(samples[13:32])
            u = side + rand(-0.8, 0.8)
            p = surface(sec, u, rand(3, 7))
            q = p + V((cos(u) * rand(4, 10), sin(u) * 3, rand(4, 17)))
            jewel.rod(p, q, rand(2, 5), rng.choice((0xCA75FC, 0x7C368C, 0xEDB9FA)), 0.07, 4, smooth=False)

    # Each rib emerges as a broad ossified root at the dorsal seam,
    # curls around the geode and thins to a free, forward-facing point.
    for i, j in enumerate([11, 15, 19, 23, 27, 31, 35, 39, 43, 46]):
        sec = samples[j]
        z, _, w, _ = sec
        size = min(1, w / 82)
        for s, k in SIDES:
            path = []
            for u, shift, r, d in [
                (-1.57, -31, 10, 11),
                (-1.22, -9, 18, 12),
                (-0.77, 26, 13, 8),
                (-0.35, 40, 10, 8),
                (0.09, 40, 9, 7),
                (0.55, 23, 7, 6),
                (0.96, -6, 5, 4),
                (1.29, -41, 0.27, 0.27),
            ]:
                a = u if s == 1 else pi - u
                p = surface(sec, a, (11 if i < 5 else 6) * size)
                p.z += (shift + 5.6 * sin(u * 2.7 + i * 1.3 + s)) * size
                path.append((*p, r * size, d * size))
            rib.tube(
                path,
                IVORY if i < 6 else BONE,
                10,
                3,
                up=Z,
                twist=0.04,
                grain=0.28,
                facets=0.19,
                tint=lambda t, u, b: b * (0.93 + 0.31 * cos(u * 3) - 0.49 * ramp(t, 0.52, 1)),
            )
            # Chipped dorsal bosses and scattered lateral spurs.
            if i < 7:
                origin = V(path[2][:3])
                bone = V((s * 11, -13, 24)) * size
                for j in (0, 1):
                    q = origin + Z * (j * 9 - 4)
                    rib.leaf(
                        [q - X * (s * 6), q + bone * 0.32, q + bone * (1.1 - j * 0.38)],
                        [4, 6, 0.04],
                        Z,
                        0x926D5C if j else 0xCDB392,
                        thickness=0.65,
                    )
            for sign, c in ((-1, 0x765441), (1, 0xF1DEB8)):
                rib.tube(
                    [
                        (x + 2.9 * s * size, y, z + sign * w * 0.78, max(0.15, w * 0.107))
                        for x, y, z, w, h in path[:-1]
                    ],
                    c,
                    4,
                    2,
                    up=Z,
                )
            rib.leaf(
                [path[j][:3] for j in [0, 1, 2, 3]], [11 * size, 18 * size, 9 * size, 0.05], Z, BONE, steps=3
            )
    for i, sec in enumerate(samples[5:-2]):
        if i % 2:
            continue
        z, y, w, h = sec
        for side in (-1, 1):
            size = min(1, w / 48)
            p = surface(sec, pi / 2 * side)
            line = [p + V((0, side * a, b)) * size for a, b in [(-5, -15), (7, 8), (12, 24), (19, 41)]]
            core.leaf(
                line,
                [13 * size, 21 * size, 9 * size, 0.08],
                X,
                0x725348 if i % 4 else 0x4E3B3D,
                thickness=0.49,
            )
            rib.leaf(line, [3 * size, 4.3 * size, 2.5 * size, 0.05], X, 0xB49B80, thickness=2.6)
            for s, _ in SIDES:
                u = side * 0.98 if s > 0 else pi - side * 0.98
                p = surface(sec, u, 1.2)
                core.leaf(
                    [p, p + V((s * 5, side * 9, 15)) * size, p + V((s * 11, side * 22, 47)) * size],
                    [3, 10 * size, 0.02],
                    Y,
                    0x68504C,
                    thickness=0.75,
                )

    # Bark cable bundles converge under the belly.
    def root_joint(p):
        if p.z < 1020:
            return span("Root", "Beard", ramp(p.y, 551, 651))
        return spine(p)

    for _ in range(22):
        a = rng.randint(9, 23)
        path = []
        u = rand(0.99, 2.18)
        for j in range(a, 46, 3):
            p = surface(samples[j], u + sin(j * 0.38 + a) * 0.16, rand(-1, 9))
            path.append((*p, rand(1.8, 6) * (46 - j) / 31))
        core.tube(path, rng.choice((0x4D3535, 0x251928, 0x563D43)), 6, 2)

    def drip(path, pivot):
        root.tube(path, 0x342329, 5, 2, joint=pivot)
        p = V(path[-1][:3])
        tear.tube(
            [(*p, 0.12), (*(p + Y * 8), 2.35), (*(p + Y * 13), 1.43), (*(p + Y * 15), 0.1)],
            0x9EE6AC,
            6,
            1,
            joint=pivot,
            smooth=False,
        )

    for i in range(93):
        index = 18 if i == 0 else rng.randint(5, 43)
        sec = samples[index]
        u = 1.57 if i == 0 else rand(0.49, 2.65)
        p = surface(sec, u, -4)
        amount = max(0.09, 1 - abs(sec[0] - 852) / 390)
        h = 184 if i == 0 else rand(45, 177) * amount
        q = p + V((rand(-11, 11), h * 0.33, rand(-6, 16)))
        r = p + V((rand(-7, 7), h, rand(-3, 18)))
        path = [(*p, rand(2.8, 5.9)), (*q, 2.1), (*(r.lerp(q, 0.5) + Z * rand(-9, 11)), 1.22), (*r, 0.53)]
        if i % 3 == 0:
            drip(path, root_joint)
        else:
            root.tube(path, 0x37262E, 4, 2, joint=root_joint)
        if i % 5 == 0:
            v = surface(samples[min(index + 7, 47)], u, -1)
            root.tube(
                [(*p, 2), (*(p.lerp(v, 0.52) + Y * h * 0.66), 1.5), (*v, 1.8)], BARK, 5, 3, joint=root_joint
            )
    # Swept neck and detached bark mane.
    core.ellipsoid_loft(
        [(488, 433, 15, 20), (540, 424, 39, 38), (604, 430, 43, 41), (669, 457, 64, 64), (742, 471, 71, 85)],
        BARK,
        n=22,
        joint=mane,
    )
    for s, k in SIDES:
        for i in range(23):
            f = i / 22
            a = pi * (f - 0.5)
            x, y = cos(a), sin(a)
            line = [
                (s * x * w, cy + y * depth, z)
                for z, cy, w, depth in [
                    (518, 427, 33, 25),
                    (571, 425, 44, 42),
                    (633, 444, 52, 48),
                    (694, 448, 74, 73),
                    (rand(713, 799), 432, rand(91, 114), rand(79, 118)),
                ]
            ]
            core.tube(
                [(*v, r) for v, r in zip(line, [4, 7, 8, 9, 0.05])],
                rng.choice((0x433038, 0x5E4945, 0x3E2D32, 0x74584D)),
                6,
                3,
                joint=mane,
                up=Y,
                facets=0.16,
            )
            if i % 3 == 0:
                rib.leaf(line, [2, 2, 3, 3, 0.1], Y, 0xB79879, joint=mane)
            # Overlapping sheets peel away at the shoulder. Twist each tip
            # around the neck to interrupt the straight bundles underneath.
            if 1 < i < 21:
                tangent = V((-s * y, x, 0))
                normal = V((s * x, y, 0))
                peel = [
                    V(v) + normal * b + tangent * c * sin(i + 4)
                    for v, b, c in zip(line, [0.6, 9, 14, 17, 32], [1, 12, 13, 6, 28])
                ]
                peel[-1].z -= 29 + 26 * sin(i)
                core.leaf(
                    peel,
                    [1, 11, 16, 13, 0.08],
                    tangent,
                    (0x5C4341, 0x614B45, 0x2F2232)[i % 3],
                    thickness=0.56,
                    vein=1.72,
                    joint=mane,
                )
                rib.leaf(
                    [p + normal * 5 for p in peel[1:]], [1.4, 2.2, 1.7, 0.07], tangent, 0xA58672, joint=mane
                )
        for i in range(42):
            p = V((s * rand(35, 84), rand(369, 413), rand(685, 826)))
            d = V((s * rand(7, 39), rand(-1, 54), rand(-27, 42)))
            ivy.leaf(
                [p, p + d * 0.5 + Y * -8, p + d],
                [2, rand(2, 6), 0.13],
                Z,
                rng.choice((0x5C5829, MOSS, 0xA59543)),
                thickness=0.45,
            )
    # Bone mask. The foreface is inset at the sockets; the black central
    # shard projects forwards beyond the bridge of the nose.
    skull.ellipsoid_loft(
        [
            (338, 512, 1, 2),
            (372, 506, 29, 30),
            (420, 502, 46, 44),
            (454, 498, 43, 45),
            (481, 487, 28, 28),
            (510, 474, 14, 16),
            (540, 466, 6, 7),
            (561, 467, 0.15, 0.2),
        ],
        IVORY,
        axis="y",
        n=22,
        steps=3,
        tone=lambda p, t, u: lin(0xE8D6C7).lerp(lin(0x372735), ramp(sin(u), -0.59, 0.13)),
    )
    skull.tube(
        [(0, 350, 492, 0.2, 2), (0, 406, 468, 13, 15), (0, 447, 456, 16, 13), (0, 492, 462, 0.05, 0.05)],
        ONYX,
        5,
        1,
        smooth=False,
        twist=0.13,
        tint=lambda t, u, c: c * (1.7 + cos(2 * u)),
    )
    skull.leaf([(0, 350, 492), (0, 406, 453), (0, 447, 443), (0, 492, 462)], [0.1, 1, 1.5, 0.05], X, 0x877694)
    for s, k in SIDES:

        def flip(path, s=s):
            return [(s * x, y, z, *r) for x, y, z, *r in path]

        ear = "Ear" + k
        l = flip([(31, 434, 525), (66, 414, 563), (94, 379, 600), (107, 357, 618)])
        skull.tube(
            [(*p, r, r * 0.38) for p, r in zip(l, [11, 22, 12, 0.05])], 0xB99780, 10, 3, up=Y, joint=ear
        )
        skull.leaf([V(p) + V((s * 7, 0, -7)) for p in l], [5, 16, 7, 0.05], Y, 0x563237, joint=ear)
        for i in range(3):
            p = flip(
                [
                    (15, 486, 465),
                    (34 + i * 4, 432, 490 + i * 10),
                    (38 + i * 6, 387, 503 + i * 15),
                    (44 + i * 10, 329 + i * 19, 526 + i * 9),
                ]
            )
            skull.leaf(p, [2, 11, 7, 0.03], Z, (BONE, IVORY, 0xD0B292)[i], thickness=0.8)
        # Amber inset eye on outward-turned cheek. Local normals point to
        # both front and side cameras.
        frame = V((s * 0.8, 0, -0.6))
        along = V((s * 0.6, -0.37, 0.8)).normalized()
        pos = V((s * 32, 465, 468))
        skull.oval(pos, (19, 9.6, 5.8), 0x281A25, 12, dirs=(along, along.cross(frame), frame))
        eye.oval(pos + frame * 5.6, (5.6, 4.3, 2.8), 0xFFAA27, 10, dirs=(along, Y, frame))
        skull.oval(pos + frame * 8.3, (1.22, 2.8, 0.66), 0x27151C, 7, dirs=(along, Y, frame))
        for dy in [-10, 9]:
            skull.tube(
                flip(
                    [
                        (14, 480 + dy * 0.33, 460, 1.6),
                        (31, 466 + dy, 466, 3.9),
                        (43, 452 + dy * 0.5, 495, 1.1),
                        (48, 439 + dy, 518, 0.02),
                    ]
                ),
                0xC09A80,
                8,
                2,
            )
        skull.leaf(
            flip([(3, 559, 467), (9, 514, 462), (19, 474, 456), (27, 433, 460), (24, 376, 482)]),
            [0.05, 5, 7, 8, 0.1],
            X,
            0xF6E1CD,
            thickness=0.52,
        )
        # The entire antler ridge follows the profile. The outer light
        # margins flank a dark, cut amethyst inlay.
        sweep = flip(
            [
                (23, 411, 514, 22),
                (44, 367, 547, 25),
                (88, 327, 603, 20),
                (140, 301, 683, 21),
                (166, 303, 753, 17),
                (186, 279, 819, 20),
                (186, 279, 916, 24),
                (186, 247, 980, 22),
                (199, 209, 1023, 14),
                (193, 151, 1046, 10),
                (168, 113, 1020, 5),
                (139, 99, 998, 0.03),
            ]
        )
        brow.tube(sweep, 0x765666, 12, 4, up=X, facets=0.3, grain=0.39, twist=0.78)
        for d in [-1, 1]:
            brow.tube(
                [
                    (x + d * s * r * 0.43, y + d * r * 0.82, z, r * (0.42 if z < 730 else 0.31))
                    for x, y, z, r in sweep
                ],
                IVORY,
                7,
                2,
                tint=lambda t, a, c: c * (0.81 + 0.28 * cos(t * 6 + a)),
            )
        for sign in [-1, 1]:
            gem.tube(
                [(x + s * sign * r * 0.81, y, z - r * 0.51, r * 0.48, r * 0.61) for x, y, z, r in sweep[:9]],
                0x5E2D83,
                7,
                3,
                up=Z,
                facets=0.9,
                grain=0.72,
                smooth=False,
                twist=3,
            )
        for d in (-1, 1):
            branches = spline(sweep, 3)
            for i in range(3, 24, 2):
                patch = branches[i - 1 : i + 4]
                blade = [(x + s * r * 0.71, y + d * r * 0.69, z - r * 0.5) for x, y, z, r in patch]
                tip = V(blade[-1]) + V((s * (4 + sin(i) * 8), d * 11, 4))
                brow.leaf(
                    blade[:-1] + [tip],
                    [0.2, 5, 8, 5, 0.1],
                    Y,
                    0xAF916E if i % 4 == 1 else 0x725250,
                    thickness=0.77,
                )
                if i % 4 == 3:
                    p = V(blade[1])
                    gem.rod(p, p + V((s * 15, -9, 9)), 3.6, 0xCD92FF, 0.2, 4, smooth=False)
        for x, y, z, r in spline(sweep, 5)[4:38]:
            p = V((x + s * r * 0.92, y, z - r * 0.51))
            q = p + V((s * rand(1, 8), rand(-11, 1), rand(1, 16)))
            gem.rod(
                p, q, rand(2, 5), rng.choice((0xC47ECC, 0x703496, 0x451D50, 0x9845BC)), 0.2, 4, smooth=False
            )
        branches = [
            [(71, 344, 580, 8), (89, 320, 616, 6), (102, 284, 640, 3.5), (106, 242, 638, 0.06)],
            [(116, 312, 648, 14), (112, 253, 689, 11), (108, 222, 722, 5), (103, 198, 748, 0.1)],
            [(117, 299, 689, 12), (97, 260, 712, 10), (84, 241, 761, 6), (73, 243, 793, 0.03)],
            [(89, 244, 745, 6), (79, 208, 784, 4), (77, 182, 819, 0.15)],
            [(190, 281, 835, 12), (209, 250, 865, 9), (213, 221, 879, 4), (225, 186, 863, 0.05)],
            [(183, 288, 856, 16), (189, 225, 914, 12), (173, 175, 923, 6), (151, 152, 927, 0.1)],
            [
                (184, 281, 926, 14),
                (165, 222, 991, 12),
                (147, 187, 982, 9),
                (88, 159, 944, 6),
                (56, 127, 902, 0.05),
            ],
            [
                (179, 252, 1002, 18),
                (161, 247, 1044, 15),
                (146, 183, 1069, 9),
                (100, 139, 1092, 5),
                (86, 99, 1059, 0.1),
            ],
            [
                (156, 244, 1041, 12),
                (157, 225, 1101, 11),
                (132, 164, 1160, 8),
                (99, 133, 1163, 5),
                (86, 98, 1134, 0.1),
            ],
            [
                (151, 250, 1049, 10),
                (136, 266, 1124, 9),
                (113, 247, 1179, 6),
                (93, 207, 1212, 4),
                (65, 176, 1246, 0.04),
            ],
            [(117, 248, 1180, 6), (94, 197, 1220, 5), (76, 141, 1204, 0.02)],
        ]
        for j, b in enumerate(branches):
            brow.tube(
                flip(b),
                IVORY,
                9,
                3,
                facets=0.17,
                grain=0.23,
                tint=lambda t, u, c: c * (0.43 + 0.53 * t + 0.14 * cos(u * 3)),
            )
            if len(b) > 4:
                # Translucent membrane between the tines. Stop before the
                # tips so the prongs retain their breathing space.
                q = [V(pt[:3]) for pt in flip(b)]
                gem.leaf([p + Z * (-3) for p in q], [2, 12, 6, 1, 0.04], X, 0x783483, thickness=0.75)
                if j in (6, 8):
                    p = q[3]
                    brow.tube(
                        [(*p, 4.1), (*(p + V((-s * 20, -3, 7))), 3.2), (*(p + V((-s * 36, -17, 5))), 0.04)],
                        0xD3B49A,
                        7,
                        3,
                    )
                gem.tube(
                    [
                        (x + s * r * 0.35, y, z - r * 0.52, r * (1 - i / len(b)) * 0.55)
                        for i, (x, y, z, r) in enumerate(flip(b))
                    ],
                    0x8C489F,
                    5,
                    3,
                    facets=0.54,
                    smooth=False,
                )
        for j in range(14):
            p = V(rng.choice(spline(sweep, 3)[3:22])[:3])
            d = V((s * rand(-13, 16), -rand(14, 53), rand(-18, 42)))
            brow.tube([(*p, rand(6, 10)), (*(p + d * 0.52 + Z * 7), 4), (*(p + d), 0.07)], BONE, 6, 2)
        for j, (x, y, z, h) in enumerate(
            [
                (136, 313, 686, 45),
                (173, 316, 749, 43),
                (199, 292, 819, 68),
                (184, 301, 884, 51),
                (185, 283, 938, 78),
                (192, 223, 1019, 74),
                (124, 180, 951, 27),
                (167, 190, 917, 18),
                (142, 256, 1106, 71),
                (146, 264, 1139, 57),
                (97, 221, 1206, 53),
            ]
        ):
            joint = "Tassel" + k if z > 900 else horn
            drip(flip([(x, y, z, 1.8), (x + 1, y + h * 0.57, z + 2, 0.66), (x, y + h, z, 0.4)]), joint)
            if j % 2:
                root.tube(
                    flip(
                        [
                            (x, y, z, 1.1),
                            (x - 3, y + 22, z + 7, 0.76),
                            (x - 5, y + 21, z + 16, 0.87),
                            (x - 5, y - 4, z + 22, 0.95),
                        ]
                    ),
                    BARK,
                    5,
                    3,
                    joint=joint,
                )
        # Paired raised forelegs with a separate flexor and split dark toes.
        shoulder = "Upper" + k
        shin = "Pastern" + k
        foot = "Hoof" + k
        line = flip([(70, 492, 737, 26), (58, 510, 699, 20), (44, 535, 641, 12), (33, 555, 611, 16)])
        hooves.oval((s * 33, 555, 611), (16, 16, 18), 0x99775F, 12, joint=shin)
        hooves.tube(line, BONE, 12, 3, facets=0.15, joint=shoulder)
        hooves.oval(line[0][:3], (23, 28, 38), 0x574236, 11, joint=shoulder, facets=0.18)
        for j in range(6):
            hooves.leaf(
                [(x + s * (r * 0.79), y + (j - 3) * r * 0.26, z + 7) for x, y, z, r in line],
                [1, 5, 2, 0.03],
                Y,
                IVORY,
                joint=shoulder,
            )
        hooves.tube(
            flip([(33, 555, 611, 15), (32, 573, 621, 10), (25, 598, 641, 9), (24, 611, 646, 14)]),
            0x906C56,
            10,
            3,
            facets=0.2,
            joint=shin,
        )
        for d in [-1, 1]:
            hooves.tube(
                flip(
                    [
                        (24 + d * 5, 606, 646, 8),
                        (23 + d * 6, 620, 661, 10),
                        (21 + d * 5, 637, 673, 6),
                        (21 + d * 3, 652, 678, 0.38),
                    ]
                ),
                0x2D2028,
                8,
                2,
                facets=0.19,
                joint=foot,
            )
        # Shoulder bark crosses the transition between trunk and crystal.
        for j in range(17):
            t = (j - 8) * 0.098
            x, y = cos(t), sin(t)
            path = [
                (s * x * w, cy + y * h, z)
                for z, cy, w, h in [
                    (620, 451, 39, 57),
                    (670, 456, 78, 82),
                    (703, 472, 92, 89),
                    (747, 476, 105, 102),
                    (rand(760, 822), 480, rand(105, 115), rand(109, 132)),
                ]
            ]
            core.tube(
                [(*p, r) for p, r in zip(path, [5, 12, 9, 8, 0.07])],
                rng.choice((0x362531, 0x4F3641, 0x6D544A)),
                7,
                3,
                joint=mane,
                up=Y,
                facets=0.39,
            )
            pts = [V(p) + V((s * x * 7, y * 7, 1)) for p in path]
            rib.leaf(pts, [0.05, 4, 3, 2, 0.07], Y, 0x8E735F, joint=mane)
            if j % 2 == 0:
                ivy.leaf(pts[-3:], [1.3, 7, 0.02], Y, 0x696030, joint=mane)
    brass.torus((0, 353, 621), X * 101, Y * 101, 1.67, 0xDAC296, n=80)
    brass.torus((0, 353, 621), X * 98, Y * 98, 0.56, 0x866A49, n=72, sides=4)
    for i in range(12):
        d = V((cos(i * pi / 6), sin(i * pi / 6), 0))
        p = V((0, 353, 621))
        brass.rod(p + d * 91, p + d * (129 if i % 3 == 0 else 119), 1.85, 0xE1C7A3, 0.18)
    return m


def motion(a, t, charge, hit):
    a.move("Root", 0, 5 * sin(2 * t) - 13 * charge + 18 * hit, 0)
    a.bend("Root", 1.72 * sin(t) + 3 * charge + 2 * hit, 1.4 * sin(t), 1.2 * cos(t))
    a.bend("Neck", 2.7 * sin(2 * t - 0.55) - 9 * charge + 19 * hit, 3.3 * sin(t))
    a.bend("Visor", 2.3 * cos(2 * t) - 8 * charge + 16 * hit, 2.5 * cos(t))
    a.bend("Crown", 1.52 * sin(2 * t - 0.4) + 10 * charge - 22 * hit)
    a.bend("Crest", 1.25 * sin(2 * t - 1) + 4 * charge - 9 * hit, 1.27 * sin(t))
    a.bend("Spine", 2.9 * sin(2 * t - 0.5) + 5 * charge - 6 * hit, 3.6 * sin(t - 0.7))
    a.bend("Spire", 4.3 * sin(2 * t - 1.3) + 9 * charge, 4.9 * sin(t - 1.4))
    a.bend("Beard", 5.2 * sin(2 * t - 1.6) + 8 * hit, 0, 5 * sin(t))
    for s, k in SIDES:
        phi = 2 * t + s * 1.3
        a.bend("Ear" + k, 6 * sin(phi) - 14 * charge, -s * 6 * charge, s * 7 * cos(phi))
        a.bend("Upper" + k, 6.4 * sin(phi) - 19 * charge + 22 * hit, s * 4 * charge)
        a.bend("Pastern" + k, -10 * cos(phi) + 24 * charge - 27 * hit)
        a.bend("Hoof" + k, 8 * cos(phi - 1) - 14 * hit)
        a.bend("Tassel" + k, 6 * sin(phi - 0.6) + 6 * hit, 0, 3 * cos(t + s))
