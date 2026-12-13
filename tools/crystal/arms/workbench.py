"""Millimetre-space construction and skin weights for the two Tide Mark view arms.
+X is the player's right, +Y goes out through the fingers, +Z is the back of the hand.
All garment parts stay separately editable until the game export.
"""

import math
from math import cos, sin, tau, pi, exp, sqrt
from pathlib import Path
import bpy, bmesh, numpy as np
from mathutils import Vector as V, Matrix as M, Quaternion as Q
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[3]
FIT = ROOT / "docs/art/workshop/keeper-body-01/keeper-fit.blend"
UP = V((0, 0, 1))
AXIS = V((0, 1, 0))
X = V((1, 0, 0))
FINGERS = ["index", "middle", "ring", "little", "thumb"]
ELBOW = 269
UPPER = 298
GRASP = V((0, 119, -29.5))


def unit(x):
    return max(0.0, min(1.0, x))


def blend(a, b, x):
    u = unit((x - a) / (b - a))
    return u * u * (3 - 2 * u)


def bulge(x, c, s):
    return exp(-(((x - c) / s) ** 2))


def even(n):
    return [k / n for k in range(n + 1)]


def linear(a, b, n):
    return [a + (b - a) * t for t in even(n)]


def rgb(s):
    return tuple(
        pow((v / 255 + 0.055) / 1.055, 2.4) if v > 10 else v / (255 * 12.92) for v in bytes.fromhex(s)
    )


def select(objects, active):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = active


def skin(ob, i):
    return {ob.vertex_groups[w.group].name: w.weight for w in ob.data.vertices[i].groups if w.weight > 0.0001}


def normalize(d):
    pairs = sorted(((w, n) for n, w in d.items() if w > 0.0001), reverse=True)[:4]
    total = sum(w for w, n in pairs)
    if not total:
        raise ValueError("Unweighted vertex")
    return {n: w / total for w, n in pairs}


def influences(ob):
    # glTF's four-influence budget applies to the editable skin as well.
    for v in ob.data.vertices:
        norm = normalize(skin(ob, v.index))
        for w in list(g.group for g in v.groups):
            group = ob.vertex_groups[w]
            if group.name not in norm:
                group.remove([v.index])
            else:
                group.add([v.index], norm[group.name], "REPLACE")


def flags(mesh):
    # Preserve normal continuity across UV seams.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def form_arm(body, rig, side):
    wrist = rig.data.bones["hand." + side].head_local * 1000
    tip = rig.data.bones["hand." + side].tail_local * 1000
    d = (tip - wrist).normalized()
    sign = 1 if side == "R" else -1
    u = (
        rig.data.bones["little.01." + side].head_local - rig.data.bones["index.01." + side].head_local
    ) * sign
    u = (u - d * u.dot(d)).normalized()
    basis = M((u, d, u.cross(d).normalized()))
    tail = basis @ (rig.data.bones["forearm." + side].head_local * 1000 - wrist)
    shoulder = basis @ (rig.data.bones["upper_arm." + side].head_local * 1000 - wrist)

    def project(q):
        p = basis @ (q * 1000 - wrist)
        # The pose in the fitting file is a relaxed A with a slightly angled wrist.
        # Re-express its curved centreline in a common wrist-centred bind frame.
        h = min(0, p.y)
        t = min(1, h / tail.y)
        a = max(0, (h - tail.y) / (shoulder.y - tail.y))
        p.x += 4.4 * sign * blend(130, 0, p.y) - tail.x * t - (shoulder.x - tail.x) * a
        p.z += 7.9 * blend(105, 0, p.y) - tail.z * t - (shoulder.z - tail.z) * a
        p.y += -ELBOW * t - UPPER * a - h
        return p

    return sign, basis, project


def aim(name, head, tail, parent=None, up=UP):
    return name, (V(head), V(tail), parent, up)


class Arm:
    def __init__(self, body, rig, side, materials, stage):
        self.s = side
        self.sign, self.axes, self.project = form_arm(body, rig, side)
        self.materials = materials
        self.parts = []
        self.body = body
        self.stage = stage
        self.markers = {}
        self.grip = GRASP.copy()
        self.bones = dict(
            [
                aim("Palm", (0, 0, 0), (0, 100, 0)),
                aim("Forearm", (0, 0, 0), (0, -ELBOW, 0), "Palm"),
                aim("Upper", (0, -ELBOW, 0), (0, -ELBOW - UPPER, 0), "Forearm"),
                aim("Fold", (0, -ELBOW, 0), (0, -ELBOW - 52, 0), "Forearm"),
            ]
        )
        for digit in FINGERS:
            for k in range(3):
                name = digit + str(k + 1)
                b = rig.data.bones[digit + ".0" + str(k + 1) + "." + side]
                self.bones[name] = (
                    self.project(b.head_local),
                    self.project(b.tail_local),
                    "Palm" if not k else digit + str(k),
                    UP,
                )
        arm = bpy.data.armatures.new("Wrist and fingers " + side)
        self.rig = bpy.data.objects.new("Arm" + side, arm)
        self.rig.location.x = 0.173 * self.sign
        self.rig.show_in_front = True
        self.rig["grip_mm"] = list(self.grip)
        self.rig["elbow_mm"] = ELBOW
        self.rig["upper_mm"] = UPPER
        bpy.context.scene.collection.objects.link(self.rig)
        select([self.rig], self.rig)
        bpy.ops.object.mode_set(mode="EDIT")
        for key, (a, b, parent, up) in self.bones.items():
            node = arm.edit_bones.new(side + "_" + key)
            node.head = a * 0.001
            node.tail = b * 0.001
            node.align_roll(up)
            if parent:
                node.parent = arm.edit_bones[side + "_" + parent]
        bpy.ops.object.mode_set(mode="OBJECT")
        arm.display_type = "STICK"

    def mesh(
        self,
        name,
        verts,
        faces,
        material,
        weights,
        *,
        domain="Sleeve",
        uv=None,
        sub=0,
        reorient=False,
        fade=None,
    ):
        coords = np.asarray(verts, dtype=np.float64)
        if not np.isfinite(coords).all():
            raise ValueError(name)
        n = self.s + " " + name
        data = bpy.data.meshes.new(n)
        data.from_pydata((coords * 0.001).tolist(), [], faces)
        data.update()
        if reorient:
            flags(data)
        ob = bpy.data.objects.new(n, data)
        self.parts.append(ob)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = self.rig
        data.materials.append(self.materials[material])
        ob["panel"] = domain
        ob["finish"] = material
        armature = ob.modifiers.new("Keeper skin", "ARMATURE")
        armature.object = self.rig
        if isinstance(weights, str):
            ob.vertex_groups.new(name=self.s + "_" + weights).add(list(range(len(verts))), 1, "REPLACE")
        else:
            groups = {}
            for i, v in enumerate(verts):
                d = weights(*v) if callable(weights) else weights[i]
                for key, w in normalize(d).items():
                    if key not in groups:
                        groups[key] = ob.vertex_groups.new(name=self.s + "_" + key)
                    groups[key].add([i], w, "REPLACE")
        if sub:
            mod = ob.modifiers.new("Sculpt resolution", "SUBSURF")
            mod.levels = mod.render_levels = sub
            ob.modifiers.move(len(ob.modifiers) - 1, 0)
            select([ob], ob)
            bpy.ops.object.modifier_apply(modifier=mod.name)
            data = ob.data
            influences(ob)
        data.polygons.foreach_set("use_smooth", np.ones(len(data.polygons), dtype=bool))
        if uv:
            self.unwrap(ob, uv)
        if fade:
            c = data.color_attributes.new(name="Wear", type="FLOAT_COLOR", domain="POINT")
            for v in data.vertices:
                c.data[v.index].color = (*fade(v.co * 1000), 1)
        return ob

    @staticmethod
    def unwrap(ob, kind):
        data = ob.data
        layer = data.uv_layers.new(name="Twine")
        p = np.empty(len(data.vertices) * 3, np.float32)
        data.vertices.foreach_get("co", p)
        p = p.reshape(-1, 3) * 1000
        idx = np.empty(len(data.loops), np.int32)
        data.loops.foreach_get("vertex_index", idx)
        if isinstance(kind, str) and kind == "box":
            ns = np.empty(len(data.polygons) * 3, np.float32)
            data.polygons.foreach_get("normal", ns)
            sizes = np.empty(len(data.polygons), np.int32)
            data.polygons.foreach_get("loop_total", sizes)
            a = np.repeat(np.argmax(abs(ns.reshape(-1, 3)), axis=1), sizes)
            uv = p[idx[:, None], (a[:, None] + [1, 2]) % 3] / 94
        elif callable(kind):
            uv = kind(p, idx, data)
        else:
            uv = np.asarray(kind)[idx]
        layer.uv.foreach_set("vector", np.ascontiguousarray(uv, np.float32).reshape(-1))
        data.update()

    def bands(self, name, rows, material, weights, *, wrap=True, cap=False, flip=False, **args):
        n = len(rows[0])
        assert all(len(row) == n for row in rows)
        verts = [p for row in rows for p in row]
        faces = []
        for k in range(len(rows) - 1):
            for i in range(n if wrap else n - 1):
                a = k * n + i
                b = k * n + (i + 1) % n
                faces.append((a, b, b + n, a + n))
        if cap:
            faces.extend((tuple(range(n - 1, -1, -1)), tuple(range(len(verts) - n, len(verts)))))
        if flip:
            faces = [tuple(reversed(f)) for f in faces]
        return self.mesh(name, verts, faces, material, weights, **args)

    def welt(self, name, points, radius, material, weights, *, n=6, loop=False, **args):
        vs = [V(p) for p in points]
        if loop:
            vs = vs + [vs[0]]
        rows = []
        x = None
        for i, p in enumerate(vs):
            d = vs[min(i + 1, len(vs) - 1)] - vs[max(0, i - 1)]
            z = d.normalized()
            x = z.orthogonal().normalized() if x is None else (x - z * z.dot(x)).normalized()
            y = z.cross(x)
            r = radius[i] if not isinstance(radius, (int, float)) else radius
            rows.append([p + r * (cos(tau * j / n) * x + sin(tau * j / n) * y) for j in range(n)])
        if loop:
            rows[-1] = rows[0]
        if isinstance(weights, list) and len(weights) == len(points):
            weights = [w for w in weights for _ in range(n)] + ([weights[0]] * n if loop else [])
        return self.bands(name, rows, material, weights, cap=not loop, **args)
