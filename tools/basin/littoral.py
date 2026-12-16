"""鳍鬣獭 and 寄舟蟹. Build in articulated game coordinates. Y up, +Z forward."""

from math import sin, cos, pi, tau
from beasts import Animal, coat
from forming import V, X, Y, Z, rand, tone, frame
from tarnish import NACRE, CORD, BRONZE, KELP, EYES
from shellwork import mix_col, ring, arc, colony, barnacle

SALT = "d3bfab"
FUR = "273444"
INK = "171825"
WET = "6d4947"
RUBY = "a3484b"


def scale(g, p, axis, up, w, length, height, col):
    axis = V(axis).normalized()
    up = V(up).normalized()
    side = axis.cross(up).normalized()
    up = side.cross(axis).normalized()

    def loc(t, s):
        u = s * 2 - 1
        width = 0.18 + 0.82 * sin(pi * t * 0.79)
        r = t * (1.0 - 0.27 * u * u + 0.043 * cos(16 * u))
        bump = (0.46 + 0.63 * sin(pi * r * 0.81) - 0.42 * u * u + 0.089 * cos(u * 13)) * height
        return p + axis * (r * length) + side * u * w * width + up * bump

    def per(t, s, i, j):
        u = s * 2 - 1
        m = mix_col(col, SALT, 0.16 * abs(u) + 0.68 * t**4)
        value = 0.62 + 0.39 * t + 0.19 * cos(u * 13) + rand() * 0.22
        return loc(t, s), tone(m, value)

    g.grid(5, 8, per)
    g.tube([loc(1, k / 8) for k in range(9)], 0.068, "d4c9b8", 4)


def fin(g, ribs, p, h, l, depth, side=0, n=17):
    def at(t, s):
        a = t * (1.0 - 0.41 * s + 0.05 * cos(s * 5 * pi))
        q = V(
            (
                p.x + side * a * h * 0.53 + 0.19 * sin(3 * t + s * 3) + 0.76 * a * a,
                p.y + a * h * (1.0 - 0.21 * s) - 0.24 * h * t**3 * (1 - s),
                p.z - depth * s - l * (1.44 * a**1.87 - 0.37 * sin(t * 3.15)),
            )
        )
        q.z -= l * 0.36 * (1.0 - s) ** 2 * a
        q.y += 0.21 * cos(s * 21 + 1.1 * t) * t
        return q

    holes = [(0.5 + rand() * 0.42, rand(), 0.04 + rand() * 0.091) for _ in range(6)] if h > 4 else []
    prev = []
    for i in range(n + 1):
        t = i / n
        row = []
        for j in range(n + 1):
            s = j / n
            col = mix_col("7c263f", "f38267", max(0, 0.29 + 0.56 * t + 0.21 * sin(19 * s) + rand() * 0.22))
            if i == n or j == 0:
                col = "9a6555"
            row.append(g.point(at(t, s), col))
            if (
                j
                and i
                and (
                    not holes
                    or j in (1, n)
                    or i == n
                    or not any((s - x) ** 2 + (t - y) ** 2 < r * r for y, x, r in holes)
                )
            ):
                g.facet(prev[j - 1], prev[j], row[j], row[j - 1])
        prev = row
    for j in range(4):
        a = [at(k / 10, j / 3) for k in range(11)]
        widths = [(0.27 if not j else 0.106) * (1 - k / 12) * min(h / 7, 1) for k in range(11)]
        ribs.tube(a, widths, "b46461" if j else "c48b72", 5)
    ribs.tube([at(1, j / 13) for j in range(14)], min(h * 0.011, 0.086), "bb836e", 4)


def otter():
    a = Animal("Hound")
    skin = a.layer("Wetted guard hair", material=KELP)
    coat(
        skin,
        [
            ((0, 10.71, -13.8), 1.9, 2.41),
            ((0, 10.86, -12), 4.16, 4.37),
            ((0, 10.73, -9), 5.14, 5.67),
            ((0, 10.67, -6), 4.81, 5.11),
            ((0, 10.77, -3), 4.21, 4.62),
            ((0, 10.92, 1), 4.88, 4.92),
            ((0, 11.19, 4.68), 5.69, 5.41),
            ((0, 11.06, 7.68), 5.48, 5.2),
            ((0, 11.18, 11), 3.78, 4.17),
            ((0, 11.24, 13), 2.3, 2.39),
        ],
        34,
        3400,
        FUR,
    )
    crest = a.joint("Crest", (0, 14.9, 4.68))
    spine = a.layer("Rose fin | lateral blood channels", crest, KELP)
    spineRib = a.layer("Fin stays", crest, NACRE)
    mantle = a.layer("Collar studded with oysters", crest, NACRE)
    for i, (z, y, h, l, d) in enumerate(
        [
            (9.0, 15.23, 4.61, 3.47, 2.37),
            (6.49, 15.8, 8.37, 5.31, 4.3),
            (2.73, 15.69, 9.61, 6.46, 4.91),
            (-1.51, 14.42, 7.4, 5.1, 4.3),
            (-5.0, 14.83, 5.31, 4.23, 3.61),
            (-8.43, 14.38, 4.24, 3.97, 4.13),
        ]
    ):
        fin(spine, spineRib, V((0.08 * sin(i * 3), y, z)), h, l, d)
    for side in (-1, 1):
        for j in range(4):
            fin(
                spine,
                spineRib,
                V((side * 1.44, 14.37, 7.86 - j * 4.08)),
                4.71 - 0.46 * j,
                3.56,
                4.11,
                side * 0.83,
                10,
            )
        for j in range(4):
            for k in range(6):
                u = k * 0.281 + 0.082 * j
                normal = V((side * sin(u), cos(u), 0))
                p = V((0, 11.21, 9.64 - 1.66 * j)) + normal * (4.24 + 0.28 * j)
                scale(
                    mantle,
                    p,
                    normal * 0.38 - Z,
                    normal,
                    1.22 + 0.47 * rand(),
                    2.87 + rand(),
                    0.65 + 0.49 * rand(),
                    "80675c" if j % 2 else "93716a",
                )
                if k % 3 == 0:
                    barnacle(mantle, p + normal * 0.54, normal, 0.31 + 0.29 * rand())
    for k, grade in enumerate(("low", "medium", "severe")):
        g = a.layer("Nacre spurs", crest, NACRE, grade)
        for j in range((5, 14, 26)[k]):
            side = (-1, 1)[j % 2]
            angle = 0.46 + rand() * 0.86
            normal = V((side * sin(angle), cos(angle), 0))
            p = V((0, 11.01, -8 + rand() * 16)) + normal * (4.77 + rand() * 0.21)
            axis = (normal * 0.63 - Z * 0.79 + Y * 0.28).normalized()
            h = 1.7 + rand() * 2.3 + 0.74 * k
            scale(g, p, axis, normal, 0.67 + rand() * 0.61, h, 0.77, "609790")
            g.bead(p + normal * 1.11 + axis, 0.36 + rand() * 0.33, "91cdbb", n=6)
    tail = a.joint("Tail", (0, 10.83, -10.41))
    tip = a.joint("Tip", (0.23, 8.48, -19.11), tail)
    root = a.layer("Sleek rudder", tail, KELP)
    end = a.layer("Rudder | point", tip, KELP)
    coat(
        root,
        [
            ((0, 10.82, -10.77), 3.63, 3.36),
            ((0, 10.53, -13.81), 3.2, 3.11),
            ((0.25, 9.26, -16.8), 2.49, 2.29),
            ((0.21, 8.22, -19.89), 1.91, 1.97),
            ((0.11, 7.71, -21.71), 1.33, 1.56),
        ],
        20,
        480,
        "344154",
    )
    coat(
        end,
        [
            ((0.24, 8.7, -18.94), 1.81, 1.79),
            ((0.04, 7.42, -22.41), 1.71, 1.56),
            ((-0.19, 6.77, -26.48), 1.52, 1.24),
            ((-0.74, 6.61, -29.89), 0.81, 0.79),
            ((-1.46, 6.94, -32.17), 0.086, 0.086),
        ],
        19,
        417,
        "3b4759",
    )
    for i in range(6):
        p = V((-0.091 * i, [12.41, 11.4, 9.79, 8.43, 7.64, 7.09][i], -12.81 - i * 3.14))
        layer = root if i < 2 else end
        fin(layer, layer, p, 3.41 - 0.42 * i, 2.13, 3.11, n=9)
    otterFace(a)
    otterFeet(a)
    return a


def otterFace(a):
    mask = a.joint("Mask", (0, 11.63, 9.83))
    fur = a.layer("Round muzzle and whisker pads", mask, KELP)
    coat(
        fur,
        [
            ((0, 11.93, 8.2), 3.92, 3.94),
            ((0, 11.66, 10.8), 4.76, 4.61),
            ((0, 11.21, 13.47), 4.74, 4.32),
            ((0, 10.81, 15.55), 3.79, 3.19),
            ((0, 10.71, 17.11), 2.84, 2.11),
            ((0, 10.59, 18.32), 1.61, 1.62),
        ],
        32,
        1413,
        "3b4451",
    )
    pads = a.layer("Pale chin | wet scent organ", mask, CORD)
    eye = a.layer("Eye glass", mask, EYES)
    whiskers = a.layer("Whiskers and ivory canines", mask, NACRE)
    jaw = a.joint("Jaw", (0, 9.31, 13.51), mask)
    bottom = a.layer("Jaw | lower lip", jaw, KELP)
    coat(
        bottom,
        [
            ((0, 9.31, 13.11), 2.21, 1.62),
            ((0, 8.37, 14.6), 2.61, 1.39),
            ((0, 7.76, 16.4), 2.36, 0.96),
            ((0, 7.63, 17.77), 1.76, 0.72),
            ((0, 7.83, 18.51), 0.81, 0.44),
        ],
        17,
        181,
        "7e7976",
    )
    bottom.bead((0, 8.21, 16.42), 1.61, "381e29", n=14, aspect=(1.34, 0.41, 1.36))
    bottom.bead((0, 8.31, 16.34), 1.43, "ac635f", n=14, aspect=(1.12, 0.36, 1.48))
    pads.bead((0, 11.49, 18.61), 1.29, "1d232b", n=15, aspect=(1.23, 0.76, 0.71))
    pads.bead((0, 9.01, 16.37), 2.24, "241b27", n=16, aspect=(1.19, 0.61, 1.09))
    for s in (-1, 1):
        ear = a.joint("Ear" + ("L" if s < 0 else "R"), (s * 3.83, 13.42, 10.98), mask)
        pinna = a.layer("Pinna " + str(s), ear, KELP)
        pinna.bead((s * 4.14, 13.64, 11.13), 1.21, "423943", n=14, aspect=(0.83, 1.17, 0.71))
        pinna.bead((s * 4.24, 13.71, 11.59), 0.81, "9f7873", n=13, aspect=(0.81, 1.04, 0.68))
        pads.bead((s * 1.34, 10.34, 17.51), 1.36, "9c9691", n=18, aspect=(1.31, 0.88, 0.89))
        pads.bead((s * 0.74, 11.6, 19.17), 0.376, "16141d", n=9, aspect=(1.1, 0.8, 0.64))
        pads.bead((s * 2.97, 12.32, 15.77), 1.14, "171b27", n=15, aspect=(1.29, 0.83, 0.87))
        eye.bead((s * 3.23, 12.29, 16.53), 0.57, "5ad0dc", n=12)
        pads.bead((s * 3.33, 12.27, 16.94), 0.17, "1a1724", n=7, aspect=(0.71, 1.89, 0.76))
        pads.tube(
            [(s * 1.33, 12.17, 16.91), (s * 3.13, 12.99, 16.32), (s * 4.49, 13.62, 14.03)],
            [0.19, 0.47, 0.13],
            "373443",
            9,
        )
        for j in range(15):
            p = V((s * (1.43 + rand() * 0.73), 10.29 + rand() * 0.54, 18.14 + rand() * 0.46))
            end = p + V((s * (3.47 + rand() * 3.6), -2.33 + rand() * 3.11, -4.63 + rand() * 5.71))
            whiskers.tube(
                arc(p, end, -0.41 - rand() * 0.73, 6, Y),
                [0.058, 0.049, 0.044, 0.041, 0.032, 0.027, 0.013],
                "e0d9c9",
                3,
            )
        for i in range(5):
            x = s * (1.84 - 0.11 * i)
            z = 15.1 + i * 0.67
            p = V((x, 9.36, z))
            whiskers.tube(
                [p, p - Y * 0.57, p - Y * (2.21 if i == 3 else 0.86) + Z * 0.16],
                [0.31, 0.23, 0.023],
                SALT,
                7,
            )
            bottom.tube([(x, 8.11, z), (x, 8.69 if i != 2 else 9.06, z + 0.11)], [0.181, 0.034], SALT, 6)


def otterFeet(a):
    for i in range(4):
        s = 1 if i % 2 else -1
        front = i < 2
        z = 6.26 if front else -8.15
        hip = V((s * 3.81, 11.67, z))
        knee = V((s * 4.63, 6.94, z + (-2.96 if front else 3.1)))
        foot = V((s * 5.72, 1.13, z + (1.18 if front else -2.17)))
        leg = a.joint("Leg" + str(i), hip)
        shin = a.joint("Shin" + str(i), knee, leg)
        ankle = a.joint("Foot" + str(i), foot, shin)
        fur = a.layer("Forelock " + str(i), leg, KELP)
        sleeve = a.layer("Armour " + str(i), shin, NACRE)
        hand = a.layer("Web " + str(i), ankle, KELP)
        size = 2.66 if front else 3.27
        coat(
            fur,
            [
                (hip + Y * 1.71, 1.76, 1.81),
                (hip, size, size * 1.1),
                (hip.lerp(knee, 0.41), size * 0.96, size),
                (hip.lerp(knee, 0.81), size * 0.71, size * 0.74),
                (knee, 1.66, 1.71),
                (knee - Y * 0.86, 1.32, 1.26),
            ],
            17,
            471,
            "323948",
        )
        lower = a.layer("Short fur " + str(i), shin, KELP)
        coat(
            lower,
            [
                (knee + Y * 0.61, 1.33, 1.4),
                (knee, 1.92, 1.97),
                (knee.lerp(foot, 0.39), 1.68, 1.71),
                (knee.lerp(foot, 0.81), 1.15, 1.11),
                (foot + Y * 0.53, 0.86, 0.69),
            ],
            17,
            261,
            "303844",
        )

        # The shin swivels around the ankle while the web stays flat.
        # Taper fur into the web instead of clipping it in the rest pose.
        def trim(p):
            v = V(p) - foot
            w = min(1, max(0, (v.y + 1.1) / 2.37))
            return foot + V((v.x * (0.31 + 0.69 * w), max(0.05, v.y), v.z * (0.31 + 0.69 * w)))

        lower.pts = [trim(p) for p in lower.pts]
        axis = (foot - knee).normalized()
        u, v = frame(axis)
        for k in range(6 if front else 3):
            t = 0.09 + 0.125 * k
            for j in range(7):
                rad = (j + 0.37 * (k % 2)) * tau / 7
                normal = u * cos(rad) + v * sin(rad)
                p = knee.lerp(foot, t) + normal * (1.97 - t * 0.93)
                scale(sleeve, p, axis, normal, 0.78 - 0.16 * t, 1.71, 0.24, "7f7981" if j % 3 else "718b91")
        sleeve.pts = [trim(p) for p in sleeve.pts]
        hand.bead(foot, 0.99, "483742", n=12, aspect=(1.34, 0.84, 1.53))
        fingers = []
        for j in range(5):
            u = j - 2
            start = foot + V((0.56 * u, -0.19, 0.47))
            end = foot + V((0.93 * u + s * 0.31, -0.659, 3.69 - 0.26 * u * u))
            middle = start.lerp(end, 0.54) + Y * 0.19
            hand.tube([start, middle, end], [0.59, 0.53, 0.41], "614753", 9)
            hand.tube(
                [end, end + V((u * 0.06, 0.13, 0.32)), end + V((u * 0.166, -0.412, 0.98))],
                [0.34, 0.25, 0.041],
                SALT,
                8,
            )
            if fingers:
                q = fingers[-1]
                hand.quad(foot, middle.lerp(end, 0.31), q.lerp(end, 0.37) - Y * 0.16, q, "673f45")
            fingers.append(end)


def boat(a, deck):
    hull = a.layer("The skiff | strakes", deck, CORD)
    iron = a.layer("The skiff | oarlocks", deck, BRONZE)
    growth = a.layer("The skiff | encrustation", deck, NACRE)
    weeds = a.layer("The skiff | drowned silk", deck, KELP)

    def at(t, f, s, delta=0):
        end = abs(t) ** 1.77
        beam = 12.41 * (1.0 - 0.96 * end) * (0.96 + 0.049 * cos(t * 2))
        width = beam * (1.0 - f**2.41)
        return V(
            (
                s * (width + delta),
                15.41 + 11.92 * f + 2.81 * end + 0.53 * t + delta,
                -2.48 + t * 17.31 + f * t * 1.11,
            )
        )

    for s in (-1, 1):
        for j in range(10):
            f = j / 10
            seam = 0.09 + 0.069 * rand()
            w = "6c4234" if j < 3 else "87504a" if j in (4, 5, 8) else "675246"
            for i in range(26):
                t = i / 13 - 1
                v = (i + 1) / 13 - 1
                if (
                    (t > 0.54 and j < 3 and rand() < 0.76)
                    or (i in [4, 5, 6] and s < 0 and j < 3)
                    or (i > 23 and j < 6)
                ):
                    if i % 2:
                        p = at(t, f, s)
                        hull.tube(
                            [p, p + V((s * 0.21, -0.23, 1.91)), p + V((s * 0.53, -1.17, 3.33))],
                            [0.44, 0.28, 0.06],
                            "967665",
                            5,
                        )
                    continue
                u = at(t, f, s, seam)
                p = at(v, f, s, seam)
                q = at(v, f + 0.11, s)
                r = at(t, f + 0.11, s)
                hull.quad(u, p, q, r, tone(w, 0.62 + rand() * 0.61))
                hull.quad(u, p, p - X * s * 0.38 - Y * 0.21, u - X * s * 0.38 - Y * 0.21, "322728")
                if i % 4 == 2:
                    iron.bead(u + X * s * 0.13, 0.18, "99897a", n=5)
        for i in range(10):
            t = (i - 4.5) / 5
            curve = [at(t, k / 15, s, 0.17) for k in range(16)]
            iron.tube(curve, 0.21 if i % 3 else 0.36, "443b36", 6)
            hull.tube([at(t, k / 14, s, -0.36) for k in range(15)], 0.39, "4f352c", 6)
        for j in range(3):
            t = -0.61 + j * 0.54
            q = at(t, 0.21, s, 0.28)
            rod = q + X * s * 0.31 + Y * 1.91
            iron.tube([q, rod], 0.21, "705548", 7)
            curve = [
                rod + X * s * 0.09 + Z * cos(k * pi / 11) * 0.84 - Y * sin(k * pi / 11) * 0.84 + Y
                for k in range(12)
            ]
            iron.tube(curve, 0.21, "b38a6d", 6)
        for i in range(39):
            t = rand() * 1.56 - 0.78
            f = 0.07 + rand() * 0.41
            p = at(t, f, s, 0.22)
            colony(growth, p, V((s, 0.21, 0.51 * t)), 0.31 + rand() * 0.44, None, 3)
        for i in range(45):
            t = rand() * 1.61 - 0.81
            q = at(t, 0.14, s)
            l = 1.91 + rand() ** 1.6 * 7.56
            direction = V((s * 0.16, -1, rand() - 0.5))
            pts = [q + direction * l * k / 7 + Z * 0.44 * sin(k * 1.11) for k in range(8)]
            weeds.tube(pts, [(0.047 + rand() * 0.18) * (1.0 - k * 0.13) for k in range(8)], "776442", 4)
        for i in range(6):
            t = -0.72 + 0.229 * i
            start = at(t, 0.09, s, 0.26)
            end = at(t + 0.22, 0.14, s, 0.23)
            weeds.tube(arc(start, end, 2.14 + rand() * 1.31, 14, Y), 0.11, "a37f62", 5)
            if i % 2:
                p = start.lerp(end, 0.49) - Y * (2.6 + rand() * 2) + X * s
                for k in range(6):
                    h = start.lerp(end, k / 6)
                    weeds.tube(arc(h, p, 1.0, 8, Y), 0.054, "b67269", 4)
    hull.tube([at(i / 12 - 1, 1, 1) for i in range(25)], 0.67, "604036", 8)
    for side in (-1, 1):
        path = [at(side, j / 12, 1) for j in range(13)]
        hull.tube(path, 0.71, "483025", 9)
        iron.tube([path[-2] - Y * 0.21, path[-1] + Y * 1.31], 0.84, "634236", 6)
    spinner = a.joint("Spinner", (0, 16.17, -17.31), deck)
    stern = a.layer("Wet rudder", spinner, CORD)
    stern.tube(
        [(0, 20.16, -19.23), (0, 14.11, -19.01), (-0.21, 10.22, -20.33)], [0.6, 0.49, 0.29], "82644f", 8
    )
    for j in range(3):
        z = -19.19 - j * 1.16
        stern.quad(
            (0, 17 - j, z),
            (0, 16 - j, z - 1.21),
            (0, 9 + j * 0.37, z - 1.21),
            (0, 8 + j * 0.38, z),
            "755345",
        )
    for k, grade in enumerate(("low", "medium", "severe")):
        g = a.layer("Limpet keel", deck, NACRE, grade)
        for j in range((9, 23, 43)[k]):
            s = 1 if j % 2 else -1
            p = at(rand() * 1.49 - 0.71, 0.61 + 0.39 * rand(), s, 0.23)
            axis = V((s, 0.61, 0.01)).normalized()
            barnacle(g, p, axis, 1.21 * rand() + 0.54, n=8)
            scale(g, p, axis + Y * 0.43, -Z, 0.77, 1.4 + rand() * 1.84 + 0.82 * k, 0.51, "c1745e")


def crab():
    a = Animal("Loom")
    shell = a.layer("Branchial case", material=KELP)
    shell.tube(
        [
            (0, 12.61, -11.86),
            (0, 12.57, -8.78),
            (0, 12.0, -5.0),
            (0, 12.0, -0.24),
            (0, 11.89, 4.31),
            (0, 11.33, 7.71),
        ],
        [2.31, 5.6, 6.12, 6.33, 5.67, 4.1],
        "3d2b32",
        19,
    )
    deck = a.joint("Bloom", (0, 14, -3))
    boat(a, deck)
    mask = a.joint("Mask", (0, 11.67, 5.13))
    face = a.layer("Rostrum", mask, KELP)
    eyes = a.layer("Eyestalk tips", mask, EYES)
    lip = a.layer("Mouthparts", mask, NACRE)
    face.bead((0, 11.69, 7.1), 4.41, "562e32", n=18, aspect=(1.43, 0.93, 1.13))
    for j in range(5):
        p = V((0, 13.1, 9.86 - j * 3.42))
        scale(shell, p, Y * 0.76 + Z, Z, 7.3 + 0.2 * j, 4.7, 1.14, "573337")
    for s in (-1, 1):
        for k in range(4):
            p = V((s * (2.71 + k * 0.64), 11.9, 6.73 - k * 1.21))
            scale(face, p, V((s, 0.79, -0.31)), Z, 2.91, 4.12, 0.74, "794338")
        stalk = V((s * 1.68, 15.66, 11.61))
        face.tube(
            [(s * 0.86, 12.17, 10.31), (s * 1.71, 13.81, 10.74), stalk], [0.51, 0.43, 0.37], "40232a", 10
        )
        face.bead(stalk, 0.83, INK, n=11, aspect=(1, 1.23, 1.03))
        eyes.bead(stalk + Z * 0.66, 0.293, "ec9167", n=9)
        face.bead(stalk + Z * 0.93, 0.057, "271a1a", n=7, aspect=(0.76, 1.71, 1))
        for j in range(8):
            p = V((s * (0.81 + 0.17 * j), 12.61 - 0.31 * j, 11.68 - 0.17 * j))
            lip.tube(
                [p, p + V((s * 0.71, -0.86, 0.71)), p + V((-s * 0.26, -1.87, 1.04))],
                [0.21, 0.31, 0.032],
                "88503d",
                6,
            )
        for j in range(2):
            p = V((s * (1.77 + j), 12.86, 10.66))
            e = p + V((s * (8.1 + j * 3.1), -1.21 + j, 5.34 - j))
            lip.tube(arc(p, e, -1.67, 16, Y), [0.13 - i * 0.0077 for i in range(17)], "ce895e", 5)
        claws(a, mask, s)
    walking(a)
    return a


def claws(a, mask, s):
    joint = a.joint("Fang" + ("L" if s < 0 else "R"), (s * 3.17, 10.4, 8.47), mask)
    palm = a.layer("Chela " + str(s), joint, KELP)
    claw = a.layer("Enamel tips " + str(s), joint, NACRE)
    r = 1.23 if s > 0 else 0.87
    palm.tube(
        [(s * 3.31, 10.3, 7.4), (s * 6.12, 9.81, 10.31), (s * 8.16, 8.68, 12.71), (s * 7.48, 8.25, 14.61)],
        [1.74, 2.21, 1.34, 1.13],
        WET,
        14,
    )
    p = V((s * 6.66, 8.17, 15.11))
    palm.bead(p, 2.41 * r, "8c4341", n=20, aspect=(0.97, 1.16, 1.37), direction=V((-s * 0.4, -0.18, 1)))
    for i in range(22):
        q = p + V((s * (1.97 + rand() * 0.27), rand() * 2.71 - 1.49, -0.66 + rand() * 2.41)) * r
        barnacle(claw, q, X * s, (0.16 + rand() * 0.38) * r, n=6)
    hinge = a.joint("Pincer" + ("L" if s < 0 else "R"), p + Y * r, joint)
    finger = a.layer("Movable dactyl " + str(s), hinge, KELP)
    ivory = a.layer("Dactyl ridges " + str(s), hinge, NACRE)
    for k in (-1, 1):
        base, edge = (finger, ivory) if k == 1 else (palm, claw)

        def point(t):
            z = t * 5.89 * r
            y = (1.24 + 1.43 * sin(pi * t) - 0.96 * t * t) * r * k
            return p + V((-s * z * 0.54, y - 0.11 * z, z))

        start = [point(i / 12) for i in range(7)]
        end = [point(i / 12) for i in range(6, 13)]
        base.tube(start, [(1.4 - i * 0.11) * r for i in range(7)], "873537", 15)
        edge.tube(end, [(0.76 - i * 0.119) * r for i in range(7)], "d4a188", 13)
        for j in range(8):
            q = point(0.31 + 0.072 * j)
            f = 1.18 - j * 0.1
            edge.tube(
                [q - Y * k * (f - 0.31), q - Y * k * (f + 0.33) + Z * 0.13], [0.37, 0.031], "c38c70", 6
            )


def walking(a):
    for i in range(8):
        s = 1 if i % 2 else -1
        k = i // 2
        reach = 14.7 - 9.83 * k
        hip = V((s * 4.61, 11.91, 5.4 - k * 3.31))
        knee = V((s * (12.63 + 4.81 * sin(k)), 15.3 + 0.71 * k, reach * 0.82))
        toe = V((s * (16.41 + 6.8 * sin(k)), 0.021, reach))
        leg = a.joint("Leg" + str(i), hip)
        shin = a.joint("Shin" + str(i), knee, leg)
        foot = a.joint("Foot" + str(i), toe, shin)
        thigh = a.layer("Merus " + str(i), leg, KELP)
        lower = a.layer("Carpus " + str(i), shin, KELP)
        tip = a.layer("Point " + str(i), foot, NACRE)
        mid = hip.lerp(knee, 0.63) + Y * 0.56
        thigh.tube([hip, hip.lerp(mid, 0.36), mid, knee], [1.31, 1.82, 1.73, 1.23], "402c34", 12)
        thigh.tube([hip + Y * 0.84, mid + Y * 1.54, knee + Y * 0.52], [0.56, 0.39, 0.19], "924743", 8)
        for j in range(5):
            p = hip.lerp(knee, j / 6) + Y * 1.49
            thigh.tube([p, p + V((s * 0.56, 0.79, 0))], [0.293, 0.037], "87403d", 6)
        lower.bead(knee, 1.51, "653337", n=14)
        for j in range(3):
            q = knee.lerp(toe, 0.05 * j) + X * s * (0.34 + j * 0.58)
            scale(lower, q, V((s, 0.27, 0.16)), Y, 1.39, 1.17, 0.68, "8b5452")
        ring(lower, knee, Y, Z, 1.46, 0.18, "be7b5b", n=16)
        curve = [
            knee,
            knee.lerp(toe, 0.21) + X * s * 1.6,
            knee.lerp(toe, 0.53) + X * s * 2.1,
            knee.lerp(toe, 0.71) + X * s * 1.61,
            knee.lerp(toe, 0.84) + X * s * 1.12,
            toe,
        ]
        lower.tube(curve, [1.11, 1.52, 1.29, 0.82, 0.61, 0.026], "5b2c36", 12)
        lower.tube(
            [p + Z * f for p, f in zip(curve, [1.06, 1.43, 1.18, 0.66, 0.43, 0.0])],
            [0.31, 0.39, 0.29, 0.19, 0.13, 0.01],
            "b05b49",
            7,
        )
        for j in (1, 2, 3):
            v = (curve[j + 1] - curve[j - 1]).normalized()
            u, w = frame(v)
            ring(lower, curve[j], u, w, [1.0, 1.51, 1.31, 0.81][j], 0.119, "b47860", n=14, sides=5)
        for j in range(8):
            q = curve[1].lerp(curve[3], j / 8) + X * s * (1.42 - 0.066 * j)
            barnacle(lower, q, X * s, 0.23 + 0.21 * rand(), n=5)
        tip.tube([toe, toe + V((s * 0.31, 0.81, 0.17))], [0.064, 0.281], "d3a48e", 7)
