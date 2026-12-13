"""Baked contact, salt, oxidation, hammered metal and elongated wet fibres.
All pigment and relief are generated from the model's UVs and geometry."""

from math import cos, sin, sqrt, tau

import bpy
import casting as c
import numpy as np
from casting import UNIT, ramp
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree


def smooth(v):
    u = np.clip(v, 0, 1)
    return u * u * (3 - 2 * u)


def paint(code):
    return np.frombuffer(bytes.fromhex(code), dtype=np.uint8).astype(np.float32) / 255


def blend(a, b, t):
    t = np.clip(t, 0.0, 1.0)[:, :, None]
    return (1 - t) * a + t * b


def image(name, data, colour):
    n = data.shape[0]
    slot = bpy.data.images.new("Bearer_" + name, width=n, height=n, alpha=False, float_buffer=False)
    slot.colorspace_settings.name = "sRGB" if colour else "Non-Color"
    block = np.ones((n, n, 4), dtype=np.float32)
    block[:, :, :3] = np.clip(data, 0, 1)
    slot.pixels.foreach_set(block.ravel())
    slot.update()
    slot.pack()
    return slot


def map_set(key, n, seed):
    random = np.random.default_rng(seed)
    v, u = np.indices((n, n), dtype=np.float32) / n

    def noise(nx, ny=None, x=u, y=v):
        ny = ny or nx
        samples = random.uniform(-1.0, 1.0, (ny, nx)).astype(np.float32)
        ax, ay = x * nx, y * ny
        ix, iy = np.floor(ax).astype(np.int32), np.floor(ay).astype(np.int32)
        rx, ry = smooth(ax - ix), smooth(ay - iy)
        a, b = ix % nx, (ix + 1) % nx
        d, e = iy % ny, (iy + 1) % ny
        return (1 - ry) * (samples[d, a] * (1 - rx) + samples[d, b] * rx) + ry * (
            samples[e, a] * (1 - rx) + samples[e, b] * rx
        )

    def field(x=u, y=v):
        return sum(
            amp * noise(f, x=x, y=y)
            for f, amp in [(4, 0.58), (9, 0.43), (19, 0.31), (42, 0.247), (89, 0.183), (136, 0.11)]
        )

    def spike(f, h):
        return np.exp(-np.square(f / h))

    broad = field()
    fine = noise(46) + 0.72 * noise(77) + 0.61 * noise(139)
    grit = noise(n)
    dust = noise(167) * 0.67 + grit * 0.83
    edge = smooth((abs(fine) - 1.19) * 4.52)
    flow = u + noise(4, 3) * 0.019 + noise(19, 8) * 0.005
    line = noise(97, 6, flow, v) * 0.51 + noise(183, 18, flow, v) * 0.35
    rust = field(u + noise(7) * 0.043, v + noise(11) * 0.02) + 0.2 * fine + 0.12 * dust
    rustline = spike(rust - 0.23, 0.089)
    salt = smooth((dust + 0.52 * fine + 0.33 * broad - 1.24) * 2.8)
    wear = smooth((fine + 0.54 * dust - 1.1) * 4.84)
    if key == "Skin":
        # Wet slate and bruised damson over raised, longitudinal fascia.
        sinew = noise(73, 6, flow, v) + 0.41 * line + 0.19 * noise(197, 27)
        membrane = field(u + 0.22 * noise(4), v + 0.21 * noise(3))
        crack = spike(membrane + 0.22 * line, 0.052) * smooth(1.25 * broad + 0.12)
        purple = blend(paint("27222a"), paint("6a5851"), 0.49 + 0.57 * broad + 0.14 * line)
        base = blend(purple, paint("625259"), smooth((rust + 0.24) * 1.4) * 0.27)
        base = blend(base, paint("aea18e"), smooth((sinew - 0.2) * 1.67) * 0.129 + wear * 0.18)
        base = blend(base, paint("271522"), 0.48 * crack)
        base = blend(base, paint("ded3b2"), salt * 0.28)
        base *= 1 + (0.061 * sinew + 0.047 * dust + 0.036 * fine)[:, :, None]
        height = 0.54 * sinew + 0.14 * dust + 0.27 * crack + 0.21 * salt
        rough = 0.461 + 0.118 * broad - 0.087 * line - 0.143 * salt + 0.033 * grit
        metal = 0.063 + 0.03 * dust
    elif key in ("Skirt", "Helm", "Copper", "Tank"):
        # Rivulets of rust follow gravity. Pits have a dark rim and a paler chipped core.
        wash = noise(36, 5, flow, v) + 0.57 * noise(93, 3, flow, v)
        gutter = smooth((wash - 0.73) * 1.6) * smooth((broad + 0.49) * 1.6)
        peel = smooth((rust - 0.17) * 4.7 + 0.14 * gutter + 0.16 * fine)
        bare = smooth((rust - 0.48) * 4.1)
        black = smooth((-rust - 0.4) * 2.8)
        grains = spike(fine - 1.21, 0.19)
        chip = spike(rust - 0.27, 0.062)
        stain = blend(paint("44312e"), paint("a86e47"), 0.48 + 0.42 * fine + 0.36 * wash)
        if key == "Tank":
            # Fragments of blue-green enamel remain between the bare iron scales.
            patina = blend(paint("213437"), paint("728787"), 0.57 + 0.62 * broad + 0.16 * dust)
            verdigris = smooth((noise(11) + 0.41 * grit - 0.67) * 2.83)
            base = blend(patina, paint("78a198"), 0.56 * verdigris)
            base = blend(base, stain, peel)
            base = blend(base, paint("614431"), 0.69 * bare)
            base = blend(base, paint("bb9a76"), 0.44 * chip + 0.19 * wear)
            rough = 0.532 + 0.23 * peel - 0.16 * salt + 0.079 * fine
            metal = 0.48 - 0.25 * peel + 0.31 * chip
        elif key == "Copper":
            base = blend(paint("402931"), paint("a36444"), 0.56 + 0.64 * broad)
            base = blend(base, paint("593325"), peel * 0.62)
            base = blend(base, paint("547775"), black * 0.79)
            base = blend(base, paint("c39d79"), 0.51 * chip + 0.24 * grains)
            rough = 0.434 + 0.21 * peel + 0.14 * black + 0.069 * fine
            metal = 0.77 - 0.21 * peel - 0.22 * black
        elif key == "Helm":
            base = blend(paint("2d2830"), paint("786454"), 0.44 + 0.45 * broad + 0.061 * wash)
            base = blend(base, paint("383c43"), 0.24 + 0.38 * black)
            base = blend(base, stain, 0.46 * peel)
            base = blend(base, paint("90664c"), 0.23 * chip + 0.11 * grains)
            rough = 0.42 + 0.17 * peel + 0.12 * black + 0.07 * fine
            metal = 0.68 - 0.21 * peel + 0.19 * chip
        else:
            # Split plate hems retain a narrow line of exposed, light steel.
            hem = smooth((v - 0.68 + 0.08 * broad + 0.074 * fine) * 3.15)
            rustedge = smooth((rust + 0.46 * hem - 0.416) * 3.46)
            steel = blend(paint("28262d"), paint("676267"), 0.44 + 0.52 * broad + 0.161 * wash)
            base = blend(steel, paint("3f3c44"), black * 0.59)
            base = blend(base, stain, rustedge * (0.61 + 0.29 * hem))
            base = blend(base, paint("aa8355"), 0.31 * chip + 0.16 * grains)
            base = blend(base, paint("aba89f"), 0.45 * wear + 0.52 * salt)
            rough = 0.558 + 0.14 * rustedge - 0.16 * wear + 0.066 * wash
            metal = 0.44 - 0.19 * rustedge + 0.25 * wear
            line *= 2.07
        base = blend(base, paint("38292a"), gutter * 0.46 + edge * 0.37)
        base = blend(base, paint("d4b798"), salt * 0.49)
        base *= 1 + (0.071 * dust + 0.079 * fine + 0.115 * line)[:, :, None]
        height = (
            0.63 * broad
            + 0.28 * line
            + 0.132 * dust
            + 0.111 * fine
            - 0.46 * peel
            + 0.22 * chip
            - 0.38 * edge
            + 0.32 * salt
        )
    elif key == "Rope":
        lay = np.sin((u * 8 + v * 3 + 0.31 * noise(3)) * tau)
        base = blend(paint("3a2b27"), paint("998267"), 0.52 + 0.39 * broad + 0.32 * lay)
        base = blend(base, paint("bbb097"), wear * 0.44 + salt * 0.52)
        base *= 1 + (0.15 * line + 0.14 * grit)[:, :, None]
        height = 0.29 * lay + 0.17 * line + 0.12 * dust
        rough = 0.68 + 0.08 * broad + 0.05 * dust
        metal = 0.05 + 0.03 * grit
    elif key == "Bone":
        base = blend(paint("644733"), paint("d3c29e"), 0.79 + 0.33 * broad + 0.15 * line)
        base = blend(base, paint("e8d9c2"), salt * 0.68 + wear * 0.26)
        base *= 1 + (0.043 * dust + 0.062 * fine + 0.087 * line)[:, :, None]
        height = 0.26 * rustline + 0.31 * line + 0.12 * grit
        rough = 0.52 + 0.14 * rust + 0.069 * line
        metal = 0.057 + 0.02 * grit
    elif key == "Inlay":
        # Internal needles, fracture shadows and sparse satin strata; the dark green
        # comes from the actual section and the distance from the socket.
        stripe = noise(89, 5, u + 0.002 * noise(5), v) + 0.49 * line
        cleavage = noise(14, 5) + 0.14 * noise(35) + 0.08 * noise(68)
        crack = spike(cleavage - 0.34 * line, 0.053) * smooth(0.83 + broad)
        seam = spike(cleavage - 0.08, 0.12) * smooth(0.82 - broad)
        rays = spike(np.sin(tau * (u * 26 + 0.47 * v + 0.018 * noise(12))), 0.17)
        base = blend(paint("929da4"), paint("fbffe3"), 0.54 + 0.47 * stripe + 0.34 * broad)
        base = blend(base, paint("465f5c"), 0.77 * crack + 0.31 * seam)
        base = blend(base, paint("ffffee"), 0.86 * salt + 0.34 * rays)
        height = 0.085 * stripe - 0.11 * seam - 0.27 * crack + 0.067 * grit
        rough = 0.31 + 0.118 * stripe + 0.13 * crack + 0.112 * salt
        metal = 0.245 + 0.126 * line
    elif key == "Lens":
        dx, dy = u - 0.5, v - 0.5
        rho = np.sqrt(dx * dx + dy * dy)
        angle = np.arctan2(dy, dx)
        ray = np.abs(np.cos(angle * 17 + 0.46 * noise(6))) ** 12
        aster = np.abs(np.sin(angle * 4)) ** 56
        scratch = spike(u - 0.61 - 0.34 * dy - 0.12 * noise(4), 0.004)
        base = blend(paint("051b27"), paint("507786"), 0.69 + 0.44 * broad - 0.75 * rho)
        base = blend(base, paint("83d5ef"), (ray * 0.61 + aster * 0.46 + 0.22) * smooth(1.17 - rho * 1.99))
        base = blend(base, paint("d1ecf7"), spike(rho, 0.139) + scratch * 0.67 + salt * 0.83)
        height = 0.077 * grit + 0.092 * scratch
        rough = 0.17 + 0.13 * salt + 0.087 * edge + 0.071 * fine
        metal = 0.44 + 0.11 * broad
    else:
        raise KeyError(key)
    dx = 0.5 * (np.roll(height, 1, 1) - np.roll(height, -1, 1))
    dy = 0.5 * (np.roll(height, 1, 0) - np.roll(height, -1, 0))
    g = np.stack((dx, dy, np.ones_like(dx)), axis=-1)
    norm = 0.5 + 0.5 * g / np.linalg.norm(g, axis=-1, keepdims=True)
    orm = np.stack((np.ones_like(dx), np.clip(rough, 0.136, 0.93), np.clip(metal, 0, 0.91)), axis=-1)
    return (
        image(key + "_Pigment", base, True),
        image(key + "_Relief", norm, False),
        image(key + "_RM", orm, False),
    )


def plug(mat, maps, key):
    tree = mat.node_tree
    p = tree.nodes["Principled BSDF"]
    nodes = []
    for i, texture in enumerate(maps):
        node = tree.nodes.new("ShaderNodeTexImage")
        node.location = (-1011, 478 - 338 * i)
        node.image = texture
        nodes.append(node)
    link = tree.links.new
    link(nodes[0].outputs["Color"], p.inputs["Base Color"])
    normal = tree.nodes.new("ShaderNodeNormalMap")
    normal.location = (-424, 75)
    link(nodes[1].outputs["Color"], normal.inputs["Color"])
    link(normal.outputs["Normal"], p.inputs["Normal"])
    separate = tree.nodes.new("ShaderNodeSeparateColor")
    separate.location = (-408, -193)
    link(nodes[2].outputs["Color"], separate.inputs["Color"])
    link(separate.outputs[1], p.inputs["Roughness"])
    link(separate.outputs[2], p.inputs["Metallic"])
    if key == "Lens":
        link(nodes[0].outputs["Color"], p.inputs["Emission Color"])
        p.inputs["Emission Strength"].default_value = 0.38


def contact(parts, samples):
    # Use the common shell only. In particular, high infection must never shadow the low variant.
    xyz = []
    tri = []
    for ob in parts:
        if ob["finish"] in ("Lens", "Lumen", "Inlay"):
            continue
        start = len(xyz)
        xyz.extend(v.co.copy() for v in ob.data.vertices)
        tri.extend([i + start for i in f.vertices] for f in ob.data.loop_triangles)
    tree = BVHTree.FromPolygons(xyz, tri, all_triangles=True)
    dirs = []
    for i in range(samples):
        h = (i + 0.43) / samples
        r = sqrt(1 - h * h)
        dirs.append(V((r * cos(i * 2.39996), r * sin(i * 2.39996), h)))
    for ob in parts:
        key = ob["finish"]
        if key in ("Lumen", "Lens", "Inlay"):
            continue
        mesh = ob.data
        verts = mesh.vertices
        attr = mesh.color_attributes["Patina"].data
        colours = np.empty((len(verts), 4), np.float32)
        attr.foreach_get("color", colours.ravel())
        reach = UNIT * (39 if key in ("Skin", "Scrim", "Skirt", "Tank") else 23)
        for i, v in enumerate(verts):
            n = v.normal
            q = n.to_track_quat("Z", "Y")
            p = v.co + n * (UNIT * 0.27)
            hits = 0.0
            for ray in dirs:
                dist = tree.ray_cast(p, q @ ray, reach)[3]
                if dist is not None:
                    hits += (1 - dist / reach) ** 1.31
            strength = 1 - 0.814 * hits / samples
            x, _y, z = p / UNIT
            colour = colours[i]
            red = green = blue = strength
            if key == "Skin":
                finger = ramp(abs(x), 115, 153) * ramp(z, 361, 213)
                shin = 0.7 * ramp(z, 257, 132) * ramp(z, 3, 62)
                shadow = 0.44 * ramp(z, 424, 572) * ramp(abs(x), 139, 22)
                red *= 0.797 + 0.47 * finger - 0.31 * shin - shadow
                green *= 0.803 + 0.41 * finger - 0.31 * shin - shadow
                blue *= 0.852 + 0.27 * finger - 0.28 * shin - shadow
            elif key == "Tar":
                red *= 0.19
                green *= 0.17
                blue *= 0.16
            elif key == "Scrim":
                red *= 0.61
                green *= 0.57
                blue *= 0.54
            elif key in ("Nail", "Shell", "Ivory"):
                k = {"Nail": 0.85, "Shell": 0.457, "Ivory": 1.02}[key]
                red *= k
                green *= k
                blue *= k
            elif key == "Rivet":
                red *= 0.78
                green *= 0.72
                blue *= 0.68
            colours[i] = (min(1, colour[0] * red), min(1, colour[1] * green), min(1, colour[2] * blue), 1.0)
        attr.foreach_set("color", colours.ravel())
    print("Contact", len(xyz), "points", len(tri), "triangles", samples, "samples", flush=True)


def prepare(low=False):
    families = {
        "Skin": "Skin",
        "Skirt": "Skirt",
        "Scrim": "Skirt",
        "Tank": "Tank",
        "Copper": "Copper",
        "Helm": "Helm",
        "Tar": "Rope",
        "Rope": "Rope",
        "Hem": "Rope",
        "Nail": "Bone",
        "Shell": "Bone",
        "Ivory": "Bone",
        "Lens": "Lens",
        "Inlay": "Inlay",
    }
    sizes = {
        "Skin": 512,
        "Skirt": 512,
        "Tank": 512,
        "Copper": 256,
        "Helm": 384,
        "Rope": 128,
        "Bone": 192,
        "Lens": 192,
        "Inlay": 256,
    }
    maps = {}
    for key, mat in c.finishes.items():
        family = families.get(key)
        if family:
            if family not in maps:
                n = sizes[family]
                maps[family] = map_set(family, max(96, n // 2) if low else n, 7001 + sum(map(ord, family)))
            plug(mat, maps[family], key)
    contact(c.parts, 6 if low else 15)


def show_colour():
    """Only for authoring in Blender. glTF consumes the vertex attribute directly."""
    for key, mat in c.finishes.items():
        if key in ["Clay", "Lumen"]:
            continue
        tree = mat.node_tree
        p = tree.nodes["Principled BSDF"]
        base = p.inputs["Base Color"]
        source = base.links[0].from_socket if base.is_linked else None
        attr = tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Patina"
        attr.location = (-951, 747)
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1.0
        mix.location = (-431, 496)
        if source:
            tree.links.new(source, mix.inputs[1])
        else:
            mix.inputs[1].default_value = base.default_value
        tree.links.new(attr.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], base)
