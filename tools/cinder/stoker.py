"""负窑人. Curved firebricks, lipped chimney, five open draft slots and a rope apron."""

from math import cos, sin, pi, tau
from forming import Form, GRADES, V, X, Y, Z, shard, tone, rand

SCALE = ("995e42", "90503c", "92543b", "a26141", "854f39")
DUST = ("d7c2a1", "a58870", "b79b80", "d1bea9")
METAL = "5c4941"


def kiln(parts):
    wall = Form(parts, "Oxidised pear | torn flue", "Brick", "Drum")
    braces = Form(parts, "Riveted hoops and repair plates", "Forge", "Drum")
    black = Form(parts, "Carbonised inner kiln", "Brick", "Drum")
    n = 24

    def point(a, h, d=0):
        arc = 1.01 * (h - 0.39)
        radius = 0.226 + 0.145 * cos(4.81 * arc) + 0.096 * h * h + 0.020 * sin(5 * a + h * 6) + d
        torn = max(0, (h - 0.806) / 0.194) ** 3
        radius += 0.083 * torn
        return V(
            (
                0.055 + radius * sin(a) + h * 0.072,
                0.129 - radius * 0.91 * cos(a) + h * 0.073,
                1.203 + h * 1.143 + torn * (0.034 * cos(2 * a) - 0.057 * sin(a) + 0.026 * sin(8 * a + 0.47)),
            )
        )

    def brick(a, b, u, v, d, col):
        inset = -0.041 - rand() * 0.011
        wall.block(
            point(a, u, d),
            point(b, u, d),
            point(b, v, d),
            point(a, v, d),
            point(a, u, inset),
            point(b, u, inset),
            point(b, v, inset),
            point(a, v, inset),
            col,
        )

    for i in range(14):
        for j in range(n):
            a = tau * (j + 0.5 * (i % 2)) / n
            b = a + tau / n - 0.005
            u, v = i / 14, (i + 1) / 14
            if i == 13 and j in [1, 2, 3, 13, 14, 19]:
                continue
            colour = tone(SCALE[(j + 3 * i) % 5], (0.68 + 0.46 * rand()) * (0.76 if i > 11 else 1.0))
            brick(a, b, u + 0.0005, v + 0.002, 0.006 * rand(), colour)
    black.grid(16, 36, lambda t, u, *_: (point(u * tau, t * 0.956, -0.036), "211819", (u, t)), flip=True)
    black.tube([(0.1, 0.153, 1.576), (0.115, 0.163, 1.693)], 0.25, "160e0e", 16)
    # Circumferential hoops bite into the brickwork. Short vertical straps
    # follow the curvature. Buckles overlap both sides of the seam.
    for u in (0.097, 0.321, 0.721, 0.781):
        for j in range(36):
            a, b = tau * j / 36, tau * (j + 1) / 36
            v = u + (0.039 if u != 0.721 else 0.017)
            braces.block(
                point(a, u, 0.028),
                point(b, u, 0.028),
                point(b, v, 0.028),
                point(a, v, 0.028),
                point(a, u, 0.004),
                point(b, u, 0.004),
                point(b, v, 0.004),
                point(a, v, 0.004),
                tone(METAL, 0.71 + rand() * 0.56),
            )
    for j in range(7):
        a = tau * (j + 0.13) / 7
        for i in range(13):
            u = 0.043 + i * 0.061
            v = u + 0.0615
            p, q = a - 0.091, a + 0.091
            braces.block(
                point(p, u, 0.036),
                point(q, u, 0.036),
                point(q, v, 0.036),
                point(p, v, 0.036),
                point(p, u, 0.011),
                point(q, u, 0.011),
                point(q, v, 0.011),
                point(p, v, 0.011),
                "664b3b",
            )
            if i % 3 != 2:
                braces.bead(point(a, u + 0.044, 0.038), 0.011, "977660", n=5)
    for j in range(32):
        a = j * tau / 32
        for u in [0.117, 0.343, 0.799]:
            braces.bead(point(a, u, 0.032), 0.0082, "ac7854", n=5)
    for j in (2, 11, 13, 19, 23):
        a = j * tau / 24
        for k in range(2):
            p = point(a, 0.881, 0.014)
            q = point(a, 1, -0.008)
            braces.tube(
                [p, q, q + V((rand() * 0.028, -0.016, 0.075 * rand()))], [0.008, 0.007, 0.004], "442922", 5
            )


def visor(parts):
    wall = Form(parts, "Louvres | wedge firebrick", "Brick", "Mask")
    bands = Form(parts, "Muffle | black iron clamps", "Forge", "Mask")
    soot = Form(parts, "Draught | recessed cavity", "Brick", "Mask")
    glow = Form(parts, "Draught | five coals", "BearerLumen", "Eye")

    def point(a, t, d=0):
        r = 0.206 + 0.064 * sin(t * 3.01) - 0.029 * t + d
        return V(
            (
                -0.097 + 0.993 * sin(a) * r,
                -0.379 - 0.393 * t - 0.037 * cos(a) * t,
                1.694 - 0.054 * t + 0.842 * cos(a) * r,
            )
        )

    soot.grid(10, 32, lambda u, t, *_: (point(t * tau, u * 0.959, -0.023), "261412", (t, u)))
    for i in range(9):
        for j in range(21):
            a = tau * (j + (i % 2) * 0.48) / 21
            b = a + tau / 21 - 0.014
            u, v = i / 9 + 0.0016, (i + 1) / 9
            k = 0.004 * rand()
            c = tone(SCALE[(i + j) % 5], 0.46 + 0.62 * rand() + (0.32 if i == 8 else 0))
            wall.block(
                point(a, u, k),
                point(b, u, k),
                point(b, v, k),
                point(a, v, k),
                point(a, u, -0.064),
                point(b, u, -0.064),
                point(b, v, -0.064),
                point(a, v, -0.064),
                c,
            )
    for u in (0.084, 0.437, 0.713):
        for j in range(30):
            a, b = tau * j / 30, tau * (j + 1) / 30
            v = u + 0.075
            bands.block(
                point(a, u, 0.016),
                point(b, u, 0.016),
                point(b, v, 0.016),
                point(a, v, 0.016),
                point(a, u, -0.013),
                point(b, u, -0.013),
                point(b, v, -0.013),
                point(a, v, -0.013),
                tone(METAL, 0.77 + rand() * 0.78),
            )
            if j % 2 == 0:
                bands.bead(point(a, u + 0.037, 0.019), 0.008, "a67559", n=5)
    for a in (-1.13, 0.0, 1.13, pi):
        for i in range(6):
            u = 0.113 + i * 0.105
            v = u + 0.105
            p, q = a - 0.074, a + 0.074
            bands.block(
                point(p, u, 0.024),
                point(q, u, 0.024),
                point(q, v, 0.024),
                point(p, v, 0.024),
                point(p, u, 0.006),
                point(q, u, 0.006),
                point(q, v, 0.006),
                point(p, v, 0.006),
                "644d3d",
            )
            if i % 2 == 0:
                bands.bead(point(a, u + 0.05, 0.026), 0.0083, "ce946a", n=6)

    def slit(x, z, bias=0):
        return V((-0.097 + x, -0.738 - 0.241 * z + bias, 1.632 + z))

    soot.tube([slit(0, 0, 0.026), slit(0, 0, 0.003)], 0.148, "1d1011", 22)
    for i in range(5):
        x = (i - 2) * 0.042
        h = 0.072 - abs(i - 2) * 0.008
        path = [slit(x + 0.0015 * rand(), (-1 + j / 4) * h, -0.011) for j in range(9)]
        glow.tube(path, [0.003, 0.007, 0.008, 0.007, 0.008, 0.008, 0.006, 0.006, 0.002], "ff9d42", 7)
        for side in (-1, 1):
            soot.tube(
                [slit(x + side * 0.015, -h, -0.014), slit(x + side * 0.016, h, -0.014)], 0.006, "a54724", 6
            )
    for k, key in [(-1, "DripR"), (1, "DripL")]:
        p = point(k * 1.98, 0.39, 0.025)
        bands.tube(
            [p, p - Z * 0.052, p - Z * 0.088 - X * k * 0.025],
            [0.009, 0.008, 0.006],
            "936443",
            6,
            ["Mask", key, key],
        )


def shoulders(kit):
    muscle = Form(kit, "Deltoids | cinder striae", "Brick", "Thorax", 3)
    scales = Form(kit, "Spalled pauldron", "Slip", "UpperL")
    grit = Form(kit, "Vitrified iron nodules", "Brick", "UpperL")
    burnt = Form(kit, "Soot | hide apron", "Twill", "Pelvis", 5)
    cord = Form(kit, "Crossed hemp bindings", "Twill", "Pelvis", 5)
    growth = [Form(kit, name, "Slip") for name in GRADES]
    for k, s, p, q, f in [
        (1, "L", V((0.166, -0.302, 1.643)), V((0.351, -0.141, 1.281)), V((0.416, -0.337, 0.917))),
        (-1, "R", V((-0.307, -0.22, 1.58)), V((-0.416, -0.275, 1.216)), V((-0.533, -0.471, 0.775))),
    ]:
        up, fore = "Upper" + s, "Fore" + s
        # Fused bundles follow the forearm and pull taut in the strike.
        for start, end, bone, radii in [
            (p, q, up, [0.119, 0.142, 0.129, 0.101, 0.082]),
            (q, f, fore, [0.081, 0.094, 0.083, 0.067, 0.049]),
        ]:
            shaft = [start.lerp(end, i / 4) for i in range(5)]
            muscle.tube(shaft, radii, "5a322a", 13, bone)
            muscle.bead(start, radii[0] * 1.14, "674035", bone, 10, (1, 1, 1.04), end - start)
            for i in range(8):
                angle = i * tau / 8
                outward = V((cos(angle), sin(angle), 0.03))
                path = [x + outward * radii[j] * 0.88 for j, x in enumerate(shaft)]
                muscle.tube(
                    path, [0.009, 0.026, 0.023, 0.012, 0.003], tone("84442e", 0.46 + 0.41 * rand()), 6, bone
                )
        for j in range(11):
            theta = -1.01 + j * 0.23
            radial = V((sin(theta) * k, -cos(theta), 0.03))
            path = [p.lerp(q, i / 7) + radial * (0.059 + 0.055 * sin(i / 7 * pi)) for i in range(8)]
            muscle.tube(
                path,
                [0.016, 0.03, 0.026, 0.025, 0.021, 0.023, 0.015, 0.008],
                tone("844732", 0.54 + 0.53 * rand()),
                6,
                up,
            )
        for limb, a, b, radius, num in [(up, p, q, 0.119, 11), (fore, q, f, 0.078, 11)]:
            for j in range(num):
                t = (j + rand()) / num * (0.74 if limb == up else 0.88)
                theta = -0.93 + rand() * 1.69
                radial = V((k * cos(theta), sin(theta), 0.44 if limb == up else 0.09)).normalized()
                root = a.lerp(b, t) + radial * radius * (1.0 - t * 0.21) + Z * (0.026 if limb == up else 0)
                grit.bead(root, 0.038 + rand() * 0.028, "5b3627", limb, n=7)
                for i in range(9):
                    pos = root + V((rand() - 0.5, rand() - 0.5, rand() - 0.5)) * 0.099
                    grit.bead(
                        pos,
                        0.004 + 0.021 * rand() ** 1.44,
                        tone(SCALE[i % 5], 0.63 + rand() * 0.61),
                        limb,
                        n=5,
                    )
                orient = (b - a).normalized() * 1.48 + radial * (0.42 + rand() * 0.31)
                axis = orient.cross(radial).normalized()
                if j % 2 == 1 or j < 3:
                    shard(
                        scales,
                        root,
                        orient,
                        axis,
                        0.087 + rand() * 0.114,
                        0.034 + rand() * 0.038,
                        tone(DUST[j % 4], 0.54 + rand() * 0.6),
                        limb,
                        0.07 + rand() * 0.14,
                        6,
                    )
            for level, tool in enumerate(growth):
                if level == 0 and (k == -1 or limb == fore):
                    continue
                for i in range((2, 6, 16)[level]):
                    v = rand() * 0.92
                    alpha = -1.76 + rand() * 2.56
                    d = V((k * cos(alpha), sin(alpha), 0.31)).normalized()
                    z = a.lerp(b, v) + d * radius * (1 - v * 0.23)
                    direction = (b - a).normalized() * 1.12 + d * (0.31 + 0.42 * rand())
                    size = 0.053 + level * 0.027 + rand() * 0.078
                    shard(
                        tool,
                        z,
                        direction,
                        direction.cross(d),
                        size,
                        0.041 + rand() * 0.044,
                        tone("cbbda1" if level < 2 else "d1d1c9", 0.51 + rand() * 0.44),
                        limb,
                        0.14,
                        5,
                    )
                    tool.bead(z + d * 0.022, 0.019, "cc6532", limb, n=5)
    for j, tool in enumerate(growth):
        for i in range((2, 9, 27)[j]):
            a = rand() * tau
            p = V((0.107 + 0.223 * sin(a), 0.173 - 0.192 * cos(a), 2.016 + 0.128 * rand()))
            direction = V((sin(a), -cos(a), 0.8 + rand()))
            shard(
                tool,
                p,
                direction,
                V((cos(a), sin(a), 0)),
                0.055 + rand() * 0.087,
                0.035 + rand() * 0.055,
                "c2ab88",
                "Drum",
                0.18,
            )
    for i in range(3):
        points = []
        for j in range(44):
            a = tau * j / 43
            points.append(
                V(
                    (
                        -0.021 + 0.247 * sin(a),
                        -0.088 - 0.249 * cos(a),
                        1.214 + 0.027 * i + 0.024 * sin(a * 2 + 0.28 * i),
                    )
                )
            )
        cord.tube(points, 0.018, "977052", 8)
        for k in range(2):
            cord.tube(
                [
                    p + V((sin(j * 1.92 + k * pi) * 0.014, 0, 0.012 * cos(j * 1.92 + k * pi)))
                    for j, p in enumerate(points)
                ],
                0.009,
                "71543b",
                5,
            )
    for side, k, ankle, knee in [
        ("L", 1, (0.373, 0.038, 0.155), (0.264, -0.16, 0.661)),
        ("R", -1, (-0.332, -0.008, 0.155), (-0.288, -0.239, 0.669)),
    ]:
        a, b = V(ankle), V(knee)
        muscle.tube(
            [a.lerp(b, u / 5) for u in range(6)],
            [0.055, 0.063, 0.086, 0.103, 0.084, 0.067],
            "59362e",
            14,
            "Shin" + side,
        )
        for i in range(14):
            angle = tau * i / 14
            radial = V((sin(angle), cos(angle), 0))
            muscle.tube(
                [
                    a.lerp(b, u / 5) + d * radial
                    for u, d in enumerate([0.04, 0.062, 0.081, 0.084, 0.078, 0.058])
                ],
                [0.007, 0.012, 0.015, 0.029, 0.022, 0.012],
                tone("55352a", 0.62 + rand() * 0.47),
                6,
                "Shin" + side,
            )
        for j in range(3):
            for i in range(12):
                angle = tau * i / 12
                radial = V((sin(angle), cos(angle), 0))
                p = a.lerp(b, 0.191 + j * 0.117) + 0.079 * radial
                shard(
                    scales,
                    p,
                    -Z + radial * 0.42,
                    V((-cos(angle), sin(angle), 0)),
                    0.055 + rand() * 0.067,
                    0.016 + 0.023 * rand(),
                    tone("7e5741", 0.47 + 0.61 * rand()),
                    "Shin" + side,
                    0.04,
                    4,
                )
    for i in range(3):

        def panel(t, u, j, k):
            a = 2 * u - 1
            x = -0.024 + (0.192 + 0.053 * t) * a
            y = -0.331 - 0.142 * t + 0.062 * a * a + 0.024 * sin(a * 11 + t * 4 + i * 0.7) - i * 0.006
            z = 1.22 - (0.71 - 0.1 * i) * t + 0.114 * a * a * t + 0.019 * rand() * t**6
            side = "L" if a > 0 else "R"
            b = max(0, min(1, (t - 0.31) / 0.58))
            return (
                V((x, y, z)),
                tone("763829", 0.43 + 0.32 * a * a + 0.37 * rand()),
                (u * 0.72, t),
                {"Apron" + side: 1.0 - b, "EdgeApron" + side: b},
            )

        burnt.grid(14, 23, panel, flip=True)


def build(parts):
    kiln(parts)
    visor(parts)
    shoulders(parts)
