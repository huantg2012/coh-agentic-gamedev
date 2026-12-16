"""负蚌潜夫. The faceplate, back valves and hanging ropes share the bearer performances."""

from math import sin, cos, pi, tau
from forming import Form, V, X, Y, Z, tone, rand, GRADES, frame
from tarnish import NACRE, CORD, BRONZE, KELP
from shellwork import wave, colony, barnacle, circ, ring, arc, cable, tassel, film, mix_col

PATINA = "467572"
BRASS = "976750"
SHADE = "21202b"


def helmet(parts):
    bronze = Form(parts, "Bell | copper spun in sections", BRONZE, "Mask")
    flange = Form(parts, "Portholes | cast frame", BRONZE, "Mask")
    liner = Form(parts, "Portholes | blind glass", KELP, "Mask")
    bolts = Form(parts, "Fairleads | pitted rivets", BRONZE, "Mask")
    light = Form(parts, "Portholes | warm wick", "BearerLumen", "Eye")
    growth = Form(parts, "Bell | crust", NACRE, "Mask")
    c = V((-0.096, -0.519, 1.669))
    out = V((-0.074, -1.0, -0.091)).normalized()
    u, v = frame(out)

    def at(a, q, d=0):
        theta = 0.738 + q * 2.177
        return c + out * ((0.284 + d) * cos(theta)) + (u * cos(a) + v * sin(a)) * (0.274 + d) * sin(theta)

    def per(t, s, i, j):
        a = s * tau
        col = mix_col(PATINA, BRASS, 0.19 + 0.24 * sin(a * 4.6 + t * 6) + 0.17 * rand())
        return at(a, t), tone(col, 0.77 + 0.29 * cos(a * 9) + 0.29 * rand()), (s * 3, t * 1.31)

    bronze.grid(21, 72, per)
    for q, thick in ((0.0, 0.013), (0.032, 0.005), (0.39, 0.006), (0.43, 0.008), (0.76, 0.015)):
        flange.tube(
            [at(i * tau / 48, q, 0.004) for i in range(49)], thick, BRASS if q != 0.39 else "364646", 7
        )
    for j in range(12):
        a = tau * j / 12
        bronze.tube([at(a, i / 20, 0.002) for i in range(2, 18)], 0.0037, "7c5842", 5)
        bolts.bead(at(a, 0.402, 0.006), 0.009, "b88568", n=7)
        if j % 4 == 2:
            colony(growth, at(a, 0.28, 0.003), (at(a, 0.28) - c).normalized(), 0.023, None, 4)

    def port(center, axis, radius, main=False):
        nonlocal flange
        x, y = frame(axis)

        def p(a, r, d):
            return center + (cos(a) * x + sin(a) * y) * radius * r + axis * d * radius

        profile = [
            (0.64, -0.23),
            (0.69, 0.22),
            (0.81, 0.3),
            (0.96, 0.27),
            (0.97, 0.16),
            (1.16, 0.11),
            (1.18, -0.02),
            (0.96, -0.13),
        ]
        for j in range(len(profile) - 1):
            for k in range(36):
                a = tau * k / 36
                b = tau * (k + 1) / 36
                col = ("1d1e28", "885338", "bc855b", "564133", "734c38", "ab7858", "522e23")[j]
                flange.quad(
                    p(a, *profile[j]),
                    p(b, *profile[j]),
                    p(b, *profile[j + 1]),
                    p(a, *profile[j + 1]),
                    tone(col, 0.78 + 0.36 * rand()),
                )
        for j in range(12):
            a = tau * j / 12
            bolts.tube([p(a, 1.051, 0.089), p(a, 1.051, 0.18)], radius * 0.061, "ba916b", 6)
            if main:
                bolts.tube(
                    [p(a, 0.69, 0.235), p(a, 0.31, 0.176), p(a, 0.068, 0.152)],
                    [0.0047, 0.0031, 0.0023],
                    "80573d",
                    5,
                )
        liner.bead(
            center + axis * radius * 0.033,
            radius * 0.79,
            "130f19",
            n=21,
            aspect=(1, 1, 0.19),
            direction=axis,
        )
        for t in (0.29, 0.58):
            ring(bolts, center + axis * (radius * 0.193), x, y, t * radius, 0.0028, "805b47", n=27, sides=5)
        if main:
            for q, r, colour in (
                (0.181, 0.127, "644036"),
                (0.29, 0.117, "e89d62"),
                (0.349, 0.068, "ffecd4"),
            ):
                surface = bolts if q < 0.19 else light
                surface.bead(center + axis * q * radius, r * radius, colour, n=12, direction=axis)
            for j in range(17):
                a = 2 * pi * j / 17
                liner.tube([p(a, 0.67, 0.14), p(a, 0.144, 0.162)], 0.0017, "583231", 3)

    port(c + out * 0.206, out, 0.196, True)
    for k, side in [(-1, "R"), (1, "L")]:
        a = V((k, -0.02, 0.067)).normalized()
        port(c + a * 0.258, a, 0.086)
        pipe = [
            c + a * 0.166 + Z * 0.13,
            c + a * 0.255 + Z * 0.146,
            c + a * 0.292 + Z * 0.067 + Y * 0.151,
            c + a * 0.233 + Y * 0.28 - Z * 0.076,
            c + a * 0.214 + Y * 0.44 - Z * 0.141,
        ]
        bronze.tube(
            pipe, [0.013, 0.024, 0.031, 0.026, 0.027], "37413b", 10, ["Mask"] * 3 + ["Nape", "Thorax"]
        )
        for j in range(6):
            q = at(k * 1.37 - 0.08 * j, 0.132 + rand() * 0.23, 0.0)
            colony(growth, q, (q - c).normalized(), 0.006 + rand() * 0.009, None, 3)
        for j in range(6):
            a = pi + (0.29 + 0.69 * rand()) * k
            length = 0.031 + rand() * 0.129
            p = c + out * 0.219 - Z * 0.185 + X * (k * 0.031 + rand() * 0.066 * k)
            p.z += 0.026 * cos(a)
            q = p - Z * length
            liner.tube(
                [p, p - Z * length * 0.43, q],
                [0.0041, 0.0026, 0.001],
                "668076",
                5,
                ["Mask", "Drip" + side, "Drip" + side],
            )
    top = c + Z * 0.273
    flange.tube([top - Z * 0.017, top + Z * 0.019], 0.082, "4a352d", 21)
    ring(flange, top + Z * 0.023, X, Y, 0.066, 0.009, "b48467")
    flange.tube([top + Z * 0.031 - X * 0.053, top + Z * 0.031 + X * 0.053], 0.007, "9f6344")
    flange.tube([top + Z * 0.031 - Y * 0.053, top + Z * 0.031 + Y * 0.053], 0.007, "9f6344")
    for side in (-1, 1):
        a = c + Z * 0.2 + X * side * 0.148
        ring(flange, a, X, Z, 0.038, 0.009, BRASS, n=13)
    base = V((-0.053, -0.239, 1.621))
    for i in range(3):
        ring(bronze, base + Z * 0.032 * i, X, Y, 0.244 - 0.019 * i, 0.023, "655142", "Thorax")


def back(parts):
    shell = Form(parts, "Clutch | three adult oysters", NACRE, "Drum")
    foul = Form(parts, "Clutch | limpet beds", NACRE, "Drum")
    web = Form(parts, "Clutch | torn mantle", KELP, "Drum")
    ends = Form(parts, "Clutch | wet silk", CORD, "Drum")
    grades = [Form(parts, name, NACRE, "Drum") for name in GRADES]
    forms = []
    for i in range(4):
        base = V((0.024 + 0.036 * i, 0.026 + 0.04 * i, 1.42 - 0.018 * i))
        way = V((0.22 + 0.094 * i, 0.29 + 0.24 * i, 1 - 0.164 * i))
        pos = wave(
            shell,
            base,
            way,
            X,
            0.494 - 0.037 * i,
            0.96 - 0.099 * i,
            0.27 - 0.016 * i,
            0.071,
            i * 2.31 + 0.3,
            ("813c48", "a95652", "793844", "502939")[i],
            n=48,
            layers=18,
        )
        forms.append(pos)
        for k in (-1, 1):
            for j in range(4):
                u = (0.64 + rand() * 0.33) * k
                q = pos(u, 0.61 + 0.366 * rand(), 0.26)
                colony(foul, q, V((k, -0.23, 0.42)), 0.017 + rand() * 0.018, None, 5)
            if i:
                film(
                    web,
                    ends,
                    pos(k * 0.94, 0.99),
                    forms[i - 1](k * 0.83, 0.97),
                    pos(0.82 * k, 0.33),
                    "a25d62",
                )
        for j in range(21):
            q = pos(rand() * 1.94 - 0.97, 0.98, rand())
            tassel(ends, q, 0.034 + rand() ** 1.8 * 0.22, 0.0045 + rand() * 0.009, "766054")
    for j in range(17):
        q = forms[-1](rand() * 2 - 1, rand() * 0.6 + 0.39, 0.92)
        colony(foul, q, V((0.31, 1, 0.66)), 0.011 + rand() * 0.021, None, 3)
    for k, g in enumerate(grades):
        for i in range((6, 12, 22)[k]):
            s = 1 if i % 2 else -1
            mantle = forms[i % 4]
            a = mantle((0.24 + 0.69 * rand()) * s, 0.61 + 0.37 * rand(), 0.41)
            direction = V((s * 0.64, 0.63 * rand() - 0.12, 1.0)).normalized()
            q = 0.041 + rand() * 0.06
            wave(
                g,
                a,
                direction,
                V((0, 1, 0.12)),
                q * 0.73,
                q * (1.44 + k * 0.91),
                q * 0.33,
                0.021,
                rand() * tau,
                "365958",
                n=7,
                layers=4,
            )
            barnacle(g, a + q * 0.27 * Z, direction, q * 0.58, n=6)
            g.bead(a + direction * q * 0.53, q * 0.22, "94e1cc", n=7)


def haul(parts):
    cord = Form(parts, "Hawsers | counterlaid flax", CORD, "Thorax", 5)
    crust = Form(parts, "Wrists | attached oysters", NACRE, "Thorax", 5)
    skin = Form(parts, "Wrists | kelp knots", KELP, "Pelvis", 5)
    for k, s, p, q, f in [
        (1, "L", V((0.166, -0.302, 1.643)), V((0.351, -0.141, 1.281)), V((0.416, -0.337, 0.917))),
        (-1, "R", V((-0.307, -0.22, 1.58)), V((-0.416, -0.275, 1.216)), V((-0.533, -0.471, 0.775))),
    ]:
        for a, b, bone, r in [(p, q, "Upper" + s, 0.12), (q, f, "Fore" + s, 0.093)]:
            axis = (b - a).normalized()
            u, v = frame(axis)
            for i in range(13):
                t = 0.18 + rand() * 0.64
                normal = V((k * (0.6 + rand() * 0.47), 0.68 - rand() * 1.49, 0.32)).normalized()
                center = a.lerp(b, t) + normal * (r * (1.08 - 0.44 * t))
                if i % 3:
                    colony(crust, center, normal, 0.014 + rand() * 0.018, bone, 4)
                else:
                    wave(
                        crust,
                        center,
                        normal + Z * 1.21,
                        Y,
                        0.057,
                        0.103,
                        0.043,
                        0.019,
                        rand() * tau,
                        "715747",
                        bone,
                        10,
                        5,
                    )
            for j in range(2):
                center = a.lerp(b, 0.162 + 0.058 * j)
                cable(cord, circ(center, u, v, r * (1.07 - 0.021 * j)), 0.0076, "846749", bone, 2)
        p0 = V((-0.034 + k * 0.201, 0.149, 1.58))
        p1 = p + V((-k * 0.053, 0.033, 0.143))
        p2 = V((-0.061 + 0.13 * k, -0.438, 1.527))
        p3 = V((0.051 * k, -0.361, 1.361))
        for j in range(3):
            a = arc(p0, p1, -0.071, 13) + arc(p1, p2, 0.016, 14)[1:] + arc(p2, p3, 0.033, 13)[1:]
            cable(
                cord,
                [v + X * k * (j * 0.021 - 0.023) - Y * 0.009 * j for v in a],
                0.011 - 0.001 * j,
                "b19571",
            )
    for j in range(3):
        path = [
            V(
                (
                    -0.024 + 0.267 * cos(i * tau / 59),
                    -0.071 + 0.253 * sin(i * tau / 59),
                    1.248 + 0.023 * j + 0.053 * cos(i * tau / 59 + 0.36 * j),
                )
            )
            for i in range(60)
        ]
        cable(cord, path, 0.015, "967655", "Pelvis")
    knot = V((0.103, -0.34, 1.29))
    for i in range(6):
        ring(cord, knot + Z * (i - 3) * 0.008, X, Y, 0.041, 0.011, "a4855f", "Pelvis", n=16)
        end = knot + V((rand() * 0.17 - 0.04, -0.05, -rand() * 0.24 - 0.08))
        cable(cord, arc(knot, end, 0.031, 14), 0.008, "ac8962", "BeltTail", 2)
    for i in range(39):
        a = i * tau / 39
        k = "L" if cos(a) > 0 else "R"
        bone = "Apron" + k if sin(a) < 0 else "Train" + k
        start = V((0.279 * cos(a) - 0.02, 0.316 * sin(a) - 0.052, 1.186))
        tassel(
            skin,
            start,
            0.17 + rand() * 0.36,
            0.006 + rand() * 0.038,
            "433b3f",
            bone,
            wind=V((0.24 * cos(a), sin(a), 0)),
        )


def physiology(parts):
    skin = Form(parts, "Pressurised hide | primary folds", KELP, "Thorax", 3)
    creases = Form(parts, "Pressurised hide | veins", KELP, "Thorax", 3)

    def belly(a, b, bone, radii, cast="57525a", oval=0.89):
        axis = (b - a).normalized()
        u, v = frame(axis)

        def muscle(t, angle):
            f = t * (len(radii) - 1)
            k = min(len(radii) - 2, int(f))
            girth = radii[k] + (radii[k + 1] - radii[k]) * (f - k)
            l = angle + sin(t * 3.4) * 0.19
            d = 0.98 + 0.034 * sin(6 * l + 4 * t) + 0.046 * cos(4 * l - 2 * t) + 0.019 * sin(9 * l)
            return a.lerp(b, t) + (u * cos(l) + v * oval * sin(l)) * d * girth

        def shape(t, w, i, j):
            l = w * tau
            c = mix_col(cast, "806e64", 0.43 + 0.21 * sin(l * 4 - t * 2) + 0.17 * rand())
            return (
                muscle(t, l),
                tone(c, 0.75 + 0.27 * cos(l * 4.1 + t * 0.3) + 0.28 * rand()),
                (w * 1.36 + 0.07 * t, t * 0.81 + 0.14 * w),
                bone,
            )

        skin.grid(22, 26, shape)
        for i in range(8):
            a0 = rand() * tau
            p = [muscle(0.23 + j * 0.043, a0 + 0.07 * cos(j * 1.21)) for j in range(14)]
            creases.tube(p, [0.0041 * sin((j + 1) * pi / 15) for j in range(14)], "79655e", 4, bone)

    for k, s, p, q, f, hip, knee, ankle in [
        (
            1,
            "L",
            V((0.166, -0.302, 1.643)),
            V((0.351, -0.141, 1.281)),
            V((0.416, -0.337, 0.917)),
            V((0.103, -0.041, 1.197)),
            V((0.264, -0.16, 0.661)),
            V((0.373, 0.038, 0.155)),
        ),
        (
            -1,
            "R",
            V((-0.307, -0.22, 1.58)),
            V((-0.416, -0.275, 1.216)),
            V((-0.533, -0.471, 0.775)),
            V((-0.131, -0.041, 1.197)),
            V((-0.288, -0.239, 0.669)),
            V((-0.332, -0.008, 0.155)),
        ),
    ]:
        arm = "Upper" + s
        fore = "Fore" + s
        belly(
            p.lerp(q, -0.21),
            q.lerp(p, -0.072),
            arm,
            [0.033, 0.125, 0.143, 0.138, 0.127, 0.121, 0.106, 0.089, 0.073, 0.011],
        )
        belly(
            q.lerp(f, -0.16),
            f.lerp(q, -0.1),
            fore,
            [0.034, 0.078, 0.111, 0.114, 0.098, 0.081, 0.064, 0.052, 0.048, 0.019],
        )
        belly(
            knee.lerp(ankle, -0.1),
            ankle.lerp(knee, -0.13),
            "Shin" + s,
            [0.02, 0.073, 0.092, 0.122, 0.121, 0.102, 0.079, 0.063, 0.057, 0.008],
        )
        belly(
            hip.lerp(knee, 0.27),
            knee.lerp(hip, -0.095),
            "Thigh" + s,
            [0.074, 0.127, 0.136, 0.127, 0.118, 0.11, 0.083, 0.066, 0.021],
        )
        palm = f + V((k * 0.013, -0.018, -0.063))
        skin.bead(palm, 0.061, "584f50", "Palm" + s, 14, (0.86, 1.01, 1.74), V((k * 0.2, -0.2, -1)))
        for j in range(7):
            offset = V(((j - 3) * 0.013, -0.023, 0.0))
            start = f.lerp(q, 0.31) + offset - Y * 0.026
            middle = f + offset - Y * 0.011
            end = palm + offset + V((k * 0.013, -0.033, -0.098))
            creases.tube(
                [start, middle, end], [0.009, 0.006, 0.0021], "807063", 5, [fore, fore, "Palm" + s]
            )
            p = ankle.lerp(knee, 0.33) + offset - Y * 0.036
            m = ankle + offset - Y * 0.026
            b = ankle + offset + V((0.041 * k, -0.114, -0.079))
            creases.tube(
                [p, m, b], [0.011, 0.008, 0.0041], "7f6c65", 5, ["Shin" + s, "Shin" + s, "Foot" + s]
            )
        for at, bone, direction, radius in [
            (f, fore, (f - q).normalized(), 0.054),
            (ankle, "Shin" + s, (ankle - knee).normalized(), 0.061),
        ]:
            u, v = frame(direction)
            for j in range(3):
                ring(
                    creases,
                    at - direction * (0.033 + j * 0.012),
                    u,
                    v,
                    radius + 0.004 * j,
                    0.0066,
                    "50433e",
                    bone,
                    n=19,
                )
            for j in range(7):
                center = at - direction * (0.05 + rand() * 0.061) + X * k * radius * 0.77
                barnacle(creases, center, V((k, -0.28, 0.02)), 0.006 + 0.011 * rand(), bone)
        for j in range(7):
            a = j / 6
            leg = knee.lerp(ankle, 0.23 + 0.46 * a)
            barnacle(creases, leg + X * k * 0.079, V((k, -0.26, 0.14)), 0.013 + rand() * 0.021, "Shin" + s)
    belly(
        V((-0.021, -0.122, 1.336)),
        V((-0.062, -0.242, 1.718)),
        "Thorax",
        [0.133, 0.172, 0.211, 0.242, 0.281, 0.279, 0.254, 0.204, 0.063],
        oval=0.8,
    )


def build(parts):
    physiology(parts)
    helmet(parts)
    back(parts)
    haul(parts)
