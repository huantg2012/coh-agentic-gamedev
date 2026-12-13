"""Millimetre-scale lamp metalwork. Blender +Z is up, -Y faces the keeper."""

import itertools
from math import copysign, cos, pi, sin, tau

import bpy
from mathutils import Vector

V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))
DOWN = -Z
AXLE = 124
GLASS_CENTRE = 208
FLAME_BASE = 236


def at(x=0, front=0, h=0):
    return V((x, -front, -h))


def axes(axis, reference=X):
    axis = axis.normalized()
    if abs(axis.dot(reference)) > 0.97:
        reference = Y
    a = (reference - axis.dot(reference) * axis).normalized()
    return a, axis.cross(a), axis


def signpow(x, k):
    return copysign(abs(x) ** k, x)


def span(points):
    dist = [0.0]
    for a, b in itertools.pairwise(points):
        dist.append(dist[-1] + (b - a).length)
    return dist


def cubic(start, segments):
    p = at(*start)
    pts = [p]
    for c, d, end, count in segments:
        a, b, e = at(*c), at(*d), at(*end)
        for i in range(1, count + 1):
            t = i / count
            pts.append(p * (1 - t) ** 3 + 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t * t + e * t**3)
        p = e
    return pts


class Atlas:
    """A strip is as long as its sheet-metal profile in the unfolded blank."""

    def __init__(self):
        self.length = 0.0
        self.lines = []
        self.strips = []

    def strip(self, length, marks=()):
        start = self.length + 2.5
        self.lines.extend((start + a, b) for a, b in marks if b)
        self.strips.append((start, length))
        self.length = start + length + 2.5
        return start


class Part:
    def __init__(self, name, material, atlas=None):
        self.name = name
        self.material = material
        self.atlas = atlas
        self.points = []
        self.faces = []
        self.uv = []
        self.smooth = []

    def vert(self, pt):
        self.points.append(pt)
        return len(self.points) - 1

    def face(self, inds, uv, smooth=True):
        self.faces.append(inds)
        self.uv.extend(uv)
        self.smooth.append(smooth)

    def bridge(self, start, end, uv):
        n = len(start)
        for i in range(n):
            j = (i + 1) % n
            self.face((start[i], start[j], end[j], end[i]), (uv(i, 0), uv(i + 1, 0), uv(i + 1, 1), uv(i, 1)))

    def disk(self, ring, reverse, v=0.5):
        n = len(ring)
        ids = list(reversed(ring)) if reverse else ring
        scale = 0.12
        self.face(
            ids, [(0.5 + cos(i * tau / n) * scale, v + sin(i * tau / n) * scale) for i in range(n)], False
        )

    def bake(self, parent, origin, materials):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple((v - origin) * 0.001) for v in self.points], [], self.faces)
        mesh.polygons.foreach_set("use_smooth", self.smooth)
        mesh.update()
        layer = mesh.uv_layers.new(name="Plate")
        scale = 1 / self.atlas.length if self.atlas else 1
        layer.data.foreach_set("uv", [n for u, v in self.uv for n in (u, v * scale)])
        assert not mesh.validate(verbose=True), self.name
        mesh.materials.append(materials[self.material])
        ob = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(ob)
        ob.parent = parent
        ob.location = origin * 0.001 - parent.location
        return ob

    def spin(self, profile, centre=None, axis=DOWN, n=64, closed=False, caps=False, vmap=None, phase=0):
        """Revolve in drawing order. The third value marks polish (+) or a crease (-)."""
        if centre is None:
            centre = V()
        e, f, ax = axes(axis)
        path = [V(p[:2]) for p in profile]
        if closed:
            path.append(path[0])
        d = span(path)
        turns = 1
        if self.atlas:
            shift = self.atlas.strip(d[-1], [(d[j], k[2]) for j, k in enumerate(profile) if len(k) > 2])
            vmap = [shift + t for t in d]
        elif self.material == "Brass":
            perimeter = tau * max(r for r, h in path)
            turns = max(1, round(perimeter / 110))
            offset = (len(self.faces) * 0.013) % 1
            vmap = [offset + t * turns / perimeter for t in d]
        elif vmap is None:
            vmap = [0.05 + 0.9 * t / d[-1] for t in d]
        rings = []
        for j, (r, h) in enumerate(path):
            if j == len(profile):
                rings.append(rings[0])
            else:
                rings.append(
                    [
                        self.vert(
                            centre
                            + h * ax
                            + r * (e * cos(a * tau / n + phase) + f * sin(a * tau / n + phase))
                        )
                        for a in range(n)
                    ]
                )
            if j:
                self.bridge(rings[-2], rings[-1], lambda k, t, j=j: (k / n * turns, vmap[j - 1 + t]))
        if caps:
            self.disk(rings[0], True, vmap[0])
            self.disk(rings[-1], False, vmap[-1])

    def rim(self, r, h, thickness, centre=None, axis=DOWN, n=64, section=6):
        if centre is None:
            centre = V()
        self.spin(
            [
                (r + thickness * cos(i * tau / section), h + thickness * sin(i * tau / section))
                for i in range(section)
            ],
            centre,
            axis,
            n,
            closed=True,
        )

    def cable(self, pts, r, n=8, squash=1, k=1, cap=True, along=False, u0=0, guide=Y):
        """Rotation-minimising sweep. A pressed pipe uses a rounded oblong section."""
        d = span(pts)
        width = r if isinstance(r, (float, int)) else max(r)
        lengths = tau * width
        if self.atlas:
            offset = self.atlas.strip(lengths, [(lengths * z, 0.35) for z in (0.127, 0.375, 0.637, 0.875)])
            along = True
        elif self.material == "Brass":
            offset = (len(self.faces) * 0.013) % 1
            along = True
        else:
            offset = 0.0
        unit = 390 if self.atlas else 81 if self.material == "Brass" else d[-1]
        section = lengths if self.atlas else lengths / unit if self.material == "Brass" else 1
        rings = []
        e = guide
        for j, p in enumerate(pts):
            ax = (pts[min(j + 1, len(pts) - 1)] - pts[max(0, j - 1)]).normalized()
            if abs(ax.dot(e)) > 0.999:
                e = axes(ax)[0]
            e = (e - e.dot(ax) * ax).normalized()
            f = ax.cross(e)
            rad = r if isinstance(r, (float, int)) else r[j]
            ring = [
                self.vert(
                    p + rad * (e * (signpow(cos(tau * a / n), k) * squash) + f * signpow(sin(tau * a / n), k))
                )
                for a in range(n)
            ]
            rings.append(ring)
            if j:
                if along:
                    self.bridge(
                        rings[-2],
                        ring,
                        lambda i, t, j=j: (u0 + d[j - 1 + t] / unit, offset + i / n * section),
                    )
                else:
                    self.bridge(rings[-2], ring, lambda i, t, j=j: (i / n, d[j - 1 + t] / d[-1]))
        if cap:
            self.disk(rings[0], True, offset + 0.22)
            self.disk(rings[-1], False, offset + 0.22)

    def eyelets(self, r, top, bottom, holes, width, height, thickness=1.56, phase=0.12, alternate=False):
        """Draw the sheet around each aperture, including its turned lip and bore.
        The exterior, the bore and the inside share their actual boundary vertices.
        Neighbouring rectangular sectors also share their two upright edges.
        """
        q = 6
        n = 4 * q
        half = tau * r / (2 * holes)
        hh = (bottom - top) * 0.5
        mid = top + hh
        base = self.atlas.strip(hh * 2 + 4, [(2, 0.39), (2 + hh * 2, 0.71)])
        seam = {}

        def make(radius, a, h):
            p = at(radius * cos(a), radius * sin(a), h)
            key = tuple(round(v, 5) for v in p)
            if key not in seam:
                seam[key] = self.vert(p)
            return seam[key]

        for j in range(holes):
            a = phase + tau * j / holes
            small = alternate and j % 2
            rx = (0.55 if small else 1) * width * 0.5
            ry = (0.64 if small else 1) * height * 0.5
            circles = []
            uvs = []
            # Follow the exterior right down the rounded return into the dark inner wall.
            outline = [
                (r, 0, 0),
                (r, 0.54, 0),
                (r + 0.053, 0.19, 0),
                (r - 0.15, 0, 0),
                (r - thickness + 0.11, 0, 0.29),
                (r - thickness, 0.22, 0.67),
                (r - thickness, 0, 0.89),
            ]
            for row, (radius, raise_rim, shade) in enumerate(outline):
                ring = []
                coords = []
                for i in range(n):
                    t = (i % q) * 2 / q - 1
                    if row == 0 or row == len(outline) - 1:
                        dx, dh = [(t, -1), (1, t), (-t, 1), (-1, -t)][i // q]
                        x = dx * half
                        y = dh * hh
                    else:
                        angle = tau * i / n - 3 * pi / 4
                        x = (rx + raise_rim) * cos(angle)
                        y = (ry + raise_rim) * sin(angle)
                    theta = a + x / r
                    ring.append(make(radius, theta, mid + y))
                    coords.append((theta / tau, base + 2 + hh + y + shade))
                circles.append(ring)
                uvs.append(coords)
                if row:
                    self.bridge(
                        circles[-2], ring, lambda i, t, rows=uvs, index=row: rows[index - 1 + t][i % n]
                    )
            # Thin returns across the upper and lower faces. They tuck under rolled seams.
            for i in list(range(q)) + list(range(2 * q, 3 * q)):
                k = (i + 1) % n
                self.face(
                    [circles[0][k], circles[0][i], circles[-1][i], circles[-1][k]],
                    [uvs[0][k], uvs[0][i], uvs[-1][i], uvs[-1][k]],
                    False,
                )


def empty(name, parent=None, p=None):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.empty_display_size = 0.021
    if parent is not None:
        ob.parent = parent
    if p is not None:
        ob.location = p * 0.001
    return ob


def stud(brass, anchor, axis, r, steps=14):
    # Rounded peened heads sit in a narrow annular washer.
    brass.spin(
        [
            (r * 0.84, -0.34 * r),
            (r, -0.23 * r),
            (r, 0.04 * r),
            (0.89 * r, 0.13 * r),
            (0.78 * r, 0.09 * r),
            (0.7 * r, 0.25 * r),
            (0.4 * r, 0.42 * r),
            (0.19 * r, 0.45 * r),
        ],
        anchor,
        axis,
        n=steps,
        caps=True,
    )


def row(brass, count, r, h, size, tilt, offset=0, steps=14, seat=None):
    for j in range(count):
        a = tau * (j + offset) / count + pi / 2
        direction = at(cos(a), sin(a))
        anchor = direction * r + DOWN * h
        normal = direction * cos(tilt) + Z * sin(tilt)
        if seat is not None:
            seat.spin(
                [
                    (size - 0.55, -0.77),
                    (size + 0.58, -0.31),
                    (size + 0.94, 0.21, 0.29),
                    (size + 0.66, 0.47, -0.8),
                    (size - 0.1, 0.69, -1.0),
                    (size - 0.44, 0.23),
                ],
                anchor,
                normal,
                n=steps,
                closed=True,
            )
            anchor += 0.21 * normal
        stud(brass, anchor, normal, size, steps)
