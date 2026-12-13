"""blender -b --factory-startup --python tools/crystal/export.py
Articulated hound and loom spider. Coordinates in game units, Y up, face +Z.
"""
import bpy
from mathutils import Vector
from math import sin, cos, tau
from pathlib import Path
from random import Random

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(928)
mats = []
for name, rgb, metal, glow in [
    ('Charred fibre', '242527', .03, 0), ('Husk', '524039', .06, 0),
    ('Salt', 'bcaa8a', .03, 0), ('Vein', '24b39c', 0, .74),
    ('Glass', '295654', .22, 0), ('Marrow', '99ffda', 0, 3),
    ('Void', '130f15', 0, 0), ('Oxide', '7d4535', .04, 0),
    ('Nacre', '5d7573', .28, 0), ('Chalk', 'e1d4b8', .08, 0),
    ('Sailcloth', '554942', .01, 0), ('Buckle', 'b28254', .67, 0),
    ('Wet pelt', 'ddd3bd', .01, 0), ('Pinna', '613121', .03, 0),
    ('Verdigris', '47716c', .49, 0), ('Oilskin', 'a05b34', .07, 0),
    ('Spider velvet', '39272a', .06, 0)
]:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    color = [pow(c/255, 2.2) for c in bytes.fromhex(rgb)] + [1]
    bs.inputs['Base Color'].default_value = color
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = .36 if name in ('Nacre', 'Glass') else .68
    bs.inputs['Emission Color'].default_value = color
    bs.inputs['Emission Strength'].default_value = glow
    mats.append(m)

def part(name, pivot, parent=None):
    global verts, faces, slots, current, base
    verts, faces, slots, current, base = [], [], [], name, Vector(pivot)
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = (base.x, -base.z, base.y)
    if parent:
        obj.parent = bpy.data.objects[parent]
        obj.location -= obj.parent.matrix_world.translation

def end():
    obj = bpy.data.objects[current]
    mesh = obj.data
    # Compress the underside of each load-bearing toe into a common sole.
    # The high-frequency ridges would otherwise extend below the foot plane.
    if 'Foot' in current:
        verts[:] = [(x,y,max(z,.009-base.y)) for x,y,z in verts]
    mesh.from_pydata(verts, [], faces)
    if 12 in slots:
        # Unfold the bent limbs into the same longitudinal coat coordinates
        # as the back. The pattern will stay put under articulated motion.
        coat = mesh.uv_layers.new(name='Coat')
        for loop in mesh.loops:
            x,y,z=verts[loop.vertex_index]
            coat.data[loop.index].uv=(base.z-y,1-base.y-z)

    for m in mats:
        mesh.materials.append(m)
    for p, i in zip(mesh.polygons, slots):
        p.material_index = i
        p.use_smooth = i != 4
    mesh.update()
    bpy.context.view_layer.update()

def strand(points, radii, mat, sides=7, flatten=1, twist=.13):
    # Joined elliptical rings along a curved axis with tapered end caps.
    pts = list(map(Vector, points))
    # Build an uneven, tapered fibre bundle. Keep splinters sharply faceted.
    phase = rng.random()*tau
    if mat != 4 and max(radii) > .45:
        curve, widths = [], []
        for i in range(len(pts)-1):
            a, b, c, d = pts[max(i-1,0)], pts[i], pts[i+1], pts[min(i+2,len(pts)-1)]
            for j in range(2):
                t = j/2
                curve.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t))
                widths.append(radii[i]*(1-t)+radii[i+1]*t)
        pts, radii = curve+[pts[-1]], widths+[radii[-1]]
        sides = max(sides, 7)
        twist *= .25
    start = len(verts)
    up = Vector((0,0,1))
    if abs((pts[1]-pts[0]).normalized().dot(up)) > .92:
        up = Vector((1,0,0))
    for i,(p,r) in enumerate(zip(pts,radii)):
        n = (pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        a = up.cross(n).normalized()
        up = n.cross(a).normalized()
        for j in range(sides):
            t = tau*j/sides + i*twist
            ridge = 1 + .08*sin(3*t+phase+i*.31) + .061*sin(5*t-i*.42) + rng.uniform(-.065,.065)
            q = p + ridge*r*(a*cos(t)+up*sin(t)*flatten) - base
            verts.append((q.x,-q.z,q.y))
        k = start + i*sides
        if i:
            for j in range(sides):
                u,v = k+j,k+(j+1)%sides
                faces.append((u-sides,v-sides,v,u))
                slots.append(mat)
    faces.extend([tuple(reversed(range(start,start+sides))),tuple(range(k,k+sides))])
    slots.extend([mat,mat])

def spine(points, width, mat):
    strand(points, [width*(1-i/(len(points)-1))**.83+.012 for i in range(len(points))], mat, 5)


U = rng.uniform

def thread(a,b,sag,width,mat):
    pts = [Vector(a).lerp(Vector(b), t) + Vector((.09*sin(8*t),-sag*sin(t*tau*.5),.22*sin(t*3))) for t in (0,.2,.4,.6,.8,1)]
    strand(pts,[width*k for k in (1,.55,.48,.31,.6,.88)],mat,4)

def nodule(x,y,z,r,mat):
    strand([(x,y-r,z),(x,y-r*.54,z),(x,y+.12*r,z),(x,y+.78*r,z),(x,y+r,z)],
           [.03,r*.7,r,r*.5,.02],mat,7,.82)

# A broken nacre lamina, broad across the first radius, narrow through the
# second. Positive depth faces the observer. Each ridge, shoulder and cut lip
# follows the local section; this also works on edge-on plates of a dorsal fin.
def lamina(rings, shell, edge=None, facing=(0,0,1)):
    # Follow the curved shell growth rather than connecting the armour with
    # flat trapezoids. Glass alone retains a cut crystalline edge.
    if shell != 4:
        sections = []
        for i, b in enumerate(rings[:-1]):
            a, c, d = rings[max(i-1,0)], rings[i+1], rings[min(i+2,len(rings)-1)]
            sections.extend([b, tuple((9*(q+r)-p-s)/16 for p,q,r,s in zip(a,b,c,d))])
        rings = sections+[rings[-1]]
    pts = [Vector(r[:3]) for r in rings]
    section = [(-1,0),(-.91,.45),(-.28,1),(.35,.75),(.96,.25),
               (1,-.12),(.63,-.69),(-.24,-.74),(-.89,-.42)]
    section.reverse()
    width = len(section)
    start = len(verts)
    for i,(x,y,z,w,h) in enumerate(rings):
        tangent = (pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
        right = Vector(facing).cross(tangent).normalized()
        front = tangent.cross(right)
        for a,b in section:
            ridge = U(.94,1.06)
            q = pts[i] + right*w*a*ridge + front*h*b*ridge - base
            verts.append((q.x,-q.z,q.y))
        k = start+i*width
        if i:
            for j in range(width):
                u,v = k+j,k+(j+1)%width
                faces.append((u-width,v-width,v,u))
                slots.append(edge if edge is not None and j in (3,4,7,8) else shell)
    faces.extend([tuple(reversed(range(start,start+width))),tuple(range(k,k+width))])
    slots.extend([shell,edge if edge is not None else shell])


def hoop(center, axis, radius, tube, material, oval=1.0, n=16):
    a = Vector(axis).normalized()
    u = a.orthogonal().normalized()
    v = a.cross(u)
    path = [Vector(center)+radius*(u*cos(tau*i/n)+v*oval*sin(tau*i/n)) for i in range(n+1)]
    strand(path,[tube]*(n+1),material,5,twist=.032)


def foot(root,side,s,pivot,length):
    part(root+'Foot'+side,pivot,root+'Shin'+side)
    x,y,z=pivot
    # The rounded heel overlaps the ankle even at full stride.
    hide([(x,1.96,z,.34,.42,.45),(x,1.37,z+.03,.64,.66,.78),
          (x,.89,z+.21,.74,.81,.98),(x,.43,z+.52,.69,.78,.92),
          (x,.16,z+.61,.46,.51,.74)],sides=13,leg=True)
    for j in range(4):
        a=x+(j-1.5)*.53
        tip=z+length-.24*abs(j-1.5)
        strand([(a,.78,z+.53),(a,.72,z+1.13),(a,.62,tip-.38),
                (a,.45,tip),(a,.26,tip+.11)],[.28,.47,.54,.41,.19],0,8,.97)
        spine([(a,.48,tip-.13),(a,.32,tip+.34),
               (a+.07*s,.026,tip+.56)],.17,6)
    end()

# Rings for the organic core. In section space the shoulder, sternum,
# ribs and tucked belly can have different depths, widths and centres.
def vertex(p):
    v = Vector(p)-base
    verts.append((v.x,-v.z,v.y))
    return len(verts)-1


def surface(ids, mat):
    faces.append(tuple(ids))
    slots.append(mat)


def hide(path, strands=0, sides=18, leg=False, mat=12, stripe=False):
    samples = []
    for i in range(len(path)-1):
        a,b,c,d=path[max(0,i-1)],path[i],path[i+1],path[min(i+2,len(path)-1)]
        for t in (0, .33333333, .66666667):
            samples.append(tuple(.5*(2*q+(r-p)*t+(2*p-5*q+4*r-s)*t*t+
                              (-p+3*q-3*r+s)*t*t*t) for p,q,r,s in zip(a,b,c,d)))
    samples.append(path[-1])
    for i,(x,y,z,w,d,h) in enumerate(samples):
        ring=[]
        for j in range(sides):
            a=tau*j/sides
            u=sin(a)
            v=cos(a)
            top=d if v>0 else h
            width=w*u*(1 if leg else 1+min(v,0)*.19)
            p=Vector((x+width,y,z-v*top) if leg else (x+width,y+v*top,z))
            ring.append(p)
        start=len(verts)
        for p in ring: vertex(p)
        if not i:
            surface(reversed(range(start,start+sides)),mat)
        else:
            for j,p in enumerate(ring):
                k=(j+1)%sides
                surface((last+j,last+k,start+k,start+j),mat)
                if not strands: continue
                across=ring[k]-p
                along=p-previous[j]
                norm=across.cross(along)
                count=int(norm.length*strands+rng.random())
                norm.normalize()
                for _ in range(count):
                    a,b=rng.random(),rng.random()
                    root=(previous[j].lerp(previous[k],a)).lerp(p.lerp(ring[k],a),b)
                    if 'Mask' in current and abs(root.z-14)<1.25 and root.y>15.1:
                        continue
                    # Clumps lie back on the spine, hanging at the throat.
                    lay=(Vector((0,-1,-.07)) if leg else Vector((.02,-.52+norm.y*.47,-.97)))
                    lay=(lay-norm*norm.dot(lay)*.89).normalized()
                    length=(.28+1.14*rng.random()**2)*(.55 if leg or 'Mask' in current else 1)
                    axis=norm.cross(lay).normalized()
                    side=axis*length*U(.039,.094)
                    tip=root+(lay+norm*U(.12,.58)+axis*U(-.21,.21))*length
                    if stripe and norm.y<-.4 and rng.random()<.16:
                        tip.y-=U(.16,.75)
                    surface([vertex(root+side),vertex(root-side),vertex(tip)],mat)
        previous,last=ring,start
    surface(range(last,last+sides),mat)


def canine():
    # The continuous torso sets the direction of the coat on the jointed limbs.
    part('Hound',(0,0,0))
    hide([(0,15.44,12.4,.49,.76,.72),(0,15.5,11.3,2.11,2.12,2.36),
          (0,15.33,9.3,2.17,2.21,2.59),(0,15.48,7.66,2.66,3.44,3.46),
          (0,15.46,5.31,3.21,5.46,5.37),(0,15.1,3.44,3.69,4.96,5.29),
          (0,15.13,.99,3.52,3.97,4.84),(0,15.15,-1.76,3.21,3.34,3.78),
          (0,15.31,-4.31,2.59,2.75,2.62),(0,15.21,-6.65,2.64,2.92,2.56),
          (0,15.05,-8.7,3.24,3.65,3.04),(0,14.69,-10.22,2.71,3.42,3.03),
          (0,14.48,-11.47,1.65,2.27,1.99),(0,14.71,-12.11,.32,.54,.49)],
           strands=6.3,sides=26,stripe=True)
    end()

    # Keep the bases rooted in the back as the animal tenses.
    part('HoundCrest',(0,18.66,4.19),'Hound')
    for s in (-1,1):
        lamina([(s*.6,17.44,4.9,.49,.71),(s*1.29,19.17,4.28,1.06,1.34),
                (s*1.21,19.77,3.44,1.31,.59),(s*.58,20.15,2.36,.42,.24)],12,12,(s,0,0))
        for i in range(117):
            z=U(1.4,6.35)
            p=Vector((s*U(.55,2.12),18.17+.32*(z-2.9),z))
            w=Vector((0,0,U(.08,.33)))
            tip=p+Vector((U(0,.68)*s,U(.93,2.03),U(-2.1,-.98)))
            surface([vertex(p-w),vertex(p+w),vertex(tip)],12)
    end()

    part('HoundTail',(0,15.92,-10.19),'Hound')
    hide([(0,15.92,-9.94,.82,.94,.88),(0,15.74,-12.44,1.31,1.35,1.21),
          (.26,13.76,-14.58,1.02,1.08,.96),(.5,10.61,-16.12,.83,.79,.73)],
          strands=2.7,sides=12)
    end()
    part('HoundTip',(.5,10.61,-16.12),'HoundTail')
    hide([(.5,10.9,-15.93,.77,.8,.72),(.8,7.64,-18.31,.59,.58,.51),
          (.33,5.84,-20.71,.31,.29,.3),(-.62,5.24,-22.76,.046,.04,.09)],
          strands=2.8,sides=10)
    end()

    part('HoundMask',(0,15.63,10.19),'Hound')
    hide([(0,10.93,19.83,.44,.48,.34),(0,11.48,18.97,.91,.79,.76),
          (0,12.53,17.62,1.07,.96,.88),(0,13.88,16.46,1.35,1.36,.98),
          (0,15.05,15.38,1.93,1.91,1.36),(0,15.62,14.09,2.26,2.43,1.91),
          (0,15.72,12.67,2.47,2.27,2.11),(0,15.55,11.06,2.14,2.25,2.06),
          (0,15.35,9.46,1.37,1.74,1.34)],strands=5.3,sides=22)
    strand([(0,10.88,20.16),(0,10.86,19.87),(0,11.13,19.22)],[.62,.93,.71],6,11,.77)
    for s in (-1,1):
        lamina([(s*1.33,14.87,16.12,.18,.22),(s*1.88,15.44,15.16,.72,.41),
                (s*2.24,15.86,14.24,.67,.36),(s*2.24,16.36,13.23,.09,.07)],6,0,(s,0,0))
        strand([(s*2.11,15.44,15.52),(s*2.21,15.62,15.14),(s*2.31,15.88,14.71)],
               [.092,.244,.057],5,6,.69)
        strand([(s*1.37,15.44,16.1),(s*1.98,16.07,15.35),(s*2.36,16.47,14.2),
                (s*2.26,16.7,13.51)],[.14,.35,.36,.06],12,6,.76)
        for j in range(5):
            z=16+j*.68
            y=12.73-j*.59
            x=s*(1.24-.11*j)
            spine([(x*.84,y+.52,z-.31),(x,y,z),(x*.91,y-(.61 if j==1 else .31),z+.21)],.15,2)
        for i in range(6):
            p=Vector((s*.7,U(11.34,12.01),U(17.81,19.11)))
            spine([p,p+Vector((s*.96,.23,-.47)),p+Vector((s*U(1.6,2.39),U(-.71,-.34),-1.25))],.027,0)
    end()
    for s in (-1,1):
        part('HoundEar'+('R' if s>0 else 'L'),(s*1.73,16.61,12.55),'HoundMask')
        # The inside of each folded ear is a thin dark pocket under the outer rim.
        lamina([(s*.84,15.96,12.65,.71,.64),(s*1.58,17.21,12.87,1.16,.85),
                (s*2.04,18.89,12.49,1.22,.72),(s*2.75,20.62,11.82,.72,.36),
                (s*3.39,22.06,11.15,.06,.13)],12,0)
        lamina([(s*1.49,17.27,13.43,.22,.15),(s*1.94,18.23,13.46,.63,.23),
                (s*2.47,19.76,12.87,.52,.21),(s*3.18,21.54,11.76,.04,.03)],13,0)
        for j in range(17):
            q=U(0,1)
            spine([(s*(1.15+2*q),16.66+4.49*q,13.11-.93*q),
                   (s*(1.42+2*q),16.95+4.62*q,12.72-.87*q),
                   (s*(1.47+2*q),17.3+4.6*q,12.13-1.01*q)],U(.071,.18),12)
        end()
    part('HoundJaw',(0,13.91,13.94),'HoundMask')
    hide([(0,10.05,19.43,.41,.34,.17),(0,10.33,18.41,.76,.37,.51),
          (0,11.84,16.52,1.29,.52,.58),(0,13.08,14.63,1.67,.78,.71),
          (0,13.91,12.72,.46,.51,.48)],strands=2.7,sides=14)
    for s in (-1,1):
        for j in range(4):
            x=s*(1.24-.12*j)
            y=12.51-.59*j
            z=16.37+.69*j
            spine([(x*.81,y-.32,z-.25),(x,y+.1,z),(x*.93,y+.44,z+.25)],.13,2)
    end()


def canine_leg(i):
    s=1 if i%2 else -1
    fore=i<2
    z=5.88 if fore else -7.86
    hip=(s*2.28,15.66,z)
    knee=(s*2.46,9.13,z-(2.29 if fore else -2.63))
    ankle=(s*2.63,1.29,z+(.9 if fore else -1.66))
    part(f'HoundLeg{i}',hip,'Hound')
    hide([(s*1.67,17.91,z,.61,.81,.71),(s*2.14,15.53,z,1.45,2.43,2.21),
          (s*2.54,12.96,z+(-.33 if fore else .99),1.38,1.91,2.13),
          (s*2.53,10.55,knee[2],1.04,1.26,1.48),(*knee,.96,1.09,1.08),
          (s*2.46,8.58,knee[2],.79,.89,.93),(s*2.46,8.13,knee[2],.35,.47,.44)],
          strands=4.85,sides=16,leg=True)
    end()
    part(f'HoundShin{i}',knee,f'HoundLeg{i}')
    if fore:
        path=[(knee[0],10.11,knee[2],.38,.41,.53),(*knee,.92,1.08,.99),(s*2.52,7.28,z-1,.78,.79,.92),
              (s*2.6,3.47,z+.29,.54,.61,.62),(s*2.64,1.86,z+.68,.57,.64,.72),(*ankle,.62,.71,.78)]
    else:
        path=[(knee[0],10.06,knee[2],.54,.61,.48),(*knee,.93,1.13,1.1),(s*2.56,7.41,z+.46,.84,.97,1.41),
              (s*2.79,4.89,z-2.71,.57,.83,.76),(s*2.84,4.19,z-2.74,.55,.72,.68),
              (s*2.71,2.71,z-2.15,.47,.53,.51),(*ankle,.54,.57,.61)]
    path.extend([(ankle[0],1.04,ankle[2],.51,.58,.59),(ankle[0],.86,ankle[2],.25,.27,.26)])
    hide(path,strands=3.6,sides=13,leg=True)
    end()
    foot('Hound',str(i),s,ankle,2.15)


canine()
for i in range(4): canine_leg(i)



def arachnid():
    part('Loom',(0,0,0))
    strand([(0,11.73,-6),(0,12,-2),(0,12,2.6),(0,11.62,5.71)],
           [3.07,5.69,6.32,3.51],0,12,.79)
    for s in (-1,1):
        for i in range(4):
            z=5.42-i*3
            strand([(s*.59,10,z),(s*3.66,10.75,z),(s*5.26,12,z),
                    (s*4.19,14,z-1.19),(s*.74,16.1,z-.82)],[.38,1.41,1.77,1.54,.29],1)
    end()
    part('LoomBloom',(0,14,-3),'Loom')
    # A velvet abdomen hangs under two broken opaline wing cases.
    # The old spin silk sinks into grooves along the sides.
    hide([(0,13.21,-.6,1.21,1.27,1.61),(0,14.1,-2.08,3.57,4.19,3.9),
          (0,15.62,-4.16,5.33,5.26,5.17),(0,16.8,-7.41,6.76,6.08,5.68),
          (0,16.93,-10.31,6.81,6.72,5.83),(0,16.32,-12.64,5.93,6.02,5.37),
          (0,15.83,-15.31,4.68,4.88,4.26),(0,15.33,-17.96,1.03,1.48,1.55)],
         strands=1.34,sides=17,mat=16)
    for s in (-1,1):
        for j in range(5):
            z=-4.74-2.49*j
            r=1-.054*(j-2.19)**2
            # Offset the two halves so the lips interlock under the mineral.
            lamina([(s*2.1,11.93,z,.24,.32),(s*5.48*r,12.92,z-.97,1.46,1.16),
                    (s*6.96*r,16.94,z-.47,1.92,1.32),(s*6.12*r,20.91,z-.33,1.77,1.29),
                    (s*3.41*r,23.16-.34*(j-2)**2,z+.37,1.34,1.11),
                    (s*1.31*r,23.88-.38*(j-2)**2,z+.88,.18,.13)],8 if j%2 else 16,1,(s,0,0))
            strand([(s*7.91*r,16.9,z-.71),(s*7.41*r,20.28,z-.51),
                    (s*4.46*r,23.42-.33*(j-2)**2,z+.17),(s*1.38*r,23.69-.42*(j-2)**2,z+.78)],
                   [.21,.28,.16,.045],11 if j%2 else 2,6)
            if j%2:
                nodule(s*7*r,20.78,z,.53,3)
        for j in range(7):
            z=-2.74-j*.54
            strand([(s*2.14,12.47,z-.14),(s*5.76,14.92,z-.42),
                    (s*5.14,19.28,z+.46),(s*3.89,21.73,z+.12),(s*.35,23.69,z-.16)],
                   [.14,.17,.12,.091,.032],2,5)
        # The secretion comb is attached to a separate spinneret joint.
        for j in range(3):
            thread((s*5.42,15,-10-j*1.37),(s*2.21,14,-16),3.6+j*.79,.19,2)
    end()
    part('LoomSpinner',(0,15.3,-16),'LoomBloom')
    for s in (-1,1):
        strand([(s*1.71,15.91,-15.33),(s*2.12,14.43,-17.53),
                (s*1.6,12.13,-19.18),(s*.81,11.37,-19.43)], [1.18,.98,.71,.29],8,8)
        for i in range(6):
            x=s*(.61+i*.32)
            z=-19.13+.24*i
            thread((x,12.93+.32*i,z),(x+.83,12.7+.29*i,z+1.8),U(2.62,5.36),.13,2)
    end()
    part('LoomMask',(0,12,4),'Loom')
    strand([(0,10,4),(0,12,6.74),(0,12.81,8.15),(0,13.07,9.68)],
           [3.16,4.8,4.37,2.81],6,9,.83)
    for s in (-1,1):
        for j in range(3):
            z=9.27-j*1.61
            y=14+j*1.43
            lamina([(s*4.52,11.68,z,.16,.12),(s*4.31,y-.31,z,1.26,1.34),
                    (s*2.34,y+1.37,z-.47,1.72,1.42),(s*.56,y+1.05,z-.74,1.37,.92),
                    (-s*.92,y-.45,z-.91,.07,.2)],8 if j!=1 else 1,2)
        for k in range(3):
            y=14.81+k*1.37
            z=9.46-k*1.64
            strand([(s*.08,y,z+.54),(s*1.97,y+.87,z+.69),(s*3.98,y+.21,z+.77),
                    (s*4.88,y-1.52,z+.26),(s*5.1,y-3.56,z-.22)],
                   [.21,.33,.36,.29,.04],8)
        for j in range(3):
            x=s*(.73+j*1.36)
            z=9.92-j*.32
            nodule(x,13.4-j*.17,z,.98-.09*j,0)
            nodule(x,13.4-j*.17,z+.64,.5-.095*j,5)
    end()
    for s,side in [(-1,'L'),(1,'R')]:
        part('LoomFang'+side,(s*2.49,11.85,7.29),'LoomMask')
        strand([(s*2.49,11.85,7.29),(s*3.19,10.91,9.17),
                (s*2.78,9.72,11.21),(s*2.1,8.24,11.87)],[1.48,1.37,1.14,.76],1)
        lamina([(s*3.1,11.53,9,.67,.91),(s*3.42,10.11,10.84,.89,.81),
                (s*2.71,8.41,12.14,.68,.61),(s*1.64,7.13,12.67,.43,.47),
                (s*.43,6.84,13.66,.035,.07)],2,1)
        for i in range(3):
            spine([(s*(2.51-.35*i),10-i*.58,10.74+i*.47),
                   (s*(1.14-.42*i),9.14-i*.52,11.48+i*.38)],.26,2)
        end()


def arachnid_leg(i):
    j=i//2
    s=1 if i%2 else -1
    z=15-j*10
    x=12+sin(j)*4
    w=1.47 if j==0 else 1
    hip=(s*3.85,12,5-j*3)
    knee=(s*x,18.7+j*1.25,z*.75)
    foot=(s*(16+sin(j)*6),.031,z)
    part(f'LoomLeg{i}',hip,'Loom')
    mid=Vector(hip).lerp(Vector(knee),.58)+Vector((s*.34,.87,.09))
    strand([hip,mid,knee],[1.65*w,1.11*w,1.28*w],0,8)
    strand([(s*5,13,5.71-j*3),mid+Vector((0,w,.47)),
            (s*x,knee[1]+.48,z*.75+.91)],[.94*w,.66*w,.23],1)
    end()
    part(f'LoomShin{i}',knee,f'LoomLeg{i}')
    b=Vector(knee).lerp(Vector(foot),.42)+Vector((s*1.47,1.19,.31))
    c=Vector(knee).lerp(Vector(foot),.72)+Vector((s*1.36,0,.92))
    strand([knee,b,c,foot],[1.15*w,.99*w,.74*w,.04],0,8)
    lamina([(s*x,knee[1]+.89,z*.75,.23,.26),
            (*(Vector(knee)+Vector((s*.87,-1.37,.23))),1.14*w,1.42*w),
            (*b,1.47*w,1.32*w),(*c,.54*w,.84*w),(*Vector(foot).lerp(c,.21),.13,.14)],
           1,2)
    outer=Vector((s*.82,.03,.87))
    for n in (-1,1):
        a=Vector((n*.55,0,-n*.34))
        strand([Vector(knee)+outer*.61+a,b+outer*w+a,c+outer*.62+a*.48,Vector(foot).lerp(c,.36)],
               [.37,.27,.21,.03],1,6)
    # Pale vermiculated bands at the knee and bristles on the tibia.
    axis=(b-Vector(knee)).normalized()
    for t in (.07,.19):
        hoop(Vector(knee).lerp(b,t),axis,w*1.17,.16,2,n=9)
    for k in range(13):
        a=b.lerp(c,(k+U(0,.7))/13)
        u=Vector((s*.74,0,.37))
        spine([a+u*.49,a+u*1.38+Vector((0,-.2,.41)),a+u*U(1.87,2.31)+Vector((0,-1.2,.88))],.09,16)
    if j==0:
        for k in range(3):
            p=Vector(knee).lerp(b,.28+k*.29)
            lamina([(*(p+Vector((-s*1.3,1.9,.83))),.23,.21),(*p,2.11,2.47),
                    (*(p+Vector((s*1.7,-1.63,.79))),1.45,1.27),
                    (*(p+Vector((s*2.14,-2.63,.92))),.08,.14)],8,1)
        spine([b,c+Vector((-.47*s,0,.78)),(s*16.4,.43,z+.24)],1.07,1)
    end()
    # Use the true toe as a contact marker, without another draw call.
    marker=bpy.data.objects.new(f'LoomFoot{i}',None)
    bpy.context.collection.objects.link(marker)
    marker.parent=bpy.data.objects[current]
    marker.location=Vector((foot[0],-foot[2],foot[1]))-marker.parent.matrix_world.translation


arachnid()
for i in range(8): arachnid_leg(i)

# Bake short-range cavity shadows per vertex in the bind pose. Exclude the
# other model at the same origin. Sampling uses its own deterministic sequence.
from mathutils.bvhtree import BVHTree
from math import sqrt

def bake(root):
    meshes = [o for o in bpy.context.scene.objects if o.type=="MESH" and o.name.startswith(root)]
    positions, faces = [], []
    for o in meshes:
        first = len(positions)
        positions.extend(o.matrix_world @ v.co for v in o.data.vertices)
        faces.extend(tuple(first+i for i in p.vertices) for p in o.data.polygons)
    bvh = BVHTree.FromPolygons(positions, faces)
    for o in meshes:
        colors = o.data.color_attributes.new(name='Cavity',type='FLOAT_COLOR',domain='POINT')
        o.data.color_attributes.render_color_index=0
        for v in o.data.vertices:
            n = v.normal.normalized()
            if n.length < .1: n = Vector((0,0,1))
            a = n.orthogonal().normalized()
            b = n.cross(a)
            orig = o.matrix_world @ v.co + n*.027
            occ = 0
            for i in range(28):
                h = sqrt((i+.5)/28)
                rad = sqrt(1-h*h)
                t = i*2.39996
                hit = bvh.ray_cast(orig,n*h+rad*(a*cos(t)+b*sin(t)),3.4)
                if hit[0] is not None: occ += 1-hit[3]/3.4
            light = max(.047, (1-occ/28)**2.48)
            colors.data[v.index].color = (light, light, light, 1)
for root in ['Hound','Loom']: bake(root)

bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[2]/'public/crystal/remnants.glb'),
    export_format='GLB', export_vertex_color='ACTIVE', export_animations=False, export_yup=True)
