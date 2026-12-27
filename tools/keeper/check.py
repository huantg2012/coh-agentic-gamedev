"""Sample the saved Keeper actions, independently of motion generation and baking.

blender -b --disable-autoexec path/to/rig.blend --python-exit-code 1 -P tools/keeper/check.py
Repeat with the fully dressed .blend. No files or source poses are rewritten.
"""
from collections import defaultdict
from time import perf_counter

import bmesh
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree


# Count the repeated end key as a sample, but not as an extra frame of duration.
FIT = {'关节检查': 180}
DRESSED = {
    '持灯待机': 156, '行走': 36, '起步与收步': 102, '原地转身': 108,
    '坐下与起身': 150, '举灯观察': 126, '疲惫待机': 144,
}
PACES = {'慢走': 40, '跑步': 22}
STRIDES = {'行走': 1200, '慢走': 1000 * 40/30, '跑步': 2800 * 22/30}
PREFIXES = {
    'glove.R': ('Glove | R',), 'glove.L': ('Glove | L',),
    'skirt': ('Skirt •',), 'pouch': ('Satchel •',),
    'legs': ('Canvas •', 'Boot upper'),
    'torso': ('Oilskin • field', 'Oilskin • double fly'),
    'cuffs': ('Leather • storm cuff', 'Gauntlet |'),
    'sleeves': ('Oilskin • gathered sleeve',),
    'cape': ('Mantle • storm collar',),
    'tread': ('Tread',),
    # Exclude the turned-in facing which closes against the tucked trouser.
    'trousers': ('Canvas • tucked', 'Canvas • outside'),
    'boots': ('Boot upper', 'Shaft piping', 'Heel seam', 'Boot strap', 'Boot binding',
              'Boot buckle', 'Strap punch', 'Tongue'),
}
BODY = ('skirt', 'guard', 'pouch', 'legs', 'seat', 'torso')
PRIMARY = [(a, b) for a in ('glove.R', 'glove.L', 'lamp') for b in BODY]
PRIMARY += [('trousers', 'boots'), ('boot.L', 'boot.R')]
# Cloth intentionally overlaps at some seams. Report these for visual review.
LAYERS = [('cuffs', part) for part in BODY + ('lamp',)]
LAYERS += [('cape', 'sleeves'), ('cape', 'torso')]
LAYERS += [(a, b) for a in ('pouch', 'skirt', 'guard') for b in ('legs', 'seat')]


def groups_for(meshes):
    groups = {key: [o for o in meshes if o.name.startswith(prefix)]
              for key, prefix in PREFIXES.items()}
    groups['lamp'] = [o for o in meshes if 'Lantern' in o.vertex_groups]
    soles = [o for o in meshes if o.name.startswith(('Layered rubber sole', 'Stacked hide welt', 'Sole bead'))]
    for side in ('L','R'):
        groups['boot.' + side] = [o for o in groups['boots'] + groups['tread'] + soles
                                  if any(g.name.endswith('.'+side) for g in o.vertex_groups)]
    for key, items in groups.items():
        if not items:
            raise ValueError(f'Missing mesh group: {key}')
    # Distinguish the inner flap and trouser seat at the hips from outer fabric.
    for key, parent, prefix in [('guard', 'skirt', 'Skirt • inner'), ('seat', 'legs', 'Canvas • seat')]:
        groups[key] = [o for o in groups[parent] if o.name.startswith(prefix)]
        groups[parent] = [o for o in groups[parent] if not o.name.startswith(prefix)]
    print('Tested meshes:', {k: len(v) for k, v in groups.items()}, flush=True)
    return groups


def fit_contacts(obj, graph):
    # Evaluate the armature AND the export-level subdivision. Test distinct
    # polygon pairs only. Edges shared by neighbours are not self-intersections.
    bm = bmesh.new()
    try:
        bm.from_object(obj, graph)
        bm.transform(obj.evaluated_get(graph).matrix_world)
        z = min(v.co.z for v in bm.verts) * 1000
        tree = BVHTree.FromBMesh(bm)
        bm.faces.ensure_lookup_table()
        count = sum(1 for i, j in tree.overlap(tree)
                    if i < j and set(bm.faces[i].verts).isdisjoint(bm.faces[j].verts))
    finally:
        bm.free()
    return z, {'body/body': count}


def surface(objects, graph, tread=False):
    # Object names survive in the editable source. Evaluate each modifier stack
    # and use Blender's current tessellation, including deformed non-planar quads.
    points, triangles, offset = [], [], 0
    for obj in objects:
        evaluated = obj.evaluated_get(graph)
        data = evaluated.data
        xyz = np.empty((len(data.vertices), 3), dtype=np.float32)
        data.vertices.foreach_get('co', xyz.ravel())
        matrix = np.asarray(evaluated.matrix_world)
        points.append(xyz @ matrix[:3, :3].T + matrix[:3, 3])
        if not tread:
            tri = np.empty((len(data.loop_triangles), 3), dtype=np.int32)
            data.loop_triangles.foreach_get('vertices', tri.ravel())
            triangles.append(tri + offset)
            offset += len(data.vertices)
    coords = np.concatenate(points) * 1000
    if not np.isfinite(coords).all():
        raise ValueError(f'Non-finite evaluated vertex in {objects[0].name}')
    if tread:
        return coords
    return BVHTree.FromPolygons(coords.tolist(), np.concatenate(triangles).tolist(),
                                all_triangles=True)


def costume_contacts(groups, graph):
    trees = {key: surface(objects, graph, key == 'tread') for key, objects in groups.items() if objects}
    pairs = {a + '/' + b: len(trees[a].overlap(trees[b])) for a, b in PRIMARY + LAYERS
             if a in trees and b in trees}
    return trees['tread'], pairs


def sample(action, frames, scene, arm, meshes, groups):
    start = perf_counter()
    if tuple(action.frame_range) != (1, frames + 1):
        raise ValueError(f'{action.name}: expected 1..{frames+1}, got {tuple(action.frame_range)}')
    anim = arm.animation_data
    anim.action = action
    anim.action_slot = action.slots[0]
    contacts = defaultdict(list)
    heights = []
    errors = []
    excursion = 0
    last_tread = None
    slip = []
    for frame in range(1, frames + 2):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        bones = arm.evaluated_get(graph).pose.bones
        pose = np.array([b.matrix for b in bones])
        if not np.isfinite(pose).all():
            raise ValueError(f'{action.name} frame {frame}: non-finite bone transform')
        if frame == 1:
            first = pose
            if not groups:
                rest = np.array([b.bone.matrix_local for b in bones])
                if np.max(np.abs(first - rest)) > 1e-4:
                    errors.append('First frame differs from A-pose')
        excursion = max(excursion, np.linalg.norm((pose - first)[:, :3, 3], axis=1).max() * 1000)
        if groups:
            tread, counts = costume_contacts(groups, graph)
            height = tread[:, 2].min()
            if action.name in STRIDES:
                # Restore the game's forward translation before comparing
                # tread vertices grounded on both sides of a frame interval.
                tread[:, 1] -= STRIDES[action.name] * (frame - 1) / frames
                if last_tread is not None:
                    planted = np.maximum(last_tread[:, 2], tread[:, 2]) <= .1
                    if planted.any():
                        slip.append(np.linalg.norm((tread - last_tread)[planted, :2], axis=1).max())
                    elif action.name != '跑步' or (frame - 2) % 11 < 8:
                        errors.append(f'No shared support point at frame {frame}')
                last_tread = tread
        else:
            height, counts = fit_contacts(meshes[0], graph)
        heights.append(height)
        for pair, n in counts.items():
            if n:
                contacts[pair].append((frame, n))

    delta = np.abs(pose - first)
    position = delta[:, :3, 3].max() * 1000
    axes = delta[:, :3, :3].max()
    print(f'{action.name}: {frames + 1} frames, floor {min(heights):.4f}..{max(heights):.4f} mm, '
          f'max joint travel {excursion:.2f} mm, loop delta {position:.5f} mm / {axes:.3g} axis, '
          f'{perf_counter() - start:.1f}s', flush=True)
    if excursion < 1:
        errors.append('No movement detected')
    if position > .1 or axes > .0001:
        errors.append('Loop endpoints differ')
    if action.name == '跑步':
        # Frames 9 and 10 of each half-cycle are clear of the ground.
        if any(not (0.25 < z < 150) if i % 11 > 8 else abs(z) > .25 for i, z in enumerate(heights)):
            errors.append('Run support or airborne frames out of phase')
    elif max(abs(z) for z in heights) > .25:
        errors.append('Support surface departs from ground by more than 0.25 mm')
    if slip:
        print(f'  {STRIDES[action.name]:.1f} mm stride: {len(slip)} intervals, peak tread slip {max(slip):.3f} mm', flush=True)
        if max(slip) > 2:
            errors.append('Support point moved more than 2 mm within one frame')
    for pair, events in contacts.items():
        frame, peak = max(events, key=lambda event: event[1])
        msg = (f'{pair}: {len(events)} frames within {events[0][0]}..{events[-1][0]}, '
               f'peak {peak} face pairs at frame {frame}')
        if tuple(pair.split('/')) in LAYERS:
            print('  WARN', msg, flush=True)
        else:
            errors.append(msg)
    for msg in errors:
        print('  ERROR', msg, flush=True)
    return len(errors)


def main():
    scene = bpy.context.scene
    arm, = [obj for obj in scene.objects if obj.type == 'ARMATURE']
    meshes = [obj for obj in scene.objects if obj.type == 'MESH' and not obj.hide_render]
    groups = groups_for(meshes) if len(meshes) > 1 else None
    expected = DRESSED if groups else FIT
    if groups and set(PACES).intersection(bpy.data.actions.keys()):
        expected = DRESSED | PACES
    if scene.render.fps / scene.render.fps_base != 30:
        raise ValueError('Expected 30 frames per second')
    if set(bpy.data.actions.keys()) != set(expected):
        raise ValueError(f'Expected {list(expected)}, got {bpy.data.actions.keys()}')
    print(bpy.data.filepath, len(arm.data.bones), 'bones,', len(meshes), 'meshes', flush=True)
    errors = sum(sample(bpy.data.actions[key], length, scene, arm, meshes, groups)
                 for key, length in expected.items())
    if errors:
        raise RuntimeError(f'{errors} failed checks')
    print('PASS', len(expected), 'actions,', sum(expected.values()) + len(expected),
          'samples including end keys. Review any layer warnings separately.', flush=True)


if __name__ == '__main__':
    main()
