"""Blender 5.2. Run with --background --factory-startup --disable-autoexec."""

import argparse
import json
from pathlib import Path
import struct
import sys
import bpy
import bmesh
from math import pi
from mathutils import Quaternion

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
from forge import parts, surfaces, armature, surface
import anatomy

parser = argparse.ArgumentParser()
parser.add_argument("--out", type=Path, required=True)
parser.add_argument("--name", default="final")
parser.add_argument(
    "--quick", action="store_true", help="Omit textures, action baking, process files and .blend"
)
parser.add_argument("--still", action="store_true", help="Skip animation for look development")
parser.add_argument("--only", default="cloth,gear")
parser.add_argument("--process", action="store_true")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
stages = set(args.only.split(","))
if (args.process or not (args.quick or args.still)) and not {"cloth", "gear"} <= stages:
    parser.error("Full assembly is required when exporting process files or animation")
out = args.out.resolve()
out.mkdir(parents=True, exist_ok=True)
source = ROOT / "docs/art/workshop/keeper-body-01/keeper-fit.blend"
bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.name = "Canticle"
scene.render.fps = 30
anatomy.flesh(bpy.data.objects["Keeper rig"], next(o for o in scene.objects if o.type == "MESH"))
for obj in list(scene.objects):
    bpy.data.objects.remove(obj, do_unlink=True)
bpy.data.orphans_purge(do_recursive=True)
if "cloth" in stages:
    import vestment

    vestment.cut()
if "gear" in stages:
    import reliquary

    reliquary.equip()
rig = armature()
for part in parts:
    part.build()
bpy.context.view_layer.update()
groups = {}
for part in parts:
    if part.obj:
        groups.setdefault(part.stage, []).append(part.obj)
for group, items in groups.items():
    print(group, len(items), "pieces,", sum(len(p.data.loop_triangles) for p in items), "triangles")
print("Materials", len(surfaces), "bones", len(rig.data.bones))
grades = ["CrystalLow", "CrystalMedium", "CrystalSevere"]


def select(items):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in items:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = items[0]


def combine(name, keys, clay=False, static=False):
    objects = []
    for k in keys:
        for ob in groups.get(k, []):
            other = ob.copy()
            other.data = ob.data.copy()
            other.hide_viewport = other.hide_render = False
            scene.collection.objects.link(other)
            objects.append(other)
    if not objects:
        return None
    select(objects)
    if len(objects) > 1:
        bpy.ops.object.join()
    obj = objects[0]
    obj.name = name
    if clay:
        obj.data.materials.clear()
        obj.data.materials.append(surface("Clay"))
    if static:
        obj.modifiers.clear()
        obj.parent = None
        obj.vertex_groups.clear()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj


def pack(path, animated):
    blob = path.read_bytes()
    off = 20 + struct.unpack_from("<I", blob, 12)[0]
    doc = json.loads(blob[20:off])
    root = doc["scenes"][doc.get("scene", 0)]
    # glTF skinning already includes the joint hierarchy.
    for rigroot in doc["nodes"]:
        name = rigroot["name"]
        if name in grades:
            rigroot.setdefault("extras", {})["crystalCount"] = sum(
                piece.crystal_count for piece in parts if piece.stage == name
            )
        if rigroot["name"] != "ChoirSkeleton":
            continue
        for i in rigroot.get("children", [])[:]:
            if "skin" in doc["nodes"][i]:
                rigroot["children"].remove(i)
                root["nodes"].append(i)
    if animated:
        takes = {a["name"]: a for a in doc["animations"]}
        if set(takes) != set(clips):
            raise ValueError("Action names: " + str(list(takes)))
        doc["animations"] = [takes[name] for name in clips]
    data = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    data += b" " * (-len(data) % 4)
    path.write_bytes(
        blob[:8]
        + struct.pack("<II", 20 + len(data) + len(blob) - off, len(data))
        + b"JSON"
        + data
        + blob[off:]
    )


def export(stem, objects, static=False, clay=False, animate=False):
    items = list(filter(None, objects))
    select(items + ([] if static else [rig]))
    path = out / (stem + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_skins=not static,
        export_yup=True,
        export_animations=animate,
        export_animation_mode="ACTIONS",
        export_frame_range=False,
        export_anim_slide_to_zero=True,
        export_tangents=not args.quick and not clay,
        export_texcoords=not clay,
        export_vertex_color="NONE" if clay else "ACTIVE",
        export_copyright="COH | Choirmaster. Based on Dan Ulrich CC0 Human Base Meshes 1.4.1",
    )
    pack(path, animate)
    for item in items:
        bpy.data.objects.remove(item, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)


if args.process:
    export("body", [combine("AsceticStudy", ["body"], True, True)], True, True)
    export("rig", [combine("AsceticSkin", ["body"], True)], False, True)
    export("cloth", [combine("RaggedHabit", ["body", "cloth"])])
    export("gear", [combine("ShellAndChimes", ["gear", "CrystalMedium"])])
if not args.quick:
    import coating

    coating.paint()
animated = not args.quick and not args.still
if animated:
    from performance import bake

    clips = bake(rig, scene)
if not args.quick:
    for tag in ("CrystalLow", "CrystalSevere"):
        for o in groups.get(tag, []):
            o.hide_viewport = o.hide_render = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            sp = area.spaces.active
            sp.shading.type = "MATERIAL"
            sp.shading.color_type = "MATERIAL"
            sp.shading.use_scene_world = False
            sp.shading.use_scene_lights = False
            sp.overlay.show_overlays = False
            view = sp.region_3d
            view.view_location = (0.12, 0, 1.14)
            view.view_distance = 3.28
            view.view_rotation = Quaternion((1, 0, 0), pi / 2)
            view.view_perspective = "ORTHO"
    select([rig])
    restore = coating.authoring_colors()
    bpy.ops.wm.save_as_mainfile(filepath=str(out / (args.name + ".blend")), compress=True)
    restore()
export(
    args.name,
    [combine("Cantor", ["body", "cloth", "gear"])] + [combine(g, [g]) for g in grades],
    animate=animated,
)
