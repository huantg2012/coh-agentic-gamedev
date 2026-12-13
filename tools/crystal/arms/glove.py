"""One continuous skin from the cuff, through the thumb saddle, to all five tips."""

from workbench import *


def elbow_weights(x, y, z):
    t = -y - ELBOW
    end = blend(-13, 75, t)
    fold = (1 - end) * blend(-76, 9, t)
    return {"Forearm": 1 - end - fold, "Fold": fold, "Upper": end}


def wrist_weights(x, y, z):
    hand = blend(-42, 26, y)
    return {"Forearm": 1 - hand, "Palm": hand}


def finish_study(ob):
    """Section the upper arm cleanly. The keeper's relaxed pose puts the
    armpit and a few chest vertices inside the initial selection as well."""
    mesh = ob.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.bisect_plane(
        bm,
        geom=[*bm.verts, *bm.edges, *bm.faces],
        plane_co=(0, -0.414, 0),
        plane_no=(0, 1, 0),
        clear_inner=True,
        dist=1e-7,
    )
    tip = max(bm.verts, key=lambda v: v.co.y)
    seen = {tip}
    todo = [tip]
    while todo:
        v = todo.pop()
        for edge in v.link_edges:
            w = edge.other_vert(v)
            if w not in seen:
                todo.append(w)
                seen.add(w)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v not in seen], context="VERTS")
    rim = [e for e in bm.edges if e.is_boundary]
    assert rim and all(abs(v.co.y + 0.414) < 1e-5 for e in rim for v in e.verts)
    end = bmesh.ops.holes_fill(bm, edges=rim)["faces"]
    caps = bmesh.ops.triangulate(bm, faces=end)["faces"]
    for face in caps:
        face.smooth = False
    assert all(e.is_manifold for e in bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    influences(ob)


def fit(arm, dressed):
    raw = arm.body.data
    positions = {}
    weights = []
    verts = []
    faces = []
    for v in raw.vertices:
        p = arm.project(v.co)
        x, y, z = p
        if abs(x) > 119 or abs(z) > 109 or y < (-79 if dressed else -476) or y > 238:
            continue
        if dressed:
            # A close lining on the sides of the fingers, a thicker palm and
            # greater wearing allowance on the knuckles and at their base.
            n = arm.axes @ v.normal
            finger = blend(108, 143, y)
            thickness = 2.8 + 0.68 * sin(0.05 * y + 0.04 * x) + 0.38 * cos(0.07 * x - 0.03 * y)
            side = abs(n.x)
            # Substantial lining through the fingertips, compressed between webs.
            # The terminal pad broadens over the nail, not along its thickness.
            distal = blend(139, 179, y + (0.48 * x if x > 0 else -0.12 * x))
            lining = 2.51 - side**2 * 0.48 + distal * (1.6 * side**1.8 + 0.37)
            glove = (1 - finger) * thickness + finger * lining
            p += n * glove
        positions[v.index] = len(verts)
        verts.append(p)
        data = {}
        for g in v.groups:
            group = arm.body.vertex_groups[g.group].name.split(".")
            if group[0] in FINGERS:
                data[group[0] + str(int(group[1]))] = g.weight
            elif group[0] == "hand":
                data["Palm"] = g.weight
        palm = sum(data.values())
        if y <= 28:
            data = wrist_weights(*p) if y > -129 else elbow_weights(*p)
        elif palm < 0.02:
            data = {"Palm": 1}
        weights.append(data)
    for f in raw.polygons:
        if all(i in positions for i in f.vertices):
            faces.append(tuple(positions[i] for i in f.vertices))
    ob = arm.mesh(
        "Grain • glove shell" if dressed else "Fitting hand and forearm",
        verts,
        faces,
        "Napa" if dressed else "Clay",
        weights,
        domain="Glove",
        sub=2 if dressed else 1,
    )
    data = ob.data
    if not dressed:
        finish_study(ob)
        return ob

    # Sub-millimetre channels sit under the three sewn darts. The major folds
    # live in the silhouette so they still read without a colour texture.
    tone = data.color_attributes.new(name="Wear", type="FLOAT_COLOR", domain="POINT")
    for v in data.vertices:
        p = v.co * 1000
        x, y, z = p
        n = v.normal.copy()
        dors = blend(0.1, 0.82, n.z)
        palm = blend(-0.1, -0.85, n.z)
        side = arm.sign
        centre = x * side + 0.9
        angle = math.atan2(z, x * side)
        wrist = blend(38, 0, y) * blend(-60, -30, y)
        offset = wrist * (1.1 * sin(4 * angle + 0.066 * y) + 1.6 * cos(0.228 * y + 1.25 * sin(2 * angle)))
        # Two folds over the thenar eminence and the palm's transverse crease.
        u = y - 0.32 * centre + 5 * sin(centre * 0.064)
        offset += palm * (1.28 * bulge(u, 70, 7) - 1.88 * bulge(u, 79, 3) + 1.03 * bulge(u, 85, 5))
        t = y + 0.15 * centre + 0.0056 * centre * centre
        offset += palm * (0.9 * bulge(t, 102, 6) - 1.57 * bulge(t, 109, 3.7))
        # Tendons and the spreading web of the thumb under the leather.
        offset += (
            dors
            * blend(32, 54, y)
            * blend(129, 100, y)
            * (0.52 * sin(centre * 0.34 + 0.029 * y) - 0.54 * sin(centre * 0.23 - 0.018 * y))
        )
        offset += (
            dors
            * blend(12, 36, y)
            * (0.96 * bulge(y - 0.25 * centre, 34, 4.1) - 0.85 * bulge(y - 0.25 * centre, 38, 2.1))
        )
        offset += (
            dors
            * blend(56, 27, y)
            * (0.87 * bulge(y + 0.32 * centre, 23, 4.2) - 1.12 * bulge(y + 0.32 * centre, 19, 2.8))
        )
        passed = []
        for digit in FINGERS:
            a, b, c = [arm.bones[digit + str(i)][0] for i in range(1, 4)]
            if y < a.y - 18:
                continue
            for k, focus in enumerate([a, b, c]):
                if abs(y - focus.y) > 18:
                    continue
                dx = x - focus.x
                q = (p - focus).dot((arm.bones[digit + str(k + 1)][1] - focus).normalized())
                q += 0.009 * dx * dx + 0.47 * sin(0.4 * dx + 0.8 * k)
                rw = 1 if k else 0.66
                cover = rw * blend(19.5, 12.5, (p - focus).length) * (0.5 + 0.5 * abs(n.z))
                offset += cover * (
                    1.17 * bulge(q, 1.2, 2.72) - 0.86 * bulge(q, -1, 1.46) - 0.77 * bulge(q, 4.25, 1.47)
                )
                passed.append(cover * (0.49 * bulge(q, -1, 1.5) + 0.37 * bulge(q, 4.2, 1.4)))
        grain = sin(0.234 * x + 0.083 * y - 0.074 * z + 1.4 * cos(0.094 * y)) * 0.27 + 0.19 * cos(
            0.316 * y + 0.046 * z - 0.185 * x
        )
        offset += grain * (0.55 + 0.5 * bulge(y, 104, 26))
        for track in [-1, 0, 1]:
            dx = centre - track * (14 + 0.048 * (y - 40))
            offset += (
                dors
                * blend(28, 42, y)
                * blend(102, 88, y)
                * (0.77 * bulge(dx, 0, 2.9) - 0.53 * bulge(abs(dx), 3, 1.45))
            )
        web = bulge(centre, -46, 18) * bulge(y, 64, 19) * bulge(z, -29, 15)
        v.co += n * (offset * (1 - 0.93 * web) * 0.001)
        bleaching = blend(73, 135, y) * (0.14 + 0.08 * cos(0.16 * y + 0.13 * x))
        shade = (1 + 0.19 * offset + bleaching - max(passed, default=0)) * (
            0.94 + 0.07 * cos(0.049 * y + 0.07 * x)
        )
        tone.data[v.index].color = (
            max(0.36, shade),
            max(0.31, shade - bleaching * 0.31),
            max(0.29, shade - bleaching * 0.44),
            1,
        )
    # Diffuse the thumb saddle's rig weights through the lining: its seam
    # must not turn inside-out during an opposed grip.
    neighbours = [[] for _ in data.vertices]
    for e in data.edges:
        i, j = e.vertices
        neighbours[i].append(j)
        neighbours[j].append(i)
    for _ in range(3):
        old = [skin(ob, v.index) for v in data.vertices]
        for v in data.vertices:
            x, y, z = v.co * 1000
            if not (-66 < x * arm.sign < -13 and 34 < y < 97 and z < -8):
                continue
            fraction = (
                0.765
                * blend(-66, -55, x * arm.sign)
                * blend(-13, -21, x * arm.sign)
                * blend(34, 49, y)
                * blend(97, 83, y)
            )
            adjacent = neighbours[v.index]
            base = {k: w * (1 - fraction) for k, w in old[v.index].items()}
            for j in adjacent:
                for k, value in old[j].items():
                    base[k] = base.get(k, 0) + fraction / len(adjacent) * value
            for key, w in normalize(base).items():
                ob.vertex_groups[key].add([v.index], w, "REPLACE")
    influences(ob)
    data.update()
    arm.unwrap(ob, "box")
    return ob


class Fitter:
    # Seam and backing vertices keep the weights of the actual contacted triangle.
    def __init__(self, ob):
        self.ob = ob
        self.mesh = ob.data
        self.verts = [v.co * 1000 for v in self.mesh.vertices]
        self.tris = [tuple(t.vertices) for t in self.mesh.loop_triangles]
        self.bvh = BVHTree.FromPolygons(self.verts, self.tris, all_triangles=True)

    def project(self, point, direction=None, clearance=0.23):
        if direction:
            p, n, i, d = self.bvh.ray_cast(V(point), V(direction), 192)
        else:
            p, n, i, d = self.bvh.find_nearest(V(point))
        if p is None:
            raise ValueError("Missed seam " + str(point))
        ia, ib, ic = self.tris[i]
        a, b, c = (self.verts[j] for j in [ia, ib, ic])
        u = (b - p).cross(c - p).length
        v = (c - p).cross(a - p).length
        w = (a - p).cross(b - p).length
        t = max(1e-6, u + v + w)
        result = {}
        for j, f in [(ia, u / t), (ib, v / t), (ic, w / t)]:
            for k, value in skin(self.ob, j).items():
                result[k[2:]] = result.get(k[2:], 0) + value * f
        return p + clearance * n, result


def seams(arm, ob):
    fit = Fitter(ob)
    side = arm.sign

    def sew(name, path, r, mat, direction=None, h=0.12, n=6):
        path = [V(p) for p in path]
        refined = []
        for a, b in zip(path, path[1:]):
            count = max(1, math.ceil((b - a).length / 4.2))
            refined.extend(a.lerp(b, i / count) for i in range(count))
        data = [fit.project(p, direction, h) for p in refined + [path[-1]]]
        arm.welt(name, [p for p, d in data], r, mat, [d for p, d in data], n=n, domain="Glove")

    def top(x, y):
        return (x * side, y, 55)

    for i in [-1, 0, 1]:
        length = 59 - 3 * abs(i)
        centre = 63 + 2 * (1 - abs(i))

        def dart(t, d):
            y = centre + length * 0.5 * t
            x = i * (14 + 0.048 * (y - 40)) - 1 + d
            return top(x, y)

        # Pinched dart with a recessed, polished welt and rolled ends.
        cord = [dart(t, 0) for t in linear(-1, 1, 22)]
        sew("Raised dart", cord, 1.78, "Bound", -UP, -0.14, 8)
        sew("Raised dart spine", cord, 0.74, "Piping", -UP, 1.22, 6)
        for s in [-1, 1]:
            sew(
                "Dark dart crease", [dart(t, s * 2.03) for t in linear(-1, 1, 19)], 0.45, "Seam", -UP, 0.05, 5
            )
            for j in range(12):
                t = (j + 0.5) / 6 - 1
                sew(
                    "Waxed stitch",
                    [dart(t + dt, s * 2.39) for dt in [-0.049, 0.002, 0.056]],
                    0.28,
                    "Thread",
                    -UP,
                    0.18,
                    4,
                )
        for s in [-1, 1]:
            pts = [dart(s * (1 + 2.18 * sin(a) / (length * 0.5)), 2.2 * cos(a)) for a in linear(0, pi, 9)]
            sew("Dart return", pts, 0.69, "Piping", -UP, 0.28)
    # Long folded seam from thumb web to wrist, following the dorsal arc.
    line = [
        (-33, 5, 9),
        (-33, 12, 11),
        (-34, 21, 12),
        (-39, 30, 9),
        (-43, 36, 8),
        (-47, 43, 4),
        (-48, 49, 2),
        (-48, 56, -1),
        (-46, 63, -1),
        (-43, 70, 2),
        (-39, 79, 7),
        (-37, 86, 10),
        (-37, 94, 10),
        (-40, 101, 9),
        (-43, 109, 8),
        (-46, 119, 5),
        (-47, 127, 4),
    ]

    def mirror(vs):
        return [(x * side, y, z) for x, y, z in vs]

    sew("Thumb saddle", mirror(line), 0.97, "Bound", h=0.42)
    sew("Thumb return", mirror([(x + 1.8, y, z + 1.55) for x, y, z in line]), 0.38, "Piping", h=0.32)
    for digit in FINGERS:
        # Fourchettes. The valleys between fingers should stay dark and soft.
        ds = [arm.bones[digit + str(k)] for k in range(1, 4)]
        for r in [-1, 1]:
            if digit == "thumb":
                continue
            guide = []
            for k, (a, b, _, _) in enumerate(ds):
                axis = (b - a).normalized()
                out = V((side * r, 0, 0.64)).normalized()
                out = (out - axis * axis.dot(out)).normalized()
                for t in linear(0.04 if k else 0.12, 0.93 if k == 2 else 0.89, 4):
                    guide.append(
                        a.lerp(b, t)
                        + out * (13.3 if digit == "thumb" else (9.1 if digit == "little" else 10.5))
                    )
            sew("Finger piping", guide, 0.56, "Bound", h=0.21, n=5)
            sew("Finger hairline", guide, 0.275, "Piping", h=0.68, n=4)
        # Seam rolls around the fingertip. The upper face gets a worn oval inset.
        a, b = ds[2][0], ds[2][1]
        axis = (b - a).normalized()
        x = axis.cross(UP).normalized() * side
        upper = x.cross(axis) * side
        do_tip(arm, fit, digit, a, b, axis, x, upper)
    a = arm.bones["thumb3"][0]
    b = arm.bones["thumb3"][1]
    axis = (b - a).normalized()
    upper = V((-side, 0, 0.16))
    upper = (upper - axis * axis.dot(upper)).normalized()
    across = axis.cross(upper) * side
    do_tip(arm, fit, "thumb", a, b, axis, across, upper)
    for r in [1, -1]:
        pts = (
            [
                (-44, 57, -4),
                (-48, 55, -10),
                (-52, 54, -13),
                (-64, 55, -16),
                (-70, 60, -21),
                (-72, 72, -26),
                (-73, 83, -30),
                (-74, 95, -33),
            ]
            if r == 1
            else [
                (-11, 47, -44),
                (-26, 50, -47),
                (-39, 57, -49),
                (-51, 66, -49),
                (-61, 71, -51),
                (-68, 83, -53),
                (-72, 95, -55),
            ]
        )
        front = mirror(pts)
        end = a.lerp(b, 0.75) + upper * 9.5 + across * r * 8
        path = front + [end]
        sew("Thumb gusset", path, 0.79, "Bound", h=0.12)
        sew("Thumb gusset piping", path, 0.39, "Piping", h=0.61)
    # A broad turn along the palm hugs the thumb pad without cutting across the fingers.
    line = [
        (25, 37, -21),
        (11, 37, -25),
        (-4, 40, -29),
        (-16, 46, -33),
        (-20, 56, -35),
        (-25, 68, -37),
        (-29, 79, -37),
        (-32, 82, -33),
        (-34, 84, -30),
        (-35, 85, -26),
    ]
    sew("Heel reinforcement", mirror(line), 1.04, "Bound", h=0.28)
    sew("Palm gusset piping", mirror([(x + 2.38, y + 0.9, z) for x, y, z in line]), 0.46, "Piping", h=0.21)


def do_tip(arm, fit, name, a, b, axis, x, upper):
    # A millimetre-wide pressed line around the upholstered finger cap.
    # Cast from inside each finger, otherwise the neighbour can steal rays.
    large = name == "thumb"

    def sweep(offset):
        contour = []
        skinning = []
        for k in range(32):
            a0 = tau * k / 32
            t = 0.578 + 0.384 * math.copysign(abs(cos(a0)) ** 0.72, cos(a0))
            f = (0.768 if large else 0.704) * math.copysign(abs(sin(a0)) ** 0.77, sin(a0))
            start = a.lerp(b, t)
            d = (upper * cos(f) + x * sin(f) + axis * blend(0.59, 1, t) * 0.49).normalized()
            p, weights = fit.project(start, d, offset)
            contour.append(p)
            skinning.append(weights)
        return contour, skinning

    for key, r, clearance in [("Seam", 0.57, -0.07), ("Piping", 0.21, 0.33)]:
        path, weights = sweep(clearance)
        arm.welt("Finger cap " + name, path, r, key, weights, n=5, loop=True, domain="Glove")
