"""Independent rig-space construction helpers. Units are drawing divisions, Z up, front -Y."""

import itertools
from collections import defaultdict
from math import cos, sin, tau
from random import Random

import bpy
import numpy as np
from mathutils import Vector as V

UNIT = 0.00272
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
rng = Random(811421)
U = rng.uniform
parts = []
finishes = {}
rig = None


# Homologous landmarks in the front and profile drawings.
def P(front, profile, line):
    return V((front - 315, profile - 940, 850 - line))


def sat(t):
    return min(1.0, max(0.0, t))


def ramp(t, a=0, b=1):
    t = sat((t - a) / (b - a))
    return t * t * (3 - 2 * t)


def curve(t, stops):
    if t <= stops[0][0]:
        return stops[0][1]
    for (a, u), (b, v) in itertools.pairwise(stops):
        if t <= b:
            return u + (v - u) * ramp(t, a, b)
    return stops[-1][1]


def frame(axis, hint=None):
    z = V(axis).normalized()
    if hint is None:
        hint = X if abs(z.x) < 0.91 else Y
    x = (hint - z.dot(hint) * z).normalized()
    return x, z.cross(x), z


def mix(a, b, f):
    if f <= 0:
        return a
    if f >= 1:
        return b
    return {a: 1 - f, b: f}


def catmull(points, n=3):
    pts = list(map(V, points))
    path = []
    for i, (p, q) in enumerate(itertools.pairwise(pts)):
        a = pts[max(0, i - 1)]
        d = pts[min(len(pts) - 1, i + 2)]
        for j in range(n):
            t = j / n
            path.append(
                0.5
                * (
                    2 * p
                    + (q - a) * t
                    + (2 * a - 5 * p + 4 * q - d) * t * t
                    + (3 * p - a - 3 * q + d) * t * t * t
                )
            )
    return path + [pts[-1]]


def tint(value):
    if isinstance(value, (float, int, np.floating)):
        return (value, value, value)
    return value


def profile(name):
    if name in finishes:
        return finishes[name]
    # Base reflectance in sRGB, then roughness and conductance.
    colors = {
        "Skin": ("70554f", 0.59, 0.04),
        "Nail": ("baa991", 0.48, 0.02),
        "Tar": ("262323", 0.78, 0.07),
        "Scrim": ("4e4541", 0.84, 0.04),
        "Skirt": ("685648", 0.6, 0.24),
        "Hem": ("93725c", 0.69, 0.2),
        "Helm": ("554842", 0.49, 0.66),
        "Copper": ("a4623f", 0.43, 0.69),
        "Rivet": ("ac8b64", 0.34, 0.68),
        "Tank": ("577574", 0.63, 0.46),
        "Rope": ("826b4b", 0.84, 0.04),
        "Shell": ("938778", 0.6, 0.06),
        "Ivory": ("ddc9a0", 0.48, 0.07),
        "Lens": ("316e7d", 0.19, 0.57),
        "Lumen": ("83deff", 0.19, 0.13),
        "Inlay": ("ffffff", 0.24, 0.28),
        "Clay": ("87857d", 0.66, 0.03),
    }
    h, r, m = colors[name]
    rgba = tuple((v / 255) ** 2.2 for v in bytes.fromhex(h)) + (1.0,)
    mat = bpy.data.materials.new("Bearer" + name)
    mat.use_nodes = True
    mat.diffuse_color = rgba
    shader = mat.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = r
    shader.inputs["Metallic"].default_value = m
    if name in ("Lumen", "Lens"):
        shader.inputs["Emission Color"].default_value = rgba
        shader.inputs["Emission Strength"].default_value = 2.4 if name == "Lumen" else 0.39
    finishes[name] = mat
    return mat


def bind(ob, weights):
    groups = defaultdict(list)
    for i, item in enumerate(weights):
        if isinstance(item, str):
            groups[item, 1.0].append(i)
            continue
        top = sorted([(g, float(w)) for g, w in item.items() if w > 0.0001], key=lambda pair: -pair[1])[:4]
        total = sum(w for g, w in top)
        if not total:
            raise ValueError((ob.name, i, item))
        for g, w in top:
            groups[g, round(w / total, 6)].append(i)
    for (g, w), indices in groups.items():
        if g not in rig.data.bones:
            raise KeyError(g)
        vg = ob.vertex_groups.get(g) or ob.vertex_groups.new(name=g)
        vg.add(indices, w, "REPLACE")
    ob.parent = rig
    ob.modifiers.new("Skin", "ARMATURE").object = rig


def finish(ob, mat, stage, colors, uv, overrides=None):
    mesh = ob.data
    mesh.materials.clear()
    mesh.materials.append(profile(mat))
    loops = np.empty(len(mesh.loops), np.int32)
    mesh.loops.foreach_get("vertex_index", loops)
    layer = mesh.uv_layers.new(name="Film")
    coords = np.asarray(uv, dtype=np.float32)[loops]
    if overrides:
        for loop, u in overrides:
            coords[loop, 0] = u
    layer.data.foreach_set("uv", coords.ravel())
    attr = mesh.color_attributes.new(name="Patina", domain="POINT", type="FLOAT_COLOR")
    rgba = np.ones((len(mesh.vertices), 4), np.float32)
    rgba[:, :3] = np.clip(np.asarray(colors), 0, 1)
    if not np.all(np.isfinite(rgba)):
        raise ValueError(ob.name)
    attr.data.foreach_set("color", rgba.ravel())
    mesh.color_attributes.render_color_index = 0
    ob["stage"] = stage
    ob["finish"] = mat
    mesh.update()
    parts.append(ob)
    return ob


class Cast:
    """A set of editable, independently shaded panels, tubes or turned castings."""

    def __init__(self, name, mat, weight, stage=6, smooth=True):
        self.name, self.mat, self.weight, self.stage, self.smooth = name, mat, weight, stage, smooth
        self.coords, self.faces, self.weights, self.colors, self.uv = [], [], [], [], []
        self.overrides = []
        self.loops = 0

    def v(self, p, tex=None, tone=1, wt=None):
        p = V(p)
        i = len(self.coords)
        self.coords.append(p * UNIT)
        f = self.weight if wt is None else wt
        self.weights.append(f(p) if callable(f) else f)
        self.colors.append(tint(tone))
        self.uv.append((p.x / 120 + p.y / 320, p.z / 120) if tex is None else tex)
        return i

    def face(self, *ids):
        self.faces.append(ids)
        self.loops += len(ids)

    def link(self, a, b, repeat=1, reverse=False):
        n = len(a)
        for j in range(n):
            k = (j + 1) % n
            ids = [a[j], a[k], b[k], b[j]]
            if reverse:
                ids.reverse()
            if k == 0 and repeat:
                for i, q in enumerate(ids):
                    if q in (a[0], b[0]):
                        self.overrides.append((self.loops + i, self.uv[q][0] + repeat))
            self.face(*ids)

    def build(self):
        if not self.faces:
            return None
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.coords, [], self.faces)
        data.update()
        if self.smooth:
            data.polygons.foreach_set("use_smooth", np.ones(len(self.faces), dtype=bool))
        ob = bpy.data.objects.new(self.name, data)
        bpy.context.scene.collection.objects.link(ob)
        bind(ob, self.weights)
        return finish(ob, self.mat, self.stage, self.colors, self.uv, self.overrides)

    def tube(
        self,
        path,
        radii,
        sides=7,
        *,
        wt=None,
        paint=1,
        hint=None,
        flat=1,
        twist=0,
        cap=True,
        tile=95,
        uv0=0,
        ripple=0,
    ):
        pts = list(map(V, path))
        if isinstance(radii, (int, float)):
            radii = [radii] * len(pts)
        if len(pts) != len(radii):
            raise ValueError((self.name, len(pts), len(radii)))
        length = 0
        before = None
        last = x = None
        for i, (p, r) in enumerate(zip(pts, radii)):
            axis = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if i:
                length += (p - pts[i - 1]).length
                hint = last.rotation_difference(axis) @ x
            x, y, last = frame(axis, hint)
            t = i / (len(pts) - 1)
            color = paint(t) if callable(paint) else paint
            bone = wt[i] if isinstance(wt, list) else wt
            ring = []
            for k in range(sides):
                u = k / sides
                a = tau * u + twist * t
                h = r * (1 + ripple * cos(a * 3 - 0.33 * t))
                q = p + (x * cos(a) + flat * y * sin(a)) * h
                ring.append(self.v(q, (u + uv0, length / tile), color, bone))
            if before is not None:
                self.link(before, ring)
            elif cap:
                self.face(*reversed(ring))
            before = ring
        if cap:
            self.face(*before)

    def lathe(
        self,
        center,
        axis,
        section,
        n=48,
        *,
        wt=None,
        hint=None,
        repeat=2,
        canvas=140,
        cap=False,
        start=0,
        arc=tau,
        warp=None,
        origin=0,
        reverse=False,
    ):
        # Section has successive axial heights, radii, and optional patina values.
        center = V(center)
        x, y, z = frame(axis, hint)
        h0 = section[0][0]
        before = None
        closed = abs(arc - tau) < 1e-6
        for row, s in enumerate(section):
            h, r = s[:2]
            ring = []
            for i in range(n if closed else n + 1):
                u = i / n
                a = start + u * arc
                rad = r if not warp else warp(a, h, r)
                p = center + h * z + rad * (x * cos(a) + y * sin(a))
                tone = s[2] if len(s) > 2 else 1
                ring.append(self.v(p, (u * repeat + origin, (h - h0) / canvas + row * 0.011), tone, wt))
            if before is not None:
                if closed:
                    self.link(before, ring, repeat, reverse)
                else:
                    for i in range(n):
                        self.face(before[i], before[i + 1], ring[i + 1], ring[i])
            elif cap:
                self.face(*reversed(ring))
            before = ring
        if cap:
            self.face(*before)

    def torus(self, center, axis, rad, width, n=28, sides=6, *, wt=None, tone=1, hint=None, start=0, arc=tau):
        x, y, z = frame(axis, hint)
        before = None
        for k in range(sides + 1):
            b = tau * k / sides
            r = rad + width * cos(b)
            h = width * sin(b)
            ring = []
            for j in range(n + 1):
                a = start + arc * j / n
                ring.append(
                    self.v(V(center) + (x * cos(a) + y * sin(a)) * r + z * h, (j / n, k / sides), tone, wt)
                )
            if before:
                for j in range(n):
                    self.face(before[j], before[j + 1], ring[j + 1], ring[j])
            before = ring

    def rivet(self, p, axis, r, wt=None, n=7, tone=1):
        self.lathe(
            p,
            axis,
            [(-r * 0.36, r * 0.88, 0.5 * tone), (r * 0.37, r, tone * 0.83), (r * 0.73, r * 0.68, tone)],
            n,
            cap=True,
            wt=wt,
            repeat=1,
        )


def cable(m, points, r, sides=5, *, steps=3, **kw):
    path = catmull(points, steps)
    m.tube(path, r, sides, **kw)
    return path
