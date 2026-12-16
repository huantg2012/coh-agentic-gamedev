"""司风者. Porcelain valve mask, one broken sector and a cascade of hinged fan tiles."""

from math import cos, sin, pi, tau
from forming import Form, GRADES, V, X, Y, Z, shard, tone, rand

RUST = "775240"
PORCELAIN = "d4c9b9"


def mask(parts):
    slip = Form(parts, "Sight | split beak", "Slip", "Mask")
    recess = Form(parts, "Sight | carbon liner", "Brick", "Mask")
    light = Form(parts, "Sight | draught", "ChoirPearl", "Eye")
    clamp = Form(parts, "Sight | gudgeons", "Forge", "Mask")

    def center(t):
        return V((-0.105 - 0.026 * t, -0.354 - 0.352 * t**1.31, 2.282 - 0.672 * t))

    def at(t, u, side, back=0):
        r = sin(min(1.0, t * 1.81) * pi * 0.84) ** 0.54
        taper = max(0.047, min(1.0, (1.0 - t) ** 0.84 * 3.6))
        w = (0.163 * r * (1.0 - 0.76 * t) + 0.008 * (1.0 - t) + 0.005) * taper
        d = (0.204 * r * (1.0 - 0.76 * t) + 0.016 * (1.0 - t)) * taper
        slit = 0.023 * max(0.0, sin(pi * min(1.0, max(0.0, (t - 0.15) / 0.481)))) ** 0.72
        a = u * pi
        # Widen the elongated vent without opening the back of the beak.
        return center(t) + V(
            (side * ((w + back) * sin(a) + slit * (1 - u)), 0.91 * back - (d + back) * cos(a), 0.0)
        )

    for side, valve in [(-1, "RightValve"), (1, "LeftValve")]:

        def panel(t, u, j, i):
            tp = t + 0.004 * sin(u * 7.43 + t * 11.41) * sin(t * pi)
            p = at(tp, u, side)
            v = 0.24 * (1.0 - abs(2 * u - 1))
            edge = max(0.0, 1.0 - u * 17.81)
            color = tone(PORCELAIN, (0.93 + 0.08 * rand() - 0.33 * tp - 0.51 * edge) * (1 - 0.23 * u))
            return p, color, (u * 0.96, t * 1.28), {"Mask": 1.0 - v, valve: v}

        slip.grid(53, 28, panel, flip=side == 1)
        for i in range(22):
            t = 0.086 + i * 0.032
            a, b = at(t, 0, side), at(t + 0.032, 0, side)
            recess.quad(a, b, b + Y * 0.043, a + Y * 0.043, "4a362c")
        for i in range(3):
            p = V((-0.103 + side * 0.123, -0.4 + 0.034 * i, 2.08 + 0.013 * i))
            clamp.tube([p, p + X * side * 0.064], [0.046, 0.029], RUST, 12)
            clamp.bead(p + X * side * 0.064, 0.019, "977b64", n=9)
    path = []
    for i in range(14):
        t = 0.144 + i * 0.036
        p = (at(t, 0, -1) + at(t, 0, 1)) * 0.5
        path.append(p + Y * 0.029)
    recess.tube(path, [0.016] + [0.034] * 10 + [0.022, 0.014, 0.009], "0b0e13", 11)
    path = [p - Y * 0.035 for p in path[2:-2]]
    light.tube(path, [0.001, 0.004, 0.006, 0.007, 0.007, 0.007, 0.006, 0.004, 0.003, 0.001], "92eeff", 8)
    for i in range(10):
        side = 1 if i % 2 == 0 else -1
        t = 0.09 + rand() * 0.27
        u = 0.11 + rand() * 0.48
        p = at(t, u, side)
        seam = [p]
        for j in range(4):
            t += rand() * 0.043
            u += 0.052 * (rand() - 0.71)
            seam.append(at(t, u, side))
        recess.tube(seam, [0.0003, 0.0011, 0.0013, 0.00071, 0.00024], "734930", 4)


def fan(parts):
    base = Form(parts, "Turbine | double frame", "Forge", "Pneuma")
    worn = Form(parts, "Turbine | flaking paint", "Slip", "Pneuma")
    iron = Form(parts, "Turbine | spindle", "Forge", "Pneuma")
    vanes = Form(parts, "Fan | fired vanes", "Slip", "Pneuma")
    stitches = Form(parts, "Fan | transverse ribs", "Forge", "Pneuma")
    shards = [Form(parts, grade, "Slip", "Pneuma") for grade in GRADES]

    def wheel(a, r, d=0):
        return V((0.004 + r * cos(a), 0.061 + d + 0.146 * r * cos(a) - 0.056 * r * sin(a), 2.08 + r * sin(a)))

    hub = wheel(0, 0)
    for r, d, t, colour in [
        (0.086, -0.353, 0.261, "4e3025"),
        (0.139, -0.123, 0.168, "5d3d32"),
        (0.076, 0.045, 0.035, "342726"),
        (0.048, 0.07, 0.03, "a67755"),
    ]:
        iron.tube([hub + d * Y, hub + Y * (d + t)], r, colour, 22)
    iron.tube([(0.032, 0.044, 1.42), (0.052, 0.119, 1.61), hub], [0.088, 0.076, 0.047], "4f3429", 12)
    start, end = -0.84, pi + 0.712
    for j, (r, w) in enumerate(((0.379, 0.016), (0.414, 0.013), (0.768, 0.031))):
        n = 47 if j == 2 else 32
        for i in range(n):
            a = start + (end - start) * i / n
            b = start + (end - start) * (i + 1) / n
            if i in (0, n - 1) and j == 2:
                continue
            base.block(
                wheel(a, r - w, -0.023),
                wheel(b, r - w, -0.023),
                wheel(b, r + w, -0.023),
                wheel(a, r + w, -0.023),
                wheel(a, r - w, 0.022),
                wheel(b, r - w, 0.022),
                wheel(b, r + w, 0.022),
                wheel(a, r + w, 0.022),
                tone(RUST, 0.54 + 0.76 * rand()),
            )
            if rand() < 0.86:
                outer = wheel(a, r - 0.014, -0.024)
                worn.quad(
                    outer,
                    wheel(b, r - 0.012, -0.024),
                    wheel(b, r + 0.001 + rand() * 0.023, -0.024),
                    wheel(a, r + 0.009, -0.024),
                    tone("70847a", 0.46 + rand() * 0.51),
                )
            if j == 2 and i % 2:
                base.bead(wheel(a, r, -0.03), 0.011, "ad765a", n=5)
                base.bead(wheel(a, r, 0.025), 0.011, "806049", n=5)
    for i in range(11):
        a = start + 0.092 + (end - start - 0.18) * i / 10
        d = 0.156 if i not in (0, 10) else 0.391
        if i in (0, 10):
            continue
        base.tube([wheel(a, 0.069), wheel(a, d), wheel(a, 0.79)], [0.041, 0.024, 0.014], RUST, 7)
        for r in [0.157, 0.407, 0.746]:
            for k in (-1, 1):
                base.tube(
                    [wheel(a, r - 0.057, 0.027 * k), wheel(a, r + 0.049, 0.027 * k)], 0.023, "594038", 4
                )
                for s in (-1, 1):
                    base.bead(wheel(a, r + 0.033 * s, 0.042 * k), 0.011, "ad8060", n=5)
    # Spokes and inner hinges are rigid. The tips flex with the secondary
    # resonator joints, preserving the broken half of the wheel in all poses.
    for i in range(10):
        a = 1.467 - i * 0.242
        size = 0.353 + 0.16 * sin(i * 0.327) + rand() * 0.099
        breaks = [0.996 + 0.044 * rand() - 0.063 * (j % 4 == 1 and rand() < 0.58) for j in range(19)]
        name = "Resonator" + str(i + 1)

        def blade(t, u, m, j, skin=0):
            q = t * breaks[j]
            d = 0.427 + q * size * (0.72 + 0.26 * u) + 0.133 * q * u
            angle = a + 0.194 * u - q * (0.189 + 0.094 * u) + 0.062 * sin(q * pi)
            offset = -0.087 + 0.133 * u - 0.181 * q + 0.082 * q * q + 0.042 * sin(u * pi) + skin
            p = wheel(angle, d, offset)
            flex = 0.53 * q**1.7
            pigment = ("9e907c", "c6b49b", "66564a", "817264")[i % 4]
            illumination = 0.41 + q * 0.55 + 0.24 * rand() + 0.09 * sin(u * 9.0)
            if j == 0 or j == 18 or m == 9:
                illumination += 0.29
            if skin:
                illumination *= 0.62
            return (p, tone(pigment, illumination), (0.55 * u, t * 1.63), {name: flex, "Pneuma": 1 - flex})

        vanes.grid(9, 18, blade)
        vanes.grid(9, 18, lambda *args: blade(*args, 0.009), flip=True)
        for t in [0, 0.16, 0.87]:
            row = [blade(t, j / 18, 0, j) for j in range(19)]
            path = [p - Y * 0.002 for p, *_ in row]
            stitches.tube(path, 0.007 if t < 0.3 else 0.0034, "746150", 5, [v[3] for v in row])
        for j in range(7):
            p, _, _, bone = blade(0.02, 0.1 + j * 0.131, 0, j)
            stitches.bead(p, 0.009, "a67b52", bone, n=6)
        for k, tool in enumerate(shards):
            if k == 0 and i not in (0, 8):
                continue
            for j in range([2, 4, 7][k]):
                p, _, _, bone = blade(0.61 + rand() * 0.36, rand(), 0, j)
                out = V((cos(a - 0.71), -0.41, sin(a - 0.71)))
                shard(
                    tool,
                    p,
                    out,
                    V((-sin(a), 0, cos(a))),
                    0.066 + rand() * (0.08 + k * 0.043),
                    0.025 + rand() * 0.054,
                    tone("b7c9cd", 0.55 + 0.39 * rand()),
                    bone,
                    0.35,
                    5,
                )
    for k in [1, 2]:
        for j in range(4 + k * 8):
            a = 2.07 + rand() * 1.67
            out = V((cos(a + 0.369), 0.06, sin(a + 0.369)))
            p = wheel(a, 0.781, -0.025)
            shard(
                shards[k],
                p,
                out,
                V((-sin(a), 0, cos(a))),
                0.071 + rand() * k * 0.091,
                0.023 + rand() * 0.049,
                tone("beb598", 0.64 + rand() * 0.53),
                "Pneuma",
                0.37,
            )


def sashes(parts):
    cloth = Form(parts, "Mantle | coiled madder", "Twill", "Neck", 5)
    streamers = Form(parts, "Wind-torn selvage", "Twill", "Chest", 5)
    fray = Form(parts, "Exposed warp", "Twill", "Chest", 5)
    for i in range(7):

        def band(t, u, *_):
            a = tau * u
            r = 0.231 - 0.016 * i + 0.043 * sin(pi * t) + 0.016 * sin(a * 4 + t * 2.71 + i * 0.21)
            z = 1.691 + i * 0.042 + 0.023 * sin(a * 3.8 + i * 0.91) - (0.217 - 0.019 * i) * cos(a) + t * 0.083
            x = -0.041 - 0.008 * i + r * sin(a)
            y = -0.12 - 0.028 * i - r * 1.04 * cos(a)
            w = max(0.0, min(1.0, 0.022 + i * 0.13 + 0.11 * t))
            return (
                (x, y, z),
                tone("823326", 0.42 + 0.61 * t + rand() * 0.12),
                (u * 2.31, t * 0.27),
                {"Neck": w, "Chest": 1 - w},
            )

        cloth.grid(5, 39, band)

    def silk(path, weights, width, pigment):
        n = 7
        prev = []
        for j, (p, bone) in enumerate(zip(path, weights)):
            t = j / (len(path) - 1)
            v = width * (0.95 + rand() * 0.17) * (1.0 - t**5)
            row = []
            for k in range(n + 1):
                u = k / n
                offset = (u - 0.5) * v
                q = p + V(
                    (
                        offset,
                        0.018 * sin(3.0 * u + 12 * t) + 0.009 * sin(u * 11 + t * 8),
                        offset * 0.44 * sin(t * 5.3),
                    )
                )
                q += V((0.007, 0.003, 0.11 * t**11)) * (rand() - 0.51)
                c = tone(pigment, 0.62 + 0.21 * sin(21.2 * u + 5.71 * t) + rand() * 0.39)
                if k in (0, n):
                    c = tone(c, 1.38)
                row.append(streamers.point(q, c, (u * 0.36, t * 1.42), bone))
            if j:
                for k in range(1, n + 1):
                    if t > 0.47 and (k % 7 == 0 or k == 1) and rand() < 0.14:
                        continue
                    streamers.facet(prev[k - 1], prev[k], row[k], row[k - 1])
            prev = row
        for j in range(14):
            k = int(rand() * (len(path) - 6))
            p = path[k] + X * (width * 0.49 * (1 if j % 2 else -1))
            fray.tube(
                [p, p + V((0.02, -0.003, -0.047)), p + V((0.019, -0.013, -0.057 - rand() * 0.081))],
                [0.00091, 0.0007, 0.00013],
                "9d5a42",
                4,
                weights[k],
            )

    for j in range(4):
        path = []
        bones = []
        for i in range(34):
            t = i / 33
            p = V(
                (
                    -0.141 + j * 0.043 + 0.53 * t**1.73 + 0.059 * sin(t * 6 + j * 0.74),
                    -0.362 - 0.046 * sin(t * 2.7) - 0.017 * j + 0.049 * t,
                    1.794 - t * (1.03 + 0.148 * j) + 0.047 * sin(t * 6.1 + j * 0.54),
                )
            )
            a = min(1.0, t * 2.3)
            b = max(0.0, min(1.0, t * 1.71 - 0.71))
            path.append(p)
            bones.append({"Chest": 1.0 - a, "SkirtL": a - b, "HemL": b})
        silk(path, bones, 0.089 if j != 1 else 0.046, "7b2b21" if j % 2 else "53231f")
    # The sleeve bunches above the descending hand. Attach the inner warp
    # to the forearm and let the outer end trail independently below it.
    for j in range(3):

        def sleeve(t, u, i, k):
            a = -0.73 + u * 4.39
            start = V((0.341, -0.347, 1.297)).lerp(V((0.416, -0.456, 1.197)), j * 0.37)
            r = 0.076 + 0.015 * j + 0.083 * t + 0.013 * sin(16 * a + 3 * t)
            x = start.x + sin(a) * r + 0.04 * t
            y = start.y + r * cos(a) + (0.17 + 0.28 * abs(cos(a))) * t
            z = start.z + 0.058 - (0.633 - j * 0.136) * t + 0.131 * t * cos(a) + rand() * 0.074 * t**8
            w = min(1.0, t * 1.12)
            b = max(0.0, 0.9 * t**2)
            c = tone("403b43" if j == 1 else "303241", 0.86 + 0.29 * rand() + 0.24 * sin(16 * a + t * 3))
            return ((x, y, z), c, (u * 1.44, t * 1.85), {"ForearmL": 1.0 - w, "SleeveL": w - b, "RagL": b})

        cloth.grid(16, 22, sleeve)
    # Pennons trace the same wind as the vanes outside the playable bank.
    for j, idx in enumerate([3, 2, 1, 4]):
        path = []
        bones = []
        a = -0.51 - 0.097 * j
        for i in range(31):
            t = i / 30
            w = max(0.0, min(1.0, t * 3.17 - 0.13))
            z = max(0.0, min(1.0, t * 2.31 - 1.31))
            path.append(
                V(
                    (
                        0.746 * cos(a) + 0.294 * t + 0.093 * sin(t * 7.8 + j) * t,
                        0.083 + 0.011 * j + 0.031 * cos(t * 8.1 + j),
                        2.08 + 0.746 * sin(a) - (0.76 + rand() * 0.016 + 0.13 * sin(j * 2.46)) * t,
                    )
                )
            )
            bones.append({"Pneuma": 1.0 - w, "Pendulum" + str(idx): w - z, "Chime" + str(idx): z})
        silk(path, bones, 0.045, "752620")


def build(kit):
    mask(kit)
    fan(kit)
    sashes(kit)
