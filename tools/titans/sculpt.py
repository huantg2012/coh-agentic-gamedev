"""Sculpting tools for the three illustrated field giants.

Work directly on the painted elevations: x is distance from the front centre
line, y is measured down the sheet, z is the horizontal position in profile.
A right-handed conversion to Blender metres happens once on export.
"""

from collections import defaultdict
from math import cos, exp, pi, sin, tau
from random import Random

import bpy
import numpy as np
from mathutils import Matrix, Quaternion
from mathutils import Vector as V

X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
BASIS = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))


def lin(hex_rgb):
    def srgb(q):
        q /= 255
        return q / 12.92 if q <= 0.04045 else ((q + 0.055) / 1.055) ** 2.4

    return V(tuple(srgb((hex_rgb >> shift) & 255) for shift in (16, 8, 0)))


def ramp(t, a, b):
    t = min(1.0, max(0.0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


def span(a, b, amount):
    amount = min(1.0, max(0.0, amount))
    if amount < 0.001:
        return a
    if amount > 0.999:
        return b
    return ((a, 1 - amount), (b, amount))


def spline(keys, steps=3):
    """Catmull-Rom interpolation for both centreline and section radii."""
    if steps == 1:
        return [list(k) for k in keys]
    out = []
    for j in range(len(keys) - 1):
        a, b, c, d = keys[max(0, j - 1)], keys[j], keys[j + 1], keys[min(len(keys) - 1, j + 2)]
        for i in range(steps):
            u = i / steps
            out.append(
                [
                    b[k]
                    + u
                    * 0.5
                    * (
                        c[k]
                        - a[k]
                        + u * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + u * (3 * (b[k] - c[k]) + d[k] - a[k]))
                    )
                    for k in range(len(b))
                ]
            )
    return out + [list(keys[-1])]


class Part:
    def __init__(self, name, finish, joint, seed):
        self.name, self.finish, self.joint = name, finish, joint
        self.pts, self.faces, self.colors, self.smooth, self.links = [], [], [], [], []
        self.rand = Random(seed).random
        self.tiles = []

    def point(self, p, color, tint=1.0, joint=None):
        p = V(p)
        self.pts.append(p)
        self.colors.append((lin(color) if isinstance(color, int) else color) * tint)
        joint = joint or self.joint
        self.links.append(joint(p) if callable(joint) else joint)
        return len(self.pts) - 1

    def face(self, indices, smooth=False, reverse=False):
        self.faces.append(tuple(reversed(indices)) if reverse else tuple(indices))
        self.smooth.append(smooth)

    def panel(self, points, color, joint=None, smooth=False):
        self.face([self.point(p, color, joint=joint) for p in points], smooth)

    def join(self, prev, row, smooth=True, reverse=False, close=True):
        for i in range(len(row) if close else len(row) - 1):
            j = (i + 1) % len(row)
            self.face((prev[i], prev[j], row[j], row[i]), smooth, reverse)

    def rings(self, rows, smooth=True, reverse=False, seal=True, close=True):
        for i in range(1, len(rows)):
            self.join(rows[i - 1], rows[i], smooth, reverse, close)
        if seal:
            self.face(rows[0], False, not reverse)
            self.face(rows[-1], False, reverse)

    def tube(
        self,
        path,
        color,
        sides=8,
        steps=2,
        *,
        joint=None,
        up=X,
        smooth=True,
        grain=0.06,
        twist=0,
        facets=0,
        cap=True,
        tint=None,
    ):
        # Parallel transport holds the wide face of a curved horn or fin
        # consistently on one side, even where its main axis changes.
        keys = [(*q[:4], q[4] if len(q) > 4 else q[3]) for q in path]
        curve = spline(keys, steps)
        pos = [V(k[:3]) for k in curve]
        axis = V(up)
        base = lin(color) if isinstance(color, int) else color
        rows = []
        for j, (p, q) in enumerate(zip(pos, curve)):
            along = (pos[min(len(pos) - 1, j + 1)] - pos[max(0, j - 1)]).normalized()
            if along.length < 0.01:
                along = (p - pos[j - 1]).normalized()
            if abs(along.dot(axis)) > 0.985:
                axis = Y if abs(along.dot(Y)) < 0.95 else Z
            v = along.cross(axis).normalized()
            axis = v.cross(along).normalized()
            t = j / (len(pos) - 1)
            row = []
            for k in range(sides):
                a = k * tau / sides + twist * t
                f = 1 + facets * (self.rand() - 0.5)
                r = p + f * (axis * cos(a) * max(0.025, q[3]) + v * sin(a) * max(0.025, q[4]))
                variation = 1 + grain * (self.rand() - 0.5)
                col = tint(t, a, base) if tint else base
                row.append(self.point(r, col, variation, joint))
            rows.append(row)
        self.rings(rows, smooth, seal=cap)

    def rod(self, a, b, r, c, end=None, sides=6, joint=None, **opts):
        self.tube([(*a, r), (*b, r if end is None else end)], c, sides, 1, joint=joint, **opts)

    def oval(self, p, size, c, n=10, *, joint=None, smooth=True, grain=0.06, facets=0, dirs=(X, Y, Z)):
        x, y, z = dirs
        a, b, d = size
        rings = []
        base = lin(c) if isinstance(c, int) else c
        lon = max(4, round(n * 0.58))
        for i in range(lon + 1):
            u = pi * (i / lon - 0.5) * 0.995
            row = []
            for j in range(n):
                theta = tau * j / n
                v = x * (a * cos(u) * cos(theta)) + y * (b * cos(u) * sin(theta)) + z * (d * sin(u))
                row.append(
                    self.point(
                        V(p) + v * (1 + facets * (self.rand() - 0.5)),
                        base,
                        1 + grain * (self.rand() - 0.5),
                        joint,
                    )
                )
            rings.append(row)
        self.rings(rings, smooth, reverse=x.cross(y).dot(z) < 0)

    def torus(self, p, u, v, r, c, n=28, sides=6, joint=None, arc=(0, tau), **opts):
        u, v = V(u), V(v)
        pts = [
            (*(V(p) + u * cos(t) + v * sin(t)), r)
            for t in (arc[0] + i * (arc[1] - arc[0]) / n for i in range(n + 1))
        ]
        self.tube(pts, c, sides, 1, joint=joint, up=u.cross(v).normalized(), cap=arc != (0, tau), **opts)

    def tile(self, first, corners):
        # Each brick has one exposed quadrilateral at long distance.
        # The order also determines the outward normal of the replacement.
        self.tiles.append((first, len(self.pts), corners))

    def block(self, p, axes, c, bevel=0.075, joint=None, *, tile=False):
        # Half-axes describe an oriented box. Two inset edge loops catch
        # a narrow highlight on every strap, seam and chipped brick.
        u, v, w = (V(a) for a in axes)
        radius = min(u.length, v.length, w.length) * bevel
        x, y, z = (min(0.32, radius / max(0.01, a.length)) for a in (u, v, w))
        corners = [
            (1 - x, 1),
            (-1 + x, 1),
            (-1, 1 - y),
            (-1, -1 + y),
            (-1 + x, -1),
            (1 - x, -1),
            (1, -1 + y),
            (1, 1 - y),
        ]
        rows = []
        for t, k, shade in [(-1, 1, 0.86), (-1 + z, 0, 1), (1 - z, 0, 1), (1, 1, 1.04)]:
            rows.append(
                [
                    self.point(V(p) + u * a * (1 - x * k) + v * b * (1 - y * k) + w * t, c, shade, joint)
                    for a, b in corners
                ]
            )
        reverse = u.cross(v).dot(w) < 0
        self.rings(rows, False, reverse=reverse)
        if tile:
            outer = rows[-1][::2]
            inner = rows[0][::2]
            self.tile(rows[0][0], outer[::-1] + inner[::-1] if reverse else outer + inner)

    def leaf(self, path, widths, direction, color, *, joint=None, steps=2, thickness=0.22, vein=1.32):
        # A convex, two-sided blade with a raised central ridge.
        path = spline([(*p, w) for p, w in zip(path, widths)], steps)
        rows = []
        pts = [V(a[:3]) for a in path]
        for i, p in enumerate(pts):
            tangent = (pts[min(i + 1, len(pts) - 1)] - pts[max(0, i - 1)]).normalized()
            n = tangent.cross(V(direction)).normalized()
            u = n.cross(tangent).normalized()
            w = max(0.06, path[i][3])
            rows.append(
                [
                    self.point(p + u * (x * w) + n * (y * w * thickness), color, t, joint)
                    for x, y, t in [(1, 0, 0.75), (0, 1, vein), (-1, 0, 0.93), (0, -1, 0.55)]
                ]
            )
        self.rings(rows, False)

    def ellipsoid_loft(
        self,
        sections,
        c,
        *,
        axis="z",
        n=28,
        steps=3,
        contour=None,
        tone=None,
        joint=None,
        smooth=True,
        closed=True,
    ):
        # Z-series = (profile x, vertical centre, half width, half height).
        # Y-series = (height down, profile centre, half width, half depth).
        keys = spline(sections, steps)
        rows = []
        for i, (a, b, w, h) in enumerate(keys):
            t = i / (len(keys) - 1)
            row = []
            for j in range(n):
                u = j * tau / n
                x, y = max(0.05, w) * cos(u), max(0.05, h) * sin(u)
                p = V((x, b + y, a)) if axis == "z" else V((x, a, b + y))
                if contour:
                    p = contour(p, t, u)
                row.append(
                    self.point(p, tone(p, t, u) if tone else c, 1 + (self.rand() - 0.5) * 0.048, joint)
                )
            rows.append(row)
        self.rings(rows, smooth, reverse=(axis == "y") != (keys[0][0] > keys[-1][0]), seal=closed)


class Model:
    def __init__(self, kind, title, oy, oz, metres, front, rear):
        self.kind, self.title = kind, title
        self.oy, self.oz, self.metres = oy, oz, metres
        self.front, self.rear = front, rear
        self.parts, self.bones = [], {}
        self.bone("Root", (0, oy, oz), (0, oy - 65, oz), None)

    def part(self, title, finish="skin", joint="Root"):
        obj = Part(title, finish, joint, len(self.parts) + 430)
        self.parts.append(obj)
        return obj

    def bone(self, name, head, tail, parent="Root"):
        assert name not in self.bones and (not parent or parent in self.bones)
        self.bones[name] = (head, tail, parent)
        return name

    def world(self, point):
        return BASIS @ (V(point) - V((0, self.oy, self.oz))) * self.metres

    def add_references(self, paths):
        pages = bpy.data.collections.new("依据 · 逐张开启以对齐正交视口")
        bpy.context.scene.collection.children.link(pages)
        art, sheet = (bpy.data.images.load(str(path)) for path in paths)
        for image in (art, sheet):
            image.pack()
        for name, image, mid, axis in [
            ("01  场景原画", art, art.size[0] / 2, 0),
            ("02  正视", sheet, self.front, 0),
            ("03  右视", sheet, self.oz, 1),
            ("04  背视", sheet, self.rear, 2),
        ]:
            ob = bpy.data.objects.new(name, None)
            pages.objects.link(ob)
            ob.empty_display_type = "IMAGE"
            ob.data = image
            ob.empty_display_size = image.size[0] * self.metres
            ob.color[3] = 0.72
            ob.use_empty_image_alpha = True
            ob.empty_image_depth = "BACK"
            ob.rotation_mode = "QUATERNION"
            turn = Quaternion(Z, axis * pi / 2)
            ob.rotation_quaternion = turn @ Quaternion(X, pi / 2)
            ob.location = turn @ V((image.size[0] / 2 - mid, 0, self.oy - image.size[1] / 2)) * self.metres
            ob.hide_render = True
            ob.hide_set(True)


class Movement:
    def __init__(self):
        self.rotation = {}
        self.offset = {}

    def bend(self, name, x=0, y=0, z=0):
        # Angles in degrees about the sheet's lateral, down and rear axes.
        self.rotation[name] = (
            Quaternion(BASIS @ X, x * pi / 180)
            @ Quaternion(BASIS @ Y, y * pi / 180)
            @ Quaternion(BASIS @ Z, z * pi / 180)
        )

    def move(self, name, x=0, y=0, z=0):
        self.offset[name] = BASIS @ V((x, y, z))


def sculpt(model):
    result = []
    grey = bpy.data.materials.new("Clay")
    grey.diffuse_color = (0.61, 0.60, 0.58, 1)
    grey.roughness = 0.76
    for part in model.parts:
        assert part.pts and part.faces, part.name
        mesh = bpy.data.meshes.new(part.name)
        mesh.from_pydata([model.world(p) for p in part.pts], [], part.faces)
        mesh.polygons.foreach_set("use_smooth", np.asarray(part.smooth, dtype=bool))
        if part.tiles:
            # A temporary attribute is consumed offline when packing the
            # two index streams. It never reaches the WebGL vertex shader.
            marker = np.zeros(len(part.pts), dtype=np.float32)
            for tile, (start, end, corners) in enumerate(part.tiles):
                assert len(corners) == len(part.tiles[0][2])
                marker[start:end] = -1
                for i, v in enumerate(corners):
                    marker[v] = 1 + len(corners) * tile + i
            tags = mesh.attributes.new(name="_COH_TILE", type="FLOAT", domain="POINT")
            tags.data.foreach_set("value", marker)
        mesh.update()
        ob = bpy.data.objects.new(part.name, mesh)
        bpy.context.collection.objects.link(ob)
        mesh.materials.append(grey)
        result.append(ob)
    return result


def bind(model, meshes):
    arm = bpy.data.armatures.new(model.kind + " skeleton")
    arm.display_type = "STICK"
    rig = bpy.data.objects.new("Rig", arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail, parent) in model.bones.items():
        b = arm.edit_bones.new(name)
        b.head, b.tail = model.world(head), model.world(tail)
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for ob, part in zip(meshes, model.parts):
        by_group = defaultdict(lambda: defaultdict(list))
        for i, value in enumerate(part.links):
            for key, weight in ((value, 1.0),) if isinstance(value, str) else value:
                assert key in model.bones, key
                by_group[key][round(weight, 4)].append(i)
        for name, weights in by_group.items():
            group = ob.vertex_groups.new(name=name)
            for w, indices in weights.items():
                group.add(indices, w, "REPLACE")
        mod = ob.modifiers.new("Deform", "ARMATURE")
        mod.object = rig
        ob.parent = rig
    return rig


def animate(model, arm, wind, spacing, player):
    fps = 30
    scene = bpy.context.scene
    scene.render.fps = fps
    rest = {bone.name: bone.matrix_local.to_quaternion() for bone in arm.data.bones}
    actions = []
    last = wind + 2 * spacing
    for name, seconds in [("Patrol", 8), ("Strike", last + 2)]:
        tracks = defaultdict(list)
        frames = np.arange(1, round(seconds * fps) + 2)
        for i in range(len(frames)):
            t = i / fps
            u = t - 0.6
            power = hit = 0
            if name == "Strike":
                power = ramp(u, 0, wind) * (1 - ramp(u, last, last + 0.72))
                # Short anticipatory recoil, then damped return. Resolve all
                # three foundry beats against the clock in the game data.
                for beat in [wind] if not spacing else [wind, wind + spacing, last]:
                    age = u - beat
                    hit += ramp(age, -0.19, 0.032) * exp(-max(0, age - 0.032) * 5.5)
            pose = Movement()
            player(pose, t * tau / 8, power, hit)
            for bone, rotation in pose.rotation.items():
                track = tracks[bone, "rotation_quaternion"]
                q = rest[bone].inverted() @ rotation @ rest[bone]
                if track and q.dot(track[-1]) < 0:
                    q.negate()
                track.append(q)
            for bone, v in pose.offset.items():
                tracks[bone, "location"].append(rest[bone].inverted() @ v * model.metres)
        action = bpy.data.actions.new(name)
        action.use_fake_user = True
        arm.animation_data_create().action = action
        actions.append(action)
        for (bone, key), points in tracks.items():
            assert len(points) == len(frames)
            path = arm.pose.bones[bone].path_from_id(key)
            for index, values in enumerate(zip(*points)):
                curve = action.fcurve_ensure_for_datablock(arm, path, index=index, group_name=bone)
                curve.keyframe_points.add(len(frames))
                curve.keyframe_points.foreach_set(
                    "co", np.column_stack((frames, values)).astype(np.float32).ravel()
                )
                curve.keyframe_points.foreach_set("interpolation", np.ones(len(frames), dtype=np.int32))
                curve.update()
        action.use_frame_range = True
        action.frame_start = 1
        action.frame_end = len(frames)
        arm.animation_data.action = None
    arm.animation_data.action = actions[0]
    scene.frame_start, scene.frame_end = 1, int(actions[0].frame_end)
    scene.frame_set(1)
    bpy.context.view_layer.update()


def export(path, meshes, rig=None, animated=False, finished=False):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in meshes:
        ob.select_set(True)
    if rig:
        rig.select_set(True)
        rig.data.pose_position = "POSE" if animated else "REST"
    bpy.context.scene.frame_set(1)
    bpy.context.view_layer.update()
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_skins=rig is not None,
        export_animations=animated,
        export_animation_mode="ACTIONS",
        export_frame_range=False,
        export_anim_slide_to_zero=True,
        export_texcoords=finished,
        export_attributes=finished,
        export_vertex_color="ACTIVE" if finished else "NONE",
        export_image_format="AUTO",
        export_copyright="The Last Lamplighter | Rift Titans",
    )
    print("EXPORTED", path, path.stat().st_size, flush=True)
