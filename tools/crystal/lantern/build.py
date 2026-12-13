"""Run in Blender's Python interpreter to build a self-contained lamp.

Blender -b --factory-startup --python-exit-code 1 -P tools/crystal/lantern/build.py -- --output /path/to/export
"""

import argparse
import json
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from lamp import construct, mount


def draft():
    result = {}
    for key, rgba, metal in [
        ("Iron", (0.056, 0.054, 0.058, 1), 0.68),
        ("Brass", (0.32, 0.159, 0.075, 1), 0.78),
        ("Grip", (0.037, 0.022, 0.018, 1), 0.01),
        ("Glass", (0.43, 0.23, 0.117, 0.21), 0),
        ("Wick", (0.98, 0.63, 0.17, 1), 0),
    ]:
        m = bpy.data.materials.new(key)
        m.use_nodes = True
        b = m.node_tree.nodes.get("Principled BSDF")
        b.inputs["Base Color"].default_value = rgba
        b.inputs["Metallic"].default_value = metal
        b.inputs["Roughness"].default_value = 0.4 if key != "Glass" else 0.12
        if key == "Glass":
            m.surface_render_method = "BLENDED"
            b.inputs["Alpha"].default_value = 0.2
        if key == "Wick":
            b.inputs["Emission Color"].default_value = (1, 0.44, 0.065, 1)
            b.inputs["Emission Strength"].default_value = 6.0
        m.use_backface_culling = True
        result[key] = m
    return result


def stats(root):
    summary = {}
    for obj in root.children_recursive:
        if obj.type != "MESH":
            continue
        pts = [obj.matrix_world @ v.co for v in obj.data.vertices]
        summary[obj.name] = {
            "vertices": len(pts),
            "triangles": sum(len(p.vertices) - 2 for p in obj.data.polygons),
            "xyz_mm": [[round(s(v[d] for v in pts) * 1000, 4) for s in (min, max)] for d in range(3)],
        }
    return summary


def frame_in_blender():
    """A metre-scale default viewport would hide the whole lamp on reopening."""
    for area in bpy.context.screen.areas:
        if area.type != "VIEW_3D":
            continue
        view = area.spaces.active
        view.clip_start = 0.001
        view.overlay.show_overlays = False
        view.shading.type = "MATERIAL"
        view.region_3d.view_location = (0, 0, -0.153)
        view.region_3d.view_distance = 0.68
        view.region_3d.view_rotation = Vector((0.16, -1, 0.11)).to_track_quat("Z", "Y")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--draft", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=True)
    base = out / ("draft" if args.draft else "final")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1
    scene.unit_settings.length_unit = "MILLIMETERS"
    atlas, parts = construct()
    print("Steel strip length", atlas.length)
    if args.draft:
        materials = draft()
    else:
        from patina import finish

        materials = finish(atlas, out)
    root = mount(parts, materials)
    bpy.context.view_layer.update()
    summary = stats(root)
    print(json.dumps(summary, indent=1))
    print("Triangles", sum(item["triangles"] for item in summary.values()))
    base.with_suffix(".json").write_text(json.dumps(summary, indent=2))
    bpy.context.view_layer.objects.active = root
    root.select_set(True)
    frame_in_blender()
    bpy.ops.wm.save_as_mainfile(filepath=str(base.with_suffix(".blend")), compress=True)
    bpy.ops.export_scene.gltf(
        filepath=str(base.with_suffix(".glb")),
        export_format="GLB",
        export_yup=True,
        export_materials="EXPORT",
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_image_format="AUTO",
        export_tangents=False,
        export_extras=True,
    )
    print("Wrote", base.with_suffix(".glb"))


if __name__ == "__main__":
    main()
