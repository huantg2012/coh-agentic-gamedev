"""Audit the evaluated, skinned hands against the face, hood and instrument."""

import json
import bpy
from mathutils.bvhtree import BVHTree

context = bpy.context
scene = context.scene
rig = bpy.data.objects["ChoirSkeleton"]
body = bpy.data.objects["Ascetic | continuous figure"]
digits = ("Palm", "Little", "Ring", "Middle", "Index", "Thumb")
vtx = {
    v.index
    for v in body.data.vertices
    if any(body.vertex_groups[g.group].name.startswith(digits) and g.weight > 0.35 for g in v.groups)
}
fingers = [tuple(p.vertices) for p in body.data.polygons if all(i in vtx for i in p.vertices)]
if not fingers:
    raise RuntimeError("No weighted hand faces in source")
test = ("Nacre |", "Fluted edge", "Silence |", "Cowl |", "Veil |", "Cantus |", "Bronze bell")
objects = [o for o in scene.objects if o.type == "MESH" and o.name.startswith(test)]
for mesh in [body] + objects:
    if not mesh.matrix_world.is_identity:
        raise RuntimeError("Unexpected transform on " + mesh.name)
depsgraph = context.evaluated_depsgraph_get()
checked = {}
contacts = []
for action in bpy.data.actions:
    rig.animation_data.action = action
    count = int(action.frame_end) - 1
    rate = 2 if action.name == "Strike" else 1
    checked[action.name] = count * rate + 1
    for i in range(count * rate + 1):
        scene.frame_set(i // rate + 1, subframe=(i % rate) / rate)
        depsgraph.update()
        positions = [v.co for v in body.evaluated_get(depsgraph).data.vertices]
        hand_tree = BVHTree.FromPolygons(positions, fingers)
        for other in objects:
            contacts_at_frame = hand_tree.overlap(BVHTree.FromObject(other, depsgraph))
            if contacts_at_frame:
                contacts.append([action.name, 1 + i / rate, other.name, len(contacts_at_frame)])
if len(checked) != 5 or len(objects) < 20:
    raise RuntimeError("Incomplete rig or missing equipment in authoring file")
print(
    json.dumps(
        dict(checkedFrames=checked, handFaces=len(fingers), targets=len(objects), contacts=contacts),
        separators=(",", ":"),
    )
)
if contacts:
    raise RuntimeError("Hand intersects the cowl, mask or fan")
