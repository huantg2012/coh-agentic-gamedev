"""Blender 5, headless. Render neutral workshop studies from the staged GLBs.
Usage: blender -b --factory-startup -t 6 -P tools/art/rift-sites/turntable.py -- <file.glb> ...
"""
from pathlib import Path
from math import radians, sin, cos
from mathutils import Vector
import sys
import bpy

args = sys.argv[sys.argv.index('--') + 1:]
draft = '--draft' in args
if draft:
    args.remove('--draft')


def aim(obj, target):
    obj.rotation_euler = (target - obj.location).to_track_quat('-Z', 'Y').to_euler()


def softbox(target, xyz, energy, colour, radius):
    bpy.ops.object.light_add(type='AREA', location=xyz)
    light = bpy.context.object
    light.data.energy = energy
    light.data.shape = 'DISK'
    light.data.size = radius
    light.data.color = colour
    aim(light, target)


for glb in args:
    source = Path(glb).resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 4 if draft else 12
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.cycles.diffuse_bounces = 2
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.world = bpy.data.worlds.new('高窗')
    sc.world.color = (0.16, 0.18, 0.23)
    sc.view_settings.exposure = -.58
    bpy.ops.import_scene.gltf(filepath=str(source),import_pack_images=False,merge_vertices=False)
    bpy.context.view_layer.update()
    roots = [obj for obj in sc.objects if obj.type == 'MESH']
    def vertices():
        return [obj.matrix_world @ vert.co for obj in roots for vert in obj.data.vertices]
    # Normalise for light falloff. Do not rescale the work in its archive.
    pts = vertices()
    size = max(p.x for p in pts) - min(p.x for p in pts)
    for obj in roots:
        obj.scale *= 5.6 / size
        obj.location *= 5.6 / size
    bpy.context.view_layer.update()
    pts = vertices()
    peak = max(p.z for p in pts)
    focus = Vector((0, 0, .45 * peak))
    bpy.ops.mesh.primitive_plane_add(size=230, location=(0, 0, -.006))
    ground = bpy.context.object
    paper = bpy.data.materials.new('灰纸')
    if not paper.use_nodes:
        paper.use_nodes = True
    mat = next(n for n in paper.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    mat.inputs['Base Color'].default_value = (.071, .081, .101, 1)
    mat.inputs['Roughness'].default_value = .9
    ground.data.materials.append(paper)
    softbox(focus, (-3.8, -4.2, 6.6), 685, (1, .895, .765), 4.7)
    softbox(focus, (4, -2, 3.2), 248, (.72, .835, 1), 4.7)
    softbox(focus, (1, 5.6, 6.5), 915, (.83, .915, 1), 4.1)
    softbox(focus, (-4, 2, 2), 145, (1, .865, .708), 2.6)
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    sc.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.clip_start = .05
    cam.data.clip_end = 180
    hall = '-shelter-' in source.stem
    crossing = '-crossing-' in source.stem
    width = 980 if draft else 1920
    aspect = 1.48 if hall else 2.17 if crossing else 1.81
    sc.render.resolution_x = width
    sc.render.resolution_y = round(width/aspect)
    finished = source.stem.endswith('-surface')
    name = source.stem.removesuffix('-body').removesuffix('-surface')
    views = [('body', 32 if hall else 17 if crossing else -25, 16 if hall else 20),
             ('reverse', -126 if hall else -154 if crossing else 140, 27 if hall else 34)]
    # U, V, H, crop width, yaw and pitch. Aim at the plumbing, bearings,
    # salt or wear under review, instead of enlarging the full image.
    close = {
        'grove-shelter': (-35, 43, 24, 50, -24, 11),
        'grove-crossing': (-67, 26, 16, 68, -16, 7),
        'grove-supply': (-14, 4, 8.6, 24, -42, 19),
        'kilns-shelter': (43, 44, 30, 55, 32, 11),
        'kilns-crossing': (-76, 26, 15, 74, 24, 13),
        'kilns-supply': (-16, 2, 9.2, 25, -51, 22),
        'soundings-shelter': (-43, 44, 31, 51, -21, 7),
        'soundings-crossing': (-74, 27, 17, 64, 21, 6),
        'soundings-supply': (-11, 3, 7.5, 26, -29, 25),
    }
    if finished:
        u, v, h, crop, yaw, pitch = close[name]
        views = [('surface', views[0][1], views[0][2]), ('detail', yaw, pitch)]
        sc.view_settings.exposure = .11
    for mark, azimuth, elevation in views:
        a, b = radians(azimuth), radians(elevation)
        cam.location = focus + 24 * Vector((sin(a)*cos(b), -cos(a)*cos(b), sin(b)))
        aim(cam, focus)
        bpy.context.view_layer.update()
        inv = cam.matrix_world.inverted()
        corners = [inv @ p for p in pts]
        x0, x1 = min(p.x for p in corners), max(p.x for p in corners)
        y0, y1 = min(p.y for p in corners), max(p.y for p in corners)
        cam.location += cam.rotation_euler.to_matrix() @ Vector(((x1+x0)*.5, (y1+y0)*.5, 0))
        cam.data.ortho_scale = max(x1-x0, (y1-y0)*aspect)*1.125
        if mark == 'detail':
            cam.location += Vector((u, -v, h))*(5.6/size) - focus - cam.rotation_euler.to_matrix() @ Vector(((x1+x0)*.5, (y1+y0)*.5, 0))
            cam.data.ortho_scale = crop*5.6/size
        sc.render.filepath = str(source.with_name(name+'-'+mark+'.png'))
        bpy.ops.render.render(write_still=True)
