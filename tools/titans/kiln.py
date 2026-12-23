"""吞窑巨像. Masonry courses, wheel axles and claws from titan-kiln-views-02."""

from math import cos, pi, sin, sqrt, tau
from random import Random

from sculpt import Model, V, X, Y, Z, lin, ramp

BRASS = 0xBC8245
RIM = 0xE6B771
SOOT = 0x382524
IRON = 0x65483E
RUST = 0x8B5635
HOT = 0xFFB333
SIDES = ((-1, ".R"), (1, ".L"))


def shape(title):
    m = Model("kiln", title, 400, 892, 0.166, 320, 1457)
    rng = Random(2701)
    rand = rng.uniform
    brick = m.part("01 · Hand laid firebrick", "brick")
    metal = m.part("02 · Cinches and dampers", "iron")
    hard = m.part("03 · Burnished edges", "bronze")
    slag = m.part("04 · Falling clinker", "wood")
    visor = m.part("05 · Owl mask", "iron")
    fire = m.part("06 · Cinders", "ember")
    flame = m.part("07 · Hot core", "flame")
    eye = m.part("08 · Smelting eyes", "glass")
    spoke = m.part("09 · Drive wheels and links", "iron")
    arm = m.part("10 · Clay gauntlets", "brick")
    claw = m.part("11 · Cast pincers", "bronze")
    door = m.part("12 · Fire doors", "iron")
    m.bone("Firebox", (0, 517, 704), (0, 448, 705))

    def barrel(target, p, axis, sections, c, joint="Root", n=24, device=True):
        # Radius and signed distance from the centre, in the axle frame.
        path = [(*(p + axis * d), r) for d, r in sections]
        target.tube(path, c, n, 1, up=Y if abs(axis.y) < 0.76 else X, joint=joint, grain=0.18)
        if device:
            d, r = sections[-2]
            direction = Y if abs(axis.y) < 0.76 else X
            v = axis.cross(direction).normalized()
            hard.torus(p + d * axis, direction * r, v * r, 1.62, BRASS, n=n, sides=5, joint=joint)

    def bolt(p, axis, joint="Root", r=2.75, c=0xF0B55E):
        hard.rod(p, p + axis * (r * 0.96), r, c, r * 0.8, 6, joint=joint, smooth=False)

    # A recessed black throat is visible when seen from above.
    profile = [
        (126, 836, 49, 49),
        (142, 836, 47, 47),
        (176, 836, 47, 47),
        (208, 837, 60, 66),
        (248, 840, 94, 101),
        (312, 858, 127, 139),
        (380, 880, 142, 167),
        (447, 900, 159, 181),
        (505, 905, 168, 176),
        (547, 906, 163, 163),
    ]

    def ring_data(y):
        for i, b in enumerate(profile[1:]):
            if b[0] >= y:
                a = profile[i]
                return [x + (z - x) * (y - a[0]) / (b[0] - a[0]) for x, z in zip(a[1:], b[1:])]
        return profile[-1][1:]

    def at(y, u, extra=0):
        z, a, b = ring_data(y)
        return V(((a + extra) * sin(u), y, z - (b + extra) * cos(u)))

    def out(u):
        return V((sin(u), 0, -cos(u)))

    brick.ellipsoid_loft(
        [(y, z, a - 5, b - 5) for y, z, a, b in profile], 0x402B2D, axis="y", steps=1, n=48, closed=False
    )
    brick.ellipsoid_loft(
        [(126, 836, 40, 40), (150, 836, 39, 39), (201, 836, 41, 42)], 0x23181B, axis="y", steps=1, n=32
    )
    # Individual curved blocks with a narrow chipped bevel around the glaze.
    for j in range(27):
        y = 139 + (j + 0.5) * 15.12
        z, w, d = ring_data(y)
        count = round((w + d) * pi / 23)
        for i in range(count):
            u = (i + (j % 2) * 0.5) * tau / count
            if abs(sin(u)) < 0.43 and cos(u) > 0 and 302 < y < 530:
                continue
            color = lin(
                rng.choice([0xB85839, 0xA45132, 0xC46842, 0x91422E, 0x97452D, 0xDA9160, 0xC5673E, 0xA74734])
            )
            if j in (17, 18) and (i + j) % 2 == 0:
                color = lin(0xD8AE8C)
            color *= rand(0.68, 1.09) * (0.39 + 0.61 * ramp(y, 146, 206)) * (1 - 0.65 * ramp(y, 487, 554))
            pad = rand(1.2, 4)
            pieces = []
            for dist, inset, shade in [(-7, 0, 0.45), (pad - 1.7, 0, 0.7), (pad, 0.115, 1)]:
                row = []
                for a, b in [(-1, -1), (0, -1), (1, -1), (1, 1), (0, 1), (-1, 1)]:
                    p = at(
                        y + b * (0.984 - inset) * 7.36,
                        u + a * (0.964 - inset) * pi / count,
                        dist + rand(-0.46, 0.46),
                    )
                    row.append(brick.point(p, color, shade * rand(0.84, 1.16)))
                pieces.append(row)
            brick.rings(pieces, smooth=False, reverse=True, seal=False)
            last = pieces[-1]
            brick.tile(pieces[0][0], [last[i] for i in (5, 3, 2, 0)])
            for a in [0, 1]:
                brick.face([last[a], last[a + 1], last[4 - a], last[5 - a]], reverse=True)

    for y, h in [(134, 8), (214, 4.5), (243, 5.2), (309, 6), (394, 5), (512, 6.5)]:
        z, w, d = ring_data(y)
        metal.tube([(*(at(y, i * tau / 54, 4)), h, 4.4) for i in range(55)], IRON, 8, 1, up=Y)
        for s in [-1, 1]:
            hard.torus((0, y + h * s * 0.85, z), X * (w + 5), Z * (d + 5), 1.5, 0xAF784C, n=48, sides=5)
        n = round(w * 0.188)
        for i in range(n):
            u = (i + 0.5) * tau / n
            bolt(at(y, u, 7), out(u), r=2.41)
    for i in range(8):
        u = i * pi / 4
        path = [(*at(y, u, 3.4), 6, 3.1) for y, z, w, h in profile if y <= 505 and y >= 176]
        metal.tube(path, IRON, 8, 2, up=V((cos(u), 0, sin(u))))
        for y in range(195, 509, 31):
            bolt(at(y, u, 6.3), out(u), r=2.16)
    brick.ellipsoid_loft(
        [
            (533, 905, 160, 166),
            (565, 905, 142, 133),
            (596, 899, 89, 84),
            (625, 883, 41, 35),
            (651, 879, 0.45, 0.7),
        ],
        0x3E2E2A,
        axis="y",
        n=32,
        steps=2,
        contour=lambda p, t, u: p + Y * rand(-7, 5),
    )
    for row in range(6):
        n = 42 - 6 * row
        for j in range(n):
            u = (j + row * 0.45) * tau / n
            d = out(u)
            p = V((0, 521 + row * 17, 904 - 4 * row)) + d * (151 - row * 25)
            length = rand(28, 79)
            slag.tube(
                [
                    (*(p - Y * 9), 16),
                    (*(p + Y * 18 + d * 6), 15),
                    (*(p + Y * length * 0.76 - d * 3), 8.9),
                    (*(p + Y * length - d * 8 + X * rand(-10, 9)), 0.31),
                ],
                rng.choice([0x674032, 0x392B2A, 0x493330, 0x4F332A]),
                6,
                1,
                smooth=False,
                facets=0.42,
                tint=lambda t, u, c: c * (1.14 - 0.75 * t),
            )
            if j % 4 == 0:
                fire.rod(p + Y * 16 + d * 15, p + Y * (length * 0.78), 2.2, 0xFF7721, 0.1, 4)

    # Staggered fractured skirt. The rightmost and leftmost fragments
    # cling to iron stays, instead of reading as a row of equal cones.
    for j in range(49):
        u = (j + 0.33) * tau / 49
        d = out(u)
        v = Y.cross(d)
        p = V((0, 535, 906)) + d * 158
        q = p + Y * rand(10, 31) - d * rand(4, 17)
        tip = q + v * rand(-9, 8) - d * rand(1, 14) + Y * rand(6, 33)
        slag.leaf(
            [p, q, tip],
            [10, rand(8, 15), 0.7],
            v,
            rng.choice([0x422827, 0x6A3F2D, 0x86503A]),
            steps=1,
            thickness=0.65,
        )
        if j % 3 == 0:
            fire.rod(p, q + d * 7, 0.98, 0xF23906, end=0.28, sides=4)

    # The owl face sits proud of a vaulted firebox. Grate bars frame an
    # actual opening, with coals behind the lip, two doors and cheek rings.
    def sheet(x, y):
        return V((x, y, 672 + x * x * 0.0032 + (y - 411) ** 2 * 0.00034))

    def plaque(x, y):
        return V((x, y, 680 + x * x * 0.0032 + (y - 411) ** 2 * 0.00037))

    visor.block((0, 419, 726), (X * 87, Y * 122, Z * 20), 0x482D28, 0.16)
    for s, k in SIDES:
        visor.block((s * 86, 418, 722), (X * 19, Y * 119, Z * 32 - X * s * 11), IRON, 0.12)
        for z in [703, 736]:
            visor.block((s * 105, 418, z), (X * 3, Y * 119, Z * 4), 0x865841, 0.22)
            for y in range(305, 533, 24):
                bolt(V((s * 108, y, z)), X * s, r=2.1)
        for x in [78, 99]:
            visor.tube([(*sheet(x * s, y), 4.8) for y in [300, 361, 418, 552]], 0x896247, 8, 2)
            for y in range(308, 536, 25):
                bolt(sheet(x * s, y) - Z * 4, -Z, r=1.88)
    for y in (303, 530):
        visor.block((0, y, 719), (X * 106, Y * 4, Z * 25), 0x674034, 0.28)
    for band in range(3):
        rows = []
        for j in range(7):
            t = j / 6
            row = []
            for i in range(33):
                x = (i - 16) * 5.9
                factor = sqrt(max(0.0, 1 - (x / 87) ** 2))
                a, b = [
                    (296 + 0.0021 * x * x, 444 - 73 * factor),
                    (444 - 73 * factor, 507 - 71 * factor),
                    (507 - 71 * factor, 519 - 69 * factor),
                ][band]
                p = plaque(x, a + t * (b - a))
                if band == 1:
                    p.z += 15
                row.append(visor.point(p, [0x59413A, 0x2C1A19, 0x9C502B][band], rand(0.76, 1.08)))
            rows.append(row)
        visor.rings(rows, True, True, seal=False, close=False)
    for j in range(-6, 7):
        x = j * 11.7
        f = sqrt(max(0, 1 - (x / 87) ** 2))
        a, b = 444 - 73 * f, 501 - 71 * f
        p = sheet(x, a)
        q = sheet(x, b)
        visor.block((p + q) * 0.5, (X * 3.9, (q - p) * 0.54, Z * 5), 0x694838, 0.36)
        hard.rod(p + X * 3 - Z * 4, q + X * 3 - Z * 4, 1.12, 0xB47949)
        fire.rod(q - Y * 3.2, q + Y * 3.1, 4.4, 0xC5531B, sides=7)
    for s, k in SIDES:

        def mirror(points, s=s):
            return [(s * x, y, z, *r) for x, y, z, *r in points]

        brow = mirror(
            [
                (0, 364, 654, 2),
                (22, 337, 651, 11),
                (66, 312, 668, 10),
                (86, 297, 682, 7),
                (98, 276, 698, 0.17),
            ]
        )
        hard.tube(brow, BRASS, 8, 3, smooth=False, up=Y, tint=lambda t, u, c: c * (0.9 + 0.43 * cos(u)))
        hard.tube([(x, y + r * 0.67, z - r * 0.6, r * 0.21) for x, y, z, r in brow], RIM, 6, 2)
        hood = mirror([(11, 358, 666, 0.17), (41, 349, 666, 14), (59, 341, 671, 14), (74, 327, 681, 0.06)])
        visor.tube(hood, 0x2A1D18, 9, 3, up=Y)
        eye.tube([(x, y, z - 11, r * 0.46) for x, y, z, r in hood], HOT, 8, 3, up=Y)
        hard.tube(
            mirror([(2, 365, 667, 1), (42, 365, 665, 2), (69, 350, 677, 3), (76, 324, 685, 0.1)]),
            0xB7753D,
            7,
            3,
        )
        hard.torus((s * 92, 393, 676), X * 19, Y * 22, 4.7, BRASS, 23, 7)
        hard.torus((s * 92, 369, 691), Y * 14, Z * 21, 3.1, BRASS, 17, 6)
        for j in range(6):
            bolt(sheet(s * (6 + j * 14), 304 + j * 0.6), -Z, r=1.96)
    hard.tube([(*sheet(0, y), 3) for y in (298, 321, 364)], 0x93613D, 8, 2)
    visor.tube([(*sheet(x, 294 + 0.00122 * x * x), 5.5) for x in range(-99, 100, 11)], 0x745048, 9, 1)
    visor.block((0, 548, 695), (X * 112, Y * 7, Z * 34), IRON, 0.27)

    # A vaulted, receding firebrick throat. Across the mouth, keep three
    # layers of different luminance and a cold crust in front of the coals.
    def arch(u, inset=0, depth=0):
        return V(((77 - inset) * cos(u), 526 - (91 - inset) * sin(u), 655 + depth + 18 * cos(u) ** 2))

    for course in range(3):
        for i in range(19):
            u = pi * (i + 0.5) / 19
            f = V((cos(u), -sin(u), 0))
            side = V((sin(u), cos(u), 0))
            p = arch(u, course * 3, course * 12)
            visor.block(
                p, (f * (4.8 + course), side * 6.55, Z * 6.1), [0x4D2C24, 0x813318, 0xA44217][course], 0.28
            )
            if i % 3 == 1 and course == 0:
                bolt(p - Z * 6, -Z, r=2.1, c=0xA06439)
            if course == 2:
                fire.rod(p - f * 6.3 - side * 5.8, p - f * 6.3 + side * 5.8, 1.22, 0xC53D0E, sides=4)
    visor.tube([(*arch(i * pi / 24, -7, -2.8), 2.65) for i in range(25)], 0x5E392C, 6, 1)
    # The rear lining curves away from the viewer towards the flue.
    lining = []
    for j in range(8):
        t = j / 7
        row = []
        for i in range(27):
            p = arch(i * pi / 26, 6 + 61 * t, 21 + 11 * t)
            p.y -= t * 9
            row.append(fire.point(p, lin(0x761B08).lerp(lin(0xFFAA1D), t * t), rand(0.58, 1.1), "Firebox"))
        lining.append(row)
    fire.rings(lining, False, seal=False, close=False)
    for i in range(54):
        # Coal fragments and fire at different depths. The edges are
        # incandescent underneath old clinker, with an irregular dark cap.
        p = V((rand(-61, 61), rand(514, 537), rand(652, 684)))
        w = rand(4, 10)
        (fire if i % 3 else flame).oval(
            p,
            (w, 0.8 * w, w),
            rng.choice((0xB52E11, HOT, 0xE76B19)),
            7,
            joint="Firebox",
            smooth=False,
            facets=0.41,
        )
        if i % 2:
            slag.oval(
                p - V((1, 1, w * 0.64)),
                (w * 0.88, w * 0.66, w * 0.5),
                rng.choice((0x34191A, 0x6B2B14, 0x8D3918)),
                6,
                joint="Firebox",
                smooth=False,
                facets=0.65,
            )
    for i in range(23):
        x = rand(-56, 56)
        h = rand(29, 82) * (1 - 0.55 * (x / 56) ** 2)
        p = V((x, 530, rand(665, 676)))
        q = p + V((rand(-6, 6) - x * 0.22, -h, 1))
        w = rand(4.2, 9.7)
        path = [p, p.lerp(q, 0.42) + X * 6, p.lerp(q, 0.68) - X * 3, q]
        flame.leaf(path, [w, 1.03 * w, w * 0.52, 0.08], X, 0xF58D19, joint="Firebox", steps=2, thickness=0.55)
        if i % 2 == 0:
            eye.leaf(
                [v - Z * 5 for v in path[:3]],
                [w * 0.39, w * 0.41, 0.03],
                X,
                0xFFF4A4,
                joint="Firebox",
                steps=2,
            )
    for i in range(44):
        x = rand(-57, 57)
        y = rand(457 + abs(x) * 0.43, 528)
        p = V((x, y, rand(629, 660)))
        if i % 3 == 1:
            slag.oval(
                p, (rand(1, 4), rand(1, 4), 2.7), 0x47251A, 5, joint="Firebox", smooth=False, facets=0.61
            )
        else:
            (eye if i % 4 else flame).rod(
                p,
                p + V((rand(-2, 2), rand(-5, -2), -1.4)),
                rand(0.42, 1.25),
                0xFFF1A1,
                0.16,
                4,
                joint="Firebox",
            )

    for s, k in SIDES:
        j = m.bone("Door" + k, (s * 77, 510, 681), (s * 77, 463, 681))
        hinge = V((s * 77, 510, 681))
        # Open leaf projects towards the observer and away from the mask.
        u = V((s * 0.69, 0, -0.724)).normalized()
        face = V((-s * 0.724, 0, -0.69)).normalized()
        p = hinge + u * 35
        door.block(p, (u * 35, Y * 44, face * 4), IRON, 0.25, j)
        for d in [-1, 1]:
            hard.block(p + u * d * 30 - face * 4, (u * 4, Y * 43, face * 3), RUST, 0.28, j)
            hard.block(p + Y * d * 40 - face * 4, (u * 34, Y * 4, face * 3), RUST, 0.28, j)
        for i in [0, 1, 2, 3]:
            door.block(p + u * (i - 1.5) * 13 + face * 4.2, (u * 6.4, Y * 35, face * 1.7), 0x955032, 0.15, j)
        for d in [-1, 1]:
            hard.block(p + u * d * 30 + face * 5, (u * 4, Y * 43, face * 3), BRASS, 0.28, j)
            hard.block(p + Y * d * 40 + face * 5, (u * 34, Y * 4, face * 3), BRASS, 0.28, j)
            for e in [-1, 1]:
                bolt(p + u * d * 29 + Y * e * 38 + face * 8, face, j, 2.68, 0x40302A)
            barrel(door, hinge + Y * d * 26, Y, [(-9, 5), (-8, 6), (8, 6), (9, 5)], 0x563627, j, 10)
        # Hub, cheeks and open spokes. Only the flywheel turns, so both
        # the suspension and the upper arm have fixed trunnions.
        hub = V((s * 181, 327, 877))
        axle = X * s
        wheel = m.bone("Flywheel" + k, hub, hub + axle * 48)
        elbow = V((s * 239, 477, 871))
        wrist = V((s * 213, 622, 767))
        upper = m.bone("Bicep" + k, hub, elbow)
        lower = m.bone("Forearm" + k, elbow, wrist, upper)
        hand = m.bone("Palm" + k, wrist, wrist + V((-s * 9, 27, -35)), lower)
        barrel(spoke, hub, axle, [(-72, 14), (-68, 23), (69, 23), (74, 18)], IRON, n=22)
        barrel(spoke, hub, axle, [(49, 25), (54, 36), (69, 36), (71, 31)], BRASS, n=24)
        barrel(
            spoke, hub, axle, [(-29, 50), (-27, 61), (21, 61), (24, 51)], 0x462F27, wheel, n=24, device=False
        )
        for d in [-1, 1]:
            p = hub + axle * 32 * d
            spoke.torus(p, Y * 84, Z * 84, 9, IRON, 38, 8, joint=wheel)
            hard.torus(p + axle * 6, Y * 87, Z * 87, 3.3, BRASS, 38, 6, joint=wheel)
            hard.torus(p + axle * 6, Y * 78, Z * 78, 2.2, RUST, 38, 5, joint=wheel)
            for i in range(14):
                u = i * tau / 14
                a = Y * cos(u) + Z * sin(u)
                b = Y * sin(u) - Z * cos(u)
                spoke.block(p + a * 52, (axle * 5, a * 29, b * 5.1), 0x694432, 0.25, wheel)
                bolt(p + a * 84 + axle * 8 * d, axle * d, wheel, 2.8, BRASS if i % 2 else 0x40332C)
        for j in range(14):
            u = tau * j / 14
            d = Y * sin(u) + Z * cos(u)
            tangent = Y * cos(u) - Z * sin(u)
            spoke.block(hub + d * 77, (axle * 29, d * 5, tangent * 5), RUST, 0.32, wheel)
        for h in range(3):
            anchor = V((s * (139 if h != 1 else 189), 241 + 18 * h, 901 + 44 * h))
            foot = hub + V((s * (-32 if h != 1 else 29), -82 + 14 * h, 17 + 25 * h))
            spoke.rod(foot, anchor, 12, IRON, 9, 10)
            hard.oval(foot, (10, 9, 12), BRASS, 7)
            top = V((s * (183 if h != 1 else 251), 84, 1019 + 54 * h))
            direction = (top - anchor).normalized()
            step = (top - anchor) / 13
            v = direction.cross(X).normalized()
            barrel(spoke, anchor, direction, [(-9, 8), (-7, 13), (7, 13), (10, 10)], RUST, n=12)
            for i in range(1, 14):
                other = v if i % 2 else direction.cross(v)
                p = anchor + i * step
                spoke.torus(p, direction * (step.length * 0.76), other * 7.75, 3.63, 0x66483F, 12, 5)
            barrel(spoke, top, direction, [(-11, 7), (-8, 11), (6, 11), (9, 9)], BRASS, n=12)

        def sleeve(p, q, width, joint):
            axis = (q - p).normalized()
            h = (q - p).length
            base = axis.cross(X).normalized()
            side = base.cross(axis)
            barrel(
                metal,
                p,
                axis,
                [
                    (-18, width * 0.45),
                    (-12, width * 0.65),
                    (11, width * 0.72),
                    (13, width * 0.82),
                    (h - 9, width * 0.82),
                    (h - 5, width * 0.62),
                    (h + 8, width * 0.59),
                ],
                SOOT,
                joint,
                24,
            )
            for t, r in [(0, 0.89), (0.13, 1.01), (0.79, 0.95), (0.96, 0.9)]:
                w = r * width
                pt = p + axis * h * t
                barrel(metal, pt, axis, [(-7, w - 3), (-4, w), (5, w), (8, w - 2)], IRON, joint, 24)
                for i in range(9):
                    d = base * cos(i * tau / 9) + side * sin(i * tau / 9)
                    bolt(pt + d * w, d, joint, 2.26)
            for row in range(5):
                n = 14
                y = h * (0.19 + 0.118 * (0.5 + row))
                radius = width * (0.94 - row * 0.023)
                for j in range(n):
                    u = tau * (j + row * 0.5) / n
                    d = base * cos(u) + side * sin(u)
                    v = base * sin(u) - side * cos(u)
                    pos = p + axis * y + d * (radius - 3)
                    color = rng.choice((0xBF6341, 0xA34F2F, 0x8A422F, 0xD68A58, 0x97452B))
                    arm.block(
                        pos, (axis * h * 0.0592, v * radius * 0.219, d * 4), color, 0.32, joint, tile=True
                    )

        sleeve(V((s * 235, 370, 930)), elbow, 53, upper)
        sleeve(elbow + Y * 11, wrist, 50, lower)
        spoke.oval((s * 237, 360, 907), (23, 44, 46), SOOT, 14, joint=upper)
        metal.oval(elbow, (39, 38, 39), IRON, 16, joint=lower)
        palm = wrist + V((s * 3, 21, -20))
        claw.oval(palm, (48, 35, 34), 0xBF792E, 13, joint=hand, smooth=False)
        # Three knuckled talons and a shorter, opposed, inward hook.
        for i, (a, b, c, d) in enumerate(
            [
                ((210, 639, 719), (184, 696, 687), (155, 756, 672), (137, 805, 673)),
                ((252, 651, 739), (264, 701, 707), (234, 770, 690), (182, 807, 703)),
                ((244, 649, 773), (261, 707, 765), (231, 760, 749), (188, 798, 715)),
                ((166, 638, 737), (122, 651, 720), (94, 679, 733), (96, 715, 751)),
            ]
        ):
            p, q, r, t = (V((s * x, y, z)) for x, y, z in [a, b, c, d])
            a = m.bone("Digit" + str(i) + k, p, q, hand)
            b = m.bone("Tip" + str(i) + k, q, t, a)
            d = (q - p).normalized()
            pin = d.cross(Z).normalized()
            w = 13 if i < 3 else 10
            metal.oval(p, (w * 1.21,) * 3, IRON, 10, joint=a)
            claw.tube(
                [(*p, w * 0.85), (*(p.lerp(q, 0.19)), w * 1.4), (*(q - d * 7), w * 1.15), (*q, w * 0.77)],
                0xC4823D,
                8,
                1,
                joint=a,
                up=pin,
                smooth=False,
                grain=0.33,
            )
            for pivot, group in [(p, a), (q, b)]:
                barrel(
                    metal,
                    pivot,
                    pin,
                    [(-w * 1.24, w * 0.63), (-w, w * 0.84), (w, w * 0.84), (w * 1.2, w * 0.64)],
                    IRON,
                    group,
                    10,
                )
                for end in [1, -1]:
                    bolt(pivot + pin * end * w * 1.17, pin * end, group, w * 0.45)
            claw.tube(
                [(*q, w * 0.88), (*(q.lerp(r, 0.38)), w * 1.08), (*r, w * 0.74), (*t, 0.13)],
                BRASS,
                8,
                3,
                joint=b,
                smooth=False,
                up=pin,
                grain=0.28,
                tint=lambda t, u, c: c * (0.81 + 0.36 * cos(u * 3) + t * 0.33),
            )
            # A dark split beneath the cutting edge and opposing worn
            # chamfers remain readable at oblique angles.
            for sgn in (-1, 1):
                blade = [
                    q - pin * (sgn * w * 0.68),
                    q.lerp(r, 0.47) - pin * (sgn * w),
                    r - pin * (sgn * w * 0.68),
                    t,
                ]
                claw.leaf(
                    [p0 - Z * w * 0.28 for p0 in blade],
                    [1.6, 4, 2, 0.05],
                    Z,
                    0x553229,
                    thickness=0.51,
                    joint=b,
                )
            hard.tube(
                [(*(q - Z * (w * 0.93)), 2.5), (*(r - Z * w * 0.68), 1.79), (*t, 0.04)], RIM, 5, 3, joint=b
            )
    return m


def motion(a, t, charge, hit):
    a.move("Root", 0, 6 * sin(2 * t) - 17 * charge + 22 * hit, 0)
    a.bend("Root", 2 * sin(t) - 6 * charge + 10 * hit, 3.5 * sin(t), 1.3 * cos(t))
    a.move("Firebox", 0, 1.3 * cos(6 * t) - 6 * charge, -2 * hit)
    for s, k in SIDES:
        u = 2 * t + s * 1.4
        a.bend("Flywheel" + k, 13 * sin(u) + 83 * charge - 62 * hit)
        a.bend(
            "Bicep" + k, 7 * sin(u) - 36 * charge + 39 * hit, -2 * s * sin(u), s * (-12 * charge + 6 * hit)
        )
        a.bend("Forearm" + k, -8 * sin(u - 0.7) - 14 * charge + 19 * hit, 3 * s * cos(u))
        a.bend("Palm" + k, 5 * sin(u - 1.7) + 25 * charge - 32 * hit, s * 8 * sin(t), s * 6 * charge)
        a.bend("Door" + k, 0, s * (6 * cos(2 * t) - 55 * charge + 24 * hit))
        for i in range(4):
            sign = -s if i == 3 else s
            a.bend(
                "Digit" + str(i) + k,
                6 * sin(u - i * 0.6) + 8 * charge - 13 * hit,
                0,
                sign * (4 * cos(u) - 17 * charge + 23 * hit),
            )
            a.bend(
                "Tip" + str(i) + k,
                4 * cos(u - i * 0.4) + 15 * hit,
                0,
                sign * (9 * sin(u - i * 0.3) + 19 * hit),
            )
