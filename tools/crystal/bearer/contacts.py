"""Compare the exported inlay to its source and test actual triangle contacts while animated."""

import json
import struct
import sys
from collections import defaultdict
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

STAGES = {"CrystalLow": 2, "CrystalMedium": 4, "CrystalSevere": 17}


def read_primitive(path):
    raw = path.read_bytes()
    length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20 : 20 + length])
    buffer = memoryview(raw)[28 + length :]

    def array(index, dims):
        a = doc["accessors"][index]
        view = doc["bufferViews"][a["bufferView"]]
        offset = view.get("byteOffset", 0) + a.get("byteOffset", 0)
        dtype = np.dtype({5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]])
        stride = view.get("byteStride", dims * dtype.itemsize)
        return np.ndarray(
            (a["count"], dims), dtype=dtype, buffer=buffer, offset=offset, strides=(stride, dtype.itemsize)
        )

    for n in doc["nodes"]:
        name = n["name"]
        if name not in STAGES:
            continue
        assert n["extras"]["crystalCount"] == STAGES[name], n
        primitives = doc["meshes"][n["mesh"]]["primitives"]
        assert len(primitives) == 1
        p = primitives[0]
        xyz = array(p["attributes"]["POSITION"], 3)
        ids = array(p["indices"], 1).reshape((-1, 3))
        pts = xyz[:, [0, 2, 1]].copy()
        pts[:, 1] *= -1
        yield name, pts, ids


def triangle_key(points):
    # glTF may re-order split vertices by UV seam and material.
    return {tuple(map(float, p)) for p in points}


def positions(obj):
    values = np.empty((len(obj.data.vertices), 3), dtype=np.float32)
    obj.data.vertices.foreach_get("co", values.ravel())
    return values


def triangles(obj):
    faces = np.empty((len(obj.data.loop_triangles), 3), dtype=np.int32)
    obj.data.loop_triangles.foreach_get("vertices", faces.ravel())
    return faces


def bvh(points, faces):
    return BVHTree.FromPolygons((points * 1000).tolist(), faces.tolist(), all_triangles=True)


def compare(out):
    groups = {}
    for name, xyz, ids in read_primitive(out / "final.glb"):
        obj = bpy.data.objects[name]
        assert np.allclose(np.asarray(obj.matrix_world), np.eye(4))
        assert obj["crystalCount"] == STAGES[name]
        assert triangle_key(positions(obj)) == triangle_key(xyz), name + " altered vertex set"
        faces = triangles(obj)
        assert len(faces) == len(ids)
        label = obj.data.attributes["Deposit"]
        tags = np.empty(len(obj.data.vertices), dtype=np.int32)
        label.data.foreach_get("value", tags)
        assert np.all(tags[faces[:, 0]] == tags[faces[:, 1]])
        assert np.all(tags[faces[:, 0]] == tags[faces[:, 2]])
        assert set(tags) == set(range(STAGES[name] + 1))
        parts = []
        for index in range(STAGES[name] + 1):
            section = faces[tags[faces[:, 0]] == index]
            mesh_vertex = obj.data.vertices[int(section[0, 0])]
            joint = obj.vertex_groups[max(mesh_vertex.groups, key=lambda g: g.weight).group].name
            assert joint in ("Drum", "ForeL", "UpperL", "Thorax", "CollarR", "PalmL", "ShinL")
            parts.append((joint, section))
        groups[name] = parts
    assert set(groups) == set(STAGES)
    return groups


def check(out):
    bpy.ops.wm.open_mainfile(filepath=str(out / "final.blend"), load_ui=False, use_scripts=False)
    rig = bpy.data.objects["BearerRig"]
    rig.hide_set(False)
    scene = bpy.context.scene
    for name in STAGES:
        obj = bpy.data.objects[name]
        obj.hide_set(False)
        obj.hide_render = False
    assert len([img for img in bpy.data.images if img.packed_file]) == 27
    assert len(rig.data.bones) == 70
    assert all(b in rig.data.bones for b in ["FootL", "FootR", "Mask", "Eye"])
    moves = {a.name: a for a in bpy.data.actions}
    assert set(moves) == {"Idle", "Walk", "Windup", "Strike", "Recover"}
    groups = compare(out)
    # ID zero is a crust under the three available loads, not an additional shard.
    # Test its physical contact with the bore before using it as a support surface.
    reference = [
        "Continuous body",
        "Tank bore",
        "Migrating growth",
        "Slipping mantle",
        "Shoulder scales",
        "Bell shell",
    ]
    base = {name: triangles(bpy.data.objects[name]) for name in reference}
    minima = defaultdict(lambda: 999999)
    misses = []
    frames = 0
    for clip, action in moves.items():
        rig.animation_data.action = action
        count = int(action.frame_end) - 1
        for f in range(count + 1):
            scene.frame_set(f + 1)
            graph = bpy.context.evaluated_depsgraph_get()

            def points(name, graph=graph):
                return positions(bpy.data.objects[name].evaluated_get(graph))

            surfaces = {name: bvh(points(name), faces) for name, faces in base.items()}
            frames += 1
            for name, parts in groups.items():
                pos = points(name)
                plate = bvh(pos, parts[0][1])
                for index, (joint, faces) in enumerate(parts):
                    if index == 0:
                        manifold = plate.overlap(surfaces["Tank bore"])
                    else:
                        prism = bvh(pos, faces)
                        assert not prism.overlap(surfaces["Bell shell"]), (
                            "Prism crosses helmet",
                            name,
                            clip,
                            f,
                            index,
                        )
                        if joint == "Drum":
                            manifold = prism.overlap(plate)
                        elif joint == "Thorax":
                            manifold = [p for s in reference[2:5] for p in prism.overlap(surfaces[s])]
                        else:
                            manifold = prism.overlap(surfaces["Continuous body"])
                    # Count unique intersecting crystal facets, not distance to a bounding box.
                    contacts = len({a for a, b in manifold})
                    key = (name, index, joint)
                    minima[key] = min(minima[key], contacts)
                    if contacts < 3:
                        misses.append((clip, f, name, index, joint, contacts))
    for name, parts in groups.items():
        counts = [minima[name, i, joint] for i, (joint, faces) in enumerate(parts)]
        print(name, "crystals", len(parts) - 1, "seat/bore", counts[0], "min contact facets", counts[1:])
    assert not misses, (len(misses), misses[:12])
    print("PASS inlay contacts", frames, "poses,", frames * sum(STAGES.values()), "individual crystal checks")


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if not args:
        raise SystemExit("Supply the export directory after --")
    check(Path(args[0]).resolve())
