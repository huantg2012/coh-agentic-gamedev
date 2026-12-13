"""Three independent, bone-bound inlays. Irregular six-sided cleavings with broken crowns."""

from math import cos, pi, sin, tau

from anatomy import H, T
from casting import Cast, P, U, frame, rng
from mathutils import Vector as V
from pressure import AXIS, DX, DY, LID


def mineral(mesh, root, tip, r, bone, roll=0):
    first = len(mesh.coords)
    length = (tip - root).length
    x, y, d = frame(tip - root)
    # Eccentric section, short thin chamfers around every arris.
    sides = []
    for i in range(6):
        a = i * pi / 3 + roll
        w = r * U(0.901, 1.058)
        sides.append(x * cos(a) * w + y * sin(a) * w * 0.943)
    bevel = []
    for i, q in enumerate(sides):
        bevel.extend([q.lerp(sides[(i - 1) % 6], 0.057), q.lerp(sides[(i + 1) % 6], 0.057)])
    skew = U(0.937, 1.12) * min(1, length / r * 0.174)
    shear = [skew * (q.dot(x) * 1.168 + q.dot(y) * 0.724) for q in bevel]
    pit = rng.randrange(6)
    chip = [U(0.42, 0.72) * r if k // 2 == pit else 0 for k in range(12)]
    # Each plane stores a different optical depth; colour remains near-black at the socket.
    bank = [
        ((0.006, 0.016, 0.021), (0.032, 0.087, 0.071)),
        ((0.009, 0.031, 0.034), (0.076, 0.22, 0.133)),
        ((0.015, 0.028, 0.032), (0.056, 0.136, 0.091)),
        ((0.009, 0.019, 0.025), (0.064, 0.15, 0.161)),
        ((0.004, 0.023, 0.021), (0.029, 0.106, 0.071)),
        ((0.015, 0.032, 0.037), (0.076, 0.225, 0.139)),
    ]
    rows = [
        (0, 0.78, 0.07),
        (0.17, 0.97, 0.24),
        (0.32, 1, 0.5),
        (0.63, 1, 0.73),
        (0.89, 0.97, 0.95),
        (0.987, 0.98, 0.87),
        (1, 0.91, 0.92),
    ]
    planes = []
    for i in range(12):
        j = (i + 1) % 12
        face = i // 2
        tint = bank[(face + pit) % 6]
        if i % 2 == 0:
            tint = ((0.038, 0.058, 0.063), (0.28, 0.44, 0.41))
        band = U(0.734, 1.13)
        strip = []
        last = []
        for k, (t, w, light) in enumerate(rows):
            ids = []
            for s in (i, j):
                bevelH = (shear[s] - chip[s]) * max(0, (t - 0.32) / 0.68)
                if t > 0.9:
                    bevelH += chip[s] * 0.34
                q = root + d * (t * length + bevelH) + bevel[s] * w
                color = V(tint[0]).lerp(V(tint[1]), light * 0.86)
                color *= band * light * (0.66 if k == 3 and i % 2 else 1)
                if k == len(rows) - 1:
                    color = V((0.23, 0.37, 0.34)) * U(0.64, 1)
                strip.append(q)
                ids.append(mesh.v(q, (s / 3.1 if s or not i else 12 / 3.1, t * 1.4), tuple(color), bone))
            if k:
                mesh.face(last[0], last[1], ids[1], ids[0])
            last = ids
        planes.append(strip)
    centre = mesh.v(tip + (0.1 * x - 0.07 * y) * r, (0.47, 0.34), (0.33, 0.45, 0.421), bone)
    crown = []
    for i, q in enumerate(bevel):
        p = tip + d * (shear[i] - chip[i] * 0.66) + q * 0.91
        crown.append(
            mesh.v(
                p,
                (0.5 + q.dot(x) / r * 0.45, 0.5 + q.dot(y) / r * 0.45),
                tuple(V((0.296, 0.391, 0.414)) * U(0.48, 1.11)),
                bone,
            )
        )
    for i in range(12):
        mesh.face(centre, crown[i], crown[(i + 1) % 12])
    # Narrow, imperfect cleavages cut into two planes and break out over the crown.
    for facet in [7, 9] if r > 12 else [9]:
        strip = planes[facet]
        a = 1.4 + U(-0.5, 0.4)
        mid = U(0.33, 0.68)
        for i in range(13):
            t = i / 12
            row = a + (6 - a) * t
            k = min(4, int(row))
            if row >= 5:
                k = 5
            f = row - k
            p = strip[2 * k].lerp(strip[2 * k + 2], f)
            q = strip[2 * k + 1].lerp(strip[2 * k + 3], f)
            n = (q - p).cross(d).normalized()
            edge = mid + 0.062 * sin(22 * t) + 0.036 * cos(14 * t) + U(-0.056, 0.056)
            width = 0.004 + 0.021 * t
            crease = []
            for delta, tone in [
                (-width, (0.001, 0.003, 0.005)),
                (width, (0.003, 0.007, 0.007)),
                (1.39 * width, (0.108, 0.17, 0.149)),
            ]:
                crease.append(mesh.v(p.lerp(q, edge + delta) + n * 0.09, (delta, t), tone, bone))
            if i:
                for j in range(2):
                    mesh.face(last[j], last[j + 1], crease[j + 1], crease[j])
            last = crease
    for i in (3, 7, 10):
        p = tip + (0.1 * x - 0.07 * y) * r
        edge = tip + d * (shear[i] - chip[i] * 0.66) + bevel[i] * 0.91
        a = p.lerp(edge, U(0.16, 0.46)) + d * 0.143
        b = p.lerp(edge, 0.981) + d * 0.143
        g = d.cross(edge - a).normalized() * 0.42
        tone = (0.047, 0.099, 0.103)
        mesh.face(
            mesh.v(a, tone=tone, wt=bone),
            mesh.v(b - g, tone=tone, wt=bone),
            mesh.v(b + g, tone=tone, wt=bone),
        )

    mesh.deposits.append((first, len(mesh.coords)))


def build():
    for name, level in [("Low", 0), ("Medium", 1), ("Severe", 2)]:
        ob = Cast("Crystal" + name, "Inlay", "Drum", 6, smooth=False)
        ob.deposits = []
        volume = [0.69, 1, 1.235][level]
        # Centres are measured at the actual throat of the vessel. A root below it
        # follows the inverse growth axis, keeping even slanted facets inside the lip.
        anchors = [
            (-22, 3, 449, 990, 53, 17.2),
            (4, -7, 504, 1039, 24, 21.4),
            (24, 11, 495, 1054, 90, 15.1),
            (-17, -24, 426, 958, 73, 14.7),
            (18, -23, 515, 1002, 81, 12.2),
            (-9, 24, 474, 1094, 67, 15.2),
        ]
        for i, (x, y, tx, ty, th, r) in enumerate(anchors[: [2, 3, 6][level]]):
            socket = LID + DX * x + DY * y
            tip = socket.lerp(P(tx, ty, th), volume)
            d = (tip - socket).normalized()
            root = socket - d * (11.81 / max(0.38, d.dot(AXIS)))
            mineral(ob, root, tip, r * (0.71 + 0.29 * volume), "Drum", U(0.06, 0.81))
        # A chipped scale of very dark crystal fills the throat under each root.
        for i in range(24):
            a = tau * i / 24
            b = tau * (i + 1) / 24
            d = DX * cos(a) + DY * sin(a)
            e = DX * cos(b) + DY * sin(b)
            p = LID - AXIS * 7
            shade = V((0.009, 0.021, 0.019)) * U(0.62, 1.12)
            ring = []
            for q in (p + d * 49.38, p + e * 49.38, p + (d + e) * U(14, 21) + AXIS * U(3, 14), p):
                ring.append(ob.v(q, tone=shade, wt="Drum"))
            ob.face(ring[0], ring[1], ring[2])
            ob.face(ring[1], ring[3], ring[2])
            ob.face(ring[2], ring[3], ring[0])
        if level:
            root = H["ForeL"].lerp(T["ForeL"], 0.799)
            mineral(ob, root, root.lerp(P(487, 852, 450), volume), 7.28 * volume, "ForeL", 0.38)
        if level == 2:
            for a, b, r, bone in [
                ((460, 839, 469), (492, 886, 416), 8.4, "ForeL"),
                ((464, 829, 493), (489, 861, 473), 4.7, "ForeL"),
                ((379, 837, 247), (412, 910, 162), 13.2, "UpperL"),
                ((366, 835, 244), (387, 875, 181), 8.6, "UpperL"),
                ((386, 837, 252), (412, 884, 213), 6.6, "UpperL"),
                ((315, 900, 159), (359, 960, 82), 16.1, "Thorax"),
                ((296, 875, 174), (333, 920, 113), 12.9, "Thorax"),
                ((205, 854, 268), (202, 884, 207), 9.81, "CollarR"),
                ((471, 810, 551), (511, 820, 513), 6.28, "PalmL"),
                ((437, 927, 723), (469, 943, 677), 7.84, "ShinL"),
            ]:
                mineral(ob, P(*a), P(*b), r, bone, U(0, 0.54))
        obj = ob.build()
        obj["crystalCount"] = len(ob.deposits)
        index = obj.data.attributes.new(name="Deposit", type="INT", domain="POINT")
        for number, (first, end) in enumerate(ob.deposits, 1):
            for i in range(first, end):
                index.data[i].value = number
