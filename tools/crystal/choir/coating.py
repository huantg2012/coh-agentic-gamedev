"""Seamless warp, lamellar shell, salt corrosion and resin; no art-image inputs."""

from mathutils.bvhtree import BVHTree
import bpy
import numpy as np
from math import sin, cos, sqrt, tau
from mathutils import Vector as V
from forge import parts, surfaces

random = np.random.default_rng(701)
N = 384
y, x = np.mgrid[0:N, 0:N] / N


def field(width, height=None):
    height = height or width
    seeds = random.standard_normal((height, width))
    col, row = np.floor(width * x).astype(int), np.floor(height * y).astype(int)
    tx, ty = width * x - col, height * y - row
    tx *= tx * (3 - 2 * tx)
    ty *= ty * (3 - 2 * ty)
    c2, r2 = (col + 1) % width, (row + 1) % height
    return (1 - ty) * ((1 - tx) * seeds[row, col] + tx * seeds[row, c2]) + ty * (
        (1 - tx) * seeds[r2, col] + tx * seeds[r2, c2]
    )


def step(lo, hi, vals):
    t = np.clip((vals - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, f):
    t = np.clip(f, 0.0, 1.0)[:, :, None]
    return a * (1 - t) + b * t


def color(hexcode):
    return np.array(list(bytes.fromhex(hexcode)), dtype=np.float32) / 255.0


def tile(title, values, raw=False):
    bitmap = bpy.data.images.new(title, width=N, height=N, alpha=False, float_buffer=False)
    if raw:
        bitmap.colorspace_settings.name = "Non-Color"
    data = np.ones((N, N, 4), np.float32)
    data[:, :, :3] = np.clip(values, 0.0, 1.0)
    bitmap.pixels.foreach_set(data.ravel())
    bitmap.update()
    bitmap.pack()
    return bitmap


def tiles(kind):
    wash, blotch, patch, grain, salt = [field(i) for i in (5, 14, 33, 106, N)]
    small = field(171, 86)
    warp = field(8, 6) * 0.0028
    u = x + warp
    v = y + field(11, 15) * 0.0024
    relic = 0.34 * wash + 0.47 * blotch + 0.59 * patch + 0.51 * grain + 0.49 * salt
    pepper = step(1.69, 2.25, relic)
    hole = step(1.20, 1.67, 0.21 * wash + 0.46 * blotch + 0.55 * patch + 0.28 * grain + 0.23 * small)
    scar = step(1.07, 1.57, 0.7 * field(19, 113) + 0.34 * salt + 0.31 * grain)
    pit = step(0.23, 0.015, np.abs(0.49 * patch + 0.17 * blotch + 0.116 * grain + 0.05 * salt - 0.65))
    base = 0.867 + 0.041 * wash + 0.049 * blotch + 0.044 * patch + 0.064 * grain + 0.059 * salt
    metal = np.zeros_like(x)
    light = None
    if kind == "Tattered silk":
        warp = np.sin(tau * (u * 128 + 18 * warp))
        weft = np.cos(tau * v * 147)
        nap = 0.44 * field(134, 16) + 0.32 * field(167, 7)
        satin = np.sin(tau * (87 * u - 132 * v))
        gilding = step(0.95, 1.75, relic + 0.34 * field(111, 15) + 0.14 * satin)
        stains = step(0.34, 1.63, 0.73 * wash - 0.58 * blotch + 0.42 * patch)
        grey = base + 0.054 * nap + 0.091 * warp + 0.036 * weft + 0.057 * satin + 0.06 * salt - 0.28 * hole
        pigment = mix(color("c3c9df"), color("cca27b"), stains + 0.13 * salt) * grey[:, :, None]
        pigment = mix(
            pigment, color("80a8a1"), step(1.1, 2.3, 0.73 * blotch - 0.47 * patch + 0.58 * grain) * 0.66
        )
        pigment = mix(pigment, color("ffecc7"), 0.68 * gilding + 0.33 * scar + 0.75 * pepper)
        # Old gilt survives as crusts and small islands in the warp.
        flecks = step(
            1.55, 1.91, 0.58 * patch + 0.49 * field(47, 28) + 0.69 * small + 0.49 * grain + 0.25 * salt
        )
        pigment = mix(pigment, color("ffd488"), flecks)
        relief = (
            0.23 * warp + 0.21 * weft + 0.12 * satin + 0.25 * grain + 0.09 * salt + 0.32 * nap + 0.27 * patch
        )
        relief += 0.15 * scar - 0.27 * hole - 0.2 * pepper
        rough = 0.77 + 0.073 * wash + 0.056 * grain + 0.034 * salt - 0.19 * gilding - 0.16 * stains
        metal = 0.11 * gilding + 0.34 * flecks
    elif kind in ("Opal", "Ossuary"):
        shell = kind == "Opal"
        linear = field(81, 13 if shell else 32)
        waves = np.sin(tau * ((u * 163 + v * 6) if shell else (u * 9 + v * 95)))
        tint = step(-0.44, 1.16, 0.44 * wash + 0.46 * blotch + 0.33 * patch)
        oxide = step(0.95, 1.53, 0.53 * wash + 0.66 * patch + 0.35 * grain + 0.39 * salt)
        tone = (
            base + 0.087 * linear + 0.039 * waves + 0.046 * small - 0.57 * hole - 0.45 * pepper - 0.22 * pit
        )
        pigment = mix(color("e2f0ff" if shell else "d9e0ec"), color("ffcd99" if shell else "ffdfb2"), tint)
        pigment *= tone[:, :, None]
        pigment = mix(pigment, color("714729"), oxide * 0.47)
        pigment = mix(pigment, color("efdcba"), 0.48 * scar + 0.31 * pit)
        relief = (
            0.33 * grain
            + 0.09 * salt
            + 0.26 * linear
            + 0.17 * waves
            - 0.67 * hole
            - 0.31 * scar
            - 0.59 * pepper
            - 0.51 * pit
        )
        relief *= 0.49 if shell else 0.85
        rough = 0.38 + 0.084 * grain + 0.068 * small + 0.25 * oxide + 0.16 * pepper + 0.06 * wash
        if not shell:
            # Longitudinal, broken lantern glow behind the belly of each pipe.
            band = step(0.12, 0.31, x) * (1 - step(0.326, 0.465, x))
            band += 0.42 * step(0.584, 0.69, x) * (1 - step(0.72, 0.823, x))
            end = step(0.09, 0.33, y) * (1 - step(0.61, 0.9, y))
            fissure = step(0.64, 1.05, patch * 0.62 + blotch * 0.49 + grain * 0.28 + wash * 0.35)
            pulse = (0.022 + 0.134 * step(-0.9, 1.4, relic) + 0.65 * fissure + 0.31 * pit) * band * end
            light = tile(
                "Luminescent marrow", np.power(np.maximum(0, pulse), 0.49)[:, :, None] * color("ffad52")
            )
    elif kind == "Patina":
        gild = step(0.06, 1.55, 0.59 * wash + 0.47 * blotch + 0.55 * patch + 0.43 * grain)
        scale = step(0.55, 1.4, -0.86 * blotch + 0.36 * patch + 0.49 * grain)
        pigment = mix(color("d4dde1"), color("743c31"), gild * 0.95) * base[:, :, None]
        pigment = mix(pigment, color("537b82"), scale * 0.92)
        pigment = mix(pigment, color("ffe1b4"), 0.74 * scar + 0.35 * pit)
        relief = 0.3 * gild + 0.42 * scale - 0.52 * scar - 0.23 * pepper + 0.28 * grain + 0.11 * salt
        rough = 0.34 + 0.37 * scale + 0.29 * gild + 0.06 * grain + 0.05 * salt
        metal = 0.83 - 0.49 * gild - 0.63 * scale
    elif kind == "Veins":
        vein = step(0.19, 0.024, np.abs(0.73 * blotch + 0.22 * patch + 0.091 * grain - 0.27))
        streak = field(75, 12)
        pigment = mix(
            color("ecdfd6"), color("ccd5ea"), step(-0.34, 0.82, 0.52 * wash + 0.61 * patch + 0.33 * blotch)
        )
        pigment *= (base + 0.031 * streak - 0.11 * pepper - 0.095 * vein - 0.17 * hole + 0.09)[:, :, None]
        relief = 0.071 * salt + 0.08 * grain + 0.17 * vein + 0.21 * streak - 0.27 * hole
        rough = 0.53 + 0.08 * grain + 0.14 * patch + 0.14 * vein
    else:
        silk = field(115, 9)
        facet = step(0.65, 1.5, 0.59 * wash + 0.67 * patch + 0.27 * grain)
        pigment = mix(color("e1eee7"), color("51635e"), 0.45 * facet)
        pigment *= (base + 0.04 * silk + 0.09 - 0.14 * pepper)[:, :, None]
        relief = 0.034 * grain + 0.061 * silk - 0.061 * pepper
        rough = 0.241 + 0.16 * facet + 0.046 * grain
        metal = 0.24 + 0.12 * facet
    axes = [(np.roll(relief, 1, k) - np.roll(relief, -1, k)) * 0.5 for k in (1, 0)]
    bump = np.stack([*axes, np.ones_like(x)], axis=-1)
    bump = 0.5 + 0.5 * bump / np.linalg.norm(bump, axis=2, keepdims=True)
    composite = np.stack([np.ones_like(x), rough, metal], axis=-1)
    return (
        tile(kind + " | albedo", pigment),
        tile(kind + " | relief", bump, True),
        tile(kind + " | roughness and metal", composite, True),
        light,
    )


def connect(material, maps):
    graph = material.node_tree
    bsdf = graph.nodes["Principled BSDF"]
    nodes, link = graph.nodes, graph.links.new

    def lookup(tex, location):
        node = nodes.new("ShaderNodeTexImage")
        node.image = tex
        node.location = location
        return node.outputs[0]

    source = lookup(maps[0], (-1160, 584))
    link(source, bsdf.inputs["Base Color"])
    bump = nodes.new("ShaderNodeNormalMap")
    bump.location = (-475, -116)
    link(lookup(maps[1], (-1160, -156)), bump.inputs["Color"])
    link(bump.outputs[0], bsdf.inputs["Normal"])
    abc = nodes.new("ShaderNodeSeparateColor")
    abc.location = (-495, 153)
    link(lookup(maps[2], (-1160, 221)), abc.inputs[0])
    link(abc.outputs[1], bsdf.inputs["Roughness"])
    link(abc.outputs[2], bsdf.inputs["Metallic"])
    if maps[3] and material.name == "Bone":
        link(lookup(maps[3], (-1160, -530)), bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = 0.72


def cavity():
    """Bake local light transport onto each editable, fully assembled surface."""
    pos = []
    faces = []
    for item in parts:
        if not item.obj or item.stage in ["CrystalLow", "CrystalSevere"]:
            continue
        start = len(pos)
        pos.extend(item.v)
        faces.extend(tuple(start + k for k in face) for face in item.f)
    tree = BVHTree.FromPolygons(pos, faces)
    rays = []
    for i in range(10):
        z = (i + 0.55) / 10
        a = 2.39996 * i
        rays.append(V((sqrt(1 - z * z) * cos(a), sqrt(1 - z * z) * sin(a), z)))
    for item in parts:
        if not item.obj or item.tag in ["ChoirPearl", "Amber", "Iris", "Mineral"]:
            continue
        data = item.obj.data
        paint = data.color_attributes["Pigment"].data
        count = len(data.vertices)
        rgb = np.array(item.col, dtype=np.float32)
        depth = 48 if item.tag in ["Skin", "Claw", "Gilt", "Chain", "Nacre"] else 84
        samples = rays[:5] if item.tag == "Fray" else rays
        for i, v in enumerate(data.vertices):
            n = v.normal
            if n.length_squared < 0.01:
                continue
            q = n.to_track_quat("Z", "Y")
            p = V(item.v[i]) + n * 0.94
            loss = 0.0
            for ray in samples:
                t = tree.ray_cast(p, q @ ray, depth)[3]
                if t is not None:
                    loss += (1 - t / depth) ** 1.29
            rgb[i, :3] *= 0.19 + 0.81 * (1.0 - loss / len(samples)) ** 1.49
        paint.foreach_set("color", rgb.clip(0, 1).ravel())


def paint():
    groups = {
        "Tattered silk": ["Vestment", "Lining", "Velvet", "SeaCloth", "Fray", "Shade"],
        "Ossuary": ["Bone", "Fossil", "Ivory"],
        "Opal": ["Nacre", "Claw"],
        "Patina": ["Gilt", "Chain", "Iris"],
        "Veins": ["Skin", "Sinew"],
        "Resin": ["Mineral"],
    }
    for kind, names in groups.items():
        material_names = [name for name in names if name in surfaces]
        if not material_names:
            continue
        maps = tiles(kind)
        for name in material_names:
            connect(surfaces[name], maps)
    cavity()


def authoring_colors():
    # glTF multiplies COLOR_0 by the baked textures. Mirror that operation in
    # Blender, but leave a direct texture link when invoking the glTF exporter.
    edits = []
    for name, material in surfaces.items():
        if name == "Clay":
            continue
        graph = material.node_tree
        base = graph.nodes["Principled BSDF"].inputs["Base Color"]
        prior = base.links[0].from_socket if base.links else None
        attr = graph.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Pigment"
        attr.location = (-722, 725)
        tint = graph.nodes.new("ShaderNodeMixRGB")
        tint.blend_type = "MULTIPLY"
        tint.location = (-391, 566)
        tint.inputs[0].default_value = 1.0
        tint.inputs[1].default_value = base.default_value
        if prior:
            graph.links.new(prior, tint.inputs[1])
        graph.links.new(attr.outputs[0], tint.inputs[2])
        graph.links.new(tint.outputs[0], base)
        edits.append((graph, base, prior, attr, tint))

    def restore():
        for graph, base, prior, attr, tint in edits:
            graph.nodes.remove(attr)
            graph.nodes.remove(tint)
            if prior:
                graph.links.new(prior, base)

    return restore
