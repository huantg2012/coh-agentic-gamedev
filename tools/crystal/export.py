"""blender -b --factory-startup --python tools/crystal/export.py
Rigid articulated bodies. Coordinates in game units, Y up, face +Z.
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
    ('Charred fibre', '35382f', .03, 0), ('Husk', '614e41', .06, 0),
    ('Salt', 'a69976', .03, 0), ('Vein', '24b39c', 0, .74),
    ('Glass', '295654', .22, 0), ('Marrow', '99ffda', 0, 3),
    ('Void', '130f15', 0, 0), ('Oxide', '6a3d31', .04, 0)
]:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    color = [pow(c/255, 2.2) for c in bytes.fromhex(rgb)] + [1]
    bs.inputs['Base Color'].default_value = color
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = .69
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
    mesh.from_pydata(verts, [], faces)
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
            for j in range(4):
                t = j/4
                curve.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t))
                widths.append(radii[i]*(1-t)+radii[i+1]*t)
        pts, radii = curve+[pts[-1]], widths+[radii[-1]]
        sides = max(sides, 9)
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

for variant, root in enumerate(['Bearer','Choir']):
    part(root, (0,0,0))
    strand([(0,15,0),(0,18,0),(0,21,0)], [2,3,2], 0)
    end()
    trunk = root+'Spine'
    part(trunk,(0,18,0),root)
    strand([(0,16,0),(.2,20,-.5),(-.65,23,0),(-.3,27,.2),(0,29,0),(.7,31,1),(.6,33,1.7)],
           [2.8,2,3.1,5.3,4,1.75,1.1],0,17,.74)
    # The breastbone is being replaced by a second vertical seam.
    for i in range(13):
        x=U(-1.4,1)
        strand([(x,18,1),(x-.6,22,2.35),(x*.5,25,3.66),(x+.25,28,3.83),(x*.75,30,2.7)],
               [.03,U(.04,.26),U(.11,.41),.22,.02],3 if i==4 else rng.choice([0,1,6,7]),5)
    for s in [-1,1]:
        for i in range(7):
            y=21.6+i*1.24+s*.46+U(-.24,.24)
            w=2.7+min(i,5)*.62
            spine([(s*U(.3,1.6),y+U(-1.2,.3),2.2+i*.28),(s*w*.72,y+.86,2.4),
                   (s*w,y+1.22,.15),(s*(w-.83),y+1.73,-1.47),(s*.3,y+.5,-2.3)],U(.35,.75),rng.choice([2,2,1,7]))
        # Strands that hang from the ribs repeat the vertical growth of the forest.
        for i in range(19):
            x=s*U(.8,4.7)
            y=U(4,17)
            z=U(-1.8,1.8)
            strand([(x,24,1),(x*.84,19,z),(x*1.12,16,z-.5),(x*1.4,y,-3)],
                   [.46,U(.27,1.1),U(.14,.9),.02],rng.choice([0,6,0,1,7]),5,.23)
        for i in range(18):
            x=s*U(.4,5.2)
            thread((x,26+U(-2,2),3.4),(x*1.48,17+U(-4,3),.8),U(.4,3),U(.04,.17),rng.choice([0,6,1,7]))
        # Asymmetric acoustic fan: splintered lamellae sprout on just one shoulder.
        fan=variant and s==1
        count=25 if fan else 9
        for i in range(count):
            t=i/count
            x=s*(2.4+3.6*t)
            reach=(1.5 if fan else .71)*U(.8,1.1)
            h=reach*(10-7*t+U(-2,2))
            tip=(x+s*(.75+6*t)*reach,29+h,-2.1+U(-1.65,1))
            mid=(x+s*1.3*reach,30+h*.46,-2.35)
            strand([(s*2.1,26,-1.1),(x,29,-1.55),mid,tip],
                   [.29,U(.54,1.36),U(.38,1),.017],rng.choice([1,2,0,4,4]),6,.52)
            if i:
                thread(prev,tip,U(.25,2.3),U(.055,.17),rng.choice([1,0,4]))
            prev=tip
            if i%2:
                thread(tip,(tip[0]+s*.11,tip[1]-U(4,15),tip[2]+.15),1,.088,0)
        for i in range(27 if fan else 11):
            r=U(.14,.84)
            nodule(s*U(3.9,6.4),U(26.5,30.5),U(.2,2.05),r,rng.choice([0,2,4,7,1]))
    end()
    part(root+'Mask',(0,30,1),trunk)
    # An eyeless, hollow face, one remnant cheek and a calcified brow.
    strand([(0,28,2),(.46,30,3),(.4,33,3),(.17,35,2),(-.7,37.2,1),(-.4,38.1,.7)],
           [.56,1.88,2.92,2.86,1.96,.34],6,17,.85)
    strand([(-2.4,31,3.6),(-2.52,34.1,3.4),(-1.94,35.5,3.74),(-.2,36,3.8),(1.5,35.45,4),(2.55,34.8,3.6),(3,33.35,2.7)],
           [.24,1.05,1.23,1.37,.94,.8,.35],2,15,.81)
    for s in [-1,1]:
        strand([(s*.8,28.85,4.36),(s*1.82,30.9,4.47),(s*2.27,32,4.58),(s*2.64,34,3.1)],
               [.12,.68,.86,.36],2 if s<0 else 1,9,.68)
        for i in range(11):
            x=s*U(.7,2.78)
            y=U(30,32)
            strand([(x*1.12,y+1.5,4.34),(x,y,4.7),(x*.78+U(-.45,.25),y-U(1,4),5.1),(x*1.32,U(23,28),4.6)],
                   [.24,.16,.081,.012],rng.choice([0,1,6,7,2]),5)
        for i in range(8):
            x=s*(.19+i*.24)
            spine([(x,32.28,4.95),(x,31.86+U(-.5,.6),5.12),(x*1.12,U(29.45,31.35),5.34)],U(.108,.24),2)
        for i in range(9):
            thread((s*U(.1,2.82),U(32,35),4.88),(s*U(.45,3),U(25,31),5.58),U(0,1),U(.03,.083),6 if i%4 else 7)
    # A ragged mineral fissure continues down through the human outline.
    # High grade retains a broken nest of luminous capillaries. A single
    # low grade eye is still visible beneath the left orbital ridge.
    fissure = [(-.14,30.8,5.51),(-.33,32.16,5.65),(-.24,32.75,5.68),
               (-.42,33.27,5.58),(-.32,33.56,5.62),(-.15,33.88,5.54),
               (-.12,34.12,5.49),(.18,34.64,5.16),(.06,35.06,5.13),
               (.44,35.61,5.17),(.45,36.15,5.12),(.83,36.78,4.65)]
    strand(fissure,[.01,.04,.07,.085,.073,.137,.13,.04,.043,.028,.035,.01],3,6)
    for i in range(4 if variant else 1):
        x,y,z=fissure[3+i]
        d = [-.87,.43,-.36,1.11][i]
        strand([(x,y,z),(x+d*.23,y-.16,z-.08),(x+d*.44,y+.055,z-.19),
                (x+d*.82,y+U(-.6,.34),z-.25),(x+d,y+U(-.93,.33),z-.46)],
               [.045,.033,.03,.018,.003],3,4)
    nodule(-1.15,33.45,5.26,.135 if variant else .21,5)
    if variant:
        for i in range(11):
            nodule(-1.36+U(-.48,.66),33.52+U(-.41,.42),5.03,U(.03,.12),3)
    else:
        # The partially converted face is still held by a slanted upper jaw.
        strand([(-1.89,31.5,4.96),(-.97,32.08,5.31),(-.48,32.23,5.45),(.8,31.77,5.11)],
               [.1,.29,.36,.04],2,8)
    for i in range(16):
        x=U(-2.3,2.3)
        spine([(x,35.05,4.67),(x+.09,37,3.51),(x-.93,38.9+U(-1,1),.2),(x-1.64,U(37.7,41.5),-1.5)],U(.23,.68),rng.choice([0,1,2,4]))
    # Off-centre cochlear bloom wrapping around the right side of the void.
    for i in range(42 if variant else 8):
        angle=i*.36
        r=.18+i*.055
        x=1.65+r*cos(angle)
        y=33.68+r*sin(angle)
        z=5.22-.2*r
        nodule(x,y,z,U(.12,.54),rng.choice([1,2,0,4,6]))
        if i%3==0:
            spine([(x,y,z),(x+.48,y+.3,z+.2),(x+U(.2,2.2),y+U(.45,1.6),z+.94)],U(.16,.44),4)
        if i%4==1: nodule(x,y,z+.36,.063,3)
    if variant:
        # Tension lines between two unaligned arcs, fragmented like the parent grove.
        for i in range(22):
            t=.64+i*.123
            x,y=6.2*cos(t)-1.75,34+7.6*sin(t)
            endx,endy=x+cos(t)*U(1,4),y+sin(t)*U(1,4)
            spine([(-1.8,31,-1),(x*.81,y-1,-2),(x,y,-1.84),(endx,endy,-1.58)],U(.3,.71),rng.choice([0,1,4,2]))
            if i: thread(prev,(x,y,-1.84),U(.16,1.1),.125,3 if i%5==0 else 1)
            prev=(x,y,-1.84)
            if i%3==0:thread((endx,endy,-1.58),(endx+.33,endy-U(6,16),-1.31),.65,.084,0)
    end()
    for s,side in [(-1,'L'),(1,'R')]:
        arm=root+'Arm'+side
        part(arm,(s*5,28,0),trunk)
        strand([(s*4,28,0),(s*6,27,0),(s*7,24,-.5),(s*8,20,-1)],[1.3,2.4,1.5,.9],1)
        spine([(s*7,27,.8),(s*8,24,0),(s*9,19,-2)],1.1,2)
        for i in range(15):
            d=U(-1,1)
            thread((s*5+d,28+U(-1,1),1.14),(s*8+d*.65,20+U(-2,1),-.48),U(1,3),U(.07,.24),rng.choice([1,0,7]))
        end()
        part(root+'Claw'+side,(s*8,20,-1),arm)
        strand([(s*8,20,-1),(s*9,17,0),(s*9,12,2),(s*8,10,3)],[1.1,1.9,.78,1.37],0)
        spine([(s*8,20,0),(s*8,17,1.7),(s*8,11,3.7)],.42,3)
        for i in range(4):
            x=s*(7+i*.8)+U(-.21,.2)
            spine([(x,11,3),(x+s*.5,8,4),(x-s,5+i*.45,6),(x-s*2,4.7+i*.45+U(-1,1),8)],.54,2)
        for i in range(11):
            x=s*8+U(-1,1)
            spine([(x,20,.3),(x+s,17,1.8),(x,10.6,4.38),(x+.06,U(4.5,10),4.3)],U(.11,.41),rng.choice([1,0,6,4]))
        end()
        leg=root+'Leg'+side
        part(leg,(s*2,18,0),root)
        strand([(s*2,18,0),(s*2.5,15,.2),(s*3,10,1.4)],[1.7,2,.98],1)
        end()
        part(root+'Shin'+side,(s*3,10,1.4),leg)
        strand([(s*3,11,1.4),(s*3,8,1),(s*3,3,-2),(s*3,1,0),(s*3,.4,3)],[1.2,1.45,.68,1.23,.3],0)
        spine([(s*3,11,2),(s*3,8,2),(s*3,3,-1)],.76,2)
        end()


# The split terminations repeat the crystal faces on the forest floor. Veins
# run beside the principal fracture and break through the tip.
def crystal(a,b,w):
    a,b=Vector(a),Vector(b)
    tangent=(b-a).normalized()
    side=tangent.cross(Vector((.17,.11,1))).normalized()
    mid=a.lerp(b,.65)+side*w*.24
    strand([a,a.lerp(mid,.44),mid,a.lerp(b,.84),b],[w*.66,w,w*.78,w*.46,.014],4,6,.82,.032)
    spine([a+side*w*.58,mid+side*w*.65,b],w*.18,3)
    if w>.68:
        spine([a,mid-side*w*.92,b-side*w*1.65-tangent*1.3],w*.44,4)
        nodule(*mid,w*.22,5)

def growth(x,y,z,n,reach):
    for i in range(n):
        a=Vector((x+U(-2,2),y+U(-1.3,1.3),z+U(-1.7,1.7)))
        f=U(.29,1.11)*reach
        tip=a+Vector((U(-.62,.84)*f,f,U(-.78,.08)*f))
        crystal(a,tip,U(.41,1.53))
        if i%3==2:thread(tip,a+Vector((1,-4,1)),U(1,3),.088,0)

for root,side in [('Bearer',-1),('Choir',1)]:
    part(root+'Bloom',(side*4,29,1),root+'Spine')
    growth(side*4.4,28,1.7,19,13 if side<0 else 9)
    for j in range(6):
        x=side*(4.2-j*.64)
        crystal((x,27-j*.95,3),(x+side*U(.7,2.5),30-j*.97,5),U(.48,.86))
    end()

# Digitigrade pack animal with a sunken waist, ribcage, separated jaw and
# four individually driven lower legs. The neck carries an erupting geode.
part('Hound',(0,0,0))
strand([(0,15,-10),(0,15,-7),(0,14,-2),(0,16,4),(0,17,8),(0,17,10)],
       [1,4.3,3.2,5.8,5.6,2.4],0,16,1.13)
for s in [-1,1]:
    for j in range(9):
        z=7-j*1.45
        y=16+sin(z*.35)
        w=4.2+sin(z*.35)*1.05
        spine([(0,y+4,z),(s*w*.74,y+4,z-.41),(s*w,y,z),(s*w*.78,y-3,z+.53),(s*.88,y-5,z+2)],U(.58,.94),rng.choice([1,2,7]))
        thread((s*w,y,z),(s*3,8,z+1),U(1,4),U(.09,.29),rng.choice([1,6,7]))
    for j in range(14):
        x=s*U(1.1,4.2)
        spine([(x,19,8),(x*1.4,18,6),(x*1.63,16,U(.2,4))],U(.25,.93),rng.choice([1,6,0]))
growth(-1.7,19,5,21,12)
for j in range(9):
    z=4-j*1.54
    crystal((0,18,z),(U(-2,2),U(20,23),z-3),.84)
end()
part('HoundTail',(0,15,-8),'Hound')
spine([(0,15,-8),(1,16,-12),(2,13,-16),(2,16,-20),(1,19,-21)],1.73,1)
for j in range(6):
    crystal((2,14,-16),(U(-2,5),U(15,20),-21+U(-2,1)),.57)
end()
part('HoundMask',(0,17,7),'Hound')
strand([(0,17,6),(0,19,9),(0,19,12),(0,17,15),(0,16,18)],[3.6,4.42,3.72,2.57,1.3],6,13)
for s in [-1,1]:
    spine([(s*2,19,10),(s*3.6,23,9),(s*4.65,26,7)],1.64,1)
    strand([(s*.32,22,10),(s*2.7,21.4,12),(s*3.56,19.6,13),(s*2,17.3,16),(s*.51,16.4,18)],
           [.27,1.66,1,.91,.4],2,11)
    for j in range(3):
        nodule(s*(2.42+j*.64),19.9-j*.51,14.25-j*.85,.57-j*.09,5)
    for j in range(7):
        z=13+j*.85;x=s*(2.43-j*.17)
        spine([(x,17,z),(x,15.4,z+.3),(x*1.04,14.3-U(.1,2),z+.53)],U(.25,.57),2)
    for j in range(8):
        crystal((s*2,21,10),(s*U(3,8),U(23,28),U(4,11)),U(.35,.97))
    for j in range(7):
        thread((s*3,19,12+j*.3),(s*2.5,13-j*.6,14+j*.3),1,.15,rng.choice([1,7,3]))
spine([(0,23,10),(0,22,13),(0,18,17),(.4,17,18.5)],1.37,2)
end()
part('HoundJaw',(0,16,11),'HoundMask')
for s in [-1,1]:
    strand([(s*2.6,16,11),(s*2.2,13.4,14),(s*1.5,12,17),(0,12,18)],[1.1,.82,.8,.57],1)
    for i in range(5):
        x=s*(2-i*.15)
        spine([(x,13-i*.25,14+i*.89),(x*1.1,14.46-i*.23,14+i*.89)],.35,2)
end()
for k in range(4):
    s=1 if k%2 else -1
    z=6 if k<2 else -7
    d=1 if k<2 else -1
    knee=(s*4.5,8.6,z-d*2)
    leg='HoundLeg'+str(k)
    part(leg,(s*3.4,16,z),'Hound')
    strand([(s*3,17,z),(s*4.1,14,z+1),(s*4.6,11,z+.2),knee],[2.5,2.27,1.34,1],1,11)
    crystal((s*4.4,13,z),(s*6.2,18,z-2),.89)
    end()
    part('HoundShin'+str(k),knee,leg)
    strand([knee,(s*4.65,6,z-d),(s*4.8,2,z),(s*4.6,1,z+1)],[1.28,1.05,.78,1.23],0)
    spine([knee,(s*5.28,5,z-d),(s*5,1,z+.64)],.61,2)
    for j in [-1,0,1]:
        x=s*4.6+j*.8
        spine([(x,1.6,z),(x,1,z+1.83),(x,.14,z+3.1)],.62,2)
    end()

# Eight-legged spinner. The hollow mineral abdomen contains a luminous heart.
part('Loom',(0,0,0))
strand([(0,15,-12),(0,15,-9),(0,13,-6),(0,12,-2),(0,12,2),(0,11,6)],
       [1.4,5.89,6.2,3.14,5.28,3.52],6,14,1.07)
for i in range(24):
    a=tau*i/24
    x=cos(a);y=sin(a)
    spine([(x*2,15+2*y,-12),(x*6.8,15+6.4*y,-8),(x*5.9,12+5.6*y,-3),(x*2,12+y,-1)],U(.51,1.24),rng.choice([1,4,7]))
growth(0,18,-6,24,11)
for j in range(12):
    a=tau*j/12
    crystal((cos(a)*4,13+sin(a)*4,-6),(cos(a)*11,14+sin(a)*10,-12),1.31)
end()
part('LoomMask',(0,12,4),'Loom')
nodule(0,12,5,4.68,1)
for s in [-1,1]:
    for j in range(4):
        x=s*(.94+j*.87)
        nodule(x,13.54-j*.68,8.52-.42*j,.72-j*.095,5)
        crystal((x,14,6),(x*2,17.8+j,7),.73)
    spine([(s*2,11,6),(s*4,9,9),(s*3,6,11),(s*1.4,6.44,12)],1.78,2)
    for j in range(9):
        thread((s*U(.5,4),11,7),(s*U(2,6),U(1,5),10),1,.12,0)
end()
for k in range(8):
    s=1 if k%2 else -1
    f=k//2
    z=5-f*3
    tipz=14-f*9.2
    apex=(s*(11+sin(f)*4),22-f*.98,tipz*.79)
    leg='LoomLeg'+str(k)
    part(leg,(s*3,12,z),'Loom')
    strand([(s*3,12,z),(s*6,11,1.15*z),apex],[1.67,1.12,1.56],1,8)
    spine([(s*4,12,z),(s*6,13,z),apex],.54,3 if f==0 else 2)
    end()
    part('LoomShin'+str(k),apex,leg)
    x=s*(15+sin(f)*6)
    spine([apex,(x,15,tipz),(x*1.13,7,tipz),(x,.1,tipz)],1.53,0)
    crystal(apex,(apex[0]*1.23,apex[1]+U(2,6),apex[2]-3),1.19)
    for i in range(8):
        spine([apex,(x+U(-.9,.9),15,tipz),(x*1.13,7+U(-3,5),tipz+U(-2,2))],U(.095,.4),rng.choice([1,4,7,2]))
    end()

# Bake short-range cavity shadows per vertex in the bind pose. Exclude the
# other model at the same origin. Sampling uses its own deterministic sequence.
from mathutils.bvhtree import BVHTree
from math import sqrt

def bake(root):
    meshes = [o for o in bpy.context.scene.objects if o.name.startswith(root)]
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
for root in ['Bearer','Choir','Hound','Loom']: bake(root)

bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[2]/'public/crystal/remnants.glb'),
    export_format='GLB', export_vertex_color='ACTIVE', export_animations=False, export_yup=True)
