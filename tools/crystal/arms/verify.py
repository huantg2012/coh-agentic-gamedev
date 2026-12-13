"""Inspect the anatomical source surface independently of the exported GLB.
Run in background Blender with -- /path/to/the/arms/export.
"""

from pathlib import Path
from math import sin, cos
import json
import re
import struct
import sys
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def container(path):
    raw = path.read_bytes()
    magic, version, size, length, chunk = struct.unpack_from("<4sIII4s", raw)
    assert magic == b"glTF" and version == 2 and size == len(raw) and chunk == b"JSON"
    doc = json.loads(raw[20 : 20 + length])
    assert all("uri" not in row for row in [*doc["buffers"], *doc.get("images", [])])
    return doc


def export_tests(out):
    assert not container(out / "body.glb").get("skins")
    for stage in ("rig", "cloth", "final"):
        doc = container(out / (stage + ".glb"))
        assert len(doc["skins"]) == 2 and all(len(s["joints"]) == 19 for s in doc["skins"])
        assert {c["name"] for c in doc["animations"]} == {"FlexL", "FlexR"}
        names = {n["name"] for n in doc["nodes"]}
        for s in ["L", "R"]:
            assert {"Glove" + s, "Arm" + s, s + "_Palm", s + "_Forearm", s + "_Fold", s + "_Upper"} <= names
            if stage != "rig":
                assert {"Sleeve" + s, "Cuff" + s} <= names
            motion = next(c for c in doc["animations"] if c["name"] == "Flex" + s)
            animated = set()
            for channel in motion["channels"]:
                target = channel["target"]
                key = doc["nodes"][target["node"]]["name"]
                if (
                    re.fullmatch(s + "_(index|middle|ring|little|thumb)[123]", key)
                    and target["path"] == "rotation"
                ):
                    sampler = motion["samplers"][channel["sampler"]]
                    assert doc["accessors"][sampler["input"]]["count"] == 41
                    assert doc["accessors"][sampler["output"]]["count"] == 41
                    animated.add(key)
            assert len(animated) == 15
    for name in ["Napa", "Buff", "Canvas"]:
        mat = next(m for m in doc["materials"] if m["name"] == name)
        assert mat["normalTexture"] and mat["pbrMetallicRoughness"]["baseColorTexture"]
        assert mat["pbrMetallicRoughness"]["metallicRoughnessTexture"]
    return len(doc["images"])


def contact(tree, held, angle):
    # Millimetres in wrist coordinates, sampled against the curved centreline
    # of the grip. Ends taper at 38 mm, so only measure the loaded sections.
    gaps = []
    for lo, hi in [(-36, -26), (-16, -5), (10, 21), (31, 38)]:
        closest = 100
        for x in range(lo, hi + 1):
            sag = 4.14 * (x / 52) ** 2
            point = held + Vector((x, -sin(angle) * sag, -cos(angle) * sag))
            closest = min(closest, tree.find_nearest(point * 0.001)[3] * 1000)
        gaps.append(closest - 9)
    return gaps


def verify_arm(s):
    arm = bpy.data.objects["Arm" + s]
    shell = bpy.data.objects[s + " Grain • glove shell"]
    assert shell.parent == arm and len(arm.data.bones) == 19
    assert arm.animation_data.action.name == "Flex" + s
    held = Vector(arm["grip_mm"])
    assert (held - Vector((0, 119, -29.5))).length < 0.001
    pieces = [o for o in arm.children if o.type == "MESH"]
    assert {o["panel"] for o in pieces} == {"Sleeve", "Cuff", "Glove"}
    for obj in pieces:
        assert obj.data.uv_layers.active and obj.find_armature() == arm
        for v in obj.data.vertices:
            weights = [g.weight for g in v.groups if g.weight > 0]
            assert 0 < len(weights) <= 4 and abs(sum(weights) - 1) < 0.0001, (obj.name, v.index, weights)
    # Use a flood fill to reject fingers or thumbs disconnected from the palm.
    links = [set() for _ in shell.data.vertices]
    for edge in shell.data.edges:
        i, j = edge.vertices
        links[i].add(j)
        links[j].add(i)
    seen = {0}
    todo = [0]
    while todo:
        neighbours = links[todo.pop()] - seen
        seen.update(neighbours)
        todo.extend(neighbours)
    assert len(seen) == len(links)
    scene = bpy.context.scene
    record = []
    for step in range(81):
        scene.frame_set(step // 2, subframe=(step % 2) * 0.5)
        graph = bpy.context.evaluated_depsgraph_get()
        tree = BVHTree.FromObject(shell, graph)
        mesh = shell.evaluated_get(graph).data
        for i, j in tree.overlap(tree):
            if j <= i:
                continue
            assert set(mesh.polygons[i].vertices).intersection(mesh.polygons[j].vertices), (s, step / 2, i, j)
        if s == "L" and step >= 79:
            for twist in [-0.28, -0.2, -0.07, 0, 0.11, 0.19]:
                gaps = contact(tree, held, twist)
                assert all(-1.15 < g < 1.25 for g in gaps), (step, twist, gaps)
                record.extend(gaps)
    return {
        "pieces": len(pieces),
        "shell_vertices": len(seen),
        "poses": 81,
        "grip_clearance_mm": [round(min(record), 3), round(max(record), 3)] if record else None,
    }


def main(out):
    images = export_tests(out)
    bpy.ops.wm.open_mainfile(filepath=str(out / "final.blend"), load_ui=False, use_scripts=False)
    assert sum(bool(i.packed_file) for i in bpy.data.images) >= images
    result = {side: verify_arm(side) for side in "LR"}
    print("Hands", result)
    (out / "check.json").write_text(json.dumps(result, indent=2) + "\n")


if __name__ == "__main__":
    main(Path(sys.argv[sys.argv.index("--") + 1]).resolve())
