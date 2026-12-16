"""Build the editable .blend, four process proofs and animated game file in Blender 5.2."""

import argparse
from pathlib import Path
import sys
import bmesh
import bpy
from mathutils import Quaternion
import numpy as np

HERE = Path(__file__).resolve().parent
WORKSHOP = HERE.parents[1] / "docs/art/workshop"
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from forming import X, Z, GRADES, coat
import firing


def dress(ob, color):
    """Retain the rig's old textile relief and baked contact, re-dye each section."""
    mesh = ob.data
    layers = mesh.color_attributes
    layer = layers.active_color
    if layer:
        layer.name = "Firing"
        rgba = np.empty((len(layer.data), 4), np.float32)
        layer.data.foreach_get("color", rgba.ravel())
        rgba[:, :3] = np.minimum(1.0, rgba[:, :3] * np.array(color))
        layer.data.foreach_set("color", rgba.ravel())
    if mesh.uv_layers:
        mesh.uv_layers.active.name = "Dust"
    for mat in mesh.materials:
        if not mat.use_nodes:
            continue
        tree = mat.node_tree
        p = tree.nodes.get("Principled BSDF")
        if p is None:
            continue
        source = p.inputs["Base Color"]
        if source.is_linked and source.links[0].from_node.type == "MIX_RGB":
            previous = source.links[0].from_node.inputs[1]
            if previous.is_linked:
                tree.links.new(previous.links[0].from_socket, source)
            else:
                c = previous.default_value
                tree.links.remove(source.links[0])
                source.default_value = c


def template(stoker, dye=None):
    word = "bearer" if stoker else "choir"
    source = WORKSHOP / f"rift-{word}-binding-02/{word}.blend"
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    sc = bpy.context.scene
    rig = next(ob for ob in sc.objects if ob.type == "ARMATURE")
    rig.hide_set(False)
    rig.hide_render = False
    rig.data.pose_position = "REST"
    bpy.context.view_layer.update()
    body = []
    anatomy = ("Ascetic |", "Long toe", "Tendon sheaths", "Horn nails", "Fitted inner")
    cloth = (
        "Interior |",
        "Vestment |",
        "Knotted sash",
        "Sweep |",
        "Heel veil",
        "Scapular |",
        "Vespers |",
        "Upper sleeve",
        "Raising sleeve",
        "Falling sleeve",
    )
    for ob in list(sc.objects):
        if ob.type != "MESH":
            continue
        if stoker:
            stage = ob.get("stage", 6)
            if ob.name in (
                "Seal folds",
                "Saddle fibres",
                "Compressed saddle",
                "Binding roots",
                "Hawser",
                "Clasped ribs",
            ):
                stage = 6
            elif stage > 5:
                stage = 0
        else:
            stage = 3 if ob.name.startswith(anatomy) else 5 if ob.name.startswith(cloth) else 0
        if not stage:
            bpy.data.objects.remove(ob, do_unlink=True)
            continue
        ob.hide_render = False
        ob.hide_set(False)
        ob["stage"] = stage
        mat = ob.data.materials[0].name
        if stoker and ob.name == "Continuous body":
            # Keep toe soles on the same measured plane. Enlarge the load-bearing
            # shins and palms along the rest normals, retaining all skin weights.
            vertices = ob.data.vertices
            normals = [v.normal.copy() for v in vertices]
            for v, n in zip(vertices, normals):
                width = 0.0
                for g in v.groups:
                    name = ob.vertex_groups[g.group].name
                    amount = 0.012 if name.startswith(("Foot", "Palm", "Shin", "Thigh")) else 0.004
                    width += g.weight * amount
                p = v.co.copy()
                v.co += n * width * min(1.0, p.z / 0.08)
            ob.data.update()
        if stoker:
            c = (1.43, 0.78, 0.52) if mat == "BearerSkin" else (1.28, 0.78, 0.53)
            if mat in ("BearerSkirt", "BearerHem", "BearerScrim"):
                c = (0.73, 0.65, 0.63)
        else:
            c = (0.54, 0.57, 0.73)
            if mat in ("Skin", "Claw"):
                c = (1.48, 1.11, 0.86)
            if "mourning band" in ob.name or "placket" in ob.name or "sash" in ob.name:
                c = (1.92, 0.46, 0.27)
        dress(ob, dye(mat, ob.name, stage) if dye else c)
        body.append(ob)
    bpy.data.orphans_purge(do_recursive=True)
    assert all(k in bpy.data.actions for k in ("Idle", "Walk", "Windup", "Strike", "Recover"))
    rig["source_fit"] = str(source.relative_to(WORKSHOP))
    rig["visible_grade"] = "CrystalMedium"
    rig["primary_lens"] = "Eye"
    return rig, body


def select(items):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in items:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = items[0]


def export(filename, rig, parts, stage, *, figure="KilnFigure", region="Cinder Ridge"):
    animated = stage == 7
    skinned = stage >= 4
    copies = {}
    groups = []
    for item in parts:
        if item["stage"] > stage:
            continue
        variant = item.name in GRADES
        if variant and not animated and item.name != "CrystalMedium":
            continue
        group = item.name if variant and animated else figure
        if variant and animated:
            groups.append((item, item.name))
            item.name = "Section_" + item.name
        copy = item.copy()
        copy.data = item.data.copy()
        for key in list(copy.keys()):
            del copy[key]
        if not animated:
            copy.data.materials.clear()
            copy.data.materials.append(coat("Study"))
        if not skinned:
            copy.parent = None
            copy.modifiers.clear()
            copy.vertex_groups.clear()
        bpy.context.scene.collection.objects.link(copy)
        copies.setdefault(group, []).append(copy)
    meshes = []
    for name, batch in copies.items():
        select(batch)
        if len(batch) > 1:
            bpy.ops.object.join()
        mesh = bpy.context.active_object
        mesh.name = name
        mesh.data.name = name
        bm = bmesh.new()
        bm.from_mesh(mesh.data)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(mesh.data)
        bm.free()
        mesh.data.update()
        if skinned:
            bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
            bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
        meshes.append(mesh)
    rig.data.pose_position = "POSE" if animated else "REST"
    bpy.context.scene.frame_set(1)
    select(meshes + ([rig] if skinned else []))
    bpy.ops.export_scene.gltf(
        filepath=str(filename),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_extras=False,
        export_skins=skinned,
        export_animations=animated,
        export_animation_mode="ACTIONS",
        export_frame_range=False,
        export_anim_slide_to_zero=True,
        export_texcoords=animated,
        export_tangents=animated,
        export_vertex_color="ACTIVE" if animated else "NONE",
        export_copyright=f"Last Lamplighter | {region}. Fitting topology by Dan Ulrich (CC0), Blender Human Base Meshes 1.4.1.",
    )
    print(
        "DELIVERY",
        filename,
        filename.stat().st_size,
        [(o.name, len(o.data.loop_triangles)) for o in meshes],
        flush=True,
    )
    for ob in meshes:
        bpy.data.objects.remove(ob, do_unlink=True)
    for ob, name in groups:
        ob.name = name


def save(rig, parts, path):
    bpy.data.orphans_purge(do_recursive=True)
    select([parts[0]])
    # glTF already reads the mesh colours directly. Material preview in the
    # editable source needs an explicit multiply node.
    materials = {mat for ob in parts for mat in ob.data.materials}
    for mat in materials:
        if not mat.use_nodes:
            continue
        tree = mat.node_tree
        p = tree.nodes.get("Principled BSDF")
        if not p:
            continue
        source = p.inputs["Base Color"]
        mix = tree.nodes.new("ShaderNodeMixRGB")
        mix.location = (-245, 398)
        mix.blend_type = "MULTIPLY"
        mix.inputs[0].default_value = 1.0
        if source.links:
            tree.links.new(source.links[0].from_socket, mix.inputs[1])
        else:
            mix.inputs[1].default_value = source.default_value
        vertex = tree.nodes.new("ShaderNodeVertexColor")
        vertex.layer_name = "Firing"
        vertex.location = (-507, 326)
        tree.links.new(vertex.outputs["Color"], mix.inputs[2])
        tree.links.new(mix.outputs[0], source)
    for ob in parts:
        if ob.name in (GRADES[0], GRADES[2]):
            ob.hide_set(True)
            ob.hide_render = True
    rig.hide_set(True)
    rig.show_in_front = True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            s = area.spaces.active
            s.overlay.show_overlays = False
            s.region_3d.view_distance = 4.28
            s.region_3d.view_location = (0, -0.12, 1.32)
            s.region_3d.view_rotation = Quaternion(Z, 0.23) @ Quaternion(X, 1.42)
            s.shading.type = "MATERIAL"
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("role", choices=("stoker", "reader"))
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--proof", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = args.out.resolve() / args.role
    out.mkdir(parents=True, exist_ok=True)
    rig, body = template(args.role == "stoker")
    kit = []
    __import__(args.role).build(kit)
    fittings = [sheet.file(rig) for sheet in kit]
    allparts = body + fittings
    if not args.proof:
        for stage, label in enumerate(("body", "rig", "cloth", "gear"), 3):
            export(out / (label + ".glb"), rig, allparts, stage)
    firing.surfaces(192 if args.proof else 512)
    firing.ambient(allparts, fittings, 4 if args.proof else 13)
    export(out / ("proof.glb" if args.proof else "final.glb"), rig, allparts, 7)
    if not args.proof:
        save(rig, allparts, out / (args.role + ".blend"))


if __name__ == "__main__":
    main()
