"""Seamless clay, burnished iron, cloth and crazed glaze maps. Runs under Blender."""

import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from math import cos, sin, sqrt
from forming import GRADES, coat


def fade(a):
    t = np.clip(a, 0, 1)
    return t * t * (3 - 2 * t)


def tiled(kind, size):
    rng = np.random.default_rng(5700 + sum(map(ord, kind)))
    v, u = np.indices((size, size), dtype=np.float32) / size

    def noise(w, h=None):
        h = h or w
        x, y = u * w, v * h
        i, j = x.astype(int), y.astype(int)
        fx, fy = fade(x - i), fade(y - j)
        field = rng.random((h, w), dtype=np.float32)
        low = field[j, i] * (1 - fx) + field[j, (i + 1) % w] * fx
        high = field[(j + 1) % h, i] * (1 - fx) + field[(j + 1) % h, (i + 1) % w] * fx
        return low * (1 - fy) + high * fy

    cloud = noise(4)
    local = 0.47 * noise(13) + 0.32 * noise(27) + 0.21 * noise(43)
    tooth = noise(84)
    pores = noise(177)
    fine = rng.random(u.shape)
    k = 9 if kind == "Slip" else 6
    # Nearest two cells on the torus determine hairline crack width.
    x = k * u + local * 0.48 + tooth * 0.083 + pores * 0.035
    y = k * v + noise(24) * 0.22 + pores * 0.097
    centres = rng.random((k, k, 2))
    a = np.ones_like(u) * 16
    b = a.copy()
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            X = np.floor(x).astype(int) + i
            Y = np.floor(y).astype(int) + j
            q = centres[Y % k, X % k] * 0.83 + 0.085
            d = (x - X - q[:, :, 0]) ** 2 + (y - Y - q[:, :, 1]) ** 2
            b = np.minimum(b, np.maximum(a, d))
            a = np.minimum(a, d)
    edge = np.sqrt(b) - np.sqrt(a)
    stain = fade((0.15 - edge) / 0.153)
    crack = fade((0.026 - edge) / 0.021)
    pit = fade((0.26 - 0.4 * local - 0.7 * tooth - 0.23 * pores) * 8)
    dirt = fade((0.9 - 0.74 * cloud - 0.71 * local - 0.37 * tooth) * 5)
    shade = 0.42 + 0.42 * local + 0.16 * pores + 0.23 * fine + 0.19 * tooth
    glaze = kind == "Slip"
    metal = kind == "Forge"
    if kind == "Twill":
        warp = np.sin(u * np.pi * 171 + noise(18, 3) * 2)
        weft = np.sin(v * np.pi * 156 + noise(6, 24) * 3)
        threads = warp * weft
        light = shade * 0.81 + 0.16 * threads + 0.12 * noise(137, 7) - 0.13 * dirt
        height = threads * 0.37 + tooth * 0.49 + pores * 0.31 + 0.42 * noise(97, 3)
        rough = 0.76 + 0.24 * pores
        metallic = rough * 0
        stain *= 0.04
    elif metal:
        var = noise(15, 5)
        rust = fade((0.31 + 0.29 * tooth + 0.3 * pores - 0.46 * cloud - 0.48 * local) * 6)
        height = 0.58 * local + 0.35 * tooth + 0.08 * fine - 0.22 * rust - 0.31 * pit
        light = shade * 0.95 - rust * 0.17 - 0.17 * pit - 0.18 * dirt
        rough = 0.49 + 0.33 * rust + 0.23 * tooth
        metallic = 0.78 - 0.71 * rust
        stain = rust * 0.67
    else:
        relief = 1.0 if glaze else 1.48
        height = relief * (
            0.069 * fine
            + 0.15 * pores
            + 0.33 * tooth
            + 0.81 * local
            - 0.32 * crack
            - 0.19 * stain
            - 0.44 * pit
        )
        if glaze:
            height *= 0.47
        light = shade - 0.15 * stain - 0.48 * crack - 0.38 * pit - 0.19 * dirt
        rough = (0.33 if glaze else 0.68) + 0.16 * pores + 0.33 * crack + 0.24 * dirt
        metallic = 0.014 + pores * 0.06
    albedo = np.stack((light + 0.048 * stain, light - 0.18 * stain, light - 0.29 * stain), axis=2)
    return material_images("Kilns | " + kind, size, albedo, height, rough, metallic)


def material_images(name, size, albedo, height, rough, metallic):
    dx = np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)
    dy = np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)
    unit = np.stack((dx, dy, np.ones_like(dx) * 0.91), axis=2)
    normal = 0.5 + 0.5 * unit / np.linalg.norm(unit, axis=2)[:, :, None]
    rm = np.stack((np.ones_like(rough), rough, metallic), axis=2)
    images = []
    for suffix, data in (("Oxides", albedo), ("Relief", normal), ("Reflection", rm)):
        img = bpy.data.images.new(name + " | " + suffix, width=size, height=size, alpha=False)
        img.colorspace_settings.name = "sRGB" if suffix == "Oxides" else "Non-Color"
        rgba = np.ones((size, size, 4), dtype=np.float32)
        rgba[:, :, :3] = np.clip(data, 0.0, 1.0)
        img.pixels.foreach_set(rgba.ravel())
        img.update()
        img.pack()
        images.append(img)
    return images


def surfaces(resolution, families=("Slip", "Brick", "Forge", "Twill"), paint=tiled):
    for family in families:
        if (family if "/" in family else "Cinder/" + family) not in bpy.data.materials:
            continue
        m = coat(family)
        tree = m.node_tree
        p = tree.nodes["Principled BSDF"]
        maps = paint(family, resolution)
        nodes = []
        for i, im in enumerate(maps):
            node = tree.nodes.new("ShaderNodeTexImage")
            node.image = im
            node.location = (-860, 376 - 302 * i)
            nodes.append(node)
        link = tree.links.new
        link(nodes[0].outputs[0], p.inputs["Base Color"])
        norm = tree.nodes.new("ShaderNodeNormalMap")
        norm.location = (-461, 18)
        link(nodes[1].outputs[0], norm.inputs[1])
        link(norm.outputs[0], p.inputs["Normal"])
        sep = tree.nodes.new("ShaderNodeSeparateColor")
        sep.location = (-439, -208)
        link(nodes[2].outputs[0], sep.inputs[0])
        link(sep.outputs[1], p.inputs["Roughness"])
        link(sep.outputs[2], p.inputs["Metallic"])


def ambient(objects, shell, count):
    """Bake contact on the new fittings only. Grade growth never shades the base."""
    points, faces = [], []
    for item in objects:
        if item.name in GRADES:
            continue
        start = len(points)
        points.extend(v.co.copy() for v in item.data.vertices)
        faces.extend(tuple(start + i for i in f.vertices) for f in item.data.loop_triangles)
    tree = BVHTree.FromPolygons(points, faces, all_triangles=True)
    rays = []
    for i in range(count):
        w = (i + 0.53) / count
        r = sqrt(1.0 - w * w)
        rays.append(V((cos(i * 2.4) * r, sin(i * 2.4) * r, w)))
    for ob in shell:
        if ob.get("finish") in ("BearerLumen", "ChoirPearl"):
            continue
        layer = ob.data.color_attributes["Firing"].data
        for vertex, dye in zip(ob.data.vertices, layer):
            n = vertex.normal
            q = n.to_track_quat("Z", "Y")
            p = vertex.co + n * 0.001
            open_sky = 1.0
            for ray in rays:
                dist = tree.ray_cast(p, q @ ray, 0.093)[3]
                if dist is not None:
                    open_sky -= 0.86 * (1.0 - dist / 0.093) ** 1.3 / count
            dye.color = (*[v * open_sky for v in dye.color[:3]], 1.0)
