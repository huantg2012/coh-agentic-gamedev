"""Pattern pieces for the cowl, trailing stole and deeply pleated bell sleeves."""

import random
from math import sin, cos, tau, pi
from mathutils import Vector as V
from forge import Part, X, Y, Z, between, blend, bones, c3, joint, pt, smooth, spline, tube

rng = random.Random(8866)
FLOOR = 6.5


def dress(p):
    x, y, z = p
    side = "L" if x > 0 else "R"
    rear = smooth(46, 250, y)
    lower = blend("Skirt" + side, "Train" + side, rear)
    hem = blend("Hem" + side, "Train" + side, rear)
    neck = smooth(-170, -299, y)
    return between(
        z,
        [
            (168, hem),
            (624, lower),
            (1070, "Pelvis"),
            (1250, "Spine"),
            (1510, "Ribs"),
            (1706, "Chest"),
            (1889, blend("Neck", "Mask", neck)),
            (2050, "Mask"),
        ],
    )


def hand(side, p):
    x, y, z = p
    s = 1 if side == "L" else -1
    outer = smooth(232, 335, x * s)
    if side == "R":
        sleeve = between(z, [(690, "RagR"), (1263, "SleeveR"), (1460, "UpperArmR"), (1660, "UpperArmR")])
        return blend(dress(p), sleeve, outer)
    sleeve = between(
        z,
        [
            (515, "RagL"),
            (1040, "SleeveL"),
            (1190, "ForearmL"),
            (1385, blend("UpperArmL", "ForearmL", smooth(-125, -331, y))),
            (1540, "UpperArmL"),
        ],
    )
    return blend(dress(p), sleeve, smooth(120, 323, x))


def tailored(
    label,
    tone,
    surface,
    weight,
    nu,
    nv,
    *,
    normal=-Y,
    folds=5.4,
    depth=26,
    wear=1.0,
    hems=(0, 1),
    threads=0,
    hem=1.0,
    fringe=1.0,
    holes=True,
    reverse=False,
    veil=False,
    torn=False,
):
    """Build a panel with buried pleats, torn real edges and fine gold selvedges."""
    cloth = Part(label, tone, "cloth")
    old = c3("d5aa78")
    silver = c3("96867a")
    cool = c3("645663")
    lichen = c3("516468")
    base = cloth.color
    phase = rng.random() * tau
    grid = []
    gridp = []
    # Ragged elliptical gaps concentrate on the stressed hem and the warp.
    cuts = []
    if holes:
        for _ in range(int(6 * wear) + 2):
            u = rng.choice([0.055, 0.95, rng.uniform(0.09, 0.91)])
            t = min(0.98, rng.uniform(0.22, 1.07) if u in [0.055, 0.95] else rng.uniform(0.64, 1.08))
            cuts.append((u, t, 0.019 + rng.random() * 0.036, 0.021 + rng.random() * 0.081))
        if torn:
            cuts.extend(
                [(0.265, 0.86, 0.064, 0.137), (0.82, 0.912, 0.04, 0.084), (0.51, 0.968, 0.042, 0.164)]
            )

    def spatial(u, t):
        n = normal(u, t) if callable(normal) else normal
        q = surface(u, t)
        winding = (
            2.56 * sin(5.6 * t + u * 6 + phase)
            + 1.43 * cos(6.4 * t - u * 2)
            + 0.49 * sin(22 * t + 6 * u + phase)
        )
        winding += 1.38 * cos(8.6 * u - 2.7 * t + phase) + 0.62 * sin(17 * u + 8.5 * t)
        a = tau * folds * u + winding
        crest = sin(a)
        tuck = (
            crest * 0.65 + 0.23 * cos(a * 2 + 0.72) + 0.14 * cos(a * 3 + 0.1) + 0.11 * sin(a * 3.8 + t * 6.1)
        )
        rumple = 0.09 * sin(a * 5 - t * 15) + 0.13 * sin(27 * t + u * 11 + phase)
        flutter = 0.7 + 0.3 * cos(5.4 * t + u * 6 + phase)
        amount = depth * (tuck + rumple) * flutter * (0.46 + 0.54 * sin(min(1, t + 0.28) * pi * 0.78))
        q += n * (amount + 0.29 * depth * sin(u * pi) * sin(t * 5 + phase))
        # Curled, individually tapering torn ends instead of one horizontal cut.
        tear = (
            (
                (sin(49 * u + phase) + sin(87 * u + phase * 0.72) * 0.65 + sin(142 * u) * 0.4) * 6
                + 12 * sin(19 * u - 2.4 + phase)
                + 4 * cos(13 * u)
            )
            * wear
            * hem
        )
        q.z += tear * smooth(0.77, 1, t) + 2.7 * cos(4 * a + 2 * t)
        if torn:
            q.z += hem * smooth(0.59, 1, t) * (29 * sin(9.2 * u + phase) + 18 * cos(17 * u + 1.7 * phase))
        q.x += fringe * wear * (6 * sin(61 * t + phase) + 2.9 * cos(112 * t + u)) * abs(2 * u - 1) ** 6
        if veil:
            q.y += 9.8 * cos(t * 11 + phase) * smooth(0.7, 1, t)
        q.z = max(FLOOR, q.z)
        return q, n, crest, tuck

    for j in range(nv + 1):
        row = []
        points = []
        for i in range(nu + 1):
            u = i / nu
            t = j / nv
            if i > 0 and i < nu:
                u += rng.uniform(-0.21, 0.21) / nu
            if j > 0 and j < nv:
                t += rng.uniform(-0.26, 0.26) / nv
            q, n, crest, tuck = spatial(u, t)
            mottling = 0.24 * sin(11 * u + 3 * t + phase) + 0.34 * cos(7 * t - 6 * u + phase)
            c = base.lerp(lichen if mottling > 0 else cool, abs(mottling))
            edge = max((1 - min(1, min(u, 1 - u) * nu * 0.54)), smooth(0.928, 1, t))
            sumwear = (t * 0.19 + 0.18 * crest + 0.84 * edge) * rng.random()
            c = c.lerp(old if sin(phase + t * 13 + u) > -0.05 else silver, max(0.0, sumwear) * wear * 0.58)
            c *= (1.39 + 0.41 * crest + 0.33 * tuck) * (0.82 + 0.42 * rng.random())
            c *= 0.86 + 0.14 * cos(7 * u - 5 * t + phase)
            c *= 0.68 + 0.32 * smooth(6, 69, q.z)
            row.append(cloth.add(q, weight(q), c, (u * nu / 20, t * nv / 9)))
            points.append(q)
        grid.append(row)
        gridp.append(points)
    occluded = set()
    for j in range(nv):
        for i in range(nu):
            u = (i + 0.5) / nu
            t = (j + 0.5) / nv
            cut = any(
                ((u - x) / rx) ** 2 + ((t - y) / ry) ** 2 < 0.75 + 0.48 * rng.random()
                for x, y, rx, ry in cuts
            )
            if not cut and holes and (i in [0, nu - 1] or j == nv - 1):
                cut = rng.random() < 0.115 * wear * t
            if cut:
                occluded.add((i, j))
                continue
            row, nxt = grid[j], grid[j + 1]
            cloth.quad(row[i], row[i + 1], nxt[i + 1], nxt[i], reverse)
    # Fine split fibres live on the surface and share the adjacent cloth's weights.
    if not hems and not threads:
        return
    edge = Part(label + " | raw weave", "Fray", "cloth")

    def strand(path, radius=1.04, shade=0.82):
        weights = [weight(p) for p in path]

        def w(t):
            return weights[round(t * (len(weights) - 1))]

        if len(path) > 5:
            tube(edge, path, radius, w, 3, color=shade, close=False)
            return
        # Frayed strands split into individual flat fibres at the edge. Keep
        # the larger twisted cord above round in cross-section for silhouettes.
        p = path[0]
        n = V((p.x * 0.74, p.y * 1.54, 72)).normalized()
        last = None
        for k, p in enumerate(path):
            tangent = path[min(k + 1, len(path) - 1)] - path[max(0, k - 1)]
            axis = tangent.cross(n).normalized()
            t = k / (len(path) - 1)
            width = spline(radius, t) if isinstance(radius, list) else radius
            offset = axis * (width * 1.41)
            row = [
                edge.add(p + offset, weights[k], shade, (0, t * 0.48)),
                edge.add(p - offset, weights[k], shade, (0.011, t * 0.48)),
            ]
            if last:
                edge.bridge(last, row, False)
            last = row

    for side in hems:
        col = 0 if not side else nu
        stroke = [gridp[j][col] for j in range(nv + 1)]
        strand(
            stroke,
            lambda t: 1.52 + 0.69 * sin(t * 28 + phase),
            lambda t, a: 0.88 + 0.41 * cos(t * 34 + phase),
        )
        for _ in range(int(threads * 0.65)):
            start = rng.randrange(max(1, nv // 4), nv - 1)
            end = min(nv, start + rng.randint(2, 7))
            a, b = stroke[start], stroke[end]
            dx = X * (1 if side else -1)
            offset = dx * rng.uniform(7, 33) - Y * rng.uniform(4, 23) - Z * rng.uniform(12, 54)
            p = a.lerp(b, 0.48) + offset
            if p.z < FLOOR:
                continue
            q = a.lerp(p, 0.66) - Z * rng.uniform(0, 11)
            m = p.lerp(b, 0.49) - Z * rng.uniform(4, 17)
            q.z = max(q.z, FLOOR)
            m.z = max(m.z, FLOOR)
            strand([a, q, p, m, b], rng.uniform(0.54, 1.04), rng.uniform(0.54, 1.39))
            if rng.random() < 0.61:
                strand([q, a.lerp(p, 0.72).lerp(b, 0.21), stroke[(start + end) // 2]], 0.45, 1.12)
                endp = p - Z * min(p.z - FLOOR, rng.uniform(36, 154))
                strand([p, p.lerp(endp, 0.43) + dx * rng.uniform(-5, 6), endp], [0.8, 0.54, 0.2])
    for _ in range(threads):
        k = rng.randint(0, nu)
        q = gridp[nv][k]
        f = rng.uniform(31, 167) * wear
        b = q - Z * min(max(q.z - FLOOR, 0), f) + V((rng.uniform(-18, 18), rng.uniform(-33, 33), 0))
        tip = q.lerp(b, 0.55) + V((rng.uniform(-9, 9), rng.uniform(-6, 6), 0))
        strand([q, tip, b], [rng.uniform(0.9, 2.3), 0.9, 0.14], 0.64 + rng.random() * 0.47)
    for i, j in list(occluded)[::4]:
        if i + 1 >= nu or j + 1 >= nv:
            continue
        a, b = gridp[j][i], gridp[j + 1][i + 1]
        q = a.lerp(b, 0.56) - Y * 3 - Z * min(8, a.z * 0.22)
        strand([a, q, b], 0.73, 1.12)
    if torn:

        def edgepoint(i, j):
            # Follow the surviving weave even where the last rows were lost.
            while j > 0 and (min(nu - 1, i), j - 1) in occluded:
                j -= 1
            return gridp[j][i]

        stroke = [edgepoint(i, nv) for i in range(nu + 1)]
        strand(
            stroke,
            lambda t: 1.59 + 0.39 * cos(t * 79 + phase),
            lambda t, a: 1.24 + 0.44 * cos(42 * t + phase),
        )
        for i in range(1, nu - 1, 2):
            a, b = stroke[i - 1], stroke[i + 1]
            p = stroke[i] - Z * rng.uniform(9, 35) - Y * 8
            p.z = max(FLOOR, p.z)
            q = a.lerp(p, 0.56) - Y * 6
            strand([a, q, p, b], [0.68, 1.12, 0.68], 1.52)
            strand([q, stroke[i]], 1.16, 0.9)
    return gridp


def cloth_panel(label, tone, rows, weight=dress, nu=20, nv=29, bulge=9, **kwargs):
    left = [pt(*a) for a, b in rows]
    right = [pt(*b) for a, b in rows]
    n = kwargs.get("normal", -Y)

    def f(u, t):
        norm = n(u, t) if callable(n) else n
        return spline(left, t).lerp(spline(right, t), u) + norm * (bulge * sin(u * pi))

    kwargs["reverse"] = not kwargs.get("reverse", False)
    return tailored(label, tone, f, weight, nu, nv, **kwargs)


def gown():
    # Inner trumpet remains closed at hip height, opening at the forward shin.
    def angle(u, t):
        gap = 0.002 + 0.22 * smooth(0.52, 0.93, t)
        return -0.324 + gap + (tau - 2 * gap) * u

    def shape(u, t):
        a = angle(u, t)
        x = spline([208, 175, 161, 186, 239, 278, 353, 464, 594], t)
        y = spline([163, 157, 155, 188, 239, 253, 285, 365, 493], t)
        offset = spline([-92, -55, -16, 0, 24, 44, 71, 86, 146], t)
        z = spline([1776, 1556, 1326, 1031, 817, 562, 295, 88, 22], t)
        q = V((x * sin(a), offset - y * cos(a), z))
        if u > 0.83:
            q.y -= smooth(0.83, 0.99, u) * 138 * smooth(0.3, 0.53, t)
        return q

    def normal(u, t):
        a = angle(u, t)
        return V((sin(a), -cos(a), 0.02))

    tailored(
        "Interior | cut train",
        "Lining",
        shape,
        dress,
        62,
        39,
        normal=normal,
        folds=16.3,
        depth=42,
        wear=0.73,
        threads=4,
        reverse=True,
    )
    # The outside of the train pulls back and pools in large spiral folds.
    for s in (-1, 1):
        side = "Left" if s > 0 else "Right"

        def angle(u, t):
            return 0.35 + u * 2.95 + t * 0.35

        def half(u, t):
            a = angle(u, t)
            r = 1 + 0.07 * sin(4 * a + 5 * t) + 0.09 * sin(2 * a - 2 * t)
            rx = spline([186, 216, 292, 418, 549, 676 if s > 0 else 610], t) * r
            ry = spline([191, 242, 329, 506, 667, 939], t) * r
            z = spline([1284, 925, 520, 201, 51, 11], t)
            z += sin(pi * t) * (60 * cos(u * 17 + 3 * t) + 48 * sin(u * 21))
            if s > 0:
                rx += 161 * t**4
            return V((s * rx * sin(a), 41 - ry * cos(a) + t * 85, z))

        def norm(u, t):
            a = angle(u, t)
            return V((s * sin(a), -cos(a), 0.12))

        tailored(
            "Vestment | " + side + " train",
            "Vestment" if s > 0 else "SeaCloth",
            half,
            dress,
            38,
            34,
            normal=norm,
            folds=10.4,
            depth=52,
            wear=1.26,
            threads=7,
            hem=0.72,
            reverse=s > 0,
        )
    # The sash crosses the torso, exposing the narrow waist below the cowl.
    cloth_panel(
        "Knotted sash",
        "Shade",
        [
            ((188, 268, -218), (229, 277, -311)),
            ((226, 340, -268), (263, 323, -268)),
            ((276, 381, -267), (299, 347, -263)),
            ((347, 390, -177), (349, 360, -111)),
        ],
        nu=11,
        nv=15,
        folds=3,
        depth=10,
        wear=0.36,
        holes=False,
    )
    cloth_panel(
        "Sweep | far left",
        "Velvet",
        [
            ((237, 407, -165), (260, 438, -228)),
            ((211, 545, -243), (251, 566, -301)),
            ((162, 644, -296), (221, 675, -348)),
            ((127, 726, -319), (188, 778, -396)),
            ((83, 830, -348), (155, 836, -473)),
            ((48, 842, -415), (136, 838, -544)),
        ],
        folds=4.52,
        depth=42,
        threads=8,
        wear=1.26,
        nu=22,
        nv=33,
    )
    cloth_panel(
        "Sweep | placket",
        "SeaCloth",
        [
            ((258, 360, -256), (281, 391, -316)),
            ((231, 510, -313), (283, 543, -352)),
            ((207, 601, -348), (252, 614, -388)),
            ((156, 669, -374), (226, 685, -421)),
            ((132, 737, -416), (184, 725, -438)),
            ((115, 799, -515), (163, 764, -506)),
        ],
        threads=13,
        wear=1.17,
        folds=4.4,
        depth=28,
        nu=24,
        nv=34,
        torn=True,
    )
    cloth_panel(
        "Sweep | main binding",
        "Vestment",
        [
            ((268, 344, -306), (308, 337, -275)),
            ((253, 435, -316), (306, 486, -316)),
            ((270, 569, -376), (343, 585, -328)),
            ((309, 715, -398), (375, 688, -323)),
            ((357, 794, -452), (444, 795, -231)),
            ((428, 845, -557), (504, 836, -290)),
        ],
        threads=10,
        wear=1.03,
        depth=32,
        folds=5.13,
        nu=27,
        nv=39,
        torn=True,
    )
    cloth_panel(
        "Sweep | inner ash",
        "Lining",
        [
            ((263, 493, -306), (302, 492, -327)),
            ((260, 595, -335), (312, 641, -349)),
            ((255, 732, -329), (342, 714, -411)),
            ((267, 809, -384), (369, 823, -475)),
            ((311, 843, -518), (416, 841, -583)),
        ],
        threads=6,
        wear=1.3,
        folds=6.45,
        depth=43,
        nu=23,
        nv=30,
    )
    cloth_panel(
        "Sweep | long mourning band",
        "Velvet",
        [
            ((325, 339, -188), (372, 349, -118)),
            ((350, 520, -197), (415, 510, -48)),
            ((378, 649, -203), (460, 615, 43)),
            ((441, 767, -177), (483, 719, 124)),
            ((487, 810, -135), (535, 805, 228)),
            ((532, 840, -146), (627, 841, 402)),
        ],
        threads=8,
        wear=1.1,
        folds=5.16,
        depth=40,
        nu=26,
        nv=37,
    )
    cloth_panel(
        "Sweep | sea band",
        "SeaCloth",
        [
            ((308, 389, -275), (343, 404, -231)),
            ((327, 494, -304), (377, 543, -265)),
            ((355, 628, -317), (423, 658, -253)),
            ((403, 710, -277), (439, 723, -217)),
            ((434, 801, -189), (477, 778, -139)),
            ((480, 836, -252), (571, 838, -32)),
        ],
        threads=13,
        wear=1.33,
        folds=4.3,
        depth=34,
        nu=24,
        nv=37,
    )
    # Inverted panels protect the centre back, leaving the pierced spine clear.
    back = dict(normal=Y, reverse=True)
    cloth_panel(
        "Heel veil | black wake",
        "Lining",
        [
            ((204, 315, 120), (301, 323, 170)),
            ((214, 493, 283), (331, 481, 298)),
            ((181, 607, 450), (373, 599, 442)),
            ((192, 694, 611), (417, 715, 631)),
            ((161, 733, 753), (468, 819, 724)),
            ((114, 833, 903), (587, 848, 833)),
        ],
        nu=31,
        nv=35,
        threads=9,
        folds=6.6,
        depth=52,
        wear=0.91,
        **back,
    )
    cloth_panel(
        "Scapular | high crossing",
        "SeaCloth",
        [
            ((168, 236, 64), (287, 212, 173)),
            ((176, 342, 177), (329, 295, 199)),
            ((206, 429, 267), (354, 383, 224)),
            ((265, 542, 355), (370, 444, 270)),
            ((307, 564, 461), (418, 483, 333)),
            ((398, 675, 511), (389, 530, 432)),
        ],
        nu=24,
        nv=28,
        threads=13,
        folds=4.6,
        depth=35,
        wear=1.18,
        hem=1.5,
        **back,
    )
    cloth_panel(
        "Scapular | split placket",
        "Velvet",
        [
            ((275, 319, 219), (329, 345, 223)),
            ((233, 406, 287), (342, 386, 259)),
            ((226, 486, 365), (325, 497, 339)),
            ((185, 587, 506), (283, 555, 431)),
            ((184, 625, 607), (251, 632, 554)),
            ((93, 769, 677), (201, 695, 644)),
        ],
        nu=22,
        nv=26,
        threads=10,
        wear=1.22,
        folds=4.31,
        depth=36,
        torn=True,
        **back,
    )
    cloth_panel(
        "Scapular | tattered train",
        "Vestment",
        [
            ((263, 456, 374), (312, 435, 346)),
            ((284, 533, 486), (356, 487, 350)),
            ((301, 558, 541), (391, 580, 466)),
            ((317, 649, 612), (414, 622, 490)),
            ((334, 734, 731), (470, 673, 603)),
            ((453, 825, 842), (512, 756, 708)),
            ((568, 842, 907), (623, 840, 712)),
        ],
        nu=25,
        nv=33,
        threads=9,
        wear=1.31,
        folds=3.87,
        depth=43,
        torn=True,
        **back,
    )
    cloth_panel(
        "Scapular | forked fringe",
        "SeaCloth",
        [
            ((240, 432, 323), (280, 441, 374)),
            ((244, 581, 501), (328, 532, 511)),
            ((216, 679, 681), (321, 641, 622)),
            ((182, 692, 755), (269, 676, 688)),
            ((122, 794, 892), (257, 722, 755)),
            ((87, 824, 1005), (197, 834, 926)),
        ],
        nu=23,
        nv=28,
        threads=10,
        wear=1.28,
        folds=4.05,
        depth=31,
        hem=2.3,
        **back,
    )
    cloth_panel(
        "Scapular | broken mantle",
        "Vestment",
        [
            ((159, 193, 49), (224, 158, 51)),
            ((137, 257, 124), (263, 231, 153)),
            ((145, 354, 184), (282, 306, 239)),
            ((165, 401, 252), (274, 337, 289)),
            ((197, 467, 331), (224, 395, 334)),
        ],
        nu=22,
        nv=24,
        threads=12,
        wear=1.45,
        folds=4.2,
        depth=29,
        hem=1.9,
        torn=True,
        **back,
    )
    cloth_panel(
        "Vespers | crossed shroud",
        "SeaCloth",
        [
            ((187, 292, 99), (246, 242, 172)),
            ((197, 353, 232), (273, 302, 292)),
            ((204, 414, 321), (296, 373, 337)),
            ((236, 475, 423), (346, 428, 379)),
            ((219, 518, 491), (351, 512, 464)),
            ((264, 687, 723), (365, 538, 551)),
        ],
        nu=19,
        nv=23,
        threads=13,
        wear=1.38,
        folds=3.83,
        depth=37,
        hem=1.52,
        torn=True,
        **back,
    )
    cloth_panel(
        "Vespers | oblique pall",
        "Velvet",
        [
            ((267, 325, 313), (320, 314, 267)),
            ((254, 374, 382), (344, 383, 285)),
            ((230, 471, 462), (300, 429, 394)),
            ((183, 547, 572), (309, 485, 479)),
            ((209, 589, 641), (274, 537, 544)),
            ((159, 638, 725), (265, 549, 567)),
        ],
        nu=17,
        nv=21,
        threads=14,
        wear=1.42,
        folds=3.11,
        depth=27,
        hem=1.29,
        torn=True,
        **back,
    )
    cloth_panel(
        "Vespers | torn side train",
        "SeaCloth",
        [
            ((197, 329, 17), (176, 338, 121)),
            ((188, 476, -34), (159, 477, 225)),
            ((155, 581, -72), (124, 521, 358)),
            ((129, 662, -94), (100, 636, 467)),
            ((66, 772, 95), (101, 669, 579)),
            ((99, 787, 152), (52, 724, 626)),
        ],
        normal=-X,
        nu=17,
        nv=23,
        threads=12,
        wear=1.24,
        folds=3.73,
        depth=43,
        hem=1.62,
        torn=True,
    )


def hood():
    profiles = [
        (235, 39, -468, 5, 7, 0.03),
        (238, 54, -420, 46, 72, 0.28),
        (239, 82, -344, 97, 147, 0.65),
        (242, 113, -286, 137, 239, 0.78),
        (245, 158, -237, 171, 291, 0.71),
        (250, 195, -180, 210, 316, 0.54),
        (265, 235, -103, 278, 267, 0.37),
        (277, 291, -49, 317, 239, 0.3),
    ]

    def p(t):
        return [spline(v, t) for v in zip(*profiles)]

    def arc(u, t):
        x, v, y, w, d, g = p(t)
        a = g + (tau - 2 * g) * u
        drop = (1 - cos(a)) * 0.5 * (56 * sin(t * pi) + 17 * t)
        return V(
            (
                ((x - 282) * 2.8 + w * sin(a)),
                y - d * cos(a),
                (849 - v) * 2.8 + 60 * cos(a) * t * t + 17 * sin(3 * a - 8 * t) * t - drop,
            )
        )

    def n(u, t):
        g = p(t)[-1]
        a = g + (tau - 2 * g) * u
        return V((sin(a), -cos(a), 0.04))

    tailored(
        "Cowl | black underside",
        "Shade",
        arc,
        dress,
        39,
        23,
        normal=n,
        folds=9,
        depth=23,
        reverse=True,
        threads=4,
        wear=0.55,
        holes=False,
    )
    for side in (-1, 1):

        def f(u, t):
            u = u * 0.57 if side > 0 else 1 - u * 0.59
            return arc(u, t) + n(u, t) * (14.3 + 4 * sin(14 * u + 6 * t))

        def norm(u, t):
            return n(u * 0.57 if side > 0 else 1 - u * 0.59, t)

        tailored(
            "Cowl | folded " + ("left" if side > 0 else "right"),
            "Vestment",
            f,
            dress,
            32,
            30,
            normal=norm,
            folds=6.5,
            depth=25,
            wear=1.06,
            threads=5,
            reverse=side > 0,
        )
        for i in range(2):

            def section(u, t):
                v = 0.084 * i + (0.038 + u * (0.53 - 0.12 * i)) * (0.84 + 0.16 * t)
                a = 0.255 + 0.59 * t + 0.17 * i * t + (0.14 * u + 0.064 * sin(9 * u + 2 * i)) * t * t
                return (v if side > 0 else 1 - v), a

            def overlap(u, t):
                v, a = section(u, t)
                q = arc(v, a)
                d = n(v, a)
                q += d * (6 + (38 - 9 * i) * sin(t * pi * 0.7))
                q.z += 8 * (1 - t) - 41 * t * sin(pi * u)
                return q

            def outward(u, t):
                return n(*section(u, t))

            tailored(
                "Cowl | cross fold %s.%s" % (side, i),
                "SeaCloth" if i else "Lining",
                overlap,
                dress,
                18,
                17,
                normal=outward,
                folds=3.65,
                depth=27,
                wear=1.14,
                threads=7,
                hem=0.54,
                torn=True,
                reverse=side > 0,
            )
    cloth_panel(
        "Cowl | peaked back",
        "Lining",
        [
            ((235, 39, -474), (239, 41, -453)),
            ((203, 124, -119), (263, 103, -191)),
            ((195, 171, 75), (281, 181, 96)),
            ((192, 219, 152), (299, 206, 180)),
            ((192, 271, 185), (246, 223, 208)),
            ((211, 312, 217), (229, 262, 222)),
        ],
        nu=17,
        nv=23,
        folds=3.85,
        depth=21,
        normal=Y,
        reverse=True,
        wear=0.71,
        threads=9,
    )
    # A shadowed inner veil closes the space behind the opening.
    cloth_panel(
        "Veil | silent well",
        "Shade",
        [
            ((211, 93, -397), (262, 88, -380)),
            ((206, 188, -371), (280, 163, -382)),
            ((234, 271, -319), (295, 255, -322)),
            ((246, 375, -291), (281, 334, -273)),
        ],
        nu=20,
        nv=24,
        folds=5.7,
        wear=0.56,
        depth=17,
        hems=(),
        holes=False,
    )
    cloth_panel(
        "Veil | braid beside the raised hand",
        "Lining",
        [
            ((196, 109, -418), (215, 132, -381)),
            ((187, 184, -433), (219, 186, -449)),
            ((194, 269, -386), (229, 254, -411)),
            ((206, 329, -343), (218, 340, -388)),
            ((221, 458, -368), (236, 391, -376)),
        ],
        nu=12,
        nv=30,
        folds=3.44,
        wear=1.1,
        depth=18,
        threads=9,
        veil=True,
    )
    cloth_panel(
        "Veil | wide cowl fall",
        "SeaCloth",
        [
            ((252, 125, -427), (284, 112, -359)),
            ((257, 197, -436), (320, 205, -313)),
            ((249, 303, -414), (308, 273, -353)),
            ((247, 385, -387), (299, 406, -363)),
            ((263, 461, -415), (327, 506, -301)),
            ((267, 543, -399), (285, 474, -355)),
        ],
        nu=23,
        nv=42,
        folds=5.43,
        wear=1.36,
        depth=26,
        threads=15,
        veil=True,
    )
    cloth_panel(
        "Veil | bronze-edged strip",
        "Vestment",
        [
            ((261, 128, -458), (269, 134, -472)),
            ((267, 191, -493), (280, 207, -471)),
            ((261, 286, -444), (282, 245, -455)),
            ((257, 342, -439), (270, 338, -425)),
            ((264, 408, -445), (274, 383, -422)),
        ],
        nu=9,
        nv=26,
        wear=0.96,
        folds=2.1,
        depth=12,
        threads=7,
    )


def wristbinding(side, e, w):
    rim = Part("Sleeve | scalloped cuff " + side, "SeaCloth", "cloth")
    thread = Part("Sleeve | unwinding braid " + side, "Fray", "cloth")
    axis = (w - e).normalized()
    front = (-Y + axis * axis.y).normalized()
    across = axis.cross(front)
    rows = []
    count = 38
    end = 0.183 if side == "R" else 0.756
    profile = [
        (-0.19, 73, 0.51),
        (-0.16, 87, 0.72),
        (-0.13, 83, 0.88),
        (-0.09, 74, 0.56),
        (-0.065, 77, 1.0),
        (-0.021, 70, 0.62),
        (0, 65, 1.0),
        (0.006, 63, 1.35),
        (-0.018, 57, 0.63),
        (-0.131, 48, 0.23),
    ]
    for i, (dt, r, light) in enumerate(profile):
        row = []
        for k in range(count):
            a = tau * k / count
            n = front * cos(a) + across * sin(a)
            t = end + dt + 0.019 * sin(4 * a) + 0.017 * sin(11 * a + 3) + 0.029 * cos(a + 0.69)
            p = e.lerp(w, t) + n * (r + 7 * sin(12 * a + i * 0.44) + 6 * sin(5 * a + i * 0.12))
            shade = c3("b49265" if i == 7 else "6d655a") * (light + 0.17 * sin(a * 5 + i))
            row.append(rim.add(p, "Forearm" + side, shade, (k / count, t)))
        if rows:
            rim.bridge(rows[-1], row)
        rows.append(row)
    for k in range(0, count - 2, 3):
        a, b = (V(rim.v[rows[7][j]]) for j in (k, k + 2))
        middle = a.lerp(b, 0.46) + front * 6 - Z * (7 + 14 * sin(k * 3) ** 2)
        tube(thread, [a, middle, b], [1.7, 1.32, 0.96], "Forearm" + side, sides=3, close=False, color=1.47)
        if k % 2:
            tube(
                thread,
                [middle, middle + X * 4 - Z * 14, middle - Z * (42 + 29 * cos(k) ** 2)],
                [1.16, 0.91, 0.26],
                "Forearm" + side,
                sides=3,
                close=False,
                color=0.88,
            )


def sleeves():
    for side in "LR":
        arm = Part("Upper sleeve " + side, "Lining", "cloth")
        s, e = bones["UpperArm" + side][1:]
        w = bones["Forearm" + side][2]
        sign = 1 if side == "L" else -1

        def wave(t, a):
            return 1 + 0.094 * sin(8 * a + t * 5) + 0.084 * cos(6 * a - 4 * t) + 0.051 * sin(14 * a + t * 3)

        def pigment(t, a):
            return 0.84 + 0.23 * sin(8 * a + t * 5) + 0.21 * cos(a * 11 - t * 7)

        def weight(t):
            if side == "R":
                return blend("CollarR", "UpperArmR", smooth(0, 0.36, t))
            return between(
                t,
                [
                    (0, "Collar" + side),
                    (0.23, "UpperArm" + side),
                    (0.54, "UpperArm" + side),
                    (0.71, "Forearm" + side),
                ],
            )

        shoulder = s - sign * X * 57 + Z * 41
        if side == "R":
            trail = [shoulder, s, s.lerp(e, 0.34), s.lerp(e, 0.63)]
        else:
            trail = [shoulder, s, s.lerp(e, 0.48), e, e.lerp(w, 0.28), e.lerp(w, 0.69)]
        tube(
            arm,
            trail,
            [95, 99, 91, 52] if side == "R" else [106, 116, 112, 96, 83],
            weight,
            sides=19,
            steps=19,
            factor=wave,
            color=pigment,
            close=False,
        )
        wristbinding(side, e, w)
        # Overlap three asymmetric laminae down to each ragged cuff. Each row
        # is weighted to the arm it covers, even at the peak of the wind-up.
        for layer in range(3):

            def angle(u):
                return u * 4.4 - 0.62 + 0.11 * sin(7 * u + layer)

            def band_normal(u, t):
                a = angle(u)
                return V((sign * sin(a), -cos(a), 0))

            def position(u, t):
                a = angle(u)
                front = 0.5 + 0.5 * cos(a)
                reach = 0.66 + 0.31 * layer - 0.23 * front + 0.14 * sin(a + layer)
                if side == "L":
                    reach += 0.14 * layer
                t0 = 0.13 * layer + 0.21 * layer**2
                par = t0 * 0.46 + t * reach * 0.71
                if side == "R":
                    par = min(0.87, par)
                if par < 1:
                    q = s.lerp(e, par)
                else:
                    q = e.lerp(w, min(0.68, par - 1))
                q += Z * ((1 - t) * (107 - 11 * layer) - t * t * (114 - 35 * front))
                q += band_normal(u, t) * (80 + 41 * t + 26 * sin(t * pi) + 11 * sin(4 * a + layer))
                if side == "R":
                    q.y += 78 * front * smooth(0.31, 0.94, par)
                return q

            def cover(p):
                d = (p - s).dot(e - s) / (e - s).length_squared
                return between(
                    d,
                    [
                        (-0.14, "Collar" + side),
                        (0.16, "UpperArm" + side),
                        (0.91, "UpperArm" + side),
                        (1.19, "Forearm" + side),
                    ],
                )

            tailored(
                "Sleeve | stepped %s.%s" % (side, layer),
                ["SeaCloth", "Vestment", "Lining"][layer],
                position,
                cover,
                17,
                13,
                normal=band_normal,
                folds=3.6,
                depth=22,
                wear=1.28,
                threads=6,
                hem=0.47,
                reverse=sign > 0,
                torn=True,
            )
    wr = lambda p: hand("R", p)
    wl = lambda p: hand("L", p)
    cloth_panel(
        "Raising sleeve | mourning silk",
        "Velvet",
        [
            ((112, 263, -210), (207, 196, -218)),
            ((94, 323, -231), (223, 310, -249)),
            ((106, 406, -249), (199, 397, -274)),
            ((91, 488, -285), (178, 461, -278)),
            ((98, 536, -342), (140, 531, -278)),
            ((114, 649, -356), (126, 572, -349)),
        ],
        wr,
        nu=24,
        nv=37,
        threads=17,
        wear=1.41,
        folds=6.2,
        depth=39,
        veil=True,
    )
    cloth_panel(
        "Raising sleeve | overfall",
        "SeaCloth",
        [
            ((115, 271, -214), (188, 261, -240)),
            ((89, 294, -245), (157, 326, -262)),
            ((78, 397, -291), (145, 384, -326)),
            ((76, 487, -335), (122, 450, -353)),
            ((71, 537, -379), (119, 489, -377)),
        ],
        wr,
        threads=20,
        wear=1.42,
        folds=4.3,
        depth=31,
        nu=21,
        nv=31,
        veil=True,
        torn=True,
    )
    cloth_panel(
        "Raising sleeve | exposed shoulder",
        "Vestment",
        [
            ((194, 185, -202), (216, 207, -267)),
            ((146, 250, -258), (219, 239, -303)),
            ((163, 319, -322), (217, 295, -330)),
            ((165, 407, -335), (211, 336, -315)),
            ((169, 472, -337), (195, 386, -329)),
        ],
        wr,
        nu=16,
        nv=23,
        threads=9,
        wear=1.04,
        folds=4.26,
        depth=21,
    )
    cloth_panel(
        "Raising sleeve | rear fold",
        "Vestment",
        [
            ((109, 279, -61), (203, 202, -15)),
            ((99, 367, -24), (205, 355, 12)),
            ((101, 473, -52), (184, 443, -46)),
            ((84, 585, -82), (141, 534, -79)),
        ],
        wr,
        normal=Y,
        reverse=True,
        nu=19,
        nv=25,
        threads=9,
        depth=27,
        wear=1.13,
    )
    cloth_panel(
        "Falling sleeve | inner cloak",
        "Velvet",
        [
            ((302, 205, -147), (337, 225, -141)),
            ((291, 355, -266), (397, 345, -244)),
            ((293, 465, -308), (411, 426, -317)),
            ((333, 548, -310), (404, 531, -300)),
            ((376, 637, -358), (426, 589, -319)),
            ((398, 687, -348), (417, 623, -353)),
        ],
        wl,
        nu=28,
        nv=35,
        folds=7.1,
        depth=38,
        wear=1.24,
        threads=13,
        veil=True,
    )
    cloth_panel(
        "Falling sleeve | lower pennon",
        "Vestment",
        [
            ((364, 339, -272), (394, 353, -345)),
            ((359, 398, -349), (399, 403, -369)),
            ((352, 467, -397), (394, 431, -394)),
            ((343, 531, -392), (409, 483, -379)),
            ((348, 656, -399), (424, 560, -385)),
            ((364, 706, -345), (387, 633, -366)),
        ],
        wl,
        nu=22,
        nv=34,
        folds=6.1,
        depth=36,
        wear=1.23,
        threads=12,
        veil=True,
        torn=True,
    )
    cloth_panel(
        "Falling sleeve | arm mantle",
        "SeaCloth",
        [
            ((266, 188, -247), (307, 174, -204)),
            ((281, 234, -311), (345, 237, -206)),
            ((300, 293, -356), (362, 269, -292)),
            ((293, 370, -388), (352, 294, -344)),
            ((310, 431, -373), (323, 360, -368)),
        ],
        wl,
        nu=19,
        nv=24,
        folds=4.72,
        depth=25,
        wear=1.02,
        threads=12,
        torn=True,
    )
    for i in range(3):
        x = i * 16
        v = i * 36
        cloth_panel(
            "Falling sleeve | lap " + str(i),
            "Vestment" if i % 2 else "Lining",
            [
                ((309 + x, 344 + v, -333 - 31 * i), (348 + x, 273 + v, -269 - 46 * i)),
                ((322 + x, 374 + v, -381 - 31 * i), (364 + x, 304 + v, -335 - 42 * i)),
                ((333 + x, 400 + v, -392 - 29 * i), (382 + x, 330 + v, -354 - 41 * i)),
                ((349 + x, 424 + v, -409 - 26 * i), (393 + x, 348 + v, -388 - 31 * i)),
            ],
            wl,
            nu=13,
            nv=15,
            folds=3.52,
            depth=19,
            threads=5,
            wear=0.83,
            hem=0.5,
        )


def cut():
    for s in (-1, 1):
        side = "R" if s < 0 else "L"
        joint("Skirt" + side, "Pelvis", (s * 117, -118, 1040), (s * 190, -236, 483))
        joint("Hem" + side, "Skirt" + side, (s * 190, -236, 483), (s * 322, -376, 11))
        joint("Train" + side, "Pelvis", (s * 135, 121, 986), (s * 245, 389, 18))
        origin = bones["Forearm" + side][1 if s < 0 else 2]
        joint("Sleeve" + side, "UpperArmR" if s < 0 else "ForearmL", origin, origin - Z * 353)
        joint("Rag" + side, "Sleeve" + side, origin - Z * 353, origin - Z * 811)
    gown()
    hood()
    sleeves()
