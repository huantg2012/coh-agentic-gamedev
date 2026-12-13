"""Cut, ease and gather the leather cuff and oiled sleeve on each arm."""

from glove import wrist_weights, elbow_weights
from workbench import *

# The last two numbers are the pressured lip's depth and half width.
# Fold tips feather into the next panel. There is no rotational repetition.
TUCKS = [
    (96, -0.53, 1.68, 14.0, 7.3, 7.2),
    (109, 0.64, 1.1, -15.0, 8.6, 8.9),
    (123, -0.3, 1.76, 24.0, 12.1, 10.4),
    (155, 0.78, 1.86, -34.0, 14.3, 12.2),
    (157, -1.29, 1.34, 25.0, 14.0, 14.8),
    (187, -0.46, 1.56, 27.0, 17.9, 15.6),
    (222, 0.79, 1.43, -38.0, 16.2, 15.6),
    (232, -1.46, 1.35, -29.0, 13.0, 12.5),
    (247, -0.3, 1.68, 22.0, 12.2, 13.1),
    (270, 0.2, 1.49, 18.0, 15.8, 14.6),
    (309, 1.09, 1.91, -25.0, 16.1, 16.1),
    (337, -0.75, 1.58, 47.0, 14.4, 22.1),
    (390, 0.33, 2.2, 58.0, 10.9, 22.5),
    (407, -2.93, 1.69, -45.0, 8.8, 17.4),
    (483, 0.2, 1.97, -38.0, 8.4, 17.8),
    (115, 2.99, 1.98, -23.0, 8.5, 9.7),
    (149, -2.92, 1.21, 19.0, 14.1, 14.1),
    (194, 2.4, 1.78, 38.0, 11.6, 15.8),
    (229, -2.7, 1.75, -24.0, 12.7, 13.7),
    (277, 2.28, 1.54, 37.0, 14.5, 16.8),
    (313, -2.89, 1.42, 44.0, 12.4, 18.9),
]


def rounduv(steps, period, repeat):
    def uv(p, idx, data):
        # Angular UV at the panel split continues to 1, not back to 0.
        u = (idx % steps) / steps
        end = (np.arange(len(u)) // 4) % (steps) == (steps - 1)
        end[(len(p) // steps - 1) * 4 * steps :] = False
        u += np.logical_and(u < 0.5, end)
        return np.column_stack((u * repeat, -p[idx, 1] / period))

    return uv


def cuff(arm):
    flip = arm.sign > 0
    sign = arm.sign

    # The extension of the glove compresses into three soft asymmetric folds.
    def bell(a, d, h=0.0):
        f = d + 3.62 * sin(a + 0.27) + 2.72 * sin(2 * a - 0.059 * d) + 0.82 * cos(4 * a + 0.3)
        r = 29.9 + 8.2 * blend(-17, -4, d) + 2.21 * sin(a * 2 - 0.082 * d) + 1.0 * cos(a * 4 + 0.7)
        for k, y in enumerate([-4, 7.5, 22.0, 35.5]):
            p = f - y + (4 - k) * 1.4 * sin(a + k)
            r += 5.25 * bulge(p, 0, 4.3 + k * 0.42) - 1.88 * bulge(p, 5, 2.8)
        r -= 1.91 * cos(6 * a + 0.12 * d) * blend(39, 21, d)
        return V(
            (
                sign * ((r + h) * sin(a) + 0.65 * cos(0.1 * d)),
                -d - 1.08 * cos(0.351 * f + 0.3),
                (r * 0.79 + h) * cos(a),
            )
        )

    aj = [tau * i / 52 for i in range(52)]
    arm.bands(
        "Glove extension • squeezed folds",
        [[bell(a, d) for a in aj] for d in linear(-17, 54, 48)],
        "Napa",
        wrist_weights,
        flip=flip,
        uv=rounduv(52, 115, 2),
    )

    def lip(a, d, dr=0):
        w = (d - 29) / 52
        r = 43.95 + 4.75 * w + 1.2 * cos(3 * a + 0.73 * w) + 0.73 * sin(6 * a - w)
        return V(
            (
                sign * (r + dr) * sin(a),
                -d - 2.06 * sin(a - 0.58) - 1.06 * cos(2 * a + 0.515) - 2.09 * sin(a + 0.33) * w,
                (r * 0.887 + dr) * cos(a),
            )
        )

    # Cut the cuff from an overlapping strip. The second edge really sits on top.
    start = -0.985 + sign * 0.12

    def cuffpoint(t, d, h=0):
        a = start + t * (tau + 0.38) + 0.061 * (d - 53) / 43
        overlap = blend(0.79, 0.971, t)
        x = (d - 29) / 52
        round_off = blend(0.82, 1, abs(2 * x - 1)) * blend(0.977, 1, t)
        return lip(a + 0.043 * round_off, d + (1 - 2 * x) * round_off * 1.93, h + overlap * 3.88)

    shape = [
        (30, -3.7),
        (28.3, -2.8),
        (28, -1),
        (29, 0.4),
        (30.4, 1.01),
        (32, 0.86),
        (34, 0.26),
        (35, 0.24),
        (37, 0.5),
        (42, 0.91),
        (49, 1.06),
        (56, 1.28),
        (64, 0.96),
        (71, 0.61),
        (74, 0.24),
        (76, 0.26),
        (78, 0.81),
        (79.6, 0.79),
        (81, 0.06),
        (81.22, -1.27),
        (80.5, -2.89),
        (78, -3.71),
        (68, -3.81),
        (42, -3.86),
        (30, -3.7),
    ]
    rows = [[cuffpoint(t, y, r) for t in even(85)] for y, r in shape]

    def leatherUV(p, idx, data):
        return np.column_stack(((idx % 86) / 85 * 3.29, -p[idx, 1] / 89))

    arm.bands(
        "Storm cuff • overlapping leather", rows, "Buff", "Forearm", wrap=False, flip=flip, uv=leatherUV
    )
    for d in [30.2, 79.2]:
        arm.welt("Polished roll", [cuffpoint(t, d, 1.12) for t in even(94)], 0.78, "Piping", "Forearm")
    for d in [35.1, 74.2]:
        arm.welt("Wax groove", [cuffpoint(t, d, 0.28) for t in even(115)], 0.79, "Seam", "Forearm")
        for k in range(57):
            t = (k + 0.5) / 57
            arm.welt(
                "Cuff hand stitch",
                [
                    cuffpoint(t + dt, d + dx, 0.88)
                    for dt, dx in [(-0.0062, -0.13), (0.0001, 0), (0.0062, 0.13)]
                ],
                0.47,
                "Thread",
                "Forearm",
                n=5,
            )
    for t, h, k in [(1, 1.0, "Piping"), (0.988, 0.88, "Seam")]:
        arm.welt(
            "Cut edge",
            [cuffpoint(t, d, h) for d in linear(31, 79, 13)],
            1.07 if k == "Piping" else 0.58,
            k,
            "Forearm",
        )
    for d in [45.0, 64.0]:
        t = 0.949
        p = cuffpoint(t, d, 1.03)
        v = (cuffpoint(t, d + 0.2) - cuffpoint(t, d - 0.2)).normalized()
        u = (cuffpoint(t + 0.004, d) - cuffpoint(t - 0.004, d)).normalized()
        n = (cuffpoint(t, d, 2) - cuffpoint(t, d)).normalized()
        for shape, key in [
            ([(6.48, -0.86), (7.06, 0.21), (6.45, 1.12), (5.0, 1.27)], "Bound"),
            (
                [
                    (5.96, 0.49),
                    (6.41, 1.25),
                    (6.12, 2.23),
                    (5.62, 2.51),
                    (5.42, 2.04),
                    (5.08, 2.13),
                    (4.91, 2.75),
                    (3.87, 3.89),
                    (2.19, 4.46),
                    (0.48, 4.79),
                    (0, 4.8),
                ],
                "Brass",
            ),
        ]:
            arm.bands(
                "Domed brass snap",
                [
                    [p + h * n + r * (cos(a) * u + sin(a) * v) for a in [tau * j / 20 for j in range(20)]]
                    for r, h in shape
                ],
                key,
                "Forearm",
                flip=u.cross(v).dot(n) < 0,
                uv=lambda p, idx, data: p[idx][:, [1, 2]] / 21,
            )
    # Conceal the lining under both ends of the leather even during a wrist bend.
    for y in (32, 76):
        tube = [
            [lip(a, y + offset, dr) for a in aj]
            for offset, dr in [
                (-2, -3.8),
                (-1, -2.9),
                (1, -2.96),
                (1.4, -15.0),
                (0, -25.0),
                (-1, -25.0),
                (-2, -3.8),
            ]
        ]
        arm.bands("Dark lining", tube, "Bound", "Forearm", flip=flip, uv="box")
    # A rolled inner edge, visible when the glove is fully flexed.
    arm.welt("Inside cuff lining", [lip(a, 30, -3.5) for a in aj], 2.74, "Bound", "Forearm", loop=True)


def sleeve(arm):
    sign = arm.sign
    flip = sign > 0
    radial = 64
    aj = [tau * i / radial for i in range(radial)]

    def cut(a, d, h=0):
        u = d / ELBOW
        # Non-circular sections expand over the lateral head of the forearm.
        base = (
            42.1
            + 16.7 * blend(70, 126, d)
            + 4.03 * bulge(d, 83, 7.3)
            + 14.2 * blend(97, 188, d)
            + 5.6 * blend(196, 275, d)
            + 6.4 * blend(296, 489, d)
        )
        base -= 8.8 * bulge(d, 352, 64) + 2.4 * bulge(d, 238, 42)
        base *= sqrt(max(0.0005, 1 - max(0, (d - 483) / 114) ** 2))
        ux = sin(a)
        vz = cos(a)
        earn = blend(68, 103, d) * blend(594, 502, d)
        tension = sin(a * 3 + 0.6 * u) + 0.56 * cos(5 * a - 0.024 * d + sign)
        allowance = (
            2.1 * tension
            + 1.87 * cos(4 * a - 0.63 * u)
            + 1.12 * sin(8 * a + 0.018 * d)
            + 1.08 * sin(5 * a + 0.029 * d)
        )
        allowance += 2.51 * sin(3 * a - 0.067 * d) + 0.78 * sin(7 * a + 0.063 * d)
        allowance += 2.94 * cos(0.72 + 0.022 * d - 5 * a) * bulge(d, 176, 95)
        pressure = 0.0
        drift = 0.0
        for k, (anchor, angle, spread, rise, radius, span) in enumerate(TUCKS):
            if abs(d - anchor) > abs(rise) + 3.1 * span + 16:
                continue
            bearing = a - angle - 0.09 * sign
            # Swing the crease obliquely around the cloth. Suppress the ends
            # before the crest reaches the opposite face of the arm.
            width = blend(cos(spread), 0.96, cos(bearing))
            if width == 0:
                continue
            distance = (
                d
                - anchor
                - rise * sin(bearing)
                - 0.19 * rise * cos(2 * bearing + 0.34)
                - 3.58 * sign * sin(1.7 * k)
            )
            f = distance / (span * (1.04 + 0.18 * sin(2 * bearing + k)))
            if abs(f) > 3.3:
                continue
            flank = 1 if k % 4 != 2 else -1
            ridge = exp(-f * f * 0.92)
            tuck = exp(-(((f - 0.96 * flank) / 0.51) ** 2))
            hem = exp(-(((f + 1.32 * flank) / 0.45) ** 2))
            pressure += radius * width * (ridge - 0.52 * tuck - 0.17 * hem)
            drift += span * flank * width * ridge * 0.49
        # A hard compression where the oilcloth disappears under the cuff.
        r = base + earn * (allowance + pressure) + h
        x = ux * (r - 1.7 * earn) + 3.5 * bulge(d, 163, 62) - 5.1 * bulge(d, 304, 88)
        z = (
            vz * (r * (0.883 + 0.104 * blend(110, 318, d)))
            + 1.3 * earn * cos(0.03 * d)
            + 3.71 * bulge(d, 450, 138)
        )
        y = -d + earn * (drift + 1.6 * cos(0.04 * d - 3 * a))
        return V((x * sign, y, z))

    def tint(v):
        x, y, z = v
        a = math.atan2(x * sign, z)
        stain = 0.91 + 0.06 * sin(a * 5 - y * 0.025) + 0.08 * sin(0.053 * y + 2 * a)
        amount = blend(61, 101, -y) * blend(597, 578, -y)
        shade = (0.53 + 0.47 * amount) * stain
        return (shade * 0.87, shade * 0.97, shade)

    lengths = (
        linear(65, 320, 79) + linear(324, 476, 31) + [488 + 109 * cos(t) for t in linear(pi * 0.5, 0, 14)]
    )
    rows = [[cut(a, d) for a in aj] for d in lengths]
    # Close the shoulder with its forward and back panels meeting at a rounded seam.
    rows.append([V((p.x * 0.015, -598.0, p.z * 0.015)) for p in rows[-1]])
    arm.bands(
        "Gathered oilskin • sleeve",
        rows,
        "Canvas",
        elbow_weights,
        flip=flip,
        uv=rounduv(radial, 164, 3),
        fade=tint,
        cap=True,
    )
    for a in [-1.18, 1.986]:
        seam = [cut(a + 0.12 * sin(0.014 * d), d, 0.77) for d in lengths[5:-4]]
        arm.welt("Flat felled seam", seam, 1.41, "OilEdge", elbow_weights)
        arm.welt(
            "Top seam",
            [cut(a + 0.12 * sin(0.014 * d) + 0.045, d, 0.48) for d in lengths[5:-4]],
            0.77,
            "OilEdge",
            elbow_weights,
        )
    # The end under the keeper's mantle is cut separately from the sleeve.
    # A narrow, worn seam follows the rounded shoulder cap.
    arm.welt(
        "Armscye seam",
        [cut(a, 500 + 9 * sin(a + 0.35), 0.55) for a in aj],
        2.08,
        "OilEdge",
        elbow_weights,
        loop=True,
    )
