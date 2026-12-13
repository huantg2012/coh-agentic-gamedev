"""Build the editable Bearer and its bind, fitting and runtime glTFs inside Blender."""

import argparse
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Quaternion

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True
import anatomy
import casting as c
import crystals
import motion
import panels
import pressure
import weather


def select(items):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in items:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = items[0]


def remove_covered_faces(mesh):
    # The saved source keeps a complete body. The renderer never needs the skin
    # inside the metal shell and in the centre of the opaque wrapped pelvis.
    bm = bmesh.new()
    bm.from_mesh(mesh)
    hidden = []
    for v in bm.verts:
        p = v.co / c.UNIT
        if (p - pressure.BELL).length < 53 or (389 < 850 - p.z < 454 and abs(p.x) < 76):
            hidden.append(v)
    bmesh.ops.delete(bm, geom=hidden, context="VERTS")
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def duplicate(ob, clay, skinned, trim):
    obj = ob.copy()
    obj.data = ob.data.copy()
    for prop in list(obj.keys()):
        if prop != "crystalCount":
            del obj[prop]
    bpy.context.scene.collection.objects.link(obj)
    if clay:
        obj.data.materials.clear()
        obj.data.materials.append(c.profile("Clay"))
        layer = obj.data.color_attributes.get("Patina")
        if layer:
            obj.data.color_attributes.remove(layer)
    if trim and ob.name == "Continuous body":
        remove_covered_faces(obj.data)
    if not skinned:
        obj.parent = None
        obj.modifiers.clear()
        obj.vertex_groups.clear()
    return obj


def assemble(items, label):
    select(items)
    if len(items) > 1:
        bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = label
    ob.data.name = label
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    if ob.parent:
        bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
        bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
    return ob


def export(path, parts, skinned=True, animated=False, clay=False):
    copies = {}
    for ob in parts:
        if ob.name.startswith("Crystal") and not clay:
            group = ob.name
            ob.name = "Workshop_" + group
            ob.data.name = ob.name
        else:
            group = "BearerBody"
        copies.setdefault(group, []).append(duplicate(ob, clay, skinned, not clay))
    nodes = [assemble(members, name) for name, members in copies.items()]
    select(nodes + ([c.rig] if skinned else []))
    triangles = [(m.name, len(m.data.loop_triangles)) for m in nodes]
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_extras=not clay,
        export_skins=skinned,
        export_yup=True,
        export_animations=animated,
        export_animation_mode="ACTIONS",
        export_frame_range=False,
        export_anim_slide_to_zero=True,
        export_texcoords=not clay,
        export_tangents=not clay,
        export_vertex_color="ACTIVE",
        export_copyright="COH - Bearer. Underlying fitting topology by Dan Ulrich (CC0), Blender Human Base Meshes 1.4.1",
    )
    for obj in nodes:
        bpy.data.objects.remove(obj, do_unlink=True)
    if not clay:
        for ob in parts:
            if ob.name.startswith("Workshop_Crystal"):
                ob.name = ob.name.removeprefix("Workshop_")
                ob.data.name = ob.name
    print("EXPORTED", path, path.stat().st_size, triangles, flush=True)


def save_source(path):
    arm = c.rig
    arm.show_in_front = True
    arm["primary_lens"] = "Eye"
    arm["visible_grade"] = "CrystalMedium"
    arm["viewer_note"] = (
        "Unhide the armature in the Outliner for joints. All five actions are in the Action Editor."
    )
    weather.show_colour()
    bpy.data.orphans_purge(do_recursive=True)
    select([next(o for o in c.parts if o.name == "Continuous body")])
    for ob in c.parts:
        if ob.name in ("CrystalLow", "CrystalSevere"):
            ob.hide_set(True)
            ob.hide_render = True
    arm.hide_set(True)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            space = area.spaces.active
            space.overlay.show_overlays = False
            space.region_3d.view_distance = 4.16
            space.region_3d.view_location = (0, -0.15, 1.16)
            space.region_3d.view_rotation = Quaternion(c.Z, 0.29) @ Quaternion(c.X, 1.47)
            space.shading.type = "MATERIAL"
    bpy.context.scene.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument(
        "--quick", action="store_true", help="Half-resolution texture proof and fewer contact rays"
    )
    parser.add_argument("--name", default="final", help="An alternative basename writes only the proof GLB")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    proof = args.name != "final"
    anatomy.build()
    panels.build()
    pressure.build()
    crystals.build()
    for ob in c.parts:
        print(f"{ob.name}: {len(ob.data.loop_triangles)} triangles")
    if not proof:
        for stage, label in [(3, "body"), (4, "rig"), (5, "cloth"), (6, "gear")]:
            parts = [
                ob
                for ob in c.parts
                if ob["stage"] <= stage and ob.name not in ("CrystalLow", "CrystalSevere")
            ]
            export(out / (label + ".glb"), parts, skinned=stage >= 4, clay=True)
    weather.prepare(args.quick)
    motion.bake(c.rig, bpy.context.scene)
    export(out / (args.name + ".glb"), c.parts, animated=True)
    if not proof:
        save_source(out / "final.blend")


if __name__ == "__main__":
    main()
