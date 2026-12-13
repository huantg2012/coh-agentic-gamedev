"""Verify the packaged .blend and exported glTF independently, using Blender.

Blender -b --factory-startup --python-exit-code 1 -P tools/crystal/lantern/verify.py -- directory
"""

import json
import sys
from math import cos, radians, sin, tau
from pathlib import Path
from struct import unpack_from

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# Keep these checks independent of the authoring code. Test in millimetres.
HIERARCHY = {
    "Lantern": (None, 0),
    "Bail": ("Lantern", 0),
    "Cage": ("Lantern", 124),
    "Grip": ("Bail", 0),
    "BailMetal": ("Bail", 0),
    "Iron": ("Cage", 0),
    "Brass": ("Cage", 0),
    "Glass": ("Cage", 84),
    "Wick": ("Cage", 112),
}


def check_container(path):
    raw = path.read_bytes()
    magic, version, length, size, chunk = unpack_from("<4sIII4s", raw)
    assert (magic, version, length, chunk) == (b"glTF", 2, len(raw), b"JSON")
    doc = json.loads(raw[20 : 20 + size])
    assert len(doc["meshes"]) == 6 and all(len(mesh["primitives"]) == 1 for mesh in doc["meshes"])
    assert all("bufferView" in image and "uri" not in image for image in doc["images"])
    assert all("uri" not in buf for buf in doc["buffers"])
    materials = {m["name"]: m for m in doc["materials"]}
    for key in ("Grip", "Brass", "Iron", "Glass"):
        m = materials[key]
        assert m["normalTexture"] and m["pbrMetallicRoughness"]["baseColorTexture"]
        assert m["pbrMetallicRoughness"]["metallicRoughnessTexture"]
    glass = materials["Glass"]
    assert glass["alphaMode"] == "BLEND" and not glass.get("doubleSided", False)
    assert glass["emissiveTexture"] != materials["Wick"]["emissiveTexture"]
    for key in ("Glass", "Wick"):
        m = materials[key]
        assert m["extensions"]["KHR_materials_emissive_strength"]["emissiveStrength"] > 1
    return len(doc["images"])


def surface(name, transform=None):
    obj = bpy.data.objects[name]
    matrix = obj.matrix_world
    if transform is not None:
        matrix = transform @ matrix
    pts = [(matrix @ v.co) * 1000 for v in obj.data.vertices]
    return BVHTree.FromPolygons(pts, [f.vertices[:] for f in obj.data.polygons])


def check_vents(steel):
    # Probe the middle of every hole, then the metal between adjacent holes.
    for count, h, phase, r in [
        (13, 107.035, 0.235, 29.86),
        (16, 154.82, 0.174, 32.63),
        (16, 248.55, 0.117, 32.15),
    ]:
        for j in range(count):
            for offset in (0, 0.5):
                a = (j + offset) * tau / count + phase
                dr = Vector((cos(a), -sin(a), 0))
                start = Vector((0, 0, -h)) + dr * (r + 1)
                hit = steel.ray_cast(start, -dr, 5.0)[0]
                assert (hit is None) == (offset == 0), (h, j, offset, hit)


def check_package(images):
    bpy.context.view_layer.update()
    objects = bpy.context.scene.objects
    assert set(objects.keys()) == set(HIERARCHY)
    assert sum(bool(i.packed_file) for i in bpy.data.images) == images
    coords = []
    for key, (parent, down) in HIERARCHY.items():
        obj = objects[key]
        assert (obj.parent.name if obj.parent else None) == parent
        assert (obj.location * 1000 - Vector((0, 0, -down))).length < 0.001
        if obj.type == "MESH":
            assert len(obj.material_slots) == 1 and obj.data.uv_layers.active
            assert obj.active_material.name == ("Brass" if key == "BailMetal" else key)
            coords.extend((obj.matrix_world @ v.co) * 1000 for v in obj.data.vertices)
    dimensions = [max(axis) - min(axis) for axis in zip(*coords, strict=True)]
    assert (Vector(dimensions) - Vector((155.566, 135.84, 338.26))).length < 0.01, dimensions

    grip = surface("Grip")
    # Probe the highest point of the arched grip in its local normal plane.
    handle = objects["Lantern"]
    origin = (handle["hold_x_mm"], 0, handle["hold_y_mm"])
    a = handle["hold_angle"]
    assert (Vector(origin) - Vector((-54, 0, -51))).length < 0.001
    for direction in [(0, 1, 0), (-sin(a), 0, cos(a))]:
        for side in (-1, 1):
            distance = grip.ray_cast(origin, Vector(direction) * side)[3]
            assert abs(distance - 9) < 0.04, distance
    globe = surface("Glass")
    outside = globe.ray_cast((55, 0, -209.47), (-1, 0, 0))[0]
    inside = globe.ray_cast((45, 0, -209.47), (1, 0, 0))[0]
    assert abs(outside.x - inside.x - 1.63) < 0.01

    steel = surface("Iron")
    copper = surface("Brass")
    check_vents(steel)
    # Rotating the bail inversely tests exactly the same relative motion as
    # the hanging body and lets us reuse the body's two acceleration trees.
    pivot = Matrix.Translation((0, 0, -0.124))
    for angle in range(-40, 41, 5):
        matrix = pivot @ Matrix.Rotation(radians(angle), 4, "X") @ pivot.inverted()
        bail = surface("BailMetal", matrix)
        assert not bail.overlap(steel) and not bail.overlap(copper), angle


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if not args:
        raise SystemExit("Supply the directory containing final.glb and final.blend")
    out = Path(args[0]).resolve()
    glb = out / "final.glb"
    count = check_container(glb)
    bpy.ops.wm.open_mainfile(filepath=str(out / "final.blend"))
    check_package(count)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(glb))
    check_package(count)
    print(
        f"PASS Blender/GLB: 6 draws, {count} embedded maps, 45 vents, 17 swing poses, grip, globe and pivots."
    )
