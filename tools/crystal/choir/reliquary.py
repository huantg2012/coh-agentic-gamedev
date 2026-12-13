"""Split shell, perforated vertebrae and ten open resonators."""

from math import exp
import random
from math import sin, cos, tau, pi
from mathutils import Vector as V
from forge import Part, X, Y, Z, blend, bones, c3, facet, joint, loop, pt, smooth, spline, tube


# Left and right outlines are intentionally different. The pearl sits in the
# dark well between the nacre valves, not on their front surface.
def face():
    recess = Part("Silence | deep eye cavity", "Cavity")
    tube(
        recess,
        [pt(236, 210, -497), pt(237, 150, -482), pt(237, 110, -481), pt(235, 58, -462), pt(235, 37, -444)],
        [6, 67, 81, 41, 5],
        "Mask",
        sides=18,
        steps=22,
        color=0.27,
    )
    iris = Part("Tear | oxidised iris", "Iris")
    pearl = Part("Single votive light", "ChoirPearl")
    p = bones["Eye"][1]
    tube(
        iris,
        [p + Y * 55, p + Y * 16, p + Y * 6, p + Y * 1],
        [19, 18, 15, 9],
        "Eye",
        sides=14,
        color=lambda t, a: 0.13 + 0.59 * t + 0.32 * sin(6 * a) ** 4,
    )
    loop(iris, p + Y * 4, X * 13, Z * 17, 1.17, "Eye", count=16, sides=5, color=1.22)
    tube(
        pearl,
        [p - Z * 10, p - Z * 4 - Y * 2, p + Z * 4 - Y * 2, p + Z * 10],
        [1, 7.2, 6.4, 0.6],
        "Eye",
        sides=10,
    )
    for s, key in [(-1, "RightValve"), (1, "LeftValve")]:
        joint(key, "Mask", pt(237 + s * 32, 110, -509), pt(237 + s * 32, 168, -521))
        shell = Part("Nacre | " + key, "Nacre")
        growth = Part("Fluted edge | " + key, "Ivory")
        edge = [4, 10, 18, 28, 36, 42, 44, 38, 31, 20, 12, 7, 2]
        inner = [3, 3.6, 4.7, 6, 8, 12.4, 10.2, 7, 4.8, 3, 2.6, 1.9, 1.4]

        def sample(t, u):
            v = 26.5 + t * 191.5 + s * 1.6 * sin(t * 6.1)
            z = sin(pi * t) ** 0.63
            w = 1.04 + 0.069 * s
            a = spline(inner, t)
            b = (
                spline(edge, t) * w
                + (0.98 * sin(51 * t + 2 * s) + 1.38 * cos(64 * t + s) + 0.54 * sin(182 * t)) * z
            )
            b = max(a + 0.52, b)
            # The basal lamellae point down as the shell pinches closed.
            r = u * 4.61 + 0.095 * sin(t * 23 + s) + 0.071 * sin(t * 42 - 4 * u) + 0.16 * cos(t * 13 + s * u)
            flute = (0.5 + 0.5 * cos(tau * r)) ** 1.7
            x = 237 + s * (a + (b - a) * u) + z * (1.05 * sin(17 * t + u * 7) + 0.48 * cos(75 * t))
            v += z * (u * u * (6.8 * sin(10 * t + s * 0.5) + 1.14 * cos(4 * u * 7 + t * 8)))
            d = -475 - 66 * t - 84 * z + 113 * u * u * z - 13 * flute * z - 14 * z * sin(u * pi)
            d += z * (4 * cos(23 * t + 2 * u) + 3 * sin(9 * u - 5 * t) + 2 * cos(87 * t + u * 24))
            p = pt(x, v, d)
            edgewear = (1 - smooth(0, 0.09, u)) + smooth(0.93, 1, u)
            pearl = c3("aa8970").lerp(c3("ede2cf"), 0.49 + 0.31 * sin(t * 13 + s + u * 4))
            shade = (
                0.48
                + 0.43 * flute
                + 0.29 * edgewear
                + 0.12 * sin(44 * t + 21 * u)
                + 0.06 * cos(67 * t + 23 * u)
            )
            return p, pearl * shade

        rows = []
        for j in range(43):
            t = j / 42
            row = []
            for i in range(25):
                u = i / 24
                q, c = sample(t, u)
                row.append(shell.add(q, key, c, (u * 0.62, t * 2.3)))
            if j:
                shell.bridge(rows[-1], row, False, s > 0)
            rows.append(row)
        for u, index in [(0, 0), (1, -1)]:
            row = [r[index] for r in rows]
            back = []
            for j in range(43):
                p = sample(j / 42, u)[0]
                back.append(shell.add(p + Y * (4 + 11 * sin(j * pi / 42)), key, 0.45, (u, j / 40)))
            shell.bridge(row, back, False, (s > 0) == (u == 1))
            if u == 0:
                mid = back
            else:
                shell.bridge(mid, back, False, s > 0)
        for j in range(6):
            start = 0.016 + j * 0.026
            end = 0.99 - j * 0.021
            path = []
            for k in range(25):
                t = start + (end - start) * k / 24
                u = (j + 0.16 * sin(t * 12 + s + j * 0.21) * sin(j * pi / 5)) / 5
                p = sample(t, u)[0]
                p.y -= 1.7
                path.append(p)
            tube(
                growth,
                path,
                lambda t: 0.38 + (1.22 + 0.23 * j) * sin(t * pi) ** 0.6,
                key,
                sides=4,
                color=lambda t, a: 0.69 + 0.29 * cos(17 * t + 0.4 * j) + 0.19 * cos(a),
            )
        for i in range(10):
            t = 0.16 + i * 0.058
            p = sample(t, 0.92)[0]
            q = sample(t - 0.092, 0.96)[0]
            tube(
                growth,
                [p + Y * 11, p.lerp(q, 0.45) + X * (s * 9), q + X * (s * 8) + Y * 4],
                [4.7, 5, 0.55],
                key,
                steps=4,
                sides=5,
                color=lambda t, a: 0.43 + 0.57 * t + 0.1 * cos(a),
            )


def crystal(obj, center, axis, up, radius, length, key, seed, burial=0.0):
    """One fully closed six-sided cut with alternating broad and bevel facets."""
    obj.crystal_count += 1
    rng = random.Random(seed)
    axis = V(axis).normalized()
    u = (up - axis * axis.dot(up)).normalized()
    v = axis.cross(u)
    row = []
    ring = [rng.uniform(0.88, 1.07) for _ in range(6)]
    lean = 0.28 + rng.random() * 0.24
    tilt = rng.uniform(-0.24, 0.24)
    root_depth = -max(0.65, burial / length)
    for j, (depth, width) in enumerate(
        [(root_depth, 0.84), (-0.055, 1.02), (0.57, 0.92), (0.92, 0.85), (1, 0.72)]
    ):
        r = []
        for k in range(12):
            n = k // 2
            a = tau * (n + (0.049 if k % 2 else -0.046)) / 6 + 0.14 + 0.042 * j
            d = u * cos(a) + v * sin(a)
            bevel = 1 if k % 2 else 0
            p = center + d * (radius * width * ring[n]) + u * (depth * depth * 0.06 * length)
            p += axis * (depth * length + radius * (cos(a) * lean + sin(a) * tilt) * (1 if j >= 3 else 0.12))
            colors = ["080f10", "121e20", "1c3431", "304941", "51655a"]
            col = c3(colors[j]) * (0.51 + 0.71 * abs(sin(n * 8.13 + seed * 1.44)) + 0.23 * bevel)
            if j == 3 and bevel:
                col = col.lerp(c3("bccebe"), 0.26)
            if j == 4:
                col = col.lerp(c3("172722"), 0.59)
            r.append(obj.add(p, key, col, (k / 12, depth)))
        if row:
            obj.bridge(row, r)
        else:
            obj.f.append(tuple(reversed(r)))
        row = r
    p = center + axis * (length * 1.03) + u * length * 0.05
    top = obj.add(p, key, c3("142522"), (0.5, 1.1))
    for j in range(12):
        obj.f.append((row[j], row[(j + 1) % 12], top))


def pore(batch, center, direction, radius, weight, seed):
    """Weathered rim with a real concave bore, grown out of a ridged shell."""
    d = direction.normalized()
    u = d.cross(X if abs(d.x) < 0.83 else Z).normalized()
    v = d.cross(u)
    last = None
    n = 7
    for j, (r, h, value) in enumerate(
        [
            (1.17, -0.54, 0.33),
            (1.0, 0.23, 0.58),
            (0.85, 0.64, 1.13),
            (0.63, 0.58, 0.73),
            (0.51, 0.11, 0.22),
            (0.31, -0.22, 0.05),
        ]
    ):
        row = []
        for k in range(n):
            a = tau * k / n
            lip = 0.2 * cos(4 * a + seed) + 0.13 * sin(a * 3 - seed * 7)
            p = center + (u * cos(a) + v * sin(a) * 0.78) * r * radius * (1 + 0.09 * cos(3 * a + seed))
            p += d * radius * (h + lip + (0.34 * sin(a + seed) if j >= 1 else 0))
            c = c3("d3c1a1").lerp(c3("936d4f"), 0.47 + 0.4 * sin(5 * a + seed))
            row.append(batch.add(p, weight, c * value))
        if last:
            batch.bridge(last, row)
        last = row
    batch.f.append(tuple(last))


# Radius in millimetres. Every axis rises first before the tip turns dorsally.
pipes = [
    ([(317, 164, 103), (330, 132, 181), (370, 90, 246), (422, 62, 258), (477, 50, 184)], 49),
    ([(330, 191, 133), (358, 149, 196), (402, 121, 250), (450, 102, 269), (510, 96, 212)], 47),
    ([(345, 222, 157), (373, 181, 227), (419, 155, 268), (477, 143, 283), (531, 142, 221)], 43),
    ([(357, 246, 182), (390, 206, 235), (446, 182, 275), (499, 174, 291), (548, 178, 223)], 39),
    ([(370, 273, 205), (406, 232, 259), (461, 211, 302), (514, 205, 309), (565, 208, 241)], 36),
    ([(377, 294, 234), (420, 257, 290), (483, 235, 343), (546, 233, 338), (581, 244, 269)], 29),
    ([(385, 313, 246), (425, 275, 310), (482, 255, 362), (542, 258, 352), (594, 264, 315)], 25),
    ([(389, 333, 254), (427, 293, 310), (470, 276, 347), (522, 274, 330), (565, 277, 286)], 22),
    ([(396, 348, 267), (426, 317, 303), (461, 299, 337), (493, 295, 330), (528, 293, 300)], 19),
    ([(399, 364, 261), (414, 339, 308), (438, 328, 324), (466, 323, 322), (491, 319, 293)], 16),
]


def organ(crystals):
    joint("Pneuma", "Chest", pt(321, 244, 115), pt(368, 154, 226))
    ends = []
    shellbits = Part("Cantus | flaked and pitted collars", "Fossil")
    for n, (coords, radius) in enumerate(pipes):
        path = [pt(*p) for p in coords]
        radius *= 1.16 if n < 5 else 1.079
        support = "Pneuma"
        key = joint("Resonator" + str(n + 1), support, path[0], path[-1])
        shaft = Part("Cantus | %02d" % (n + 1), "Bone" if 0 < n < 7 else "Fossil")
        lip = Part("Bellmouth | %02d" % (n + 1), "Ivory")
        well = Part("Bore | %02d" % (n + 1), "Cavity")
        warmth = Part("Amber wick | %02d" % (n + 1), "Amber")

        def frame(t):
            p = spline(path, t)
            axis = (spline(path, min(1, t + 0.012)) - spline(path, max(0, t - 0.012))).normalized()
            side = axis.cross(-Y).normalized()
            if side.z < 0:
                side = -side
            radial = axis.cross(side).normalized()
            r = radius * (0.84 + 0.18 * t + 0.07 * cos(t * 8) + 0.12 * exp(-(((t - 0.14) / 0.13) ** 2)))
            return p, axis, side, radial, r

        def shell(t, a, scale=1.0):
            p, axis, u, v, r = frame(t)
            bumps = (
                1
                + 0.057 * cos(6 * a + t * 4 + n)
                + 0.042 * sin(3 * a - 8 * t)
                + 0.047 * cos(21 * t + 4 * a + n)
            )
            ridges = 0.029 * sin(69 * t + a + n) + 0.024 * cos(137 * t + 3 * a)
            cut = smooth(0.67, 1, t) * (0.5 * cos(a) + 0.15 * sin(a) - 0.12 * cos(2 * a + 0.47))
            return p + (u * cos(a) + v * sin(a)) * (r * scale * (bumps + ridges)) + axis * (radius * cut)

        rows = []
        faces = 15 if n < 6 else 12
        segs = 28 if n < 6 else 22
        for j in range(segs + 1):
            t = j / segs
            row = []
            for k in range(faces + 1):
                a = tau * k / faces
                f = (
                    0.68
                    + 0.19 * cos(a - 0.49)
                    + 0.17 * sin(27 * t + n + a * 4)
                    + 0.136 * cos(62 * t - n + 2 * a)
                )
                f *= 0.59 + 0.44 * smooth(0.04, 0.39, t)
                gold = smooth(0.22, 0.87, -cos(a)) * sin(t * pi) ** 0.68 * (1 if n <= 5 else 0.39)
                c = (c3("b5a79c") * f).lerp(c3("d3a067"), 0.47 * gold)
                if t > 0.83:
                    c = c.lerp(c3("c5b496"), (t - 0.83) * 2.22)
                u = k / faces + 0.044 * cos(n * 5 + t * 11) + 0.023 * sin(19 * t + n * 2)
                y = (
                    0.5
                    + (t - 0.5) * (0.97 + 0.14 * cos(n * 3)) * (-1 if n % 2 else 1)
                    + 0.113 * sin(n * 2.15)
                )
                row.append(shaft.add(shell(t, a), key, c, (u, y)))
            if j:
                shaft.bridge(rows[-1], row, False)
            rows.append(row)
        for mark in range(3 if n < 6 else 1):
            start = 0.22 + 0.247 * mark + 0.077 * sin(n * 7 + mark)
            ring = []
            for i in range(4):
                row = []
                for k in range(11):
                    a = tau * k / faces + 0.61 * cos(n + mark)
                    t = (
                        start
                        + (i - 1.7) * (0.007 + 0.002 * cos(7 * a + n))
                        + 0.018 * sin(a * 3 + n)
                        + 0.011 * cos(a * 7 + mark)
                    )
                    q = shell(t, a, [0.94, 1.024, 1.051, 0.956][i] + 0.027 * cos(a * 4 + n * 3))
                    row.append(lip.add(q, key, [0.14, 0.24, 0.42, 0.34][i] + 0.071 * sin(a * 4 + n)))
                if ring:
                    lip.bridge(ring, row, False)
                ring = row
        for j in range(7 if n < 4 else 4):
            t = 0.087 + 0.055 * j + 0.021 * cos(j + 4 * n)
            a = (j * 2.33 + n * 3.81) % tau
            q = shell(t, a)
            v = (q - spline(path, t)).normalized()
            pore(shellbits, q - v * 3, v, 6.2 + radius * 0.237 * (1 + cos(j * 5 + n)), key, n * 10 + j)
        if n < 5:
            for j in range(4):
                t = 0.22 + 0.14 * j + 0.067 * sin(n + j)
                a = 0.15 + 0.47 * cos(n + j * 5)
                points = [
                    shell(t + k * 0.027, a + 0.09 * k, scale)
                    for k, scale in [(0, 0.91), (1, 1.08), (2, 1.18), (3, 1.32)]
                ]
                tube(lip, points, [3.8, 8.0, 6.0, 0.45], key, sides=6, flat=0.51, color=0.54)
        p, axis, u, v, r = frame(1)
        ends.append((key, p, axis, u, v, r))
        ring = []
        for d, q, c in [(0, 1, 0.74), (0.05, 0.95, 1.12), (0.04, 0.82, 0.82), (-0.048, 0.781, 0.41)]:
            new = [lip.add(shell(1, tau * k / faces, q) + axis * d * r, key, c) for k in range(faces)]
            if ring:
                lip.bridge(ring, new)
            ring = new
        ring = []
        for d, q, c in [(-0.04, 0.783, 0.8), (-0.53, 0.714, 0.37), (-1.1, 0.545, 0.18)]:
            new = [well.add(shell(1, tau * k / faces, q) + axis * d * r, key, c) for k in range(faces)]
            if ring:
                well.bridge(ring, new)
            ring = new
        well.f.append(tuple(ring))
        if n < 6:
            for k in range(7):
                t = 0.215 + 0.067 * k + 0.015 * sin(18 * k + n)
                a = 2.2 + 0.38 * sin(k * 4 + n * 0.31)
                path2 = [shell(t + 0.006 * j, a - 0.052 * j, 1.018) for j in [-1, 0, 1]]
                tube(warmth, path2, [0.29, 1.98 + 1.07 * sin(t * 4 + n), 0.39], key, sides=4, color=0.96)
        for level, obj in enumerate(crystals):
            if n >= (3, 5, 10)[level]:
                continue
            length = radius * (1.05, 1.61, 2.31)[level] * (1 + 0.1 * sin(9 * n))
            crystal(
                obj,
                p - axis * 8,
                axis + u * 0.1,
                u,
                radius * (0.68, 0.846, 0.96)[level],
                length,
                key,
                n * 11,
                r * 1.25,
            )
            if level > 0:
                crystal(
                    obj,
                    p + v * r * 0.48 - axis * 9,
                    axis + v * 0.25 - u * 0.14,
                    u,
                    r * 0.32,
                    length * 0.55,
                    key,
                    n * 11 + 1,
                    r * 1.22,
                )
            if level == 2:
                for k in range(2):
                    f = 0.22 + 0.34 * k + 0.093 * cos(n * 3)
                    core, flow, crown, front, section = frame(f)
                    a = 0.69 + 0.61 * sin(n * 3.7) if k == 0 else -0.73 - 0.43 * cos(n * 1.8)
                    radial = crown * cos(a) + front * sin(a)
                    root = shell(f, a) * 0.74 + core * 0.26
                    direction = (flow + radial * (0.39 + 0.13 * sin(n * 4 + k))).normalized()
                    crystal(
                        obj,
                        root,
                        direction,
                        radial,
                        section * 0.42,
                        length * (0.77 + 0.14 * sin(n * 4.88 + k)),
                        key,
                        74 + n * 7 + k,
                    )
    return ends


def skeleton(crystals):
    bone = Part("Dorsal arcade | pierced centra", "Fossil")
    ivory = Part("Dorsal arcade | eroded edges", "Fossil")
    cord = Part("Dorsal arcade | tendons", "Sinew")
    key = "Pneuma"
    trunk = [
        pt(*row)
        for row in [(275, 115, 94), (276, 167, 190), (278, 216, 238), (286, 302, 244), (310, 359, 228)]
    ]
    bracket = [
        pt(*row)
        for row in [
            (308, 89, 164),
            (326, 142, 191),
            (356, 203, 237),
            (386, 278, 275),
            (403, 366, 286),
            (397, 413, 276),
        ]
    ]
    tube(
        bone,
        trunk,
        [19, 31, 26, 21, 7],
        key,
        9,
        steps=27,
        factor=lambda t, a: 1 + 0.13 * cos(37 * t) + 0.13 * sin(4 * a + t * 8),
    )
    tube(
        bone,
        bracket,
        [13, 42, 36, 31, 24, 5],
        key,
        10,
        steps=33,
        factor=lambda t, a: 1 + 0.18 * sin(35 * t) + 0.13 * cos(4 * a + t * 4),
        color=lambda t, a: 0.71 + 0.29 * sin(45 * t + a * 3),
    )
    for j in range(8):
        t = (j + 0.36) / 8
        middle = spline(trunk, t)
        edge = spline(bracket, t * 0.8 + 0.106)
        # A tilted double-walled bore, with an offset throat and natural
        # spalling around the lip. Daylight can pass through every vertebra.
        u = (edge - middle).normalized()
        v = u.cross(Y).normalized()
        centre = middle.lerp(edge, 0.52) + Y * (39 + 13 * sin(j * 2.43))
        width = (edge - middle).length * 0.56
        height = 55 + 11 * sin(j * 3.43) + 7 * cos(0.61 * j)
        section = [
            (0.92, 0.94, -58, 0.4),
            (1.04, 1.06, 1, 0.55),
            (0.98, 1.03, 27, 0.92),
            (0.82, 0.89, 32, 1.26),
            (0.76, 0.77, 27, 0.75),
            (0.71, 0.64, 16, 0.51),
            (0.56, 0.52, -25, 0.28),
            (0.51, 0.42, -58, 0.17),
        ]

        def ridge(a, ix):
            rx, rz, depth, value = section[ix]
            crest = 0.079 * sin(4 * a + 2 * j) + 0.04 * sin(9 * a + j) + 0.038 * sin(13 * a + 5 * j)
            off = 12 * cos(a + 0.62 * j) + 6 * cos(3 * a + 2.78 * j)
            p = centre + u * width * ((rx + crest) * cos(a) - 0.023 * ix)
            p += (
                v
                * height
                * ((rz + crest) * sin(a) + 0.23 * cos(2 * a) + 0.21 * sin(2 * a + j * 0.53) - 0.021 * ix)
            )
            p += Y * (depth + off)
            return p

        rows = []
        for ix, (_, _, _, value) in enumerate(section):
            row = []
            for k in range(21):
                a = tau * k / 21
                c = c3("aea193").lerp(c3("705747"), 0.44 + 0.37 * cos(7 * a + j))
                row.append(bone.add(ridge(a, ix), key, c * value))
            if rows:
                bone.bridge(rows[-1], row, reverse=True)
            rows.append(row)
        bone.bridge(rows[-1], rows[0], reverse=True)
        line = [ridge(0.41 + 0.155 * k, 3) + Y * 1.5 for k in range(16)]
        tube(ivory, line, [1.0, 3.8, 2.6, 1.0], key, sides=4, color=1.3)
        root = pt(*pipes[min(j + 1, 9)][0][0])
        tube(bone, [edge + Y * 3, edge.lerp(root, 0.39) - Z * 19, root], [21, 35, 39], key, sides=7, steps=6)
        # Broad, overlapping socket at the base of each of the ten pipes.
        knuckle = pt(*pipes[j][0][1])
        tube(
            bone,
            [edge, root + Y * 19, knuckle],
            [34, 43, 24],
            key,
            sides=7,
            steps=5,
            factor=lambda t, a: 1 + 0.17 * cos(a * 3 + j + t * 8) + 0.1 * sin(a * 6 + 12 * t),
        )
        for k in range(4):
            a = 0.56 + k * 0.71 + 0.13 * cos(j * 3 + k)
            p = ridge(a, 2)
            n = V((0.51 * sin(j + 2 * k), 1, 0.64 * cos(j + k))).normalized()
            pore(ivory, p, n, 7 + 7 * sin(k * 3 + j * 1.74) ** 2, key, 212 + j * 3 + k)
        for k in range(4):
            a = 1.35 * k + 0.87 * j
            q = edge + X * (31 * cos(a)) + Y * (37 * sin(a))
            q.z += 10 * cos(3 * a)
            pore(ivory, q, V((cos(a), sin(a), 0.7)), 16 + 15 * sin(a) ** 2, key, k + 10 * j)
        for u in range(3):
            start = edge + V((u * 7 - 4, (-1) ** u * 20, u * 7 - 12))
            tip = start + V((-30 + u * 7, 32 - 30 * u, 36 + 18 * sin(j + u)))
            tube(
                ivory,
                [start, start.lerp(tip, 0.54) + Y * 9, tip],
                [14, 12, 0.48],
                key,
                sides=6,
                steps=5,
                color=lambda t, a: 0.32 + 0.43 * t + 0.13 * cos(2 * a),
            )
        if j % 2 == 0:
            p = middle + Y * 5
            tube(
                cord,
                [p, p + Y * 48 - X * 11 - Z * 47, spline(trunk, min(1, t + 0.17))],
                [3.5, 2.9, 1.4],
                key,
                5,
                steps=7,
            )
        if j in [1, 2, 4, 6, 7]:
            direction = (X * 0.68 + Y * 0.44 + Z * 0.69).normalized()
            crystal(crystals[2], edge + Y * 18, direction, X, 24, 114 + 12 * sin(j), key, 626 + j)
    for arm, axis, width, length, seed in [
        ("ForearmR", -X * 0.92 + Z * 0.48 - Y * 0.23, 20, 99, 620),
        ("ForearmL", X * 1.04 + Z * 0.6 - Y * 0.15, 23, 111, 621),
    ]:
        _, elbow, wrist = bones[arm]
        direction = axis.normalized()
        root = elbow.lerp(wrist, 0.155)
        crystal(crystals[2], root + direction * (length * 0.62), direction, Y, width, length, arm, seed)


def bells(ends):
    chain = Part("Catenary | suspension links", "Chain")
    lace = Part("Catenary | bronze wires", "Fossil")
    for i in range(5, 9):
        a = ends[i][1] - Z * ends[i][5] * 0.73
        b = ends[i + 1][1] - Z * ends[i + 1][5] * 0.73
        k1, k2 = ends[i][0], ends[i + 1][0]
        d = b - a
        hang = a.lerp(b, 0.5) - Z * (44 + 24 * sin(i * 3)) + Y * 17
        tube(lace, [a, hang, b], 1.0, lambda t: blend(k1, k2, t), sides=4, steps=10)
    for i, (pipe, y, height, depth) in enumerate(
        [(8, 358, 80, 56), (7, 415, 110, 14), (6, 375, 97, 72), (9, 470, 111, 113)]
    ):
        key, p, d, u, v, r = ends[pipe]
        anchor = p - Z * r * 0.78 - d * 12
        anchor.y -= depth
        chainbone = "Pendulum" + str(i + 1)
        bellbone = "Chime" + str(i + 1)
        mount = V((anchor.x, anchor.y, (849 - y) * 2.8))
        joint(chainbone, key, anchor, mount)
        joint(bellbone, chainbone, mount, mount - Z * height)
        # The suspension eye is lodged in the back of the tube.
        tube(
            chain,
            [p - d * 14 - Z * r * 0.64, p - Z * r - d * 21 - Y * depth * 0.6, anchor],
            [3.9, 2.1, 3.2],
            key,
            5,
            steps=5,
            color=1.24,
        )
        loop(chain, anchor, X * 7, Z * 10, 1.8, key, count=9, sides=4)
        length = (anchor - mount).length
        count = max(2, round(length / 14))
        for j in range(count):
            pivot = anchor.lerp(mount, (j + 0.5) / count)
            axis = V((cos(j * pi / 2 + 0.4), sin(j * pi / 2 + 0.4), 0))
            loop(
                chain,
                pivot,
                axis * 3.35,
                Z * (length / count * 0.62),
                0.95,
                chainbone,
                count=6,
                sides=3,
                color=1.38,
            )
        bell = Part("Bronze bell " + str(i + 1), "Gilt")
        loop(bell, mount, X * 9, Z * 10, 2.2, bellbone, count=10, sides=5)
        tube(bell, [mount, mount - Z * 12, mount - Z * 17], [4, 8, 14], bellbone, 8)
        ring = []
        for z, w, c in [
            (0.10, 0.06, 0.7),
            (0.13, 0.127, 1.27),
            (0.17, 0.16, 0.71),
            (0.23, 0.176, 1.17),
            (0.28, 0.172, 0.72),
            (0.35, 0.171, 0.94),
            (0.76, 0.209, 0.87),
            (0.81, 0.219, 1.25),
            (0.84, 0.215, 0.63),
            (0.91, 0.227, 1.1),
            (0.97, 0.26, 0.99),
            (0.99, 0.255, 1.24),
            (0.99, 0.235, 0.67),
            (0.92, 0.206, 0.34),
            (0.63, 0.162, 0.23),
            (0.54, 0.09, 0.13),
        ]:
            row = []
            for k in range(14):
                a = tau * k / 14
                q = mount + height * V((w * cos(a), -w * sin(a), -z))
                color = c3("b88044").lerp(
                    c3("41554a"), max(0, 0.4 * sin(3 * a + z * 4 + i) + 0.31 * cos(6 * a - z * 7))
                )
                row.append(bell.add(q, bellbone, color * c, (k / 14, z)))
            if ring:
                bell.bridge(ring, row)
            ring = row
        bell.f.append(tuple(ring))
        clapper = "Tongue" + str(i + 1)
        joint(clapper, bellbone, mount - Z * height * 0.52, mount - Z * height * 1.22)
        tube(
            chain,
            [mount - Z * height * 0.59, mount - Z * height * 1.05, mount - Z * height * 1.25],
            [2, 3.5, 2],
            clapper,
            5,
        )
        facet(bell, mount - Z * height * 1.07, Z, 7, 17, clapper)
        tail = mount - Z * height * 1.17
        tube(
            lace,
            [tail, tail + V((5, 2, -65)), tail + V((-5, -2, -122)), tail + V((3, 5, -187 - i * 25))],
            [1.1, 1.2, 0.9, 0.32],
            clapper,
            4,
            steps=11,
        )


def equip():
    face()
    crystals = [
        Part(grade + " | insets", "Mineral", grade, False)
        for grade in ["CrystalLow", "CrystalMedium", "CrystalSevere"]
    ]
    ends = organ(crystals)
    skeleton(crystals)
    bells(ends)
