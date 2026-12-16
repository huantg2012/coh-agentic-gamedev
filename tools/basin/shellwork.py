"""Mantle growth, rigging, wet kelp and pierced membrane. Z up, -Y forward."""

from math import sin, cos, pi, tau
from forming import tone, rand, X, Y, Z, V, frame

BONE = "dcc9ad"
FLAX = "967452"
PITCH = "332832"


def mix_col(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(tone(a), tone(b)))


def circ(center, u, v, r, n=32):
    return [center + (u * cos(tau * i / n) + v * sin(tau * i / n)) * r for i in range(n + 1)]


def ring(g, center, u, v, r, size, tint, bone=None, n=28, sides=6):
    g.tube(circ(center, u, v, r, n), size, tint, sides, bone, False)


def barnacle(g, p, normal, r, bone=None, n=7):
    norm = V(normal).normalized()
    x, y = frame(norm)
    t = rand() * tau
    rim = [cos(t + tau * i / n) * x + sin(t + tau * i / n) * y for i in range(n)]
    rough = [rand() - 0.5 for i in rim]
    prev = None
    for k, (width, height, c) in enumerate(
        (
            (1.12, -0.23, "544138"),
            (0.67, 0.88, "ac9480"),
            (0.61, 1.17, "e3d2b8"),
            (0.36, 1.11, "d2b797"),
            (0.31, 0.38, "271e25"),
        )
    ):
        row = []
        for i, dir in enumerate(rim):
            q = p + r * (dir * (width + rough[i] * 0.13) + norm * (height + rough[i] * 0.32))
            row.append(g.point(q, tone(c, 0.88 + 0.41 * rough[i]), None, bone))
        if k:
            g.join(prev, row)
        prev = row
    g.facet(*prev)


def colony(g, p, normal, r, bone=None, num=6):
    x, y = frame(normal)
    barnacle(g, p, normal, r, bone, 9)
    for i in range(num):
        a = tau * i / num + rand() * 0.36
        u = cos(a) * x + sin(a) * y
        q = p + u * r * (0.81 + rand() * 0.69)
        barnacle(g, q, V(normal) + u * 0.51, r * (0.33 + 0.53 * rand()), bone, 6)


def cable(g, path, r, col=FLAX, bones=None, n=3):
    # Countertwisted hemp strands, sharing a transported axis through bends.
    g.tube(path, r * 0.79, tone(col, 0.46), 6, bones)
    for i in range(n):
        curve = []
        uv = None
        for j, p in enumerate(path):
            axis = (path[min(j + 1, len(path) - 1)] - path[max(0, j - 1)]).normalized()
            if uv is None or abs(axis.dot(uv)) > 0.97:
                uv = frame(axis)[0]
            v = axis.cross(uv).normalized()
            uv = v.cross(axis).normalized()
            a = tau * i / n + 1.23 * j
            curve.append(p + (cos(a) * uv + sin(a) * v) * r * 0.62)
        g.tube(curve, r * 0.47, tone(col, 0.73 + 0.25 * i), 4, bones)


def arc(a, b, sag, n=12, axis=Z):
    return [a.lerp(b, i / n) - axis * (4 * sag * (i / n) * (1.0 - i / n)) for i in range(n + 1)]


def tassel(g, p, length, width, col, bone=None, wind=Y, n=7):
    phase = rand() * tau
    last = []
    for i in range(n + 1):
        v = i / n
        q = p - Z * (length * v) + wind * (length * 0.14 * v) + X * (width * 0.78 * sin(phase + v * 5) * v)
        side = (
            (X * cos(phase + v * 2.63) + Y * sin(phase + v * 2.63))
            * width
            * (1 - 0.93 * v)
            * (0.54 + rand() * 0.6)
        )
        row = [g.point(q + side * k, tone(col, 0.49 + 0.68 * rand()), None, bone) for k in [-1, 1]]
        if i:
            g.join(last, row, False)
        last = row


def wave(
    g, start, direction, side, width, rise, hook, depth, phase, base="723942", bone=None, n=32, layers=13
):
    up = V(direction).normalized()
    lateral = V(side).normalized()
    front = up.cross(lateral).normalized()
    if front.z < -0.8 or front.y > 0.01:
        front = -front
    lateral = front.cross(up).normalized()

    def pos(u, t, skin=0):
        a = u * pi
        rib = 0.56 * cos(6 * a + phase) + 0.24 * cos(11 * a + phase) + 0.14 * sin(17 * a)
        edge = 0.069 * rib + 0.062 * sin(3 * a + phase) + 0.021 * cos(11 * a)
        v = t * (1.0 - 0.24 * u * u + edge)
        f = 0.18 + 0.97 * t - 0.26 * t**4
        x = width * f * (u + 0.13 * sin(3 * v + phase))
        h = rise * (sin(v * 1.63) - 0.14 * v**6 + edge * t * 0.63)
        curl = hook * (1.1 * v**3 - 0.3 * sin(pi * v)) + 0.21 * width * u * u * f
        ridge = depth * ((0.34 * rib + 0.09 * sin(29 * v)) * t - skin * (1.0 - t * t * 0.78))
        return start + x * lateral + h * up + front * (curl + ridge)

    rings = []
    for skin in range(2):
        rows = []
        for j in range(layers + 1):
            row = []
            for i in range(n + 1):
                t = j / layers
                u = 2 * i / n - 1
                c = mix_col(
                    base if not skin else "716659",
                    BONE,
                    min(1.0, 0.21 * t + 0.69 * t**4 + 0.44 * abs(u) ** 3 + 0.38 * skin),
                )
                c = tone(c, 0.57 + 0.63 * t + 0.26 * cos(u * pi * 6 + phase) + 0.13 * rand())
                row.append(g.point(pos(u, t, skin), c, (u * 0.46, t * 1.41), bone))
            if j:
                g.join(rows[-1], row, False, not skin)
            rows.append(row)
        rings.append(rows)
    g.join(rings[0][-1], rings[1][-1], False)
    for i in (0, n):
        g.join([row[i] for row in rings[0]], [row[i] for row in rings[1]], False, i == 0)
    for k in range(3):
        last = []
        for i in range(n + 1):
            u = 2 * i / n - 1
            t = 1 - 0.109 * k - 0.061 * cos(u * 7 + phase) ** 2
            a = pos(u, t - 0.15, 1)
            b = pos(u, t, 1.15) - front * depth * rand() * 0.26 + up * (depth * (rand() - 0.27) * 0.29)
            row = [
                g.point(a, "64433b", None, bone),
                g.point(b, tone("d9c7ad", 0.86 + rand() * 0.41), None, bone),
            ]
            if last:
                g.join(last, row, False)
            last = row
    return pos


def film(g, edge, a, b, c, col="b66769", bone=None, n=14, down=Z):
    # Triangular pulled corner. A set of continuous cords remains even
    # where the wet sheet splits. Both sides have genuine open tears.
    def place(u, v):
        p = a.lerp(b.lerp(c, v), u)
        return (
            p - down * ((b - c).length * 0.34 * (1.0 - u) * u) - Y * (0.012 * sin(3.14 * u) * cos(pi * v))
        )

    holes = [(0.24 + 0.65 * rand(), 0.06 + 0.83 * rand(), 0.043 + 0.13 * rand()) for _ in range(14)]
    prev = []
    for j in range(n + 1):
        u = j / n
        row = []
        for i in range(n + 1):
            v = i / n
            at = place(u, v)
            d = min((((u - x) ** 2 + (v - y) ** 2) ** 0.5 - r) for x, y, r in holes)
            c0 = tone(col, 0.52 + 0.43 * rand() + 0.34 * (d < 0.021))
            row.append(g.point(at, c0, (u, v), bone))
            if j and i and (d > -0.022 or i in (1, n) or j == n):
                g.facet(prev[i - 1], prev[i], row[i], row[i - 1])
        prev = row
    for u in (0, 1):
        edge.tube([place(k / n, u) for k in range(n + 1)], 0.0026, col, 4, bone)
    edge.tube([b, c], 0.0017, "c0877c", 4, bone)
