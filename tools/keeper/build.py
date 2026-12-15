"""Build Tide Mark on top of the approved A-pose. Run inside Blender. See README.md."""
import argparse
from collections import defaultdict
from pathlib import Path
import sys, json, struct
from math import pi
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Quaternion

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ARCHIVE = ROOT / 'docs/art/workshop'
args = argparse.ArgumentParser()
args.add_argument('--out', type=Path, default=Path('/tmp/keeper-v3'))
args.add_argument('--stage', type=int, default=10)
args.add_argument('--only', default='outfit,portrait,accessories')
args.add_argument('--quick', action='store_true', help='omit texture generation and animation')
args.add_argument('--still', action='store_true', help='omit animation')
args.add_argument('--blend', action='store_true')
args.add_argument('--name', default='keeper')
args.add_argument('--inspect', type=Path)
args.add_argument('--clips', nargs='+')
args = args.parse_args(sys.argv[sys.argv.index('--') + 1:])
args.out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(ARCHIVE / 'keeper-body-01/keeper-fit.blend'), load_ui=False, use_scripts=False)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.render.fps = 30
scene.name = 'Tide Mark | Keeper'
arm = bpy.data.objects['Keeper rig']
body = next(o for o in scene.objects if o.type == 'MESH')
parts = []
materials = {}
textured = not args.quick and args.stage >= 9
if args.stage != 4:
    bpy.context.view_layer.objects.active = arm
    arm.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    def control(name, parent, base, end):
        b = arm.data.edit_bones.new(name)
        b.head, b.tail = Vector(base)/1000, Vector(end)/1000
        b.parent = arm.data.edit_bones[parent]
        b.align_roll(Vector((0,-1,0)))
    for s,side in [(1,'L'),(-1,'R')]:
        for k,y in [('front',-80), ('side',0), ('back',85)]:
            control('skirt.'+k+'.'+side, 'pelvis', (105*s,y,900), (105*s,y,455))
        control('hem.'+side, 'skirt.front.'+side, (125*s,-210,558), (125*s,-210,443))
    if args.stage >= 6:
        control('Lantern', 'hand.L', (580,-43,856), (580,-43,531))
        control('Satchel', 'pelvis', (166,-119,1040), (166,-119,898))
    bpy.ops.object.mode_set(mode='OBJECT')

def run(name, **kwargs):
    path = HERE / (name+'.py')
    ns = {k:globals()[k] for k in ('bpy','bmesh','np','arm','body','parts','args','mesh','Vector','Matrix','Quaternion','scene','textured','materials')}
    ns.update(kwargs)
    exec(compile(path.read_text(), str(path), 'exec'), ns)
    return ns

def mesh(name, verts, faces, material, weight='chest', *, uv=None, smooth=True, stage=None):
    stage = stage if stage is not None else default_stage
    if stage > args.stage: return None
    data = bpy.data.meshes.new(name)
    v = np.asarray(verts,dtype=np.float64)
    if not np.isfinite(v).all(): raise ValueError(name)
    data.from_pydata((v*.001).tolist(), [], faces)
    data.update()
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    ob.parent = arm
    ob['stage'] = stage
    ob['finish'] = material
    data.materials.append(surface(material))
    if smooth: data.polygons.foreach_set('use_smooth', np.ones(len(data.polygons), dtype=bool))
    uv_layer = data.uv_layers.new(name='Tide')
    ix = np.empty(len(data.loops),dtype=np.int32)
    data.loops.foreach_get('vertex_index',ix)
    if uv is None:
        # Box projection in model space for small castings and trim.
        normals = np.empty(len(faces)*3, dtype=np.float32)
        data.polygons.foreach_get('normal',normals)
        axes = np.abs(normals.reshape(-1,3)).argmax(axis=1)
        reps = np.empty(len(faces),dtype=np.int32)
        data.polygons.foreach_get('loop_total',reps)
        ab = np.array([[1,2],[0,2],[0,1]])[np.repeat(axes,reps)]
        coords = np.take_along_axis(v[ix],ab,axis=1) / 300
    else:
        coords = np.asarray(uv)
        if len(coords)==len(v): coords=coords[ix]
    uv_layer.data.foreach_set('uv',np.ascontiguousarray(coords,dtype=np.float32).ravel())
    groups=defaultdict(list)
    def influence(i, weights):
        if isinstance(weights,str):
            groups[(weights,1)].append(i)
            return
        best = sorted(((k,float(w)) for k,w in weights.items() if w>1e-5),key=lambda x:-x[1])[:4]
        total = sum(w for k,w in best)
        if not total: raise ValueError((name,i,weights))
        for k,w in best: groups[(k,round(w/total,6))].append(i)
    if isinstance(weight,str):
        groups[(weight,1)]=list(range(len(v)))
    elif isinstance(weight,dict):
        influence(0,weight)
        for key in groups: groups[key]=list(range(len(v)))
    else:
        for i,p in enumerate(v):
            weights=weight(*p) if callable(weight) else weight[i]
            if isinstance(weights,dict) and p[2]<633:
                # The lower edge falls over the knee instead of following the thigh as a rigid plate.
                weights=dict(weights)
                for side in ('L','R'):
                    key='skirt.front.'+side
                    if key in weights:
                        part=weights[key]*min(1,(633-p[2])/121)
                        weights[key]-=part
                        weights['hem.'+side]=part
            influence(i, weights)
    for (bone,w),ids in groups.items():
        if bone not in arm.data.bones: raise KeyError((name,bone))
        vg = ob.vertex_groups.get(bone) or ob.vertex_groups.new(name=bone)
        vg.add(ids,w,'REPLACE')
    ob.modifiers.new('Deform','ARMATURE').object=arm
    parts.append(ob)
    return ob

surface = run('surface')['surface']
if args.stage == 4:
    parts.append(body)
else:
    for section in args.only.split(','):
        default_stage=6 if section=='portrait' else 5
        run(section)
    bpy.data.objects.remove(body,do_unlink=True)
    if not parts: raise ValueError('No parts')
    for o in list(scene.objects):
        if o.type=='EMPTY':bpy.data.objects.remove(o,do_unlink=True)
    bpy.data.orphans_purge(do_recursive=True)
    arm.location.z=.035

def select(objects,active):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects: o.select_set(True)
    bpy.context.view_layer.objects.active = active

bpy.context.view_layer.update()
print('Keeper meshes',len(parts),'triangles',sum(len(o.data.loop_triangles) for o in parts),
      'bones',len(arm.data.bones),'materials',len(materials))
if textured: run('patina')['finish']()
animated = not (args.quick or args.still) and (args.stage == 4 or args.stage >= 7)
if animated:
    animation = run('motion')
    clips = run('bake',motion=animation)['clips']
if args.inspect:
    exec(compile(args.inspect.read_text(),str(args.inspect),'exec'))
if args.blend:
    if args.stage>=7:
        light = bpy.data.lights.new('Wick','POINT')
        light.color = (1,.34,.065)
        light.energy = .035
        light.shadow_soft_size = .045
        wick = bpy.data.objects.new('Wick',light)
        scene.collection.objects.link(wick)
        wick.parent=arm
        wick.parent_type='BONE'
        wick.parent_bone='Lantern'
        wick.location=(0,.274-arm.data.bones['Lantern'].length,0)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type!='VIEW_3D':continue
            space=area.spaces.active
            space.shading.color_type='MATERIAL'
            space.overlay.show_overlays=args.stage==4
            view=space.region_3d
            view.view_location=(0,0,.90)
            view.view_distance=2.65
            view.view_rotation=Quaternion((1,0,0),pi/2)
            view.view_perspective='ORTHO'
    select([],arm)
    # The runtime multiplies COLOR_0 by the base colour. Mirror that
    # operation in the editable file without baking it into the texture twice.
    edits=[]
    if textured:
        for m in materials.values():
            tree=m.node_tree
            base=tree.nodes['Principled BSDF'].inputs['Base Color']
            source=base.links[0].from_socket if base.links else None
            attr=tree.nodes.new('ShaderNodeVertexColor')
            attr.layer_name='Cavities'
            attr.location=(-535,700)
            combine=tree.nodes.new('ShaderNodeMixRGB')
            combine.location=(-280,500)
            combine.blend_type='MULTIPLY'
            combine.inputs[0].default_value=1
            combine.inputs[1].default_value=base.default_value
            if source:tree.links.new(source,combine.inputs[1])
            tree.links.new(attr.outputs[0],combine.inputs[2])
            tree.links.new(combine.outputs[0],base)
            edits.append((tree,base,source,attr,combine))
    bpy.data.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str((args.out/(args.name+'.blend')).resolve()),compress=True)
    for tree,base,source,attr,combine in edits:
        tree.nodes.remove(combine)
        tree.nodes.remove(attr)
        if source:tree.links.new(source,base)
select(parts+[arm],arm)
if len(parts)>1:
    select(parts,parts[0])
    bpy.ops.object.join()
    garment=bpy.context.active_object
    garment.name = 'Tide Mark'
    if textured:
        # MikkTSpace in Blender needs only tris and quads. Preserve all
        # existing quad diagonals and vertex normals on the rest of the mesh.
        bm=bmesh.new()
        bm.from_mesh(garment.data)
        bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4])
        bm.to_mesh(garment.data)
        bm.free()
        garment.data.update()
    select([arm,garment],arm)
path=(args.out/(args.name+'.glb')).resolve()
bpy.ops.export_scene.gltf(
    filepath=str(path),export_format='GLB',
    use_selection=True,export_apply=True,export_skins=True,export_yup=True,
    export_animations=animated,export_animation_mode='ACTIONS',export_frame_range=False,
    export_anim_slide_to_zero=True,export_tangents=textured,
    export_vertex_color='ACTIVE' if textured else 'NONE',export_texcoords=textured,
    export_copyright='COH | Tide Mark. Underlying fitting mesh by Dan Ulrich (CC0), Blender Human Base Meshes 1.4.1')

# Keep the same take order as the authoring rig. The runtime lamp uses candelas,
# with its origin 274 mm below the suspension pivot in bone space.
def pack():
    raw=path.read_bytes()
    end=20+struct.unpack_from('<I',raw,12)[0]
    doc=json.loads(raw[20:end])
    # glTF skins are positioned by the joint hierarchy only. Put the
    # mesh beside the rig, leaving the fitting offset on the joint root.
    root=doc['scenes'][doc.get('scene',0)]
    rig=next(n for n in doc['nodes'] if n.get('name')==arm.name)
    for i in list(rig['children']):
        if 'skin' in doc['nodes'][i]:
            rig['children'].remove(i)
            root['nodes'].append(i)
    if animated:
        takes={a['name']:a for a in doc['animations']}
        if takes.keys()!=clips.keys():raise ValueError(list(takes))
        doc['animations']=[takes[key] for key in clips]
    if args.stage>=7:
        ext='KHR_lights_punctual'
        doc.setdefault('extensionsUsed',[]).append(ext)
        doc.setdefault('extensions',{})[ext]={'lights':[dict(type='point',name='Wick',
            color=[1,.34,.065],intensity=.46,range=1.35)]}
        pivot=next(n for n in doc['nodes'] if n.get('name')=='Lantern')
        pivot.setdefault('children',[]).append(len(doc['nodes']))
        doc['nodes'].append(dict(name='Wick',translation=[0,.274,0],extensions={ext:{'light':0}}))
    data=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    data+=b' '*(-len(data)%4)
    path.write_bytes(raw[:8]+struct.pack('<II',20+len(data)+len(raw)-end,len(data))+b'JSON'+data+raw[end:])

pack()
