"""听潮妇. Two mobile valves enclose an eye, backed by a scallop seven hands across."""

from math import sin, cos, tau, pi
from forming import V, X, Y, Z, Form, GRADES, rand, tone
from tarnish import NACRE, CORD, BRONZE, KELP
from shellwork import arc, cable, ring, mix_col, colony, wave, film, tassel, barnacle

PEARL = "e5c7af"
HEEL = "422b38"


def valves(parts):
    face = Form(parts, "Twin valves | midnight nacre", NACRE, "Mask")
    rim = Form(parts, "Twin valves | capillaries", BRONZE, "Mask")
    eye = Form(parts, "Pearl | leading bead", "ChoirPearl", "Eye")
    bed = Form(parts, "Pearl | inner hinge", KELP, "Mask")

    def axis(t):
        return V((-0.073 - 0.077 * t, -0.307 - 0.205 * t, 2.324 - 0.619 * t))

    for s, bone in [(-1, "RightValve"), (1, "LeftValve")]:

        def pos(t, u, thick=0):
            a = pi * u
            w = 0.194 * max(0.002, sin(pi * t**0.72)) ** 0.75 + 0.005
            d = 0.245 * max(0.001, sin(pi * t**0.69)) ** 0.58
            line = 0.009 * cos(a * 7.1 + 0.91 * t) ** 2
            seam = 0.004 + 0.021 * max(0, sin((t - 0.16) * pi * 2.26)) ** 2
            x = s * (seam + (w + line + thick) * sin(a))
            y = -(d + thick + line) * cos(a) + 0.049 * sin(a) * t
            return axis(t) + V((x, y + 0.03 * sin(pi * t), -x * 0.13))

        def plate(t, u, i, j):
            f = 0.53 + 0.29 * cos(47 * u + 1.1 * t) + 0.21 * rand()
            colour = mix_col("213241", "638698", f)
            border = abs(0.5 - u) * 2
            c = mix_col(colour, "b09985", 0.66 * border**14 + 0.29 * (1.0 - t) ** 4)
            return (
                pos(t, u),
                tone(c, 0.67 + 0.29 * sin(t * 42 + u * 6) + 0.27 * rand()),
                (u, t * 0.91),
                bone,
            )

        face.grid(21, 28, plate, s > 0)
        for j in range(6):
            u = j * 0.147
            rim.tube(
                [pos(k / 21, u, 0.002) for k in range(22)],
                0.0034 if not j else 0.0017,
                "d5b08a" if j == 0 else "758280",
                4,
                bone,
            )
        for j in range(9):
            t = 0.14 + rand() * 0.42
            p = pos(t, rand() * 0.27, 0.002)
            barnacle(face, p, V((s * 0.49, -0.86, 0.48)), 0.008 + rand() * 0.014, bone)
        for i in range(5):
            p = pos(0.87 + 0.028 * i, 0.27)
            tassel(bed, p, 0.059 + rand() * 0.145, 0.009, "583f3b", bone)
    bed.bead(V((-0.113, -0.437, 2.061)), 0.168, "12202d", n=23, aspect=(1, 1, 1.44))
    for i in range(11):
        q = axis(0.201 + 0.021 * i) - Y * (0.198 + 0.018 * sin(pi * i / 11))
        eye.bead(q, 0.011 if i != 6 else 0.021, "b3f8ed", n=8, aspect=(1.0, 0.86, 1.29))


def scallop(parts):
    nacre = Form(parts, "Scallop | mantle", NACRE, "Pneuma")
    rim = Form(parts, "Scallop | shell growth", NACRE, "Pneuma")
    strand = Form(parts, "Scallop | tattered silk", KELP, "Pneuma")
    vein = Form(parts, "Scallop | marginal threads", CORD, "Pneuma")
    pearl = Form(parts, "Scallop | pendants", BRONZE, "Pneuma")
    growth = [Form(parts, k, NACRE, "Pneuma") for k in GRADES]
    axis = V((0.008, -0.107, 1.714))

    def pos(t, u, back=0):
        a = 1.49 * u
        flute = cos(10 * pi * u) + 0.28 * cos(20 * pi * u)
        thin = 0.004 * sin(71 * u + 1.7 * t) + 0.001 * cos(197 * u)
        ear = 0.046 * flute + 0.033 * sin(19 * u) + 0.014 * sin(75 * u)
        v = t * (1.0 + ear + 0.042 * cos(7 * u))
        x = 0.648 * sin(a) * v - 0.076 * t
        y = (
            0.079
            + 0.237 * v
            - 0.291 * u * u * v
            + 0.062 * x
            + 0.056 * v * sin(2 * v + u)
            + flute * 0.026 * v
            + thin
        )
        y += back * (0.033 + 0.014 * t) + 0.007 * sin(t * 56 + u * 2)
        h = 0.89 * cos(a) * v + 0.217 * abs(u) * v + 0.082 * t - 0.071 * x
        return axis + V((x, y, h))

    for side in range(2):

        def dye(t, f, i, j):
            u = f * 2 - 1
            wave = 0.5 + 0.5 * cos(u * pi * 10)
            stain = 0.41 * sin(31 * t + u) + 0.27 * sin(17 * t + 2) + 0.31 * rand()
            c = mix_col(
                "7f3748" if not side else "745649",
                "db928c" if not side else "baa687",
                min(1, 0.16 + wave * 0.49 + 0.38 * t + 0.17 * stain),
            )
            c = mix_col(c, PEARL, min(0.87, 0.84 * t**5 + 0.41 * abs(u) ** 6))
            return pos(t, u, side), tone(c, 0.41 + 0.62 * t + 0.18 * stain + 0.17 * wave), (f * 2, t)

        nacre.grid(29, 110, dye, side == 0)
    for j in range(3):
        last = []
        for i in range(127):
            u = i / 63 - 1
            t = 1.0 - 0.074 * j + 0.023 * sin(22 * u + j)
            p = pos(t - 0.091, u, 1.0)
            q = pos(t, u, 1.04) + V((0.006 * u, rand() * 0.026, 0.024 * rand()))
            row = [rim.point(p, "604747"), rim.point(q, tone("e9d8bf", 0.86 + 0.3 * rand()))]
            if last:
                rim.join(last, row, False)
            last = row
    for i in range(126):
        u = i / 63 - 1
        v = (i + 1) / 63 - 1
        rim.quad(pos(1, u), pos(1, v), pos(1, v, 1), pos(1, u, 1), PEARL)
    for j in range(19):
        u = (j - 9) / 10
        r = [0.004 + 0.009 * i / 24 for i in range(25)]
        rim.tube([pos(i / 24, u, 1.01) for i in range(25)], r, tone("c4ac90", 0.68 + rand() * 0.58), 6)
        if j % 2:
            p = pos(0.63 + 0.26 * rand(), u, 0.92)
            colony(rim, p, V((u * 0.45, 0.91, 0.32)), 0.023, None, 4)
    for s in (-1, 1):
        # The elevated edge carries a second bow. Real apertures
        # in the fabric remain legible from either side of the figure.
        base = pos(0.43, s * 0.97)
        tip = V((s * 0.976, 0.023 + s * 0.143, 2.42 - s * 0.096))
        lower = V((s * 0.922, 0.029 + s * 0.124, 1.84 - s * 0.086))
        a = arc(base, tip, 0.144, 18)
        b = arc(pos(0.36, s), lower, 0.066, 18)
        c = arc(lower, tip, 0.152, 21, X * s)
        rim.tube(a, [0.028 - 0.025 * k / 18 for k in range(19)], "d4b395", 9)
        rim.tube(b, [0.024 - 0.02 * k / 18 for k in range(19)], "c0a184", 8)
        vein.tube(c, 0.0041, "b87a75", 6)

        # Curved edges of the membrane follow the bowed frame.
        def between(t, u):
            def f(curve):
                x = t * (len(curve) - 1)
                k = min(int(x), len(curve) - 2)
                return curve[k].lerp(curve[k + 1], x - k)

            start = f(a)
            end = f(b)
            p = start.lerp(end, u)
            p.x -= s * 0.152 * t**3 * 4 * u * (1 - u)
            p.y += sin(pi * u) * t * 0.046
            return p

        holes = [
            (0.29 + rand() * 0.66, 0.13 + rand() * 0.78, 0.038 + rand() ** 2 * 0.113) for _ in range(21)
        ]
        last = []
        for j in range(34):
            row = []
            t = j / 33
            for k in range(30):
                u = k / 29
                d = min(((u - y) ** 2 + (t - x) ** 2) ** 0.5 - r for x, y, r in holes)
                col = mix_col("783745", "cc827f", 0.23 + 0.36 * rand() + 0.34 * (d < 0.012))
                row.append(strand.point(between(t, u), col, (u, t)))
                if j and k and (d > -0.016 or k == 1 or j == 33 or k == 29):
                    strand.join(last[k - 1 : k + 1], row[k - 1 : k + 1], False)
            last = row
        film(strand, vein, tip, pos(0.88, 0.61 * s), base, "ad696e", n=17)
        for u in (0.09, 0.33, 0.47, 0.79, 0.9):
            vein.tube([between(k / 24, u + 0.046 * sin(k * 0.26)) for k in range(25)], 0.0017, "ac6865", 4)

        for i in range(12):
            q = b[6 + i]
            p = q - Z * (0.054 + rand() ** 2 * 0.31) + Y * 0.01
            vein.tube(arc(q, p, 0.017, 4), [0.004, 0.003, 0.002, 0.002, 0.0014], "a88766", 4)
            vein.tube(arc(q, b[min(18, 8 + i)], 0.024 + 0.03 * rand()), 0.0019, "885a44", 4)
            if i % 3 == 1:
                pearl.bead(p, 0.013, "648784", n=7, aspect=(0.68, 0.68, 1.71))
            else:
                tassel(vein, q, 0.071 + rand() * 0.156, 0.007, "67483c")
        for i in range(5):
            q = b[5 + 3 * i]
            bone = "Pendulum" + str(i % 4 + 1)
            end = q - Z * (0.281 + rand() * 0.227) + V((s * 0.017, 0.04, 0))
            weights = ["Pneuma"] * 3 + [bone] * 10 if s > 0 else None
            vein.tube(arc(q, end, 0.027), 0.0034, "a48763", 5, weights)
            bone = "Chime" + str(i % 4 + 1) if s > 0 else "Pneuma"
            pearl.bead(end, 0.026, "6a8d89", bone, 10, (0.89, 0.89, 1.86))
            ring(pearl, end, X, Y, 0.022, 0.0039, "c99677", bone, 12)
    for i, g in enumerate(growth):
        for j in range((6, 13, 25)[i]):
            u = (-1 if j % 2 else 1) * (0.38 + 0.57 * rand())
            q = pos(0.84 + 0.14 * rand(), u)
            out = V((u, -0.24, 0.73 + rand() * 0.73))
            wave(
                g,
                q,
                out,
                X,
                0.036 + rand() * 0.051,
                0.058 + rand() * 0.11 + i * 0.067,
                0.042,
                0.014,
                rand() * tau,
                "963b4a",
                n=10,
                layers=6,
            )
            colony(g, q, V((u, -1, 0.5)), 0.012 + rand() * 0.011, None, 3)
            g.bead(q - Y * 0.012, 0.011 + rand() * 0.019, "a4e6df", n=8)
    # A leather socket physically ties the mantle to the spine.
    nacre.bead(axis, 0.176, "4d303d", n=19, aspect=(1.39, 0.89, 1.21))


def net(parts):
    cord = Form(parts, "Reticule | net lines", CORD, "Spine", 5)
    fringe = Form(parts, "Reticule | blue-black gauze", KELP, "Spine", 5)
    trim = Form(parts, "Reticule | weights", BRONZE, "Pelvis", 5)
    for i in range(5):

        def belt(a):
            return V(
                (
                    0.205 * cos(a) + 0.026,
                    0.233 * sin(a) + 0.023,
                    1.21 + 0.036 * i + 0.071 * cos(a - i * 1.1),
                )
            )

        cable(cord, [belt(k * tau / 62) for k in range(63)], 0.0094, "94785f")
        p = belt(4.88)
        end = p - Z * (0.161 + 0.43 * rand()) + V((0.073 * rand(), -0.143, 0))
        cable(cord, arc(p, end, 0.04, 13), 0.006, "b09b83", "Pelvis")
        trim.bead(end, 0.021, "719384", n=8, aspect=(0.71, 0.71, 1.84))
    for sign, s in [(-1, "R"), (1, "L")]:
        start = V((0.24 * sign - 0.043, -0.131, 1.709))
        end = V((0.204 * sign, -0.123, 1.324))
        cable(cord, arc(start, end, 0.124, 21, Y), 0.011, "a08868", "Chest")
        for i in range(8):
            a = i * 0.143 + 3.33 if sign < 0 else 5.04 + 0.114 * i
            p = V((cos(a) * 0.245, sin(a) * 0.251, 1.165))
            bottom = V((p.x * 2.61, p.y * 1.73 - 0.046, 0.173 + 0.26 * rand()))
            side = V((sign * 0.081, 0.012, 0.031))
            prev = []
            for k in range(17):
                t = k / 16
                c = p.lerp(bottom, t) + Y * 0.046 * sin(9 * t + rand() * 0.31)
                row = []
                for j in range(4):
                    col = "2a313d" if j in (1, 2) else "796c66"
                    row.append(
                        fringe.point(
                            c
                            + side * ((j / 3 - 0.5) * (1 + 0.24 * sin(11 * t)))
                            + Y * (0.013 * cos(26 * t + j)),
                            tone(col, 0.48 + 0.47 * rand()),
                            None,
                            {"Skirt" + s: 1.0 - t, "Hem" + s: t},
                        )
                    )
                if k:
                    fringe.join(prev, row, False)
                prev = row
            tassel(fringe, bottom, 0.085 + 0.06 * rand(), 0.013, "686579", "Hem" + s)

    def torso(t, u):
        a = -pi / 2 - 0.98 + 0.44 * t + u * 1.68 + 0.139 * sin(6.11 * t + u)
        r = 0.252 + 0.052 * cos(t * 3.2) - 0.043 * (sin(pi * t) ** 2)
        y = -0.133 + 0.119 * t
        return V(
            (-0.032 + r * cos(a), y + r * 0.94 * sin(a), 1.71 - 0.53 * t - 0.094 * u - 0.043 * sin(pi * u))
        )

    for i in range(8):
        t = i / 7
        pts = [torso(t, k / 23) - Z * (0.1 + 0.044 * t) * sin(pi * k / 23) for k in range(24)]
        weights = ["Chest" if t < 0.57 else "Spine"] * 24
        if i in (0, 6, 7):
            cable(cord, pts, 0.0082, "947857", weights, 2)
        elif i % 2:
            cord.tube(pts, 0.0029, "977861", 5, weights)
        drape = [torso(k / 24, t) - Z * (0.1 + 0.043 * k / 24) * sin(pi * t) for k in range(25)]
        cord.tube(drape, 0.0024, "917056", 4, ["Chest"] * 13 + ["Spine"] * 12)
    for s, suffix, start, end in [
        (-1, "R", V((-0.233, -0.119, 1.72)), V((-0.454, -0.253, 1.49))),
        (1, "L", V((0.136, -0.056, 1.759)), V((0.311, -0.177, 1.394))),
    ]:
        joint = "UpperArm" + suffix
        for j in range(4):
            p = start.lerp(end, 0.03 + j * 0.105)
            wave(
                trim,
                p,
                V((s * 0.74, -0.43, -0.7)),
                Y,
                0.103,
                0.134,
                0.044,
                0.016,
                1.31 * j,
                "34545c",
                joint,
                14,
                7,
            )
            colony(trim, p + V((0.049 * s, -0.046, 0)), V((s, -0.66, 0.24)), 0.018, joint, 4)
            tassel(fringe, p + X * s * 0.079, 0.181 + rand() * 0.19, 0.024, "4c4652", joint)
        for i in range(4):
            p = start.lerp(end, 0.38 + i * 0.064)
            q = p - X * s * 0.071
            cord.tube(arc(p + X * s * 0.11, q, 0.15, 11, Y), 0.0056, "967b64", 5, joint)
    for i in range(6):
        b = V((0.049, -0.239, 1.21 + 0.014 * i))
        ring(trim, b, X, Z, 0.048 + 0.008 * cos(i * 2), 0.0081, "a48a64", n=18)
        p = V((-0.29, -0.262, 1.087 - i * 0.042))
        q = V((0.049, -0.271, 1.196))
        cable(cord, arc(p, q, 0.041 + 0.043 * rand(), 17), 0.0067, "977856", "Pelvis", 2)
        trim.bead(p, 0.015, "83a798", n=8)
    for s in [-1, 1]:
        for j in range(12):
            k = "R" if s < 0 else "L"
            p = V((s * (0.21 + 0.06 * rand()) - 0.01, -0.112 + rand() * 0.15, 1.701 - rand() * 0.068))
            q = V((s * (0.32 + 0.11 * rand()), -0.233 - rand() * 0.08, 1.44 - 0.023 * j))
            a = arc(p, q, 0.033, 10, Y)
            fringe.tube(a, 0.0057, "656579", 4, ["Chest"] * 4 + ["UpperArm" + k] * 7)
            l = 0.167 + rand() * 0.22
            tassel(fringe, q, l, 0.012 + rand() * 0.021, "494854", "Sleeve" + k)


def build(parts):
    valves(parts)
    scallop(parts)
    net(parts)
