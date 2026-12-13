"""Repose a continuous CC0 fitting mesh, then sculpt the long distal anatomy."""

from collections import defaultdict
from math import sin, cos, tau
from mathutils import Matrix, Quaternion as Q, Vector as V
from forge import Part, X, Y, Z, blend, bones, c3, joint, pt, smooth, tube
from mathutils.bvhtree import BVHTree

DIGITS = ("little", "ring", "middle", "index", "thumb")
targets = {}
finger_paths = {}


def form(source):
    def move(src, name, parent, start, end, breadth, guide=None):
        joint(name, parent, start, end)
        targets[src] = (name, breadth, guide)
        return V(end)

    a = move("pelvis", "Pelvis", None, (0, 35, 1040), (9, 24, 1189), 0.76)
    a = move("spine", "Spine", "Pelvis", a, (7, 4, 1386), 0.7)
    a = move("ribs", "Ribs", "Spine", a, (-4, -48, 1563), 0.77)
    a = move("chest", "Chest", "Ribs", a, (-25, -122, 1766), 0.78)
    a = move("neck", "Neck", "Chest", a, (-85, -268, 1919), 0.78)
    move("head", "Mask", "Neck", a, (-125, -338, 2165), 0.85)
    joint("Eye", "Mask", pt(237, 116, -595), pt(237, 116, -617))
    for s in [-1, 1]:
        side = "L" if s > 0 else "R"
        ext = "." + side
        shoulder = V((136, -56, 1759) if s > 0 else (-233, -119, 1720))
        elbow = V((311, -177, 1394) if s > 0 else (-454, -253, 1490))
        wrist = V((404, -487, 1162) if s > 0 else (-350, -441, 1805))
        a = move("clavicle" + ext, "Collar" + side, "Chest", (-35 + s * 28, -140, 1739), shoulder, 0.82)
        a = move("upper_arm" + ext, "UpperArm" + side, "Collar" + side, a, elbow, 0.69)
        a = move("forearm" + ext, "Forearm" + side, "UpperArm" + side, a, wrist, 0.63)
        if s < 0:
            fingers = [
                [(132, 169, -388), (124, 153, -383), (125, 143, -389), (130, 134, -404)],
                [(137, 164, -407), (134, 139, -407), (140, 126, -410), (147, 117, -408)],
                [(143, 164, -424), (149, 139, -434), (159, 126, -442), (171, 118, -440)],
                [(149, 166, -440), (160, 146, -458), (172, 139, -462), (185, 135, -470)],
                [(152, 189, -445), (159, 180, -453), (162, 169, -462), (160, 155, -475)],
            ]
        else:
            fingers = [
                [(448, 449, -466), (463, 456, -473), (472, 469, -469), (470, 483, -463)],
                [(453, 446, -486), (478, 454, -493), (493, 472, -494), (500, 485, -491)],
                [(457, 440, -503), (484, 442, -516), (505, 456, -518), (522, 469, -522)],
                [(457, 435, -524), (484, 427, -542), (504, 431, -549), (518, 435, -562)],
                [(432, 433, -501), (442, 425, -518), (459, 427, -542), (472, 420, -550)],
            ]
        fingers = [[pt(*p) - Y * (45 if s < 0 else 52) for p in row] for row in fingers]
        if side == "R":
            fingers = [[wrist + (point - wrist) * 1.067 - X * 11 for point in digit] for digit in fingers]
        pivot = sum((p[0] for p in fingers[:4]), V()) * 0.25
        old = source.data.bones
        oldwidth = (old["little.01" + ext].head_local - old["index.01" + ext].head_local).normalized()
        newwidth = (fingers[0][0] - fingers[3][0]).normalized()
        move("hand" + ext, "Palm" + side, "Forearm" + side, wrist, pivot, 0.89, (oldwidth, newwidth))
        for i, digit in enumerate(DIGITS):
            chain = fingers[i]
            finger_paths[side, digit] = chain
            parent = "Palm" + side
            for k in range(3):
                name = digit.title() + side + str(k + 1)
                move(
                    digit + ".0" + str(k + 1) + ext,
                    name,
                    parent,
                    chain[k],
                    chain[k + 1],
                    (0.88 if side == "R" else 0.835) - k * 0.066,
                )
                parent = name
        hip = (s * 92, 33 + s * 24, 1040)
        knee = (133, -3, 563) if s > 0 else (-128, -201, 563)
        ankle = (143, 170, 86) if s > 0 else (-143, -164, 86)
        a = move("thigh" + ext, "Thigh" + side, "Pelvis", hip, knee, 0.67)
        a = move("shin" + ext, "Shin" + side, "Thigh" + side, a, ankle, 0.7)
        yaw = Q(Z, s * 0.15)
        a = move("foot" + ext, "Foot" + side, "Shin" + side, a, V(ankle) + yaw @ V((s * 7, -145, -60)), 1)
        move("toe" + ext, "Toe" + side, "Foot" + side, a, a + yaw @ V((0, -78, -5)), 1)


def basis(axis, across):
    axis = axis.normalized()
    width = (across - axis * across.dot(axis)).normalized()
    return Matrix([axis, width, axis.cross(width)]).transposed()


def flesh(source, body):
    form(source)
    transforms = {}
    palm = {}
    for key, (new, width, guide) in targets.items():
        old = source.data.bones[key]
        start = old.head_local * 1000
        axis = (old.tail_local - old.head_local) * 1000
        _, a, b = bones[new]
        d = b - a
        scale = d.length / axis.length
        if guide:
            M = basis(d, guide[1]) @ Matrix.Diagonal((scale, 1.02, 0.87)) @ basis(axis, guide[0]).transposed()
            palm[key[-1]] = M.to_quaternion()
        else:
            u = axis.normalized()
            turn = axis.rotation_difference(d)
            if key.count(".") == 2:
                align = palm[key[-1]]
                turn = (align @ axis).rotation_difference(d) @ align
            M = turn.to_matrix() @ Matrix(
                [[(scale - width) * u[r] * u[c] + width * (r == c) for c in range(3)] for r in range(3)]
            )
        if new.startswith(("Foot", "Toe")):
            side = 1 if key.endswith("L") else -1
            start = source.data.bones["foot." + key[-1]].head_local * 1000
            a = bones["Foot" + key[-1]][1]
            M = Q(Z, side * 0.15).to_matrix() @ Matrix.Diagonal((1.09, 1.18, 1.18))
        transforms[key] = (a, M, start)
    skin = Part("Ascetic | continuous figure", "Skin", "body")
    vtx, ws = [], []
    for v in body.data.vertices:
        old = v.co * 1000
        pos = V()
        weights = {}
        active = [(body.vertex_groups[g.group].name, g.weight) for g in v.groups if g.weight > 0.0001]
        total = sum(v for k, v in active)
        for key, weight in active:
            new = targets[key][0]
            a, M, b = transforms[key]
            local = old - b
            if key.startswith(("foot.", "toe.")) and local.y < -115:
                local.y = -115 + (local.y + 115) * 0.34
            if key.count(".") == 2:
                axis = (source.data.bones[key].tail_local - source.data.bones[key].head_local) * 1000
                u = local.dot(axis) / axis.length_squared
                radial = local - u * axis
                phase = tau * min(1, max(0, u))
                local += radial * (0.049 + 0.227 * cos(phase) + 0.13 * cos(2 * phase))
            pos += (a + M @ local) * (weight / total)
            weights[new] = weight / total
        # Pull the crown down inside the pointed cowl. The neck remains one
        # continuous weighted loop, even at the full height of the chant.
        skull = weights.get("Mask", 0.0) * smooth(1895, 2070, pos.z)
        pos.y -= 54 * skull
        pos.z -= max(0.0, pos.z - 2010) * 0.19 * skull
        # Cut a deep fold into the raised armpit. This is the same continuous
        # surface as the upper arm, with no detached shoulder or elbow pieces.
        root = weights.get("UpperArmR", 0.0) + weights.get("CollarR", 0.0) * 0.44
        if root and pos.x < -92:
            crease = 4 * root * (1 - root) * smooth(1710, 1568, pos.z) * smooth(-311, -149, pos.x)
            pos.z += crease * 57
            pos.x += crease * 33
        vtx.append(pos)
        ws.append(weights)
    # Relax the skin at highly flexed joints. Keep vertices, edges and
    # original weight gradients across each elbow, wrist and knuckle.
    adj = [[] for p in vtx]
    for e in body.data.edges:
        i, j = e.vertices
        adj[i].append(j)
        adj[j].append(i)
    for n in range(4):
        out = []
        for p, w, ix in zip(vtx, ws, adj):
            side = "R" if p.x < 0 else "L"
            dist = (p - bones["Forearm" + side][1]).length
            hand = (p - bones["Palm" + side][1]).length
            f = max((1 - smooth(30, 112, dist)) * 0.45, (1 - smooth(36, 92, hand)) * 0.48)
            if len(w) > 1 and n < 2:
                f = max(0.19, f)
            if ix and f > 0:
                p = p.lerp(sum((vtx[k] for k in ix), V()) / len(ix), f)
            out.append(p)
        vtx = out
    for s in (-1, 1):
        side = "L" if s > 0 else "R"
        floor = min(p.z for p in vtx if p.x * s > 0)
        for p in vtx:
            if p.x * s > 0 and p.z < 185:
                p.z -= floor * (1 - smooth(104, 185, p.z))
    warm, cool, tip = c3("b8a694"), c3("786a7a"), c3("cbbca7")
    for i, (p, w) in enumerate(zip(vtx, ws)):
        x, y, z = p
        t = (
            0.5
            + 0.21 * sin(x * 0.059 + y * 0.013)
            + 0.12 * sin(x * 0.127 - z * 0.016)
            + 0.12 * cos(y * 0.072 + z * 0.082)
        )
        color = cool.lerp(warm, t)
        extremity = sum(
            weight
            for key, weight in w.items()
            if key.startswith(("Thumb", "Index", "Middle", "Ring", "Little", "Toe"))
        )
        color = color.lerp(tip, 0.43 * extremity)
        if extremity > 0.4:
            digit = max(w, key=w.get)
            jointdist = min((p - v).length for v in bones[digit][1:])
            color *= 0.79 + 0.36 * smooth(10, 20, jointdist)
        dark = sum(
            weight for key, weight in w.items() if key in ["Mask", "Chest", "Neck", "Spine", "Pelvis", "Ribs"]
        )
        # Inner dyed arm bindings run under the two wide outer sleeves.
        wrap = sum(weight for key, weight in w.items() if key.startswith(("Collar", "UpperArm")))
        color = color.lerp(c3("302935"), min(1, wrap + dark))
        if z < 16:
            color *= 0.69 + 0.31 * smooth(0, 16, z)
        skin.add(p, w, color, ((x * 0.96 + y * 0.33 + z * 0.28) / 205, (z - y * 0.41 - x * 0.33) / 205))
    skin.f = [tuple(p.vertices) for p in body.data.polygons]
    # An integral, high-waisted inner wrap stays on for the clay studies.
    wrap = Part("Fitted inner wrap", "Shade", "body")
    rows = []
    for j in range(17):
        t = j / 16
        r = []
        for i in range(52):
            a = i * tau / 52
            dr = 7 * sin(9 * a + 4 * t) + 4 * cos(14 * a + 5 * t) + 9 * sin(t * 11 + a)
            p = V(
                (
                    sin(a) * (139 + 64 * t + dr),
                    30 - 43 * t - cos(a) * (132 + 47 * t + dr),
                    1219 - 337 * t + 19 * sin(a * 2) + t**4 * (15 * sin(11 * a) + 13 * cos(7 * a)),
                )
            )
            r.append(wrap.add(p, "Pelvis", 0.8 + 0.16 * cos(9 * a + t), (i / 52, t)))
        if j:
            wrap.bridge(rows[-1], r, reverse=True)
        rows.append(r)
    bvh = BVHTree.FromPolygons(vtx, skin.f)

    def tendon(batch, path, radius, shade):
        # Re-sample the original triangle weights, including both sides of a
        # knuckle. The narrow raised lines then bend with the underlying hand.
        values = []
        for point in path:
            _, _, face, _ = bvh.find_nearest(point)
            distance = {i: 1 / max(0.044, (vtx[i] - point).length_squared) for i in skin.f[face]}
            total = sum(distance.values())
            interpolated = defaultdict(float)
            for i, amount in distance.items():
                for key, w in ws[i].items():
                    interpolated[key] += w * amount / total
            values.append(interpolated)
        tube(batch, path, radius, lambda t: values[round(t * (len(path) - 1))], sides=4, color=shade)

    def relief(p, n, offset=27):
        hit = bvh.ray_cast(p + n * offset, -n, offset + 12)[0]
        return hit - n * 0.54 if hit is not None else p

    # Sharpen the taper at the fingertips. Each nail follows the terminal joint.
    for side in "LR":
        nails = Part("Horn nails " + side, "Claw", "body")
        cords = Part("Tendon sheaths " + side, "Skin", "body")
        toes = Part("Long toe joints " + side, "Skin", "body")
        for i, digit in enumerate(DIGITS):
            chain = finger_paths[side, digit]
            name = digit.title() + side
            end = chain[-1]
            d = (end - chain[-2]).normalized()
            nailbase = end - d * 13
            tip = end + d * (9 if i != 2 else 13)
            tube(
                nails,
                [nailbase, end - d * 3, tip],
                [4.4, 4.9, 0.55],
                name + "3",
                sides=7,
                guide=Y,
                flat=0.72,
                color=lambda t, a: 0.63 + 0.38 * t + 0.1 * cos(a),
            )
            if digit == "thumb":
                continue
            wrist = bones["Palm" + side][1]
            p = chain[0]
            bias = -Y if side == "R" else V((0, -0.55, 0.835)).normalized()
            pts = [relief(wrist.lerp(p, 0.21 + k * 0.082), bias, 49) for k in range(10)]
            tendon(cords, pts, [0.1, 1.3, 1.2, 0.6], 1.22)
            for j in range(3):
                start, end = chain[j : j + 2]
                pts = [relief(start.lerp(end, k / 6), bias, 15) for k in range(7)]
                tendon(cords, pts, [0.5, 1.17, 0.79, 0.39], 1.3)
                # Short, broken creases curve over the proximal fold.
                point = start.lerp(end, 0.12)
                axis = (end - start).normalized()
                normal = (bias - bias.project(axis)).normalized()
                pts = [relief(point, Q(axis, 0.42 * (k - 2)) @ normal, 15) for k in range(5)]
                tendon(cords, pts, [0.34, 0.94, 0.84, 0.37], 0.42)
        fore, hand = bones["Forearm" + side][1:]
        axis = (hand - fore).normalized()
        n = (-Y + axis * axis.y).normalized()
        for j in range(3):
            pts = []
            for k in range(17):
                t = k / 16
                guide = Q(axis, (j - 1) * (0.64 - 0.24 * t) + 0.17 * sin(6 * t + j * 0.83)) @ n
                pos = fore.lerp(hand, 0.22 + 0.74 * t)
                pts.append(relief(pos, guide, 55) - guide * (1 + 3 * abs(2 * t - 1) ** 3))
            tendon(cords, pts, [0.6, 2.8, 2.3, 0.65], 1.04)
        foot = bones["Foot" + side][1]
        s = 1 if side == "L" else -1
        yaw = Q(Z, s * 0.15)
        for i in range(5):
            off = [-35, -9, 13, 32, 48][i]
            delta = yaw @ V((s * off, -136, 0))
            p = foot + delta
            path = []
            for k in range(12):
                q = foot.lerp(p, 0.34 + 0.58 * k / 11)
                q.z = 173
                hit = bvh.ray_cast(q, -Z, 175)[0]
                if hit is not None:
                    path.append(hit - Z * 1.14)
            if len(path) > 2:
                tendon(cords, path, [0.6, 2.7, 2.2, 0.7], 1.07)
            r = [14, 11.5, 10, 9.4, 8][i]
            start = foot + yaw @ V((s * off * 0.87, -119, 0))
            end = foot + yaw @ V((s * off * 1.21, -241 + i * 4 + i * i * 1.5, 0))
            start.z = 24
            end.z = r * 0.75 + 1
            q = start.lerp(end, 0.44)
            q.z = r * 0.97 + 5
            b = start.lerp(end, 0.72)
            b.z = r * 0.92 + 1.5
            bound = lambda t: blend("Foot" + side, "Toe" + side, smooth(0, 0.31, t))
            tube(
                toes,
                [start, q, b, end],
                [r * 1.28, r * 1.04, r * 0.87, r * 1.03, r * 0.79, r * 0.86, r * 0.46],
                bound,
                sides=9,
                steps=12,
                guide=X,
                flat=0.86,
                color=lambda t, a: 0.64 + 0.27 * t + 0.14 * sin(11 * t),
            )
            tube(
                nails,
                [b + Z * r * 0.42, b.lerp(end, 0.75) + Z * r * 0.61, end + Z * r * 0.53 - Y * 3],
                [r * 0.38, r * 0.58, r * 0.41],
                "Toe" + side,
                sides=7,
                guide=X,
                flat=0.35,
                color=0.87,
            )
    return skin
