"""Anatomical carving and conforming highlights on the continuous fitted surface."""

import itertools
from math import atan2, cos, exp, pi, sin, tau

import bmesh
from anatomy import H, T, digits, sides
from casting import UNIT, Cast, P, U, X, Y, Z, frame, mix, ramp
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree


def gauss(t):
    return exp(-t * t) if abs(t) < 3 else 0.0


def bump(t, centre, width):
    return gauss((t - centre) / width)


def flare(angle, peak, width):
    return gauss(2 * sin((angle - peak) * 0.5) / width)


def limb(group, p):
    a = H[group]
    axis = T[group] - a
    d = axis.normalized()
    t = (p - a).dot(d) / axis.length
    lean = (p - a) - axis * t
    n = lean.normalized()
    sign = 1 if group.endswith("L") else -1
    across = (X - d * d.x).normalized() * sign
    forward = sign * d.cross(across)
    angle = atan2(n.dot(across), n.dot(forward))
    bend = sin(angle * 5 + 0.62 * t) + 0.62 * cos(angle * 7 - 0.71 * t)
    if group.startswith("Upper"):
        # A shoulder compressed under the yoke. The deltoid splits over the upper arm.
        b = angle + 0.19 * sin(pi * t)
        shoulder = bump(t, 0.02, 0.18)
        knot = flare(b, 0.31, 0.44) + flare(b, 1.51, 0.41) + 0.6 * flare(b, -0.84, 0.42)
        delta = (knot * 5.7 - 1.24) * shoulder
        delta += bump(t, 0.252, 0.19) * (flare(b, 1, 0.49) * 4.6 + flare(b, -0.76, 0.37) * 2.9 - 1.44)
        delta -= bump(t, 0.345, 0.079) * (1.16 + 1.81 * flare(b, 0.76, 0.74))
        delta += bump(t, 0.49, 0.212) * (2.56 * flare(b, -0.3, 0.63) + 2.9 * flare(b, 2.32, 0.84) - 1.47)
        delta += bump(t, 0.9, 0.07) * (-1.88 * flare(b, 0, 0.71) + 1.37 * flare(b, 1.55, 0.43))
        delta += bump(t, 1, 0.09) * (2.8 * flare(b, 2.76, 0.61) + 2.16 * flare(b, -1.69, 0.66))
        return n * (delta + 0.81 * bend) * ramp(lean.length, 42, 24)
    if group.startswith("Fore"):
        # Olecranon behind the hinge, a pair of extensor cords crossing the ulna.
        b = angle + 0.29 * sin(t * pi)
        delta = bump(t, 0.032, 0.081) * (
            3.2 * flare(b, 2.9, 0.79)
            + 2.27 * flare(b, -1.59, 0.48)
            + 2.9 * flare(b, 1.49, 0.49)
            - 2.2 * flare(b, 0.1, 0.42)
        )
        delta += bump(t, 0.224, 0.15) * (4.1 * flare(b, -0.87, 0.67) + 2.7 * flare(b, 1.84, 0.58) - 1.13)
        delta += bump(t, 0.75, 0.3) * (1.68 * flare(b, 0.41, 0.229) + 2.12 * flare(b, -0.37, 0.27) - 0.97)
        delta += bump(t, 0.973, 0.047) * (3.16 * flare(b, 1.66, 0.58) + 2.74 * flare(b, -1.57, 0.58))
        delta += bump(t, 0.932, 0.019) * -1.27
        return n * (delta + 0.93 * bend + 0.37 * sin(11 * angle + 3 * t))
    if group.startswith("Palm"):
        width = V((0.91 * sign, 0.52, 0.06))
        x = lean.dot(width)
        palm = V((0.49 * sign, -0.89, 0.047)).normalized()
        y = lean.dot(palm)
        bend = bump(t, 0.035, 0.099) * 2.9 * (flare(angle, 1.43, 0.49) + flare(angle, -1, 0.62))
        ridge = 0.0
        for j, digit in enumerate(digits[:4]):
            q = H[digit.capitalize() + "1" + group[-1]]
            across = (q - H[group]).dot(width)
            ridge += gauss((x - across * (0.34 + 0.66 * t)) / (1.44 + 1.58 * t))
        bulge = ridge * (1.66 + 3.89 * bump(t, 0.936, 0.13)) - 0.91
        return n * bend + palm * (ramp(y, -0.3, 4.9) * bulge - ramp(y, -1, -4.9) * 0.66 * bulge)
    if group.lower().startswith(digits):
        # A wide joint followed by a narrow shaft, with a second crease just below.
        level = int(group[-2])
        skin = bump(t, 0, 0.187) * 1.41 + bump(t, 1, 0.19) * 1.31
        skin -= bump(t, 0.24, 0.068) * 0.48 + bump(t, 0.65, 0.22) * 0.51
        if level == 3:
            skin -= bump(t, 1, 0.19) * 1.19
        if level == 1:
            skin += bump(t, 0, 0.31) * 0.78
        return n * ((skin * (1 + 0.17 * cos(3 * angle)) + 0.263 * bend) * ramp(lean.length, 0.2, 1.9))
    if group.startswith(("Thigh", "Shin")):
        k = t if group.startswith("Shin") else t - 1
        b = angle + 0.17 * sin(k * pi)
        # Kneecap, collateral ligaments, tendon and recessed popliteal crease.
        delta = bump(k, 0.0, 0.084) * (
            6 * flare(b, -0.019, 0.57) + 3.3 * flare(b, 1.36, 0.44) + 3.7 * flare(b, -1.51, 0.42)
        )
        delta += bump(k, 0.071, 0.036) * (1.26 - 3.7 * flare(b, 0.07, 0.48))
        delta -= bump(k, -0.107, 0.063) * (2 + 2.24 * flare(b, 0.1, 0.66))
        delta -= bump(k, -0.025, 0.051) * flare(b, pi, 0.94) * 3.3
        delta += bump(k, 0.236, 0.137) * (5.43 * flare(b, 2.24, 0.65) + 4.67 * flare(b, -2.69, 0.71) - 1.08)
        delta += bump(k, 0.394, 0.29) * (2.38 * flare(b, 0.11, 0.31) - 2.29 * flare(b, -0.93, 0.38))
        delta += bump(k, 0.74, 0.241) * (1.61 * flare(b, 0.092, 0.4) + 1.88 * flare(b, 3.1, 0.44) - 1.53)
        delta += bump(k, 0.948, 0.054) * (4.3 * flare(b, 1.56, 0.5) + 3.9 * flare(b, -1.51, 0.39))
        return n * (delta + 0.99 * bend + 0.34 * cos(8 * b - 0.51 * k))
    return V()


def toe_frame(side):
    s = 1 if side == "L" else -1
    angle = 0.435 * s
    return H["Foot" + side].copy(), V((sin(angle), -cos(angle), 0)), V((s * cos(angle), s * sin(angle), 0))


def arch(p, side):
    # Compress only the undivided toe box. The metatarsal fan rolls into the new digits.
    s = 1 if side == "L" else -1
    anchor, out, across = toe_frame(side)
    q = p - anchor
    a = 0.338 * s
    u = s * (q.x * cos(a) + q.y * sin(a))
    d = q.x * sin(a) - q.y * cos(a)
    forward = d - 0.68 * max(0, d - 59) - 0.163 * max(0, d - 52) * ramp(u, -17, 19)
    z = p.z
    height = ramp(z, 1.2, 17)
    z *= 1 - 0.147 * ramp(d, 13, 77)
    z += ramp(z, 4, 0) * ramp(u, 11, -15) * bump(d, 29, 26) * 6.94
    z += height * (1.29 * cos(u * 0.66 + d * 0.042) + 1.08 * cos(u * 0.27 - 0.88)) * ramp(d, 8, 39)
    z += height * (4.31 * bump(d, 16, 13) * bump(u, -16, 14) - 3.51 * bump(d, 27, 9) * bump(u, 16, 6.6))
    u = u * (0.93 + 0.19 * ramp(d, 31, 75)) + 0.93 * sin(0.49 * z) * height * bump(d, 42, 47)
    out = out * forward + across * u
    point = V((anchor.x + out.x, anchor.y + out.y, max(0, z)))
    return point - p


def chest(p):
    # Oblique costal arches divide under the pectoral shelf.
    x = p.x + 16
    z = p.z
    y = p.y
    falloff = ramp(z, 457, 493) * ramp(z, 641, 567) * ramp(y, -9, -65) * ramp(abs(x), 96, 65)
    if falloff == 0:
        return V()
    a = abs(x)
    wave = z - 506 - 0.38 * a - 2.8 * sin(a * 0.126 + 0.047 * z)
    pull = 0.0
    for j in range(5):
        rise = bump(wave, 12 * j, 3.69 + 1.17 * j) * 3.7
        valley = bump(wave, 12 * j - 4, 3.31) * -2.29
        pull += rise + valley
    chest = 4.34 * bump(wave, 63, 11) - 3.75 * bump(wave, 53, 4.7)
    groove = 3.81 * bump(a, 4.4, 3.11) - 4.33 * bump(a, 0.0, 2.19)
    pull = (pull + chest) * ramp(a, 4, 22) + groove + 0.69 * cos(a * 0.39 + z * 0.29)
    n = V((x / 94, -1, -0.17)).normalized()
    return n * (pull * falloff)


def refine(body):
    # Add cuts to long spans, preserving the surface and its named skin weights.
    bm = bmesh.new()
    bm.from_mesh(body.data)
    edges = []
    for e in bm.edges:
        p = (e.verts[0].co + e.verts[1].co) * (0.5 / UNIT)
        if 322 < p.z < 455 and abs(p.x) < 104:
            continue
        if p.z > 623:
            continue
        if p.z > 483 and p.y < -153:
            continue
        length = e.calc_length() / UNIT
        if length > (7.86 if p.z > 432 else 8.27):
            edges.append(e)
    print("RELIEF adding edges", len(edges))
    bmesh.ops.subdivide_edges(bm, edges=edges, cuts=1, use_grid_fill=True)
    bm.to_mesh(body.data)
    bm.free()
    names = [g.name for g in body.vertex_groups]
    for v in body.data.vertices:
        p = v.co / UNIT
        off = V()
        for g in v.groups:
            k = names[g.group]
            if k in ("Ribs", "Spine", "Thorax", "Pelvis"):
                disp = chest(p)
            elif k.startswith(("Toe", "Foot")):
                disp = arch(p, k[-1])
            else:
                disp = limb(k, p)
            off += g.weight * disp
        v.co = (p + off) * UNIT
    # Blend the thumb web into the palmar fan after the wider hand splay.
    bm = bmesh.new()
    bm.from_mesh(body.data)
    web = []
    for v in bm.verts:
        p = v.co / UNIT
        for side, s in sides:
            a = H["Thumb1" + side]
            centre = a.lerp(T["Thumb1" + side], 0.32)
            if (p - centre).length < 19:
                web.append(v)
    for _ in range(5):
        bmesh.ops.smooth_vert(bm, verts=web, factor=0.43, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()


def digits_and_claws():
    skin = Cast("Toe webs", "Skin", "ToeL", 3)
    horn = Cast("Distal plates", "Nail", "ToeL", 3)

    def nail(anchor, axis, up, width, length, bone):
        x, y, z = frame(axis, up)
        prev = None
        for t, w, h, tone in [
            (-0.16, 0.64, -0.33, 0.21),
            (0.04, 0.96, 0.06, 0.51),
            (0.31, 1, 0.14, 0.79),
            (0.77, 0.76, 0.09, 0.91),
            (0.94, 0.57, 0.01, 0.98),
            (1, 0.27, -0.11, 0.88),
        ]:
            row = []
            for i in range(9):
                a = i * tau / 9
                shape = cos(a) * (0.36 if cos(a) > 0 else 0.76)
                p = anchor + z * length * t + (y * sin(a) * w + x * (h + shape)) * width
                row.append(horn.v(p, (i / 9, t), tone * (0.47 + 0.48 * ramp(cos(a), -0.46, 0.83)), bone))
            if prev:
                horn.link(prev, row)
            else:
                horn.face(*reversed(row))
            prev = row
        horn.face(*prev)

    for side, s in sides:
        toe = "Toe" + side
        anchor, out, cross = toe_frame(side)
        anchor.z = 0
        # Root, pad, distal joint and nail are separate landmarks.
        for j, (u, width, end) in enumerate(
            [(-18, 8.23, 129), (-4.5, 6.06, 132), (6.4, 5.33, 125), (16, 4.87, 119), (24.4, 4.13, 110)]
        ):
            z = 1.13
            track = []
            root = 48 - j * 0.89
            for t in (0, 0.29, 0.48, 0.65, 0.71, 0.78, 0.89, 0.96, 1):
                forward = root + (end - root) * t
                x = u * (0.69 + 0.46 * t) + 1.58 * sin(t * 3.8 + 0.38 * j) + 0.78 * cos(t * 8.43 + 0.25 * j)
                z = width * (
                    0.81 + 0.89 * (1 - t) + 0.24 * bump(t, 0.723, 0.047) + 0.16 * bump(t, 0.483, 0.068)
                )
                track.append(anchor + out * forward + cross * x + Z * z)
            prev = None
            rs = [1.31, 1.02, 1.06, 0.72, 1.08, 0.81, 0.86, 0.74, 0.39]
            for k, (p, r) in enumerate(zip(track, rs)):
                row = []
                x, y, d = frame(track[min(8, k + 1)] - track[max(0, k - 1)], Z)
                for i in range(12):
                    a = i * tau / 12
                    r0 = width * r * (1 + 0.053 * sin(3 * a + k * 0.49))
                    q = p + (x * cos(a) * (1.3 if cos(a) < 0 else 1.09) + y * sin(a)) * r0
                    q.z = max(0, q.z - 0.46)
                    wt = mix("Foot" + side, toe, ramp(k, 0, 3))
                    row.append(
                        skin.v(
                            q, (i / 12, k / 8), (0.65 + 0.33 * ramp(q.z, 1, 8)) * (0.89 if k < 4 else 1), wt
                        )
                    )
                if prev:
                    skin.link(prev, row)
                else:
                    skin.face(*reversed(row))
                prev = row
            skin.face(*prev)
            nail(
                track[6] + Z * (width * 0.62),
                track[-1] - track[6] - Z * 0.27,
                Z,
                width * 0.72,
                (end - root) * 0.125 + 1.9,
                toe,
            )
        up = V((0.49 * s, -0.89, 0.07)).normalized()
        for j, digit in enumerate(digits):
            bone = digit.capitalize() + "3" + side
            d = (T[bone] - H[bone]).normalized()
            if digit == "thumb":
                dorsal = V((-0.63 * s, -0.74, 0)).normalized()
            else:
                dorsal = up
            x, y, z = frame(d, dorsal)
            w = 2.31 if digit == "thumb" else 2.07 if j < 3 else 1.74
            length = (T[bone] - H[bone]).length
            root = H[bone].lerp(T[bone], 0.51) + x * (w * 0.88)
            nail(root, d - x * 0.119, dorsal, w, length * 0.51 + 5.71, bone)
    skin.build()
    horn.build()


class Surface:
    """Ray samples return bind-space anchors and interpolated weights of the same skin."""

    def __init__(self, body):
        verts = [v.co / UNIT for v in body.data.vertices]
        self.points = verts
        faces = [tuple(f.vertices) for f in body.data.loop_triangles]
        self.tris = faces
        self.tree = BVHTree.FromPolygons(verts, faces, all_triangles=True)
        names = [g.name for g in body.vertex_groups]
        self.weights = [[(names[g.group], g.weight) for g in v.groups] for v in body.data.vertices]

    def sample(self, q, d, reach):
        n = d.normalized()
        pos, norm, i, _ = self.tree.ray_cast(q + n * reach, -n, reach * 1.52)
        if pos is None:
            pos, norm, i, _ = self.tree.find_nearest(q + n * reach)
        if norm.dot(n) < 0:
            norm = -norm
        ids = self.tris[i]
        a, b, c = [self.points[j] for j in ids]
        den = (b - a).cross(c - a).length + 0.00001
        w = {}
        for idx, first, second in zip(ids, (b, c, a), (c, a, b)):
            f = (first - pos).cross(second - pos).length / den
            for name, v in self.weights[idx]:
                w[name] = w.get(name, 0) + f * v
        return pos, norm, w

    def ridge(self, m, samples, width, depth=0.62, shade=1.0, crease=0.48):
        last = []
        pairs = [self.sample(*args) for args in samples]
        if any((p[0] - q[0]).length > 31 for p, q in itertools.pairwise(pairs)):
            return
        for i, (p, n, w) in enumerate(pairs):
            t = i / (len(pairs) - 1)
            axis = (pairs[min(i + 1, len(pairs) - 1)][0] - pairs[max(i - 1, 0)][0]).normalized()
            skirt = n.cross(axis).normalized()
            n = axis.cross(skirt)
            swell = 0.17 + 0.88 * sin(t * pi) ** 0.63
            row = []
            for u, h, tone in [
                (-1, -0.47, 0.38),
                (-0.66, 0.09, crease),
                (-0.17, 0.93, 0.94),
                (0.51, 0.54, 0.76),
                (1, -0.39, 0.59),
            ]:
                dy = h * depth * swell - 0.57 * (1 - swell) ** 2
                q = p + width * (u * skirt * swell + dy * n)
                row.append(m.v(q, ((u + 1) / 9, t * 0.72), tone * shade, w))
            if i:
                for j in range(4):
                    m.face(last[j], row[j], row[j + 1], last[j + 1])
            last = row


def elevations(body):
    m = Cast("Extensor ridges", "Skin", "Thorax", 3)
    bone = Cast("Scapula spurs", "Shell", "Thorax", 3)
    surf = Surface(body)
    for side, s in sides:

        def line(group, a, b, start, end, w, height=0.74, n=10, reach=29, wave=0.09, side=side, s=s):
            g = group + side
            axis = T[g] - H[g]
            d = axis.normalized()
            across = (X - d * d.x).normalized() * s
            forward = s * d.cross(across)
            samples = []
            for i in range(n + 1):
                t = i / n
                v = start + (end - start) * t + sin(t * pi) * wave
                p = H[g] + axis * (a + (b - a) * t)
                samples.append((p, across * sin(v) + forward * cos(v), reach))
            surf.ridge(m, samples, w, height)

        # A fan of taut insertions leaves the shoulder. The long oblique rope ends at the elbow.
        for j in range(4):
            line(
                "Upper",
                0.015 + j * 0.011,
                0.405 + 0.073 * j,
                -0.77 + 0.68 * j,
                -0.12 + 0.28 * j,
                3.13 - j * 0.21,
                height=0.52,
                n=13,
                reach=37,
                wave=0.28 * (j - 1.5),
            )
        line("Upper", 0.27, 0.96, -0.59, -0.32, 2.21)
        line("Upper", 0.24, 1.03, 2.48, 1.64, 2.74)
        line("Upper", 0.34, 1.01, -2.12, -2.6, 2.74)
        line("Fore", -0.01, 0.66, -0.31, -0.73, 2.78)
        line("Fore", -0.021, 0.84, 1.53, 0.64, 2.33)
        line("Fore", 0.22, 0.993, -0.36, 0.19, 1.57, n=16, wave=-0.13)
        line("Fore", 0.09, 1.007, 2.45, 2.72, 1.9, n=14)
        for j in (-1, 0, 1):
            line("Shin", -0.024, 0.37, j * 0.79, j * 0.57, 2.27, height=0.83, n=8, reach=31)
        line("Shin", 0.064, 0.93, 0.28, 0.09, 2.16, n=15)
        line("Shin", 0.17, 1.02, 1.37, 0.78, 2.89, n=16)
        line("Shin", 0.275, 1, 3.09, 2.87, 2.45, n=14)
        line("Shin", 0.19, 0.93, -2.31, -1.89, 1.92, n=14)
        # Raised metacarpals and toe tendons follow the actual fitted skin.
        anchor, out, across = toe_frame(side)
        for j, u in enumerate((-18, -5, 6, 17, 25)):
            path = []
            for i in range(10):
                t = i / 9
                p = anchor + out * (14 + 56 * t) + across * (u * (0.18 + 0.73 * t))
                p.z = 2
                path.append((p, Z, 66))
            surf.ridge(m, path, 2.39 - 0.178 * j, 0.72)
        for j, digit in enumerate(digits[:4]):
            a = H["Palm" + side]
            b = H[digit.capitalize() + "1" + side]
            n = V((0.49 * s, -0.89, 0.075)).normalized()
            path = []
            for i in range(11):
                t = i / 10
                p = a.lerp(b, 0.11 + 0.91 * t)
                path.append((p, n, 19))
            surf.ridge(m, path, 1.84, 0.76)
        for j in range(5):
            path = []
            for i in range(12):
                t = i / 11
                angle = 0.21 + 1.38 * t
                p = P(299 + s * 11, 885 + 9 * j, 271 + 13.3 * j - 27 * t + 4 * sin(4.44 * t))
                path.append((p, V((s * sin(angle), -cos(angle), -0.263)), 79))
            surf.ridge(m, path, 5.11 - 0.18 * j, 0.58)
        # Calcified spurs pull away from an irregularly raised shoulder rim.
        base = H["Upper" + side]
        for j in range(5):
            n = V((s * (0.64 + 0.27 * j), -1.17 + 0.39 * j, 0.51 + 0.19 * j)).normalized()
            p, f, w = surf.sample(base, n, 39)
            d = (0.54 * f + n + 0.37 * Z).normalized()
            r = U(3.5, 6.2)
            length = U(7.34, 14.74)
            bone.tube(
                [p - d * 4, p + d * 1.1, p + d * length * 0.52, p + d * length + Y * 3.6],
                [r * 0.86, r, r * 0.47, r * 0.11],
                7,
                wt=w,
                ripple=0.19,
                paint=lambda t: 0.39 + 0.5 * t,
            )
    m.build()
    bone.build()
