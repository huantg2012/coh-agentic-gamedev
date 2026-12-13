"""Reproducible Blender export of the Keeper's two skinned first-person arms."""

import sys, argparse
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from workbench import *
from glove import fit, seams
import sleeve, pose, surface


def pack(arm):
    result = []
    groups = {
        label: [ob for ob in arm.parts if ob["panel"] == label] for label in ["Glove", "Cuff", "Sleeve"]
    }
    for label, group in groups.items():
        if not group:
            continue
        ob = max(group, key=lambda o: len(o.data.vertices))
        select(group, ob)
        if len(group) > 1:
            bpy.ops.object.join()
        # Blender's tangent solver needs convex triangles/quads. Preserve the
        # winding of every cuff panel and collar while splitting the welt ends.
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.update()
        ob.name = ob.data.name = label + arm.s
        result.append(ob)
    arm.parts = result
    for ob in arm.parts:
        print(ob.name, len(ob.data.vertices), "verts", len(ob.data.loop_triangles), "tris", flush=True)


def check(arm):
    mesh = next((o for o in arm.parts if "glove shell" in o.name), None)
    if not mesh:
        return
    sc = bpy.context.scene
    sc.frame_set(40)
    pose = arm.rig.pose.bones
    obj = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
    tree = BVHTree.FromObject(mesh, bpy.context.evaluated_depsgraph_get())
    print(
        "Contact",
        arm.s,
        [round(tree.find_nearest((GRASP + X * x) * 0.001)[3] * 1000, 2) for x in range(-44, 45, 4)],
    )
    for key in FINGERS:
        bones = [pose[arm.s + "_" + key + str(i)] for i in [1, 2, 3]]
        line = [b.head for b in bones] + [bones[-1].tail]
        print(key, " → ".join(" ".join(str(round(c * 1000)) for c in p) for p in line))


def build(out, stage, quick):
    bpy.ops.wm.open_mainfile(filepath=str(FIT), load_ui=False, use_scripts=False)
    bpy.context.preferences.filepaths.save_version = 0
    sc = bpy.context.scene
    sc.name = "Tide Mark | View arms"
    sc.frame_start = 0
    sc.frame_end = 40
    sc.render.fps = 30
    sc.frame_set(0)
    sources = list(sc.objects)
    rig = bpy.data.objects["Keeper rig"]
    body = next(o for o in sources if o.type == "MESH")
    mats = surface.make(quick or stage < 7, out / "maps")
    arms = []
    for side in ["L", "R"]:
        arm = Arm(body, rig, side, mats, stage)
        arms.append(arm)
        hand = fit(arm, stage >= 5)
        if stage >= 5:
            seams(arm, hand)
            first = len(arm.parts)
            sleeve.cuff(arm)
            for item in arm.parts[first:]:
                item["panel"] = "Cuff"
            sleeve.sleeve(arm)
        surface.weather(arm, quick or stage < 7)
        if stage >= 4:
            pose.bake(arm)
    for ob in sources:
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    filename = {3: "body", 4: "rig", 5: "cloth", 7: "draft" if quick else "final"}[stage]
    path = out / filename
    sc.frame_set(40)
    for arm in arms:
        check(arm)
    sc.frame_set(11)
    # The centimetre-scale assembly must also be easy to find in the editable file.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != "VIEW_3D":
                continue
            view = area.spaces.active
            view.clip_start = 0.0005
            view.region_3d.view_location = (0, -0.18, 0)
            view.region_3d.view_distance = 1.02
            view.region_3d.view_rotation = Q(X, 0.407)
            view.shading.color_type = "MATERIAL"
            view.overlay.show_overlays = False
    if stage == 7:
        select([a.rig for a in arms], arms[0].rig)
        bpy.ops.wm.save_as_mainfile(filepath=str(path) + ".blend", compress=True)
    for arm in arms:
        pack(arm)
    sc.frame_set(0)
    select([o for arm in arms for o in [arm.rig, *arm.parts]], arms[0].rig)
    bpy.ops.export_scene.gltf(
        filepath=str(path) + ".glb",
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_skins=stage >= 4,
        export_animations=stage >= 4,
        export_yup=True,
        export_animation_mode="ACTIONS",
        export_frame_range=False,
        export_anim_slide_to_zero=True,
        export_texcoords=True,
        export_tangents=not quick and stage >= 7,
        export_vertex_color="ACTIVE",
        export_extras=True,
        export_force_sampling=True,
        export_bake_animation=False,
        export_reset_pose_bones=True,
    )


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--quick", action="store_true")
    p.add_argument("--all", action="store_true")
    p.add_argument("--stage", type=int, choices=(3, 4, 5, 7))
    args = p.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    path = args.out.resolve()
    path.mkdir(exist_ok=True, parents=True)
    if args.all and args.stage:
        p.error("Select --all or --stage")
    for stage in [3, 4, 5, 7] if args.all else [args.stage or 7]:
        build(path, stage, args.quick)


if __name__ == "__main__":
    main()
