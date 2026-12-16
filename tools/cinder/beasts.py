"""The ash badger and the ceramic weevil. Model and pivot coordinates in game units, Y up."""

import bmesh
import bpy
from pathlib import Path
import argparse
import sys
from math import cos, sin, sqrt, pi, tau, exp

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from forming import Form, rand, tone, V, X, Y, Z, frame
import firing

COAL = "291f22"
OXIDE = "894224"
DRY = "caad85"
RUST = "a9572f"
INSET = "c0bfb3"
DEFECT = "563425"


def blender(p):
    x, y, z = p
    return V((x, -z, y))


class Animal:
    def __init__(self, role):
        self.role = role
        self.limbs = {}
        self.forms = []
        self.joint("", (0, 0, 0), None)

    def joint(self, name, origin, parent=""):
        self.limbs[name] = (V(origin), parent)
        return name

    def layer(self, name, joint="", material="Brick", grade=""):
        g = Form(self.forms, self.role + " " + name + (" | " + grade if grade else ""), material)
        g.link = joint
        g.grade = grade
        return g

    def emit(self, samples, *, grade_key="ashGrade", eyes="Cinder/Eyes"):
        objects = {}
        for name, (p, parent) in self.limbs.items():
            obj = bpy.data.objects.new(self.role + name, None)
            bpy.context.collection.objects.link(obj)
            obj.empty_display_size = 0.23
            if parent is not None:
                obj.parent = objects[parent]
                obj.location = blender(p - self.limbs[parent][0])
            objects[name] = obj
        pieces, permanent = [], []
        for sheet in self.forms:
            sheet.pts = [blender(p) / 18 for p in sheet.pts]
            # Oblique projection in the joint's rest space keeps relief stable
            # under limb rotation. The fired vessel has its own lathe UV.
            if "vessel" in sheet.name:
                sheet.uv = [(x / 18, y / 18) for x, y in sheet.uv]
            else:
                sheet.uv = [(x * 2.83 + y * 1.39, z * 2.69 + y * 1.48 - x * 0.48) for x, y, z in sheet.pts]
            mesh = sheet.file(None)
            bm = bmesh.new()
            bm.from_mesh(mesh.data)
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
            bm.to_mesh(mesh.data)
            bm.free()
            mesh.data.update()
            if sheet.grade:
                mesh[grade_key] = sheet.grade
            else:
                permanent.append(mesh)
            for k in ("stage", "finish"):
                del mesh[k]
            pieces.append(mesh)
        firing.ambient(permanent, [m for m in pieces if m.data.materials[0].name != eyes], samples)
        for ob, sheet in zip(pieces, self.forms):
            ob.parent = objects[sheet.link]
            p = blender(self.limbs[sheet.link][0])
            for v in ob.data.vertices:
                v.co = v.co * 18 - p
                if "Foot" in sheet.link:
                    v.co.z = max(v.co.z, 0.011 - p.z)
            ob.data.update()
        return objects[""]


def carapace(g, pos, direction, width, length, colour, depth=0.28):
    center = V(pos)
    tip = V(direction).normalized()
    u, v = frame(tip)
    if v.y < 0:
        u, v = -u, -v
    phase = rand() * tau

    def curve(t, s, i, j):
        q = s * 2 - 1
        rise = length * (0.21 * sin(t * pi) - 0.25 * t * t - 0.23 * q * q)
        p = (
            center
            + tip * (length * (t - 0.41 * t * q * q + 0.09 * t**3 * rand()))
            + u * width * q * (0.46 + 0.46 * sin(t * 3.04))
        )
        p += v * (rise + 0.077 * sin(7 * q + phase) + 0.31 * depth * rand())
        return p, tone(colour, 0.47 + 0.36 * t + 0.32 * rand() + 0.33 * (i == 5 or j in (0, 8)))

    g.grid(5, 8, curve, flip=True)
    line = [curve(1, j / 8, 5, j)[0] for j in range(9)]
    g.tube(line, depth * 0.54, tone(colour, 0.68), 4)


def coat(g, path, n, tufts, colour, stripe=False):
    """A bent hide around a longitudinal centreline, split into directional locks."""
    data = [(V(p), w, h) for p, w, h in path]
    frames = []
    for i, (p, _, _) in enumerate(data):
        axis = (data[min(i + 1, len(data) - 1)][0] - data[max(0, i - 1)][0]).normalized()
        u = (X - axis * axis.x).normalized()
        v = axis.cross(u).normalized()
        if v.y < 0:
            v = -v
        frames.append((u, v, axis))

    def tint(a, shade):
        arc = abs((a + pi) % tau - pi)
        if stripe:
            if arc < 0.44 + 0.16 * rand():
                return tone("c0ad98", shade)
            if 0.99 < arc < 1.38 + rand() * 0.13:
                return tone("baa082", shade * 0.75)
        return tone(colour, shade)

    def sample(i, a):
        p, w, h = data[i]
        u, v, _ = frames[i]
        return p + u * w * sin(a) + v * h * cos(a)

    last = None
    for i in range(len(data)):
        row = []
        for j in range(n):
            angle = tau * j / n
            p = sample(i, angle)
            row.append(g.point(p, tint(angle, 0.71 + 0.43 * rand())))
        if last:
            g.join(last, row, flip=True)
        else:
            g.facet(*row)
        last = row
    g.facet(*last[::-1])
    for _ in range(tufts):
        i = int(rand() * (len(data) - 1))
        a = rand() * tau
        t = rand()
        p = sample(i, a).lerp(sample(i + 1, a), t)
        u, v, axis = frames[i]
        radial = (u * sin(a) + v * cos(a)).normalized()
        tangent = u * cos(a) - v * sin(a)
        w = (0.143 + 0.22 * rand()) * min(1.0, data[i][1] * 0.58)
        length = min(2.94, data[i][1] * 0.96) * (0.39 + 0.72 * rand())
        tail = -axis if axis.z > 0.3 else axis
        mid = p + length * (tail * 0.51 + radial * 0.174) - Y * 0.12
        point = p + length * (tail * 0.88 + radial * 0.19 + tangent * (rand() - 0.5) * 0.31) - Y * 0.37
        col = tint(a, 0.41 + 0.97 * rand())
        l = g.point(p - tangent * w, col)
        r = g.point(p + tangent * w, col)
        d = g.point(mid - tangent * w * 0.51, tone(col, 1.42))
        e = g.point(mid + tangent * w * 0.51, tone(col, 1.29))
        g.facet(l, r, e, d)
        g.facet(d, e, g.point(point, tone(col, 0.91)))


def badger():
    a = Animal("Hound")
    fur = a.layer("Guard hairs", material="Twill")
    coat(
        fur,
        [
            ((0, 10.43, -13.3), 1.1, 1.8),
            ((0, 10.41, -11.9), 4.33, 4.78),
            ((0, 10.44, -8), 5.06, 5.6),
            ((0, 10.76, -4.1), 5.31, 5.24),
            ((0, 11.32, 0.8), 6.11, 5.81),
            ((0, 12.31, 4.81), 6.43, 6.81),
            ((0, 12.06, 7.81), 5.82, 5.85),
            ((0, 11.42, 10.2), 4.16, 4.63),
            ((0, 11.31, 12), 2.61, 3.08),
        ],
        32,
        3300,
        "49332a",
        True,
    )
    ridge = a.joint("Crest", (0, 15.44, 4.27))
    mantle = a.layer("Shingled hump", ridge)
    belts = a.layer("Iron stays", ridge, "Forge")
    plates = a.layer("Exposed lime", ridge, "Slip")

    def back(angle, t, d=0):
        k = exp(-(((t - 0.29) / 0.63) ** 2))
        return V(
            (
                (5.8 + k + d) * sin(angle),
                11.79 - t * 1.7 + (6.36 + 2.32 * k + d) * cos(angle),
                9.43 - 17.36 * t,
            )
        )

    for i in range(6):
        for j in range(6):
            t = i * 0.135 - 0.027
            u = (j - 2.5) * 0.511

            def scale(x, y, k, l):
                z = 2 * y - 1
                p = back(
                    u + z * 0.341,
                    t + x * (0.235 - 0.12 * z * z + 0.025 * rand()) + 0.046 * z,
                    0.17 + sin(x * 2.16) * 1.15 - 0.51 * z * z + 0.124 * rand(),
                )
                return p, tone(
                    RUST if (j + i) % 3 else OXIDE, 0.42 + 0.66 * x + 0.21 * rand() + 0.39 * (k == 6)
                )

            mantle.grid(6, 10, scale)
            for j1 in range(9):
                p1 = scale(1, j1 / 10.0, 6, j1)[0]
                p2 = scale(1, (j1 + 1) / 10.0, 6, j1 + 1)[0]
                mantle.quad(p1, p2, p2 - Z * 0.42 - Y * 0.21, p1 - Z * 0.39 - Y * 0.21, "592719")
            if (i + j) % 3 == 0:
                for l in range(5):
                    point = scale(0.56 + rand() * 0.41, 0.27 + rand() * 0.52, 0, 0)[0]
                    plates.bead(
                        point,
                        0.14 + rand() * 0.32,
                        DRY,
                        n=6,
                        aspect=(1, 1, 0.36),
                        direction=V((sin(u), cos(u), 0)),
                    )
    for t in [0.208, 0.532]:
        for i in range(26):
            theta = (i - 13) * 0.131
            p = back(theta, t, 1.52)
            belts.quad(
                p,
                back(theta + 0.132, t, 1.52),
                back(theta + 0.132, t + 0.062, 1.52),
                back(theta, t + 0.062, 1.52),
                "382e2b",
            )
            if i % 2 == 0:
                belts.bead(back(theta, t + 0.031, 1.58), 0.228, "c48c59", n=6)
    for j, grade in enumerate(("low", "medium", "severe")):
        growth = a.layer("Salt crust", ridge, "Slip", grade)
        for _ in range([5, 19, 43][j]):
            angle = (rand() - 0.5) * (1.4 + 0.67 * j)
            t = rand() * 0.76
            p = back(angle, t, 1.17)
            carapace(
                growth,
                p,
                (sin(angle) * 0.71, 0.23 + 0.33 * j, -1),
                0.74 + rand() * 0.61,
                1 + rand() * (1 + j * 1.29),
                tone("dccdbb", 0.53 + rand() * 0.79),
            )
            growth.bead(p, 0.43 + rand() * 0.39, "9b512c", n=5)
    tail = a.joint("Tail", (0, 10.23, -10.71))
    tip = a.joint("Tip", (0.07, 7.58, -14.46), tail)
    coat(
        a.layer("Tail brush", tail, "Twill"),
        [((0, 10.41, -10), 2.3, 2.69), ((0.1, 9.55, -12.92), 2.41, 2.49), ((0.07, 7.58, -14.46), 1.91, 1.94)],
        16,
        419,
        "402e29",
    )
    coat(
        a.layer("Ash tip", tip, "Twill"),
        [
            ((0.07, 7.58, -14.46), 1.91, 1.94),
            ((0.14, 6.02, -15.41), 1.47, 1.53),
            ((0, 4.27, -16.6), 0.22, 0.31),
        ],
        16,
        247,
        "604736",
    )

    mask = a.joint("Mask", (0, 11.71, 8.81))
    muzzle = a.layer("Furnace-dusted face", mask, "Twill")
    coat(
        muzzle,
        [
            ((0, 12.1, 8.67), 3.86, 3.89),
            ((0, 12.16, 10.41), 4.14, 4.44),
            ((0, 11.48, 12.72), 3.45, 3.37),
            ((0, 10.44, 14.7), 2.43, 2.53),
            ((0, 9.58, 16.98), 1.53, 1.57),
            ((0, 7.81, 19.56), 0.83, 0.71),
        ],
        27,
        1447,
        "392c28",
        True,
    )
    face = a.layer("Nose", mask)
    iris = a.layer("Smoke eyes", mask, "Eyes")
    jaw = a.joint("Jaw", (0, 9.56, 12.73), mask)
    mouth = a.layer("Hinged mandible", jaw)
    mouth.tube(
        [(0, 9.51, 12.86), (0, 8.92, 14.18), (0, 8.14, 16.49), (0, 7.15, 18.95)],
        [1.62, 1.29, 0.78, 0.39],
        "302323",
        12,
    )
    face.bead((0, 7.82, 19.6), 0.84, "17161a", n=11, aspect=(1.13, 0.72, 1.0))
    for side in (-1, 1):
        ear = a.joint("Ear" + ("L" if side < 0 else "R"), (side * 3.36, 13.29, 11.47), mask)
        shell = a.layer("Soot pinna " + str(side), ear)
        shell.bead((side * 3.41, 13.77, 11.37), 1.07, "392728", n=9, aspect=(1, 1.27, 0.58))
        shell.bead((side * 3.46, 13.91, 11.79), 0.74, "77382a", n=8, aspect=(1.0, 1.32, 0.47))
        face.bead((side * 2.32, 11.74, 14.31), 0.72, "291813", n=9)
        iris.bead((side * 2.47, 11.77, 14.76), 0.288, "fff0c6", n=9)
        face.tube(
            [(side * 1.35, 12.06, 15.38), (side * 2.41, 12.42, 14.6), (side * 3.09, 12.73, 13.71)],
            [0.164, 0.33, 0.13],
            "56352b",
            6,
        )
        for i in range(8):
            p = V((side * 1.37, 9.05 + rand(), 16.53 + rand() * 0.88))
            face.tube(
                [p, p + V((side * 1.63, rand(), 0.32)), p + V((side * (2.88 + rand()), -0.41, 0.16))],
                [0.054, 0.026, 0.005],
                "a0866b",
                4,
            )
        for i in range(6):
            u = i / 5
            p = V((side * (1.29 - u * 0.57), 9.38 - u * 1.79, 14.3 + u * 4.07))
            mouth.tube([p, p + Y * (0.341 if i != 4 else 0.87)], [0.159, 0.024], DRY, 6)
    for i in range(4):
        side = 1 if i % 2 else -1
        front = i < 2
        z = 5.91 if front else -7.8
        hip = V((side * 4.07, 12.19, z))
        knee = V((side * 4.51, 7.08, z + (-2.75 if front else 2.74)))
        ankle = V((side * 5.24, 1.29, z + (1.41 if front else -1.71)))
        upper = a.joint("Leg" + str(i), hip)
        lower = a.joint("Shin" + str(i), knee, upper)
        foot = a.joint("Foot" + str(i), ankle, lower)
        pelt = a.layer("Brindled crest " + str(i), upper, "Twill")
        coat(
            pelt,
            [
                (hip + Y * 3.84 - X * side, 1.1, 1.27),
                (hip + Y * 2, 2.27, 2.59),
                (hip, 2.53, 2.85),
                (hip.lerp(knee, 0.6), 2.11, 2.31),
                (knee, 1.64, 1.84),
                (knee - Y * 0.62, 1.21, 1.36),
            ],
            18,
            551,
            "3b2926",
        )
        leg = a.layer("Blunt arm " + str(i), lower, "Twill")
        coat(
            leg,
            [
                (knee + Y, 1.16, 1.27),
                (knee, 1.84, 1.96),
                (knee.lerp(ankle, 0.41), 1.91 if front else 1.57, 2.17 if front else 1.73),
                (ankle + Y * 1.13, 1.31, 1.46),
                (ankle, 1.07, 1.27),
            ],
            14,
            411,
            "44312a",
        )

        # Overlap the paw at the front of the shin. Crop the hanging
        # locks progressively above the ground as the hocks flex.
        def hem(q):
            k = max(0.0, min(1.0, (knee.y - q[1] - 2.0) / 3.72))
            return V(q) + Y * (0.98 * k)

        leg.pts = [hem(q) for q in leg.pts]
        paws = a.layer("Digging hand " + str(i), foot)
        ankle = ankle - Y * 0.089
        paws.bead(ankle, 0.99, "382824", n=9, aspect=(1.65, 1.0, 1.48))
        for k in range(4):
            x = (k - 1.5) * 0.83
            p = ankle + V((x, -0.51, 1.41 - 0.23 * x * x))
            paws.bead(p, 0.73, "46342c", n=9, aspect=(0.78, 1.0, 1.58))
            foot_length = 2.05 if front else 1.28
            paws.tube(
                [
                    p + Z * 0.44,
                    p + Z * 0.81 + Y * 0.47,
                    p + Z * foot_length + Y * 0.11,
                    p + Z * (foot_length + 0.53) - Y * 0.67,
                ],
                [0.27, 0.39, 0.21, 0.031],
                DRY,
                8,
            )
    return a


def weevil():
    a = Animal("Loom")
    trunk = a.layer("Thorax")
    trunk.tube(
        [(0, 11.64, -8), (0, 12, -3), (0, 12, 2.61), (0, 11.5, 6.21)], [2.1, 5.95, 6.31, 3.17], COAL, 15
    )
    abdomen = a.joint("Bloom", (0, 14, -3))
    jar = a.layer("Abdominal vessel", abdomen, "Slip")
    crack = a.layer("Iron crack filler", abdomen)
    spot = a.layer("Cooled glass", abdomen, "Forge")
    # Profile from the black organic belly up to the rim of the broken bottle.
    rings = [
        (7.12, 2),
        (8.41, 5.71),
        (10.3, 8.1),
        (13.55, 9.11),
        (16.99, 9.31),
        (20.13, 8.16),
        (22.31, 6.79),
        (23.6, 4.83),
        (24.21, 3.28),
        (25.33, 2.61),
        (27.23, 2.63),
        (28.81, 3.5),
        (29.27, 3.92),
        (29.71, 3.8),
        (29.63, 3.26),
        (27.71, 2.15),
        (23.06, 2.36),
    ]

    def pos(u, t, d=0):
        i = min(len(rings) - 2, int(t))
        blend = t - i
        h = (1 - blend) * rings[i][0] + blend * rings[i + 1][0]
        r = (1 - blend) * rings[i][1] + blend * rings[i + 1][1]
        rim = max(0, (h - 24) / 6)
        base = 0.21 * sin(u * 5 + 1.32 * t) + 0.14 * sin(11 * u) - 0.21 * sin(u * 3)
        r += base * 0.73 + d
        return V(
            (
                sin(u) * r + rim * 1.28,
                h + base + rim * (sin(u) * 1.19 + 0.33 * sin(6 * u)),
                -7.39 + cos(u) * r * 1.08 - rim * 2.78,
            )
        )

    n = 53
    for i in range(len(rings) - 1):
        for j in range(n):
            u = tau * j / n
            w = tau * (j + 1) / n
            col = tone(
                INSET if i < 11 else DRY, (0.51 + 0.37 * rand() + 0.19 * sin(u * 2)) if i < 14 else 0.28
            )
            if i == 11 or i == 12:
                col = tone("a47857", 0.78 + 0.33 * rand())
            if (13 <= i <= 14) and j in (11, 12, 13, 28):
                continue
            indices = []
            for t, angle in [(i, u), (i, w), (i + 1, w), (i + 1, u)]:
                indices.append(jar.point(pos(angle, t), col, (angle * 8.46, t * 2.53)))
            jar.facet(*indices)
    crack.tube([(0, 21.71, -7.39), (0, 23.31, -7.39)], 3.57, "161018", 18)
    for j in range(19):
        angle = rand() * tau
        path = []
        t = 1 + rand() * 5.5
        for k in range(11):
            path.append(pos(angle, t, 0.093))
            angle += rand() * 0.14 - 0.083
            t += 0.21 + 0.19 * rand()
        crack.tube(
            path, [0.04, 0.063, 0.091, 0.083, 0.157, 0.106, 0.137, 0.09, 0.061, 0.052, 0.026], "73422e", 5
        )
    for j in range(42):
        t = 3.62 + 1.53 * sin(j / 42 * tau * 2)
        point = pos(j * tau / 42, t, 0.42)
        spot.bead(point, 0.59 + 0.41 * rand(), tone("75422e", 0.61 + rand() * 0.63), n=7)
    for level, grade in enumerate(("low", "medium", "severe")):
        coat = a.layer("Second firing", abdomen, "Slip", grade)
        for j in range([5, 15, 29][level]):
            angle = rand() * tau
            point = pos(angle, 2.31 + rand() * (3 + level), 0.027)
            carapace(
                coat,
                point,
                (sin(angle), 0.81, cos(angle)),
                1.17 + rand() * 0.79,
                1.41 + rand() * (1.44 + level * 0.73),
                tone("bfab91", 0.56 + 0.56 * rand()),
                0.24,
            )
            coat.bead(point + 0.57 * Y, 0.42 + rand() * 0.43, "945134", n=6)
    spinner = a.joint("Spinner", (0, 15.31, -15.17), abdomen)
    rear = a.layer("Tail clasps", spinner, "Forge")
    for side in (-1, 1):
        rear.tube(
            [(0, 15, -15), (side * 2.84, 13.14, -17.31), (side * 3.39, 11.39, -15.21)],
            [0.91, 1.07, 0.048],
            "6c432e",
            7,
        )
    head = a.joint("Mask", (0, 11.67, 4.31))
    face = a.layer("Stacked occipital plates", head)
    eye = a.layer("Cold compound eye", head, "Eyes")
    for j in range(6):
        p = V((0, 13.03 - j * 0.51, 3.41 + j * 1.3))
        r = 4.37 - j * 0.53
        face.bead(p, r, tone("4a3026", 0.53 + rand() * 0.48), n=13, aspect=(1.0, 0.91, 0.81))
        carapace(face, p + Y * r * 0.66, (0, 0.16, 1), r, 3.0, tone("884a36", 0.56 + rand() * 0.47))
    eye.bead((0, 11.95, 10.86), 0.56, "dafffe", n=9)
    for side in (-1, 1):
        name = "L" if side < 0 else "R"
        for i in range(3):
            p = V((side * (1.18 + i * 0.51), 10.46 + i * 0.63, 10.13 - i * 0.73))
            face.bead(p, 0.69, COAL, n=9)
            eye.bead(p + Z * 0.51, 0.281, "dbf9ff", n=7)
        # The antennae sweep sideways and curl upwards at the tip, leaving
        # clearance when the head dips through the attack.
        face.tube(
            [
                (side * 1.68, 11.66, 8.41),
                (side * 4.61, 12.73, 12.8),
                (side * 7.94, 14.73, 16.81),
                (side * 9.81, 14.23, 19.41),
                (side * 10.18, 12.86, 20.68),
                (side * 9.54, 11.49, 21.04),
            ],
            [0.37, 0.21, 0.14, 0.094, 0.071, 0.013],
            "553f34",
            6,
        )
        fang = a.joint("Fang" + name, (side * 1.73, 10.48, 9.56), head)
        basal = a.layer("Pincer " + name, fang)
        basal.tube(
            [
                (side * 1.7, 10.4, 9.3),
                (side * 2.14, 9.66, 11.58),
                (side * 1.93, 8.78, 13.5),
                (side * 0.63, 8.38, 14.7),
            ],
            [0.78, 0.71, 0.38, 0.039],
            "311e1a",
            10,
        )

    for i in range(8):
        side = 1 if i % 2 else -1
        j = i // 2
        z = 15 - j * 10
        hip = V((side * 4.62, 12.16, 5.4 - j * 3.36))
        knee = V((side * (12.37 + 4.38 * sin(j)), 18.33 + 1.04 * j, z * 0.75))
        foot = V((side * (16 + sin(j) * 6), 0.031, z))
        leg = a.joint("Leg" + str(i), hip)
        upper = a.layer("Femur " + str(i), leg)
        mid = hip.lerp(knee, 0.61) + Y * 0.87
        upper.tube([hip, mid, knee], [1.78, 1.37, 1.02], COAL, 10)
        upper.tube([hip + Y, mid + Y, knee + Y * 0.49], [0.87, 0.43, 0.24], DEFECT, 7)
        for k in range(6):
            pt = hip.lerp(knee, k / 6)
            upper.tube([pt, pt + V((side * 0.92, -1.34, 0.62))], [0.32, 0.024], "462f24", 6)
        shin = a.joint("Shin" + str(i), knee, leg)
        hard = a.layer("Tibia " + str(i), shin)
        p = knee.lerp(foot, 0.41) + V((side * 1.34, 1.21, 0.38))
        q = knee.lerp(foot, 0.76) + V((side * 1.51, -0.22, 0.91))
        hard.tube([knee, p, q, foot], [1.28, 1.07, 0.56, 0.014], COAL, 9)
        hard.bead(knee, 1.43, "52332b", n=10)
        for k in range(8):
            point = knee.lerp(p, k / 4) if k < 4 else p.lerp(q, (k - 4) / 4)
            v = V((side * (1.33 + rand()), -0.87 + rand(), -1.0 + rand() * 2))
            hard.tube([point, point + v], [0.17 + rand() * 0.31, 0.018], DEFECT, 6)
        hard.tube(
            [
                knee + Y * 0.86,
                knee.lerp(p, 0.17) + X * side * 0.49,
                knee.lerp(p, 0.51) + X * side * 0.67,
                knee.lerp(p, 0.91) + X * side * 0.74,
            ],
            [0.64, 1.49, 1.32, 0.36],
            RUST,
            11,
        )
        for t in (0.29, 0.45):
            z0 = knee.lerp(p, t) + X * side * 0.54
            hard.tube([z0, z0 + (p - knee) * 0.039], 1.65 - t * 0.28, DRY, 10)
        a.joint("Foot" + str(i), foot, shin)
    return a


def main():
    cmd = argparse.ArgumentParser()
    cmd.add_argument("--out", type=Path, required=True)
    cmd.add_argument("--proof", action="store_true")
    args = cmd.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = args.out.resolve() / "beasts"
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for design in [badger, weevil]:
        design().emit(3 if args.proof else 11)
    firing.surfaces(192 if args.proof else 384)
    light = bpy.data.materials["Cinder/Eyes"]
    p = light.node_tree.nodes["Principled BSDF"]
    p.inputs["Emission Color"].default_value = (0.78, 0.54, 0.31, 1.0)
    p.inputs["Emission Strength"].default_value = 1.0
    light.name = "Marrow"
    bpy.context.view_layer.update()
    export_animals(out, args.proof)


def export_animals(out, proof, *, grade_key="ashGrade", region="Cinder Ridge"):
    path = out / ("proof.glb" if proof else "final.glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        export_apply=True,
        export_animations=False,
        export_yup=True,
        export_skins=False,
        export_vertex_color="ACTIVE",
        export_tangents=True,
        export_extras=True,
        export_copyright="Last Lamplighter | " + region,
    )
    print("DELIVERY", path, path.stat().st_size)
    if not proof:
        # The editable file opens with one of each on the same plane. Game
        # origins are preserved in the source pivots before the shelf offset.
        bpy.data.objects["Hound"].location.x = -28
        bpy.data.objects["Loom"].location.x = 28
        for ob in bpy.context.scene.objects:
            if ob.get(grade_key) in ("low", "severe"):
                ob.hide_set(True)
                ob.hide_render = True
        for mat in bpy.data.materials:
            if not mat.use_nodes:
                continue
            tree = mat.node_tree
            p = tree.nodes.get("Principled BSDF")
            if not p:
                continue
            color = tree.nodes.new("ShaderNodeVertexColor")
            color.layer_name = "Firing"
            source = p.inputs["Base Color"]
            if source.is_linked:
                m = tree.nodes.new("ShaderNodeMixRGB")
                m.blend_type = "MULTIPLY"
                m.inputs[0].default_value = 1.0
                tree.links.new(source.links[0].from_socket, m.inputs[1])
                tree.links.new(color.outputs[0], m.inputs[2])
                tree.links.new(m.outputs[0], source)
            else:
                tree.links.new(color.outputs[0], source)
        for screen in bpy.data.screens:
            for area in screen.areas:
                if area.type == "VIEW_3D":
                    sp = area.spaces.active
                    sp.overlay.show_overlays = False
                    sp.region_3d.view_distance = 123
                    sp.region_3d.view_location = (0, 0, 12)
                    sp.shading.type = "MATERIAL"
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str(out / "beasts.blend"), compress=True)


if __name__ == "__main__":
    main()
