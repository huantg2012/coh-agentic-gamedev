"""Rest-pose contact shadows, weathering, physical surface and editable sources."""

from math import cos, sin, sqrt

import bpy
import numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from sculpt import Quaternion, X, Z, lin, ramp

# roughness / metallic / emission / intensity / normal depth
FINISH = {
    "skin": (0.48, 0.045, 0, 0, 0.48),
    "ivory": (0.55, 0.08, 0, 0, 0.41),
    "bronze": (0.4, 0.48, 0, 0, 0.38),
    "iron": (0.51, 0.54, 0, 0, 0.49),
    "wood": (0.76, 0.02, 0, 0, 0.59),
    "brick": (0.68, 0.03, 0, 0, 0.65),
    "cloth": (0.78, 0, 0, 0, 0.27),
    "crystal": (0.23, 0.24, 0x4B186B, 0.13, 0.15),
    "jade": (0.26, 0.13, 0x70E7BB, 0.56, 0.16),
    "flame": (0.37, 0.04, 0xFF6D15, 1.19, 0.18),
    "ember": (0.51, 0.12, 0xFF3005, 0.33, 0.22),
    "glass": (0.26, 0.22, 0xFFAB3B, 1.24, 0.08),
    "pearl": (0.26, 0.1, 0xA8F5FF, 0.91, 0.09),
}


def details(motif):
    # Each family uses a pair of seamless maps. Aligned changes to the
    # albedo and normal keep the cracks legible without modelling the cuts.
    n = 448
    rng = np.random.default_rng(18734 + len(motif) * 113)
    y, x = np.mgrid[:n, :n] / n

    def octave(k, vertical=None):
        vertical = vertical or k
        grid = rng.random((vertical, k)) - 0.5

        def interpolate(buf, t, size):
            v = (t * size) % size
            a = v.astype(int)
            b = (a + 1) % size
            f = v - a
            f = f * f * (3 - 2 * f)
            return buf[:, a] * (1 - f) + buf[:, b] * f

        return interpolate(interpolate(grid, x[0], k).T, y[:, 0], vertical).T

    def image(name, chans, linear):
        obj = bpy.data.images.new(motif + " / " + name, n, n, alpha=False, is_data=linear)
        if linear:
            obj.colorspace_settings.name = "Non-Color"
        data = np.stack([*chans, np.ones((n, n))], axis=-1)
        obj.pixels.foreach_set(np.clip(data, 0, 1).astype(np.float32).ravel())
        obj.update()
        obj.pack()
        return obj

    def cracks(k, warp):
        # Difference of the two closest jittered sites in a tileable
        # Voronoi field. Distance from the seam controls the two lips.
        u, v = (x * k + warp) % k, (y * k + warp * 0.78) % k
        gx, gy = u.astype(int), v.astype(int)
        centres = rng.uniform(0.08, 0.92, (k, k, 2))
        first, second = 10.0, 10.0
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                a, b = gx + dx, gy + dy
                offsets = centres[b % k, a % k]
                r = (a + offsets[:, :, 0] - u) ** 2 + (b + offsets[:, :, 1] - v) ** 2
                second = np.minimum(second, np.maximum(first, r))
                first = np.minimum(first, r)
        return np.sqrt(second) - np.sqrt(first)

    grain = octave(360) * 0.43 + octave(186) * 0.56 + octave(89) * 0.62
    clouds = octave(5) + octave(12) * 0.69 + octave(21) * 0.58 + octave(43) * 0.49
    dark = np.maximum(0, grain + clouds - 0.43)
    light = np.maximum(0, -clouds + grain - 0.39)
    ridge = 0.46 * clouds + 0.56 * grain - 0.92 * dark
    albedo = 0.883 - 0.12 * clouds - 0.17 * grain - 0.47 * dark + 0.22 * light
    oxide = np.clip(0.68 * dark + 0.16 * grain, 0, 1)

    if motif in ("Fired clay", "Weathered bone", "Pitted iron"):
        # Crackle in the glaze, radial fractures in horn, fine abrasions
        # in wrought metal. Interrupt seams where the surface is unworn.
        edge = cracks(9 if motif == "Fired clay" else 13, clouds * 0.22 + grain * 0.041)
        mask = np.clip((clouds + 0.4) * 2.6, 0, 1)
        etch = np.maximum(0, 1 - edge * 22) * mask
        rim = np.maximum(0, 1 - abs(edge - 0.062) * 35) * mask
        scratch = np.maximum(0, octave(7, 154) - 0.26) * np.clip(1 - clouds, 0, 1)
        ridge += -0.97 * etch + 0.31 * rim + 0.55 * scratch
        albedo += -0.47 * etch + 0.17 * rim + 0.37 * scratch
        if motif == "Pitted iron":
            oxide = np.clip(dark * 1.26 + mask * 0.29 + etch * 0.45, 0, 1)
            albedo += scratch * 0.8 - 0.08
        elif motif == "Weathered bone":
            albedo += 0.12 * octave(6, 112) - 0.045
    elif motif == "Riven wood":
        rings = np.sin(np.pi * 2 * (25 * y + clouds * 0.77 + octave(3, 41) * 0.4))
        fissure = np.maximum(0, 0.66 * octave(6, 123) + 0.5 * rings - 0.34)
        albedo += 0.094 * rings - fissure * 0.92
        ridge += 0.37 * rings - 1.8 * fissure
    elif motif == "Brine":
        salt = np.clip((grain - 0.46 * clouds - 0.36) * 3.2, 0, 1)
        scar = np.maximum(0, octave(7, 114) - 0.23) * np.clip(0.5 + clouds, 0, 1)
        albedo += 0.28 * salt - 0.89 * scar + octave(11, 41) * 0.17
        ridge += 0.42 * salt - 0.82 * scar
    elif motif == "Frayed linen":
        threads = np.cos(x * np.pi * 136) * np.sin(y * np.pi * 148)
        albedo += 0.145 * threads - np.maximum(0, octave(8, 172)) * 0.39
        ridge += 0.36 * threads
    du = np.roll(ridge, -1, 1) - np.roll(ridge, 1, 1)
    dv = np.roll(ridge, -1, 0) - np.roll(ridge, 1, 0)
    s = 0.5 / np.sqrt(0.63**2 + du * du + dv * dv)
    tone = (-0.31, 0.07, 0.11) if motif == "Pitted iron" else (0.05, -0.09, -0.17)
    return (
        image("Pigment", [albedo + k * oxide for k in tone], False),
        image("Relief", [0.5 - du * s, 0.5 - dv * s, 0.5 + 0.63 * s], True),
    )


def patina(kind, part, p, n, c):
    # Stains span the UV seams and stay fixed on the animated body. In
    # contrast to the small tileable details, they never repeat in screen.
    x, y, z = p
    field = (
        0.52 * sin(0.068 * x + 0.046 * z + sin(0.11 * y))
        + 0.29 * cos(0.111 * x - 0.059 * y + sin(0.14 * z))
        + 0.19 * sin(0.209 * y - 0.13 * z)
    )
    erosion = ramp(field, 0.19, 0.86)
    top = ramp(-n.y, -0.35, 0.81)
    name = part.name
    metal = part.finish in ("iron", "bronze")
    if kind == "kiln":
        if part.finish == "brick":
            smoke = (
                0.48 * ramp(y + field * 19, 232, 134) if y < 214 else 0.39 * ramp(y + field * 21, 424, 503)
            )
            # Pale limestone is visible where the outer glaze has chipped.
            c = c.lerp(lin(0xBE8D6E), 0.19 * erosion)
            c *= (0.79 + 0.14 * field - smoke) * (1 - 0.42 * ramp(field, -0.51, -0.94))
        if metal:
            worn = ramp(field + 0.27 * top, 0.18, 1.1)
            c = c.lerp(lin(0x446159 if part.finish == "bronze" else 0x643E2A), 0.63 * worn)
            c *= 0.58 + 0.41 * top + 0.16 * field
        if metal or part.finish == "wood":
            # Warm bounce from the grate on the lip and the inward sides
            # of the doors. The far side of the hand stays dark.
            heat = max(0, 1 - ((z - 659) / 114) ** 2 - ((y - 508) / 84) ** 2 - (x / 141) ** 2)
            c += lin(0xED591E) * heat * (0.15 + 0.54 * max(0.0, -n.x * x / 80 - n.y * 0.6))
    elif kind == "whale":
        if part.finish == "skin":
            if "hide" in name or "Fins" in name:
                c *= 0.68 + 0.28 * field
                c = c.lerp(lin(0x749397), 0.26 * erosion * top)
                c = c.lerp(lin(0x646350), 0.13 * ramp(field, -0.44, -0.78) * top)
            elif "pleats" in name:
                c *= 0.71 + 0.21 * field
                c = c.lerp(lin(0x513C39), 0.37 * ramp(y, 515, 391))
            else:
                c *= 0.65 + 0.23 * field
        if part.finish in ("ivory", "cloth", "wood"):
            c *= 0.73 + 0.22 * field
            c = c.lerp(lin(0x5D4639), 0.3 * erosion)
    else:
        if part.finish == "wood":
            c *= 0.66 + 0.27 * field
            c = c.lerp(lin(0x6B682D), 0.48 * top * erosion)
        if part.finish == "ivory":
            pale = "visor" in name
            c *= (0.93 if pale else 0.71) + 0.25 * field
            c = c.lerp(lin(0x45323A), (0.29 if pale else 0.53) * ramp(field, -0.14, -0.86))
        if part.finish == "crystal":
            c *= 0.74 + field * 0.44
    return c * (1 + 0.082 * sin(p.x * 0.16 + p.z * 0.062) + 0.094 * cos(p.y * 0.28 - p.z * 0.19))


def enamel(finish, grains):
    mat = bpy.data.materials.new(finish)
    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    r, m, glow, intensity, strength = FINISH[finish]
    bsdf.inputs["Roughness"].default_value = r
    bsdf.inputs["Metallic"].default_value = m
    if intensity:
        bsdf.inputs["Emission Color"].default_value = (*lin(glow), 1)
        bsdf.inputs["Emission Strength"].default_value = intensity
    albedo = tree.nodes.new("ShaderNodeTexImage")
    albedo.location = (-800, 525)
    albedo.image = grains[0]
    tree.links.new(albedo.outputs[0], bsdf.inputs["Base Color"])
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.location = (-800, 100)
    tex.image = grains[1]
    nm = tree.nodes.new("ShaderNodeNormalMap")
    nm.inputs["Strength"].default_value = strength
    nm.location = (-430, 40)
    tree.links.new(tex.outputs[0], nm.inputs["Color"])
    tree.links.new(nm.outputs[0], bsdf.inputs["Normal"])
    return mat


def shade(model, objects):
    families = {
        "kiln": ("Fired clay", "Pitted iron"),
        "whale": ("Brine", "Riven wood", "Frayed linen"),
        "stag": ("Weathered bone", "Riven wood"),
    }
    maps = [details(motif) for motif in families[model.kind]]

    def grains(f):
        if f == "cloth":
            return maps[2]
        hard = f in ("iron", "bronze", "wood")
        return maps[int(hard)]

    mats = {f: enamel(f, grains(f)) for f in sorted({p.finish for p in model.parts})}
    points, faces = [], []
    for p in model.parts:
        offset = len(points)
        points.extend(p.pts)
        faces.extend(tuple(offset + j for j in poly) for poly in p.faces)
    # Bake contact into the pigments, so the model reads against an
    # unshadowed sky. Moving parts are intentionally shaded only locally.
    tree = BVHTree.FromPolygons(points, faces)
    readers = []
    for i in range(14):
        t = (i + 0.5) / 14
        a = i * 2.399963
        readers.append(V((cos(a) * sqrt(t), sin(a) * sqrt(t), sqrt(1 - t))))
    for part, ob in zip(model.parts, objects):
        mesh = ob.data
        mesh.materials[0] = mats[part.finish]
        rgba = np.ones((len(part.pts), 4), dtype=np.float32)
        for i, (p, c) in enumerate(zip(part.pts, part.colors)):
            normal = mesh.vertices[i].normal
            n = V((normal.x, -normal.z, normal.y))
            if n.length < 0.1:
                n = Z.copy()
            q = Z.rotation_difference(n)
            origin = p + n * 0.31
            value = 0
            for ray in readers:
                dist = tree.ray_cast(origin, q @ ray, 52)[3]
                if dist is not None:
                    value += 1 - dist / 52
            dim = 1 - 0.81 * value / len(readers)
            rgba[i, :3] = np.minimum(1, np.asarray(patina(model.kind, part, p, n, c.copy())) * dim * 1.14)
        colors = mesh.color_attributes.new(name="Patina", type="BYTE_COLOR", domain="POINT")
        colors.data.foreach_set("color", rgba.ravel())
        mesh.color_attributes.active_color = colors
        # Box projection with a slight skew to avoid straight repetitive
        # seams. Shared texel size keeps even the tiny hinges readable.
        uv = mesh.uv_layers.new(name="Weathering")
        period = {"skin": 128, "wood": 109, "iron": 83, "brick": 89, "cloth": 71}.get(part.finish, 96)
        pos = np.asarray(part.pts, dtype=np.float32) / period
        normal = np.empty(len(mesh.polygons) * 3, np.float32)
        mesh.polygons.foreach_get("normal", normal)
        normal = normal.reshape((-1, 3))
        main = np.argmax(np.abs(normal[:, [0, 2, 1]]), axis=1)
        idx = np.empty(len(mesh.loops), np.int32)
        mesh.loops.foreach_get("vertex_index", idx)
        face = np.repeat(main, [len(f) for f in part.faces])
        ax = (face + 1) % 3
        az = (face + 2) % 3
        u, v = pos[idx, ax], pos[idx, az]
        if part.finish in ("wood", "skin", "cloth"):
            u, v = np.where(az == 2, v, u), np.where(az == 2, u, v)
        uv.data.foreach_set("uv", np.column_stack((u + 0.165 * v, v - 0.165 * u)).astype(np.float32).ravel())
        mesh.update()
    return mats.values()


def save(path, model, arm, mats, paths):
    # The GLB already has COLOR_0. Replicate that multiplication for the
    # material preview when the .blend is opened in Blender.
    for mat in mats:
        tree = mat.node_tree
        color = tree.nodes.get("Principled BSDF").inputs["Base Color"]
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.location = (-230, 455)
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1
        attr = tree.nodes.new("ShaderNodeVertexColor")
        attr.layer_name = "Patina"
        attr.location = (-514, 333)
        tree.links.new(color.links[0].from_socket, mix.inputs[1])
        tree.links.new(attr.outputs["Color"], mix.inputs[2])
        tree.links.new(mix.outputs[0], color)
    model.add_references(paths)
    arm.show_in_front = True
    arm.hide_set(True)
    bpy.ops.object.select_all(action="DESELECT")
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                v = area.spaces.active
                v.overlay.show_overlays = False
                v.region_3d.view_distance = 248 if model.kind == "whale" else 202
                v.region_3d.view_location = (0, 0, 0)
                v.region_3d.view_rotation = Quaternion(
                    Z, 1.075 if model.kind == "whale" else 0.54
                ) @ Quaternion(X, 1.47)
                v.clip_end = 3000
                v.shading.type = "MATERIAL"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
