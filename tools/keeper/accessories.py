"""Gloves tailored to the cage, welted boots and the hand lamp. Dimensions in mm."""
from math import sin,cos,pi,atan2
from collections import defaultdict

tau=2*pi
V=Vector

def bands(name,rows,material,weights,closed=True,cap=True,smooth=True):
    n=len(rows[0])
    vs=[v for row in rows for v in row]
    faces=[]
    for k in range(len(rows)-1):
        for i in range(n if closed else n-1):
            a=n*k+i
            b=n*k+(i+1)%n
            faces.append((a,b,b+n,a+n))
    if cap:
        faces.extend([tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))])
    return mesh(name,vs,faces,material,weights,smooth=smooth,stage=stage)

def tube(name,coords,r,key,w,n=7,loop=False):
    ps=[V(p) for p in coords]
    if loop: ps=ps[-1:]+ps+ps[:2]
    rows=[]
    normal=None
    for i,p in enumerate(ps):
        if loop and (i==0 or i==len(ps)-1):continue
        axis=(ps[min(i+1,len(ps)-1)]-ps[max(i-1,0)]).normalized()
        normal=axis.orthogonal().normalized() if normal is None else (normal-axis*axis.dot(normal)).normalized()
        tangent=axis.cross(normal)
        rows.append([p+r*(cos(tau*j/n)*normal+sin(tau*j/n)*tangent) for j in range(n)])
    if loop:rows[-1]=rows[0]
    return bands(name,rows,key,w,cap=not loop)

def lathe(name,org,profile,key,w,axis=(0,0,1),n=28):
    az=V(axis).normalized()
    ax=az.orthogonal().normalized()
    ay=az.cross(ax)
    return bands(name,[[V(org)+az*h+(cos(tau*i/n)*ax+sin(tau*i/n)*ay)*r for i in range(n)]
                        for h,r in profile],key,w)

def pill(name,origin,scale,key,w,n=12):
    a,b,c=scale
    rows=[]
    for h in (-1.53,-1.08,-.61,0,.61,1.08,1.53):
        rows.append([V(origin)+V((a*cos(tau*i/n)*cos(h),b*sin(tau*i/n)*cos(h),c*sin(h))) for i in range(n)])
    return bands(name,rows,key,w)

def patch(name,path,height,key,w):
    x,y,z=height
    return bands(name,[[V(p)+V((0,0,x)) for p in path],[V(p)+V((0,0,y)) for p in path],
                       [V(p)+V((0,0,z)) for p in path]],key,w,smooth=False)

def gloves(s,side):
    wrist=V((s*552,-13,951))
    d=V((s*72,-30,-103)).normalized()
    n=d.cross(V((s*32,60,4))).normalized()*s
    q=n.cross(d)*s
    # Inherit finger topology, rolls and weights from the fitting hand.
    raw=body.data
    chosen={v.index for v in raw.vertices if (v.co.x*1000*s>410 and d.dot(v.co*1000-wrist)>-74)}
    faces=[tuple(f.vertices) for f in raw.polygons if chosen.issuperset(f.vertices)]
    remap={k:i for i,k in enumerate(sorted(chosen))}
    verts=[]; weights=[]
    for i in remap:
        v=raw.vertices[i]
        p=v.co*1000; a=d.dot(p-wrist)
        p+=v.normal*(2.35+max(0,1-a/113)*2.4)
        verts.append(p)
        weights.append({body.vertex_groups[g.group].name:g.weight for g in v.groups})
    glove=mesh('Glove | '+side,verts,[tuple(remap[i] for i in f) for f in faces],'leather',weights)
    sub=glove.modifiers.new('Fine glove seams','SUBSURF')
    sub.levels=sub.render_levels=1
    # Apply while armature is undeformed.
    glove.modifiers.move(1,0)
    bpy.context.view_layer.objects.active=glove
    bpy.ops.object.modifier_apply(modifier=sub.name)
    # Subdivision blends adjacent finger groups. Keep the same four influences
    # in the editable mesh and the runtime skin.
    for v in glove.data.vertices:
        if len(v.groups)<=4:continue
        pairs=sorted(((g.weight,g.group) for g in v.groups),reverse=True)
        for _,i in pairs[4:]:glove.vertex_groups[i].remove([v.index])
        total=sum(w for w,_ in pairs[:4])
        for w,i in pairs[:4]:glove.vertex_groups[i].add([v.index],w/total,'REPLACE')
    hand='hand.'+side
    def pos(a,b,c):return wrist+d*a+q*b+n*c
    def wrist_w(x,y,z):
        r=max(.05,min(1,.57+d.dot(V((x,y,z))-wrist)/87))
        return {hand:r,'forearm.'+side:1-r}
    cuff=[]
    for h,r in [(-56,48),(-52,52),(-23,46),(-16,49),(-9,46),(0,44),(10,46),(15,43),(22,42)]:
        cuff.append([pos(h,-5+r*cos(tau*i/25),-7+s*.84*r*sin(tau*i/25)) for i in range(25)])
    bands('Gauntlet | '+side,cuff,'leather',wrist_w,cap=False)
    for k in [3,6,8]:
        tube('Glove welt',cuff[k],1.8,'edge',wrist_w,6,True)
    for j in (-19,-3,13):
        path=[pos(a,j*(1+(a-40)*.003),z) for a,z in [(25,16),(42,17),(67,19),(88,20),(111,18),(120,15)]]
        tube('Raised glove dart',path,1.7,'edge',hand,6)
    for i in range(5):
        p=pos(86,-22+i*9,19)
        pill('Perforation',p,(1.6,1.6,1.6),'black',hand,6)

def boots(s,side):
    foot='foot.'+side; toe='toe.'+side;shin='shin.'+side
    def weights(x,y,z):
        t=np.clip((-74-y)/79,0.,1.)*np.clip((122-z)/73,0.,1.)
        h=np.clip((z-42)/69,0.,1.)
        return {foot:(1-t)*(1-h),toe:t,shin:(1-t)*h}
    def bootpoint(a,k,z):
        # Keep the ball broad. Bring in the waist of the sole and carry the
        # heel up into the narrower ankle, without flattening the instep.
        length,center,width,x0,roundness,ztoe,zheel=k
        v=cos(a);u=sin(a)
        sy=np.sign(v)*abs(v)**roundness
        sx=np.sign(u)*abs(u)**roundness
        y=center-length*sy
        last=min(1,max(0,(length-66)/80))
        taper=1+last*(.081*v+.04*cos(3*a)-.122*np.exp(-((v+.24)/.37)**2))
        x=x0+width*sx*taper+s*last*(5*v-1)
        zz=z+ztoe*max(0,v)**3+zheel*max(0,-v)**2
        return V((x,y,zz))
    def ring(k,z,count=40):return [bootpoint(tau*i/count,k,z) for i in range(count)]
    def sole(w,z):
        return ring((149+w,-60,70+w,s*150,.74,7,0),z)
    def upper(d,y,r,z,zt=0,zh=0,p=.85):
        return ring((d,y,r,s*148,1 if z>=146 else p,zt,zh),z)
    bands('Layered rubber sole | '+side,[sole(-2,-26),sole(2,-23),sole(3,-18),sole(3,-9),sole(-1,-6)],'black',weights)
    bands('Stacked hide welt | '+side,[sole(0,-10),sole(4,-8),sole(4,-1),sole(1,2)],'edge',weights)
    tube('Sole bead',sole(2,-3),2,'leather',weights,6,True)
    # The tread positions in Y/Z are the roll contacts in motion.py. Trim
    # the two blocks at each station to the outline of the new last in X.
    outline=sole(0,-26)
    def tread_edge(y,j):
        return next(a.x+(b.x-a.x)*(y-a.y)/(b.y-a.y)
                    for a,b in zip(outline,outline[1:]+outline[:1])
                    if j*(b.y-a.y)>0 and min(a.y,b.y)<=y<=max(a.y,b.y))
    for y in (-182,-159,-134,-108,-81,-57,27,52,73):
        for j in [-1,1]:
            cx=s*(149-5*(y+60)/149)
            z=-35+max(0,-y-142)*.14
            path=[]
            for a,b in [(-1,-9),(1,-9),(1,9),(-1,9)]:
                py=y+b+j*a*2.2
                x=tread_edge(py,j)-j*4 if a==j else cx+j*4
                path.append((x,py,z))
            patch('Tread',path,(0,3,13),'rubber',weights)
    rows=[sole(0,-3),upper(149,-60,69,4,6,0,.75),upper(147,-60,69,15,5,0,.76),
          upper(143,-59,68,32,0,0,.79),upper(136,-56,66,47,-4,7),
          upper(125,-48,63,57,-3,12),upper(103,-28,59,66,0,12),
          upper(89,-15,56,74,9,11),upper(73,-1,53,85,6,15),
          upper(68,4,50,101,0,16),upper(68,6,52,106,5,14),
          upper(65,6,50,113,6,12),upper(62,5,47,121,3,10),
          upper(65,4,50,131,-3,6),upper(67,4,51,137,-4,4),
          upper(61,4,47,146,-6,0),upper(63,3,49,161),
          upper(64,2,50,175),upper(65,2,51,199),upper(65,2,52,218),upper(66,2,54,225)]
    for j in range(7,len(rows)):
        for i,p in enumerate(rows[j]):
            p.x-=s*8*min(1,(j-7)/9)
            if 8<=j<=16:
                a=tau*i/40
                p.z+=6*s*sin(a)+4*sin(2*a+.87*j)+2*cos(5*a+j*.3)
                p.y+=2*sin(3*a+.7*j)-2.5*cos(a)*sin(1.8*j+s*a)
    bands('Boot upper | '+side,rows,'leather',weights,cap=False)
    tube('Shaft piping',rows[-1],2.7,'edge',weights,7,True)
    # Turn the leather in over the tucked cloth, closing the gap seen from above.
    lip=[V((s*140+41*sin(tau*i/40),-41*cos(tau*i/40),221)) for i in range(40)]
    bands('Boot facing', [rows[-1],lip], 'leather', shin, cap=False)
    for i in [10,30]:
        tube('Heel seam',[p[i] for p in rows[3:]],1.9,'edge',weights)
    # Inset vamp seam follows the actual curved instep.
    path=[rows[r][i%40] for i,r in [(-9,1),(-9,2),(-9,3),(-8,4),(-7,5),(-6,5),(-5,6),
          (-4,6),(-3,6),(-2,6),(-1,6),(0,6),(1,6),(2,6),(3,6),(4,6),(5,6),(6,5),(7,5),
          (8,4),(9,3),(9,2),(9,1)]]
    tube('Toe seam',path,2,'edge',weights,6)
    belt=[upper(d,2,r,z) for d,r,z in [(61,48,157),(68,55,160),(69,56,165),
                                       (69,56,196),(68,55,199),(62,49,202)]]
    for row in belt:
        for p in row:p.x-=s*8
    bands('Boot strap',belt,'edge',shin,cap=False)
    for row in [belt[1],belt[4]]:tube('Boot binding',row,1.9,'leather',shin,5,True)
    def buckle(a,z,lift=2.5):return V((s*(140+(56+lift)*sin(a)),2-(69+lift)*cos(a),z))
    # Follow the curved strap. A single chord would disappear inside the hide.
    buckle_row=[buckle(a,z) for a,z in [(.54,160),(.59,157),(.78,157),(.96,157),
                (1.15,157),(1.2,160),(1.2,198),(1.15,201),(.96,201),(.78,201),(.59,201),(.54,198)]]
    tube('Boot buckle',buckle_row,4.1,'brass',shin,8,True)
    tube('Tongue',[buckle(a,180) for a in (.79,.94,1.09,1.24)],2.9,'gold',shin)
    for a in [.1,.32,1.43,1.63]:
        pill('Strap punch',buckle(a,179,-1.6),(3.4,3.4,3.4),'black',shin,8)

stage=5
for s,side in [(1,'L'),(-1,'R')]:
    gloves(s,side)
    boots(s,side)


def lamp():
    # Grip centre is also the free pivot of the suspension bow.
    c=V((580,-43,856))
    bone='Lantern'
    def turn(name,prof,key,n=32):
        lathe(name,c,prof,key,bone,n=n)
    def line(name,points,r,key,n=8):
        tube(name,[c+V(p) for p in points],r,key,bone,n)
    def bead(h,r,key,width=2.5):
        turn('Rolled rim',[(h-width,r-1),(h-width*.74,r+width*.7),(h,r+width),(h+width*.8,r+.6*width),(h+width,r-.4)],key)
    turn('Reservoir',[(-416,76),(-414,83),(-410,85),(-401,85),(-397,79),(-389,78),(-365,74),(-352,64),(-342,44),(-336,38)],'iron')
    for z,r in [(-411,84),(-399,81),(-380,76),(-349,62),(-337,49),(-191,50),(-183,53),(-145,49),(-116,28)]:
        bead(z,r,'bronze',3.2)
    turn('Fuel well',[(-337,50),(-332,50),(-329,27),(-326,23),(-316,23),(-315,14)],'brass')
    for i in range(12):
        a=tau*i/12
        pill('Rivet',c+V((73*sin(a),-73*cos(a),-364)),(3.6,3.6,3.6),'brass',bone,7)
    lathe('Wick feed',c+V((19,-67,-362)),[(0,12),(11,13),(12,10),(14,15),(18,15)],'bronze',bone,(.16,-1,.29),14)
    turn('Blown glass',[(-328,44),(-321,51),(-308,58),(-297,60),(-279,60),(-263,58),(-202,44),(-191,41)],'smoke')
    # Asymmetric flame with a pale inner core and a split copper outer tongue.
    for radius,h,z,key,x,phase in [(16,75,-314,'ember',-6,1),(9,48,-316,'flame',4,2),(6,31,-313,'flame',-4,3)]:
        rows=[]
        for u,r in [(0,.52),(.11,.88),(.29,1),(.55,.66),(.87,.22),(1,.01)]:
            rows.append([c+V((x+u*9*sin(4*u+phase)+r*radius*cos(a*tau/12),r*radius*sin(a*tau/12)-phase*5+5,z+u*h)) for a in range(12)])
        bands('Flame',rows,key,bone)
    turn('Vent cap',[(-198,45),(-194,56),(-189,56),(-188,52),(-185,51),(-181,57),(-175,57),(-171,48),(-166,39),(-141,40),(-137,47),(-133,48),(-128,35),(-117,26),(-111,21),(-108,13)],'iron')
    for i in range(14):
        a=i*tau/14
        p=c+V((40*sin(a),-40*cos(a),-155))
        lathe('Air slot',p,[(-1.7,4.5),(1,4.5)],'black',bone,(sin(a),-cos(a),0),9)
    turn('Finial',[(-108,11),(-103,11),(-101,15),(-97,15),(-95,11)],'brass',18)
    for s in [-1,1]:
        pts=[(s*x,0,z) for x,z in [(57,-359),(78,-350),(91,-337),(94,-326),(92,-288),(83,-224),(75,-174),(70,-156),(61,-147),(49,-144),(38,-144)]]
        line('Air channel',pts,10,'iron',12)
        for h,r in [(-295,94),(-159,71)]:
            lathe('Guide',c+V((s*r,0,h)),[(-4,12),(-2,14),(2,14),(4,12)],'bronze',bone,n=14)
        line('Bail',[(s*x,0,z) for x,z in [(75,-161),(75,-75),(72,-54),(65,-36),(54,-19),(36,-6),(20,-1),(0,0)]],4.6,'bronze')
        # The wire guard crosses each glass hemisphere and hooks into both rails.
        for half in [-1,1]:
            pts=[]
            for j in range(17):
                f=j/16
                a=f*pi
                z=-306+103*f
                r=60-16*f
                pts.append((-half*r*1.18*cos(a),s*(r+5)*sin(a),z))
            line('Globe cage',pts,2.2,'bronze',6)
    line('Grip',[(-47,0,0),(47,0,0)],7,'leather',10)
    for x in [-47,47]:
        lathe('Stop',c+V((x,0,0)),[(-2,7),(-1,9),(1,9),(2,7)],'brass',bone,(1,0,0),12)
    bead(-310,61,'brass',2.4)
    bead(-207,48,'bronze',2.3)

stage=6
if args.stage>=6:
    first=len(parts)
    lamp()
    # The iron side channels are turned relative to the grip. Sweep the bail
    # round at its shoulders so the wire is continuous through the eyelets.
    for piece in parts[first:]:
        for v in piece.data.vertices:
            origin=V((.580,-.043,.856))
            p=v.co-origin
            f=max(0,min(1,(-p.z-.005)/.135))
            p=Matrix.Rotation(-.657*f*f*(3-2*f),3,'Z') @ p
            if args.stage==6:
                p=Matrix.Rotation(.65,3,'Z') @ p
                origin=V((.872,-.03,.381))
            v.co=origin+p
