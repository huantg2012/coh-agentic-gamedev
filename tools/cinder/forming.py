"""Mesh construction shared by the two kiln figures. Metres, +Z up, -Y forward."""

from math import cos, sin, tau, pi
from random import Random
from functools import lru_cache
import bpy
from mathutils import Vector as V

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
GRADES = ("CrystalLow", "CrystalMedium", "CrystalSevere")
rng = Random(6731)
rand = rng.random


@lru_cache(None)
def rgb(code):
    def linear(c):
        t = c / 255.0
        return t / 12.92 if t < 0.04045 else ((t + 0.055) / 1.055) ** 2.4

    return tuple(linear(x) for x in bytes.fromhex(code))


def tone(pigment, value=1.0):
    c = rgb(pigment) if isinstance(pigment, str) else pigment
    return tuple(min(1.0, max(0.0, v * value)) for v in c)


def coat(name):
    key = name if "/" in name else "Cinder/" + name
    if name in ("BearerLumen", "ChoirPearl"):
        key = name
    if key in bpy.data.materials:
        return bpy.data.materials[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    p.inputs["Roughness"].default_value = 0.84
    if name in ("BearerLumen", "ChoirPearl"):
        p.inputs["Emission Color"].default_value = (
            *rgb("ff4e14" if name == "BearerLumen" else "49d9ff"),
            1.0,
        )
        p.inputs["Emission Strength"].default_value = 2.08
    if name == "Study":
        p.inputs["Base Color"].default_value = (0.42, 0.419, 0.407, 1.0)
    return m


def frame(normal):
    normal = V(normal).normalized()
    u = normal.cross(Y if abs(normal.y) < 0.94 else Z).normalized()
    return u, normal.cross(u).normalized()


class Form:
    def __init__(self, kit, name, finish="Slip", bone="Spine", stage=6):
        self.name, self.bone, self.finish, self.stage = name, bone, finish, stage
        self.pts, self.faces, self.color, self.uv, self.weights, self.smooth = [], [], [], [], [], []
        kit.append(self)

    def point(self, p, col, uv=None, bone=None):
        x, y, z = p
        self.pts.append((x, y, z))
        self.uv.append(uv or ((x + 0.471 * y) * 2.25, (z + 0.69 * y - 0.14 * x) * 2.25))
        self.color.append((*tone(col), 1.0))
        self.weights.append(bone or self.bone)
        return len(self.pts) - 1

    def facet(self, *indices, smooth=True):
        self.faces.append(indices)
        self.smooth.append(smooth)

    def quad(self, a, b, c, d, col, bone=None, detail=2.45):
        u, v = (V(b) - V(a)).length * detail, (V(c) - V(b)).length * detail
        x, y = rand() * 0.85, rand() * 0.82
        self.facet(
            self.point(a, col, (x, y), bone),
            self.point(b, col, (x + u, y), bone),
            self.point(c, col, (x + u, y + v), bone),
            self.point(d, col, (x, y + v), bone),
            smooth=False,
        )

    def block(self, a, b, c, d, e, f, g, h, col, bone=None):
        self.quad(a, b, c, d, col, bone)
        self.quad(h, g, f, e, tone(col, 0.63), bone)
        self.quad(e, f, b, a, tone(col, 0.79), bone)
        self.quad(b, f, g, c, tone(col, 0.61), bone)
        self.quad(c, g, h, d, tone(col, 0.98), bone)
        self.quad(d, h, e, a, tone(col, 0.86), bone)

    def grid(self, rows, cols, callback, flip=False, smooth=True):
        last = []
        for i in range(rows + 1):
            row = []
            for j in range(cols + 1):
                row.append(self.point(*callback(i / rows, j / cols, i, j)))
                if i and j:
                    idx = (last[j - 1], last[j], row[j], row[j - 1])
                    self.facet(*(idx[::-1] if flip else idx), smooth=smooth)
            last = row

    def join(self, last, row, closed=True, flip=False):
        n = len(last)
        for j in range(0 if closed else 1, n):
            slots = (last[j - 1], last[j], row[j], row[j - 1])
            self.facet(*(slots[::-1] if flip else slots))

    def tube(self, path, radius, col, n=7, bones=None, caps=True):
        path = list(map(V, path))
        prev = None
        u = None
        for i, p in enumerate(path):
            axis = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
            if not u or abs(u.dot(axis)) > 0.99:
                u, v = frame(axis)
            else:
                v = axis.cross(u).normalized()
                u = v.cross(axis).normalized()
            w = radius[i] if isinstance(radius, (tuple, list)) else radius
            bone = bones[i] if isinstance(bones, list) else bones
            row = []
            for j in range(n):
                a = tau * j / n
                pos = p + (cos(a) * u + sin(a) * v) * w
                row.append(self.point(pos, col, None, bone))
            if i:
                self.join(prev, row)
            elif caps:
                self.facet(*row[::-1], smooth=False)
            prev = row
        if caps:
            self.facet(*row, smooth=False)

    def bead(self, p, r, color, bone=None, n=6, aspect=(1.0, 1.0, 1.0), direction=Z):
        v = V(p)
        t = V(direction).normalized()
        u, w = frame(t)
        a, b, c = aspect
        root = self.point(v - r * c * t, tone(color, 0.51), None, bone)
        head = self.point(v + r * c * t, tone(color, 1.24), None, bone)
        last = None
        for h in (-0.55, 0.46):
            row = []
            for i in range(n):
                angle = tau * i / n + 0.31 * h
                pos = v + r * (c * h * t + 0.87 * (a * cos(angle) * u + b * sin(angle) * w))
                row.append(self.point(pos, tone(color, 0.89 + h * 0.26 + 0.24 * rand()), None, bone))
            if last:
                self.join(last, row)
                for j in range(n):
                    self.facet(head, row[j - 1], row[j])
            else:
                for j in range(n):
                    self.facet(root, row[j], row[j - 1])
            last = row

    def file(self, rig):
        if not self.pts:
            raise ValueError(self.name)
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.pts, [], self.faces)
        mesh.update()
        mesh.materials.append(coat(self.finish))
        for p, smooth in zip(mesh.polygons, self.smooth):
            p.use_smooth = smooth
        uv = mesh.uv_layers.new(name="Dust")
        for loop in mesh.loops:
            uv.data[loop.index].uv = self.uv[loop.vertex_index]
        layer = mesh.color_attributes.new("Firing", "FLOAT_COLOR", "POINT")
        mesh.color_attributes.active_color = layer
        for i, color in enumerate(self.color):
            layer.data[i].color = color
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        if rig:
            obj.parent = rig
            mod = obj.modifiers.new("Fitted armature", "ARMATURE")
            mod.object = rig
            groups = {}
            for i, key in enumerate(self.weights):
                weights = {key: 1.0} if isinstance(key, str) else key
                for k, v in weights.items():
                    if v > 0:
                        groups.setdefault((k, round(v, 4)), []).append(i)
            for (key, weight), indices in groups.items():
                if key not in rig.data.bones:
                    raise ValueError((self.name, key))
                group = obj.vertex_groups.get(key) or obj.vertex_groups.new(name=key)
                group.add(indices, weight, "REPLACE")
        obj["stage"] = self.stage
        obj["finish"] = self.finish
        return obj


def shard(tool, base, out, span, length, width, col, bone=None, curl=0.32, cuts=5):
    """A thin concave scale with an uneven fired edge and an actual underside."""
    out, span = V(out).normalized(), V(span).normalized()
    up = span.cross(out).normalized()
    phase = rand() * tau
    bias = rand() * 0.28 - 0.14
    tips = [0.91 + rand() * 0.23 for _ in range(cuts + 1)]
    prev = None
    for j in range(4):
        row = []
        for i in range(cuts + 1):
            t = 2 * i / cuts - 1
            f = j / 3
            h = f * (tips[i] - 0.42 * abs(t) ** 2)
            y = width * (0.19 + 0.86 * sin(f * 1.97)) * t
            z = length * (curl * h * h + 0.023 * sin(t * 8 + phase) * h + 0.094 * t * t)
            p = V(base) + length * h * out + (y + bias * h * length) * span + z * up
            c = tone(col, 0.45 + 0.56 * f + rand() * 0.239)
            row.append(tool.point(p, c, (i / cuts * 0.33, f * 0.31), bone))
        if j:
            tool.join(prev, row, False)
        if j == 3:
            lip = [tool.point(V(tool.pts[k]) - up * 0.004, tone(col, 0.47), None, bone) for k in row]
            tool.join(row, lip, False)
        prev = row
