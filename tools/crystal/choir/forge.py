"""Millimetre-scale authoring primitives. Parts remain separate in the .blend."""

from collections import defaultdict
from math import sin, cos, tau
import bpy
import numpy as np
from mathutils import Vector as V

X, Y, Z = (V(axis) for axis in [(1, 0, 0), (0, 1, 0), (0, 0, 1)])
bones = {}
parts = []
surfaces = {}
# Palette is in display space. Convert vertex pigments to linear once.
palette = {
    "Skin": "ad9387",
    "Claw": "d4bd97",
    "Shade": "302938",
    "Sinew": "684d4a",
    "Vestment": "505058",
    "Lining": "383647",
    "Velvet": "543e57",
    "SeaCloth": "435159",
    "Fray": "9a7951",
    "Seam": "b19362",
    "Gilt": "b68447",
    "Chain": "97784e",
    "Bone": "b69978",
    "Fossil": "8d6a4c",
    "Ivory": "dfc5a4",
    "Nacre": "d3b8a5",
    "Cavity": "241a1a",
    "Iris": "695444",
    "ChoirPearl": "fffaf0",
    "Amber": "ffd686",
    "Mineral": "618073",
    "Chip": "acd4bb",
    "Glaze": "484146",
    "Clay": "b8b2a8",
}


def c3(hexcode):
    h = palette.get(hexcode, hexcode)
    return V(tuple(((int(h[k : k + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for k in (0, 2, 4)))


def pt(x, vertical, depth):
    """Drawing coordinates in the front orthographic elevation; depth positive away."""
    return V(((x - 282) * 2.8, depth, (849 - vertical) * 2.8))


def smooth(lo, hi, t):
    v = min(1.0, max(0.0, (t - lo) / (hi - lo)))
    return v * v * (3 - 2 * v)


def spline(a, t):
    n = len(a) - 1
    k = max(0.0, min(1.0, t)) * n
    j = min(n - 1, int(k))
    r = k - j
    x0, x1, x2, x3 = a[max(0, j - 1)], a[j], a[j + 1], a[min(n, j + 2)]
    return x1 + (x2 - x0 + (2 * x0 - 5 * x1 + 4 * x2 - x3 + (3 * (x1 - x2) + x3 - x0) * r) * r) * (0.5 * r)


def blend(a, b, f):
    if f < 0.001:
        return a
    if f > 0.999:
        return b
    d = defaultdict(float)
    for q, w in [(a, 1 - f), (b, f)]:
        for k, r in ({q: 1} if isinstance(q, str) else q).items():
            d[k] += r * w
    return dict(d)


def between(t, rows):
    if t <= rows[0][0]:
        return rows[0][1]
    for (a, b), (c, d) in zip(rows, rows[1:]):
        if t < c:
            return blend(b, d, smooth(a, c, t))
    return rows[-1][1]


def joint(name, parent, a, b):
    if name in bones:
        raise KeyError(name)
    if parent and parent not in bones:
        raise KeyError(parent)
    bones[name] = (parent, V(a), V(b))
    return name


def armature():
    global arm
    scene = bpy.context.scene
    rig = bpy.data.armatures.new("Choir | posture")
    arm = bpy.data.objects.new("ChoirSkeleton", rig)
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for key, (parent, start, end) in bones.items():
        b = rig.edit_bones.new(key)
        b.head, b.tail = start * 0.001, end * 0.001
        if parent:
            b.parent = rig.edit_bones[parent]
        v = (end - start).normalized()
        b.align_roll(-Y if abs(v.y) < 0.89 else Z)
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.show_in_front = True
    arm.data.display_type = "STICK"
    arm.select_set(False)
    return arm


def surface(tag):
    if tag in surfaces and tag in bpy.data.materials:
        return surfaces[tag]
    m = bpy.data.materials.new(tag)
    m.use_nodes = True
    m.diffuse_color = (*c3(tag), 1)
    shader = m.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*c3("Clay"), 1) if tag == "Clay" else (1, 1, 1, 1)
    shader.inputs["Roughness"].default_value = {
        "Skin": 0.52,
        "Claw": 0.32,
        "Bone": 0.48,
        "Ivory": 0.36,
        "Nacre": 0.34,
        "Gilt": 0.34,
        "Chain": 0.44,
        "Mineral": 0.21,
        "Chip": 0.19,
        "Glaze": 0.43,
    }.get(tag, 0.78)
    shader.inputs["Metallic"].default_value = {
        "Mineral": 0.39,
        "Chip": 0.22,
        "Gilt": 0.81,
        "Chain": 0.7,
        "Seam": 0.22,
        "Iris": 0.45,
    }.get(tag, 0.03)
    if tag in ["ChoirPearl", "Amber"]:
        shader.inputs["Emission Color"].default_value = (
            *c3("fff3f8" if tag == "ChoirPearl" else "ff9e35"),
            1,
        )
        shader.inputs["Emission Strength"].default_value = 4.5 if tag == "ChoirPearl" else 1.25
    surfaces[tag] = m
    return m


class Part:
    """A coherent editable piece with per-point skin weights, colour and UVs."""

    def __init__(self, name, tag, stage="gear", smooth=True):
        self.name, self.tag, self.stage, self.smooth = name, tag, stage, smooth
        self.v, self.f, self.uv, self.col, self.skin = [], [], [], [], []
        self.color = c3(tag)
        self.obj = None
        self.crystal_count = 0
        parts.append(self)

    def add(self, p, w, color=1.0, uv=None):
        i = len(self.v)
        self.v.append(tuple(p))
        self.uv.append(uv if uv is not None else ((p[0] + p[1] * 0.55) * 0.004, p[2] * 0.004))
        c = self.color * color if isinstance(color, (float, int)) else color
        self.col.append((*c, 1.0))
        self.skin.append(w)
        return i

    def quad(self, a, b, c, d, reverse=False):
        self.f.append((d, c, b, a) if reverse else (a, b, c, d))

    def bridge(self, a, b, closed=True, reverse=False):
        for k in range(len(a) if closed else len(a) - 1):
            j = (k + 1) % len(a)
            self.quad(a[k], a[j], b[j], b[k], reverse)

    def build(self):
        if not self.f:
            return None
        data = bpy.data.meshes.new(self.name)
        ob = self.obj = bpy.data.objects.new(self.name, data)
        collection = bpy.data.collections.get("Choir | " + self.stage)
        if not collection:
            collection = bpy.data.collections.new("Choir | " + self.stage)
            bpy.context.scene.collection.children.link(collection)
        collection.objects.link(ob)
        ob.parent = arm
        p = np.array(self.v, dtype=np.float32)
        if not np.isfinite(p).all():
            raise ValueError(self.name)
        data.from_pydata((p * 0.001).tolist(), [], self.f)
        data.materials.append(surface(self.tag))
        data.update()
        if self.smooth:
            data.polygons.foreach_set("use_smooth", np.ones(len(self.f), dtype=bool))
        index = np.empty(len(data.loops), dtype=np.int32)
        data.loops.foreach_get("vertex_index", index)
        coords = np.array(self.uv, dtype=np.float32)[index]
        uv = data.uv_layers.new(name="Relief")
        uv.data.foreach_set("uv", np.ascontiguousarray(coords).ravel())
        color = data.color_attributes.new(name="Pigment", type="FLOAT_COLOR", domain="POINT")
        color.data.foreach_set("color", np.asarray(self.col, dtype=np.float32).clip(0, 1).ravel())
        weights = defaultdict(list)
        for i, d in enumerate(self.skin):
            if isinstance(d, str):
                weights[(d, 1.0)].append(i)
            else:
                best = sorted(
                    [(key, val) for key, val in d.items() if val > 1.0e-4], key=lambda item: -item[1]
                )[:4]
                if not best:
                    raise ValueError((self.name, i))
                total = sum(x[1] for x in best)
                for key, val in best:
                    weights[(key, round(val / total, 5))].append(i)
        for (key, weight), ids in weights.items():
            if key not in bones:
                raise KeyError((self.name, key))
            group = ob.vertex_groups.get(key) or ob.vertex_groups.new(name=key)
            group.add(ids, weight, "REPLACE")
        ob.modifiers.new("Continuous skin", "ARMATURE").object = arm
        ob["piece"] = self.stage
        if self.crystal_count:
            ob["crystalCount"] = self.crystal_count
        return ob


def tube(
    batch,
    path,
    radii,
    weight,
    sides=7,
    steps=None,
    guide=None,
    color=1.0,
    close=True,
    factor=None,
    flat=1.0,
    closed_loop=False,
):
    """Parallel transport along a spline; accepts a custom cross-section function."""
    pts = [V(p) for p in path]
    steps = steps if steps is not None else len(pts) - 1
    points = [spline(pts, j / steps) for j in range(steps + 1)]
    axis = V(guide) if guide is not None else Y
    rows = []
    v = 0.0
    for j, p in enumerate(points):
        t = j / steps
        tangent = (points[min(j + 1, steps)] - points[max(j - 1, 0)]).normalized()
        if abs(axis.dot(tangent)) > 0.998:
            axis = X if abs(tangent.x) < 0.88 else Z
        axis = (axis - tangent * tangent.dot(axis)).normalized()
        normal = tangent.cross(axis).normalized()
        r = spline(radii, t) if isinstance(radii, (list, tuple)) else radii(t) if callable(radii) else radii
        w = weight(t) if callable(weight) else weight
        if j:
            v += (p - points[j - 1]).length
        row = []
        for k in range(sides):
            a = tau * k / sides
            s = factor(t, a) if factor else 1.0
            q = p + (axis * cos(a) + normal * flat * sin(a)) * r * s
            c = color(t, a) if callable(color) else color
            row.append(batch.add(q, w, c, (a * r / 205, v / 205)))
        if j:
            batch.bridge(rows[-1], row)
        rows.append(row)
    if close:
        batch.f.append(tuple(reversed(rows[0])))
        batch.f.append(tuple(rows[-1]))
    elif closed_loop:
        batch.bridge(rows[-1], rows[0])
    return rows


def loop(batch, center, a, b, r, weight, count=10, sides=4, color=1.0, offset=0.0):
    """An elliptical wrought loop with a hollow centre."""
    ring = []
    center, a, b = map(V, (center, a, b))
    normal = a.cross(b).normalized()
    for j in range(count):
        angle = tau * j / count + offset
        p = center + a * cos(angle) + b * sin(angle)
        out = (a.normalized() * cos(angle) + b.normalized() * sin(angle)).normalized()
        row = []
        for k in range(sides):
            f = tau * k / sides
            row.append(
                batch.add(
                    p + r * (out * cos(f) + normal * sin(f)),
                    weight,
                    color(angle, f) if callable(color) else color,
                    (j / count, k * r / 115),
                )
            )
        if j:
            batch.bridge(ring[-1], row, reverse=True)
        ring.append(row)
    batch.bridge(ring[-1], ring[0], reverse=True)


def facet(batch, center, axis, halfwidth, length, weight, color=1.0, sides=7):
    """Double-tapered bead, chisel tooth or nail head."""
    a = V(axis).normalized()
    p = V(center)
    return tube(
        batch,
        [p - a * length * 0.5, p - a * length * 0.12, p + a * length * 0.25, p + a * length * 0.5],
        [halfwidth * 0.28, halfwidth, halfwidth * 0.92, halfwidth * 0.32],
        weight,
        sides=sides,
        color=color,
    )
