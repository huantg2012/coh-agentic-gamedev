"""Tanned leather, worn brass and oilcloth."""

from workbench import *
import grain

# Display-referred albedos. Surface height and abrasion vary independently.
FINISH = {
    "Clay": ("afaaa4", 0.74, 0),
    "Napa": ("42302a", 0.54, 0),
    "Buff": ("573b2c", 0.53, 0),
    "Piping": ("71422e", 0.52, 0.02),
    "Seam": ("251b18", 0.77, 0),
    "Bound": ("302321", 0.52, 0),
    "Thread": ("8d6844", 0.61, 0),
    "Brass": ("a87839", 0.41, 0.84),
    "Canvas": ("264452", 0.7, 0.01),
    "OilEdge": ("1b333b", 0.59, 0.01),
}


def make(quick, directory):
    if not quick:
        directory.mkdir(exist_ok=True)
        hide = grain.leather(directory)
        maps = {"Buff": hide, "Napa": hide, "Canvas": grain.oil(directory), "Brass": grain.snaps(directory)}
    materials = {}
    for key, (tint, rough, metal) in FINISH.items():
        mat = bpy.data.materials.new(key)
        mat.use_nodes = True
        shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        mat.diffuse_color = (*rgb(tint), 1.0)
        shader.inputs["Base Color"].default_value = mat.diffuse_color
        shader.inputs["Roughness"].default_value = rough
        shader.inputs["Metallic"].default_value = metal
        mat.use_backface_culling = True
        if not quick and key in maps:
            nodes = mat.node_tree.nodes
            link = mat.node_tree.links.new

            def node(kind, x, y):
                n = nodes.new("ShaderNode" + kind)
                n.location = (x, y)
                return n

            albedo, response, relief = maps[key]
            dye = node("TexImage", -1040, 620)
            dye.image = albedo
            wear = node("VertexColor", -1040, 800)
            wear.layer_name = "Wear"
            multiply = node("MixRGB", -543, 630)
            multiply.blend_type = "MULTIPLY"
            multiply.inputs[0].default_value = 1
            link(dye.outputs[0], multiply.inputs[1])
            link(wear.outputs["Color"], multiply.inputs[2])
            link(multiply.outputs[0], shader.inputs["Base Color"])
            packed = node("TexImage", -1040, 245)
            packed.image = response
            split = node("SeparateColor", -532, 218)
            link(packed.outputs["Color"], split.inputs["Color"])
            link(split.outputs[1], shader.inputs["Roughness"])
            if key == "Brass":
                link(split.outputs[2], shader.inputs["Metallic"])
            normal = node("TexImage", -1040, -138)
            normal.image = relief
            bump = node("NormalMap", -543, -139)
            link(normal.outputs["Color"], bump.inputs["Color"])
            link(bump.outputs["Normal"], shader.inputs["Normal"])
        materials[key] = mat
    return materials


def sculpture(arm):
    verts = []
    tris = []
    for ob in arm.parts:
        data = ob.data
        start = len(verts)
        verts.extend(v.co * 1000 for v in data.vertices)
        tris.extend(tuple(i + start for i in t.vertices) for t in data.loop_triangles)
    return BVHTree.FromPolygons(verts, tris, all_triangles=True)


def patina(ob, attribute, tree):
    key = ob["finish"]
    if key not in ("Buff", "Napa", "Canvas", "Bound", "Brass"):
        return
    main = key in ("Buff", "Napa", "Canvas")
    data = ob.data
    adj = [[] for _ in data.vertices]
    for e in data.edges:
        i, j = e.vertices
        adj[i].append(j)
        adj[j].append(i)
    vs = [v.co * 1000 for v in data.vertices]
    cavities = []
    exposure = []
    count = 13 if main else 5
    radius = 43 if key == "Canvas" else 22
    rays = [
        (math.sqrt(t), math.sqrt(1 - t), i * 2.39996323) for i in range(count) for t in [(i + 0.38) / count]
    ]
    for i, v in enumerate(data.vertices):
        pt = vs[i]
        n = v.normal.normalized()
        x = n.orthogonal().normalized()
        y = n.cross(x).normalized()
        p = pt + n * 0.076
        occluded = 0.0
        phase = math.sin(12.317 * i + 1.92) * pi
        for size, z, phi in rays:
            theta = phi + phase
            d = n * z + size * (cos(theta) * x + sin(theta) * y)
            hit = tree.ray_cast(p, d, radius)[3]
            if hit is not None:
                occluded += 1 - (hit / radius) ** 0.65
        cavities.append(occluded / count)
        curvature = sum((pt - vs[j]).normalized().dot(n) for j in adj[i]) / max(1, len(adj[i]))
        exposure.append(max(-1, min(1, curvature * 4.3)))
    for _ in range(2):
        cavities = [
            0.47 * value + 0.53 * sum(cavities[j] for j in adj[i]) / len(adj[i]) if adj[i] else value
            for i, value in enumerate(cavities)
        ]
    for i, (pt, ao, ridge) in enumerate(zip(vs, cavities, exposure)):
        x, y, z = pt
        pat = attribute.data[i].color
        t = 0.5 + 0.26 * sin(0.16 * x + 0.32 * y + 0.17 * z) + 0.24 * cos(0.611 * x + 0.11 * y - 0.51 * z)
        lip = blend(0.18, 0.98, ridge) * t
        crimp = (0.25 + 0.75 * (1 - ao) ** 2.18) * (1 + 0.32 * min(ridge, 0))
        scale = 0.562 if key == "Napa" else 0.935 if key == "Buff" else 0.87 if key == "Brass" else 0.79
        r, g, b = pat[:3]
        if key == "Canvas":
            r += 0.72 * lip
            g += 0.27 * lip
            b += 0.064 * lip
        else:
            r *= 1 + 0.71 * lip
            g *= 1 + 0.44 * lip
            b *= 1 + 0.29 * lip
        attribute.data[i].color = (*[min(1, val * crimp * scale) for val in (r, g, b)], 1)


def weather(arm, quick):
    if not quick:
        tree = sculpture(arm)
    for ob in arm.parts:
        data = ob.data
        if not data.uv_layers:
            arm.unwrap(ob, "box")
        attr = data.color_attributes.get("Wear")
        if not attr:
            attr = data.color_attributes.new(name="Wear", type="FLOAT_COLOR", domain="POINT")
            attr.data.foreach_set("color", np.ones(len(data.vertices) * 4, np.float32))
        data.color_attributes.active_color = attr
        if not quick:
            patina(ob, attr, tree)
