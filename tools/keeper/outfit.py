"""The keeper's cut and sewn oilskins, in the rest space of keeper-fit.blend.

Distances are millimetres. Azimuth zero points forward (-Y). A split surface
retains its returned edges and lining, even when viewed from under the cape.
"""
from bisect import bisect_right
from math import pi, tau, sin, cos, exp, radians, atan2, sqrt
import random


def ease(lo, hi, x):
    u = min(1., max(0., (x-lo)/(hi-lo)))
    return u*u*(3-2*u)


def hump(x, center, radius):
    return exp(-((x-center)/radius)**2)


def profile(rows, t):
    """Interpolate cross sections at unevenly spaced stations."""
    for p, q in zip(rows,rows[1:]):
        if t <= q[0]:
            u = max(0.,(t-p[0])/(q[0]-p[0]))
            return [a+u*(b-a) for a,b in zip(p[1:],q[1:])]
    return rows[-1][1:]


def linear(a, b, n):
    return [a+(b-a)*i/n for i in range(n+1)]


def on_edge(sample, cols, a):
    """Attach loose fibres to the actual faceted edge, even at a deep notch."""
    i=min(len(cols)-2,max(0,bisect_right(cols,a)-1))
    start,end=cols[i:i+2]
    return Vector(sample(start)).lerp(Vector(sample(end)),(a-start)/(end-start))


def loft(name, mat, columns, rows, section, weight, *, reverse=False,
         wrap=False, stage=5, uv=None, inside=None, border=(True,True,True,True), caps=False):
    """Stitch a grid with optional inner cloth and turned-back edges.

    wrap welds the azimuth seam. UVs at that seam are per-loop.
    """
    m,n = len(columns)-int(wrap), len(rows)
    vertices, faces, tex = [], [], []
    for layer in [section]+([inside] if inside else []):
        start = len(vertices)
        for v in rows:
            for u in columns[:m]:
                vertices.append(layer(u,v))
        for j in range(n-1):
            for i in range(len(columns)-1):
                a,b = start+j*m+i, start+j*m+(i+1)%m
                f = (a,b,b+m,a+m)
                flip = reverse != (start>0)
                faces.append(f[::-1] if flip else f)
                if uv:
                    t = [uv(columns[i+x],rows[j+y]) for x,y in ((0,0),(1,0),(1,1),(0,1))]
                    tex.extend(t[::-1] if flip else t)
    if inside or caps:
        edges = [list(range(m)), list(range(n*m-1, (n-1)*m-1,-1))]
        if wrap:
            if not caps:
                for line in edges:
                    line.append(line[0])
        else:
            edges.extend([list(range((n-1)*m,-1,-m)), list(range(m-1,n*m,m))])
        for line, keep in zip(edges,border):
            if not keep:
                continue
            if caps:
                faces.append(line if reverse else line[::-1])
                if uv:
                    tex.extend([(vertices[i][0]/300,vertices[i][1]/300) for i in faces[-1]])
                continue
            for a,b in zip(line,line[1:]):
                f = (b,a,a+m*n,b+m*n)
                faces.append(f[::-1] if reverse else f)
                if uv:
                    tex.extend([(vertices[i][0]/300,vertices[i][2]/300) for i in faces[-1]])
    return mesh(name, vertices, faces, mat, weight, uv=tex or None, stage=stage)


def cord(name, mat, paths, radius, weight, *, count=6, loop=False, stage=5):
    """Parallel transport around each seam so the section never rolls over."""
    verts, faces = [], []
    for line in paths:
        pts = [Vector(p) for p in line]
        base = len(verts)
        x = None
        for i, p in enumerate(pts):
            nxt = pts[(i+1)%len(pts)] if loop or i+1<len(pts) else p
            prv = pts[i-1] if loop or i else p
            axis = (nxt-prv).normalized()
            if x is None:
                x = axis.orthogonal().normalized()
            y = axis.cross(x).normalized()
            x = y.cross(axis).normalized()
            r = radius(i, len(pts)) if callable(radius) else radius
            for k in range(count):
                a = tau*k/count
                verts.append(p + r*(cos(a)*x+sin(a)*y))
            if i or loop:
                for k in range(count):
                    a,b = base+i*count+k, base+i*count+(k+1)%count
                    offset = -count if i else count*(len(pts)-1)
                    faces.append((a+offset,b+offset,b,a))
        if not loop:
            faces.append(list(range(base+count-1,base-1,-1)))
            faces.append(list(range(len(verts)-count,len(verts))))
    if verts:
        mesh(name, verts, faces, mat, weight, stage=stage)


def round_trim(name, mat, origin, axes, rings, weight, n=20, stage=5):
    """Turn a radial profile about an oriented axis."""
    x,y = map(Vector,axes)
    z=x.cross(y)
    p=Vector(origin)
    loft(name,mat,linear(0,tau,n),rings,
         lambda a,ring:p+(x*cos(a)+y*sin(a))*ring[0]+z*ring[1],
         weight,wrap=True,caps=True,stage=stage)


def chest_weights(x,y,z):
    if z>=1190:
        u=ease(1190,1300,z)
        return {'chest':u,'ribs':1-u}
    if z>=1070:
        u=ease(1070,1190,z)
        return {'ribs':u,'spine':1-u}
    u=ease(974,1080,z)
    return {'spine':u,'pelvis':1-u}


def torso(a,z,off=0):
    # Front hem is overlapped on the right. Loose vertical folds collect
    # above the cinch and fork into diagonal compression creases at the ribs.
    rx,front,back = profile([
        (1034,145,140,91), (1080,148,143,93), (1097,154,145,101),
        (1107,165,157,105), (1134,176,157,110), (1180,193,164,126),
        (1270,216,166,133), (1320,218,156,137), (1373,207,140,116),
        (1423,144,117,103), (1430,110,80,68)],z)
    u=abs(sin(a))
    a0=a+.11*sin(a*3.5+.3)*(z-1080)/300
    zf=z+14*sin(4*a)+7*sin(7*a+.7)-34*u
    folds=(5*sin(9*a0-.25)+4*sin(15*a0+.6)+2.8*cos(22*a0+.9))*(.48+.6*hump(z,1115,85))
    folds+=u*(8*hump(zf,1084,13)-6*hump(zf,1097,9)+4*hump(zf,1118,14))
    folds+=hump(z,1146,69)*(4*sin(a*20+.031*z)-2*sin(a*14-.033*z))
    r=off+folds*ease(1077,1118,z)
    return ((rx+r)*sin(a),-((front if cos(a)>0 else back)+r)*cos(a),z)


loft('Oilskin • field jacket','cloth',linear(0,tau,60),linear(1034,1430,26),
     torso,chest_weights,uv=lambda a,z:(a*.56,z/300),wrap=True,caps=True)
def placket(a,z):
    return torso(a,z,5+2.8*hump(a,-.07,.024)+1.5*hump(a,.065,.021))


loft('Oilskin • double fly','cloth',[-.089,-.066,-.039,.035,.062,.081],
     linear(1057,1378,24),
     placket,chest_weights,uv=lambda a,z:(a*.55,z/300),inside=lambda a,z:torso(a,z,-4.0))
cord('Oilskin • fly welt','cloth',[
    [torso(-.075,z,7.2) for z in linear(1072,1374,23)]],2.65,chest_weights,count=6)
cord('Oilskin • fly thread','thread',[
    [torso(-.038,z,6.7),torso(-.038,z+4,6.7)] for z in range(1096,1356,8)],.56,chest_weights,count=4)


def skirt_weights(x,y,z):
    factor=ease(927,755,z)
    a=atan2(abs(x)/1.32,-(y+19))
    side='.L' if x>0 else '.R'
    outer=ease(radians(55),radians(95),a)
    back=ease(radians(95),radians(145),a)
    split=ease(-40,40,x)
    # The two upper laps of the closed fly move together. At the knee,
    # they part freely, each following its own thigh.
    cross=.5*ease(59,0,abs(x))*ease(591,742,z)
    half=1-cross if x>0 else cross
    return {'pelvis':1-factor,
            'skirt.front.L':factor*(1-outer)*half,
            'skirt.front.R':factor*(1-outer)*(1-half),
            'skirt.side'+side:factor*outer*(1-back),
            'skirt.back.L':factor*back*split,
            'skirt.back.R':factor*back*(1-split)}


def skirt(a,h,off=0):
    # h is a height *above* the torn edge, before the local cut is applied.
    angle=a+((.214 if a<pi else -.218)*ease(402,0,h)**.85+(.012 if a>pi else -.009)*ease(183,332,h))*max(0,cos(a))**2
    cut=18*sin(a)**2+5*sin(8*a+.3)+3*cos(13*a+.9)+2*sin(25*a)
    cut+=47*hump(a,.684,.021)+35*hump(a,5.54,.036)+21*hump(a,2.60,.035)
    cut+=15*hump(a,3.91,.03)+12*hump(a,1.73,.056)+18*hump(a,4.62,.053)
    cut+=ease(36,0,h)*(5.7*sin(74*a)+3.4*sin(44*a+2)+3*cos(91*a))
    # Free the knee on the outside of each panel. Keep long points either
    # side of the split and a longer tail behind the pressure pack. Taper
    # the lift into the original waist darts so the belt sits undisturbed.
    lift=55+26*sin(a)**2+9*cos(a)
    z=445+h+lift*ease(476,0,h)+cut*ease(128,0,h)
    rx,ry,cy=profile([
        (445,276,204,-24),(535,262,197,-23),(711,227,175,-20),
        (872,193,156,-18),(946,178,143,-18),(1009,163,126,-20),
        (1042,149,112,-23),(1077,144,109,-24)],z)
    t=(z-445)/625
    a0=angle+.065*sin(3*angle+1.8*t)+.03*sin(7*angle-t)
    gather=ease(915,1030,z)
    loose=ease(1066,1021,z)
    drape=11*sin(7*a0+.7)+7*sin(12*a0+.18*t)+4.4*sin(19*a0+1.8*t)+2*sin(23*a0)
    drape+=gather*(4*sin(19*a0-2*t)+4*sin(28*a0+3*t))
    drape+=4.7*sin(15*angle-z*.009)+1.5*sin(25*angle-z*.013)
    drape+=7*hump(z,899,142)*sin(8*angle+z*.016)+4*hump(z,560,70)*sin(6*angle-z*.018)
    r=off+loose*drape*(1-.69*hump(a,0,.138)-.69*hump(a,tau,.17))
    # The left front lies under the facing instead of sharing a coplanar edge.
    y=cy-(ry+r)*cos(angle)
    y+=ease(5.98,tau,a)*ease(254,318,h)*8
    return ((rx+r)*sin(angle),y,z)


# Extra shaping stations localise the tears without densifying the whole cloth.
skirt_cols=sorted(set(linear(0,tau,88)+[.684,2.60,3.905,5.54]))
skirt_steps=[0,5,13,24,47,93,149,205,261,317,373,427,477,521,549,570,586,599,610,622]
loft('Skirt • split shell and facing','cloth',skirt_cols,skirt_steps,skirt,skirt_weights,
     inside=lambda a,h:skirt(a,h,-5.5),uv=lambda a,h:(a*.80,h/300))


def guard(u,h,inset=0):
    # The inner flap lies outside the trouser waistband below the opening.
    z=445+h
    y=profile([(873,-127),(914,-126),(966,-121),(1028,-114)],z)[0]
    return (u*43,y+5*u*u+inset,z+9*u*u)


loft('Skirt • inner storm guard','trouser',linear(-1,1,6),[428,448]+skirt_steps[12:-1],guard,'pelvis',
     inside=lambda u,h:guard(u,h,4),uv=lambda u,h:(u*.15,h/300))
loft('Skirt • doubled storm hem','cloth',skirt_cols,[0,3,10,15,18],
     lambda a,h:skirt(a,h,2.4+hump(h,4,3)),skirt_weights,
     uv=lambda a,h:(a*.80,h/300), inside=lambda a,h:skirt(a,h,-1.4))
# At the two deepest rents the seam itself has torn through.
for start,end in ((0,.67),(.70,5.52),(5.56,tau)):
    cord('Skirt • salt worn fold','trouser',
         [[skirt(a,14,3.3) for a in skirt_cols if start<=a<=end]],1.45,skirt_weights,count=5)
cord('Skirt • storm seam','trouser',[[skirt(a,h,1.6) for h in skirt_steps] for a in [0,tau,pi]],2,skirt_weights)
cord('Skirt • faded tack','thread',[
    [skirt(a,9,3.1),on_edge(lambda c:skirt(c,9,3.1),skirt_cols,a+.016)]
    for i,a in enumerate(skirt_cols[:-1]) if i%4!=0 and skirt_cols[i+1]-a>.019
],.68,skirt_weights,count=4)
rng=random.Random(915)
fray=[]
for a0 in [.68,1.75,2.6,3.91,4.62,5.54]:
    for j in range(5):
        a=a0+(.033+.021*(j//2))*(1 if j%2 else -1)+rng.uniform(-.003,.003)
        span=rng.uniform(5,17)
        p=on_edge(lambda c:skirt(c,5),skirt_cols,a)
        q=p+Vector((rng.uniform(-2,2),rng.uniform(-2,2),-span))
        fray.append([p,p.lerp(q,.48)+Vector((.9,1.4,-.2)),q])
cord('Skirt • frayed torn fibres','thread',fray,lambda i,n:.95-.28*i,skirt_weights,count=4)


def leg_weights(x,y,z):
    suffix='.L' if x>0 else '.R'
    k=ease(405,548,z+10*ease(-80,0,y))
    p=ease(663,839,z)
    return {'thigh'+suffix:k*(1-p),'shin'+suffix:1-k,'pelvis':p}


def pant(side,a,z,off=0):
    cx,cy,rx,ry=profile([
        (180,142,1,42,46),(222,140,0,44,50),
        (233,139,-1,50,55),(247,138,-5,65,64),(275,136,-6,68,69),
        (303,135,-9,63,68),(336,133,-12,77,78),(362,131,-15,82,82),
        (411,127,-21,74,80),(452,124,-25,75,84),(486,121,-27,78,85),
        (520,119,-29,81,80),(608,114,-29,82,84),(755,100,-20,71,71),(842,89,-18,67,66),(919,78,-19,64,66)],z)
    # A bias-cut baggy trouser compresses in three alternating diagonal ridges
    # over the boot top, with a sharper inward crease behind the knee.
    zf=z+11*cos(1.3+a*2)+21*sin(a+.7+z*.023)+3.5*sin(3*a-z*.035)+side*5
    r=9*hump(zf,253,14)-8*hump(zf,274,9)+7*hump(zf,289,14)-8*hump(zf,316,10)
    r+=6*hump(zf,342,16)-7*hump(zf,369,10)+5*hump(zf,384,16)
    r+=hump(z,336,107)*(4*sin(5*a+.018*z+side)+2.3*cos(8*a-.006*z))
    zb=z+18*cos(a)+12*sin(2*a+.07)
    r+=ease(-.7,.5,-cos(a))*(8*hump(zb,456,15)-10*hump(zb,475,14)+6*hump(zb,495,16))
    r+=hump(z,620,210)*(3.6*sin(7*a-.009*z)+2.7*sin(4*a+.005*z)+1.7*cos(12*a+.015*z))
    r=off+r*ease(224,246,z)
    return (side*(cx+sin(a)*(rx+r)),cy-(ry+r)*cos(a),z)


leg_z=[180,218,224,231]+linear(237,408,26)+linear(418,530,10)+linear(546,919,10)
for side,sfx in ((1,'L'),(-1,'R')):
    loft('Canvas • tucked leg '+sfx,'trouser',linear(0,tau,23),leg_z,
         lambda a,z:pant(side,a,z),leg_weights,wrap=True,reverse=side<0,
         uv=lambda a,z:(.26*a,z/300),caps=True)
    cord('Canvas • outside leg seam '+sfx,'trouser',
         [[pant(side,pi/2,z,1.5) for z in leg_z]],1.8,leg_weights,count=5)
# A closed seat fills the dart between trouser panels even when they part.
loft('Canvas • seat','trouser',linear(0,tau,28),
     [(737,72,63),(752,114,85),(779,143,89),(825,149,95),(900,145,96),(955,131,91),(1014,112,81),(1050,106,80)],
     lambda a,q:(q[1]*sin(a),-14-q[2]*cos(a)-9*max(0,cos(a))**3,q[0]),
     lambda x,y,z:{'pelvis':1-.35*ease(878,746,z),'thigh.L' if x>0 else 'thigh.R':.35*ease(878,746,z)},wrap=True,caps=True)


def sleeve(side,a,d,off=0):
    # Cross-sections are perpendicular to the anatomical arm, not to world Z.
    # Both radii and the sectional axes change smoothly through the elbow.
    x,y,z=profile([(0,188,1,1366),(263,348,7,1155),
                   (290,364,9,1136),(315,382,8,1118),(555,552,-13,951)],d)
    rx,ry=profile([
        (-31,36,44),(0,68,72),(44,70,70),(115,75,75),
        (163,85,80),(199,77,72),(230,70,69),(266,71,66),
        (289,66,64),(316,70,67),(348,66,67),(395,59,63),
        (438,53,57),(473,51,52),(512,48,48),(547,42,41)],d)
    q=ease(231,360,d)
    ux=.79-.085*q
    uz=sqrt(1-ux*ux)
    # Spiral compression at the elbow. Most of the slack gathers on the inside.
    # Wrap the pull of each fold over *part* of the arm. Its turned-under
    # face follows the same diagonal but is narrower and slightly offset.
    # Crossing creases pinch the inside elbow, with larger flat resting areas.
    def crease(centre, azimuth, slope, spread, width, depth):
        bearing=a-azimuth-.11*side
        p=d-centre-7.2*side*cos(.046*centre)-slope*sin(bearing)
        ridge=hump(p,-.59*width,width)-.85*hump(p,.61*width,width*.57)
        return depth*ridge*exp((cos(bearing)-1)*spread)
    r=crease(193, .96,-45,1.0,23,13)+crease(234,-.9,39,1.2,21,14)
    r+=crease(258,1.40,-24,1.15,19,14)+crease(274,3.55,31,.92,22,17)
    r+=crease(299,-.9,-32,.94,20,16)+crease(324,.94,39,1.64,18,12)
    r+=crease(353,-.2,-38,.72,25,17)+crease(378,3.6,43,.97,23,15)
    r+=crease(416,.78,32,2.1,26,9)+crease(445,-.55,-20,1.1,18,12)
    r+=3.8*sin(4*a+d*.031+side)+3.1*cos(6*a-.012*d-.6)+2.1*cos(7*a+d*.007)
    r=off+r*ease(469,449,d)*ease(82,171,d)
    r-=8*hump(d,136,51)
    radius=sin(a)*(rx+r)
    return (side*(x+radius*ux),y-cos(a)*(ry+r),z+radius*uz)


def sleeve_weights(x,y,z):
    suffix='.L' if x>0 else '.R'
    d=(abs(x)-188)*.645+(1366-z)*.764
    joint=ease(206,373,d)
    shoulder=1-ease(-39,80,d)
    return {'clavicle'+suffix:shoulder,'upper_arm'+suffix:1-joint-shoulder,'forearm'+suffix:joint}


sleeve_d=[-31,0,33,62,94,123,146]+linear(160,475,40)+[489,518,534]
for side,sfx in ((1,'L'),(-1,'R')):
    loft('Oilskin • gathered sleeve '+sfx,'cloth',linear(0,tau,27),sleeve_d,
         lambda a,d:sleeve(side,a,d),sleeve_weights,reverse=side>0,wrap=True,
         uv=lambda a,d:(.24*a,d/300),caps=True)
    cord('Oilskin • sleeve piping '+sfx,'cloth',
         [[sleeve(side,1.64,d,1.0) for d in sleeve_d[2:]]],2.1,sleeve_weights,count=5)

    def cuff(a,d):
        x,y,z=profile([(455,481,-4,1020),(555,552,-13,951)],d)
        r=profile([(461,55),(463,60),(467,61),(471,59),(483,58),
                   (523,54),(532,53),(536,54),(539,53),(541,51)],d)[0]
        r+=1.1*sin(4*a)+.8*sin(7*a+.05*d)
        return (side*(x+r*sin(a)*.704),y-r*cos(a),z+r*sin(a)*.710)

    mount='forearm.'+sfx
    cuff_angles=linear(0,tau,26)
    cuff_rows=[461,463,467,471,483,523,532,536,539,541]
    loft('Leather • storm cuff '+sfx,'leather',cuff_angles,cuff_rows,cuff,
         mount,wrap=True,reverse=side>0,uv=lambda a,d:(a*.20,d/300),caps=True)
    cord('Leather • cuff edge '+sfx,'edge',
         [[cuff(a,d) for a in cuff_angles[:-1]] for d in [467,536]],1.9,mount,loop=True)
    cord('Leather • cuff join '+sfx,'edge',[[cuff(.96,d) for d in cuff_rows]],1.7,mount)
    for d in [482,521]:
        round_trim('Cuff • rivet '+sfx,'bronze',cuff(.96,d),
                   [(side*.71,-.09,-.70),(side*.38,.82,.38)] if side>0 else [(.71,.09,.70),(-.38,.82,.38)],
                   [(4.5,-1),(4.5,1),(3,2.5)],mount,n=8)


# The mantle is gathered at a single centre clasp. Its open V runs from
# the clasp to the hem, leaving the blue fly visible between the two tips.
def cape_weights(x,y,z):
    sfx='.L' if x>=0 else '.R'
    # When the lamp rises the underside lifts early, before the rear cloth
    # follows. Letting the underarm turn late would expose the sleeve.
    forward=ease(75,162,-y)*ease(1428,1300,z)
    side=ease(100-forward*37,318-forward*82,abs(x))
    shoulder=.28*ease(86,199,abs(x))*(1-side)
    # Support the seam from the clavicle. Keep the underside travelling
    # with the sleeve on the forward reach, independently of the ridge.
    support=side*ease(1220,1432,z)*.26
    arm_weight=side*.97-support
    shoulder+=support
    return {'chest':1-shoulder-arm_weight,'clavicle'+sfx:shoulder,'upper_arm'+sfx:arm_weight}


def cape(a,h,off=0):
    # h=0 at the cut edge and 1 at the neck. The collar reaches farther
    # back than the front closure. Azimuth steers the grain around the turn.
    sign=1 if a<pi else -1
    b=min(a,tau-a)
    xrad,front,rear,front_z,side_z,rear_z=profile([
        (0,376,208,178,1169,1335,1180),
        (.18,343,201,171,1213,1356,1227),
        (.40,305,190,163,1274,1384,1294),
        (.60,269,181,148,1338,1411,1354),
        (.675,252,175,139,1359,1421,1374),
        (.734,235,170,133,1374,1429,1389),
        (.805,211,164,126,1391,1436,1405),
        (.90,174,153,117,1418,1447,1427),
        (1,130,124,95,1439,1463,1441),
    ],h)
    front_factor=ease(.05,.95,cos(a))
    open_v=2+73*ease(.74,-.12,h)**.77*front_factor**2
    a0=sin(a)
    transition=abs(a0)**1.96
    z0=front_z if cos(a)>0 else rear_z
    z=z0+(side_z-z0)*transition
    z+=(1-h)*(4*sin(9*a)+4*cos(13*a)+5*sin(4.0*a))
    z+=ease(.095,0,h)*(3*sin(39*a+.25)+2*sin(70*a-.2))
    z+=ease(.16,0,h)*(15*hump(b,.55,.043)+11*hump(b,1.20,.031)+15*hump(a,3.89,.03))
    angle=b+.065*sin(4.0*a)*h
    # Folds fan from the fastening. The width of each valley decreases
    # towards the collar, where it is held by the scarf.
    crease=angle*(1+.78*h)
    strength=ease(1,.57,h)*ease(.01,.22,b)*ease(3.14,2.88,b)
    rise=5.5*sin(9*angle+.32*sign)+3.5*sin(14*angle+.32*h)+2.0*sin(19*angle-sign)
    rise+=front_factor*(8*sin(9*crease)+4*sin(19*crease+.61*sign))
    rise+=4*hump(h,.51,.2)*sin(6*a+6*h+1)
    # Let the cloth roll across the shoulder and drop under its own weight.
    # Carry the oblique seams past the deltoid without a horizontal ridge.
    side_panel=hump(b,1.57,.65)
    rise*=1-.65*side_panel
    rise+=6*hump(b,1.34,.083)-5*hump(b,1.15,.07)+5*hump(b,1.83,.09)
    r=off+rise*strength+2*side_panel*hump(h,.012,.087)
    x=(xrad+r)*a0+sign*open_v
    y=-((front if cos(a)>=0 else rear)+r)*cos(a)
    fan=atan2(abs(x-off*a0),max(5.,1396-z))
    pleats=10*hump(fan,.51,.08)-8*hump(fan,.71,.11)+7*hump(fan,.88,.09)
    pleats+=10*hump(fan,1.26,.077)-6*hump(fan,1.12,.086)
    tension=ease(.7,.27,b)*ease(10,79,abs(x-off*a0))*ease(1390,1348,z)
    y-=pleats*tension
    y+=20*front_factor*ease(.73,.89,h)
    return (x,y,z)


cape_cols=sorted(set(linear(0,tau,94)+[.434,.515,.55,1.16,1.236,3.89,5.733]))
cape_rows=[0,.014,.043,.076,.111,.158,.22,.3,.4,.454,.5,.548,.6,.675,.734,.765,.805,.88,.96,1.]
loft('Mantle • storm collar','cape',cape_cols,cape_rows,cape,cape_weights,
     inside=lambda a,h:cape(a,h,-6.5),
     uv=lambda a,h:(.86*a,.91*h))
# A folded lower welt and two vertical turned edges protect the cut fabric.
loft('Mantle • rolled hem','cape',cape_cols,[0,.016,.047,.066,.082],
     lambda a,h:cape(a,h,2.5+hump(h,.021,.014)),cape_weights,
     uv=lambda a,h:(.86*a,.91*h),inside=lambda a,h:cape(a,h,-2))
cord('Mantle • hem binding','rust',[[cape(a,.054,3.8) for a in cape_cols]],1.3,cape_weights,count=5)
cord('Mantle • turned edge','rust',[[cape(a,h,2.) for h in cape_rows[:14]] for a in [0,tau]],2.3,cape_weights)
cord('Mantle • frayed hem threads','thread',[
    [p,p+Vector((.7,1,-rng.uniform(3,12)))]
    for a in [.18,.22,.47,.59,.64,.866,1.151,1.245,2.2,2.23,2.48,3.85,3.943,4.231,5.04,5.27,5.7,5.8,6.07]
    for p in [on_edge(lambda c:cape(c,.006),cape_cols,a)]
],lambda i,n:1.3-.7*i,cape_weights,count=4)

# Two unequal stitches pull together the split over the left shoulder.
def split(h):
    return 1.226+.049*sin(h*4+.2)-.07*h
cord('Mantle • torn shoulder','rubber',[[cape(split(h),h,3.2)
      for h in linear(.21,.76,14)]],3.8,cape_weights,count=7)
cord('Mantle • edges of the tear','rust',[[cape(split(h)+da,h,3.2)
      for h in linear(.22,.745,14)] for da in [-.021,.021]],2.,cape_weights,count=5)
for h,w in [(.355,.110),(.528,.127)]:
    path=[]
    for u in linear(-1,1,11):
        h0=h+.008*sin(4*u)+(.022 if h>.4 else -.011)*u
        a=split(h0)+u*w
        path.append(cape(a,h0,12.5-17*abs(u)**3))
    cord('Mantle • ivory mending stitch','stitch',[path],4.55,cape_weights,count=8)

# A domed pin nested within two separate brass lips, rather than a sphere.
button=(0,-178,1373)
axes=((1,0,0),(0,0,1))
round_trim('Clasp • backing','leather',button,axes,
           [(20,-14),(25,-6),(25,2),(22,5)],'chest',24)
round_trim('Clasp • cast collar','bronze',button,axes,
           [(23,3),(24,5),(24,8),(21,11),(18,11),(16,9)],'chest',28)
round_trim('Clasp • polished face','brass',button,axes,
           [(16,9),(17,11),(15,16),(11,19),(7,21),(3,22)],'chest',24)


def belt(a,k,off=0):
    lip=2*ease(17,24,abs(k)) - 3*ease(24,27,abs(k))
    cy=-23
    rx=165+lip+off
    ry=135+lip+off
    return (sin(a)*rx,cy-cos(a)*ry,1066+k-3*sin(a+.3)+1.5*sin(3*a))


angles=linear(0,tau,54)
belt_rows=[-27,-25,-23,-18,0,18,23,25,27]
# The spine does not rotate the buckle independently of the belt.
loft('Belt • hide','leather',angles,belt_rows,belt,'pelvis',wrap=True,stage=6,
     uv=lambda a,h:(a*.49,h/300),inside=lambda a,h:belt(a,h,-13.))
cord('Belt • rubbed edging','edge',[
    [belt(a,k,1) for a in angles[:-1]] for k in [23,-23]],1.3,'pelvis',count=5,stage=6,loop=True)
# Keepers rolled over the cinch at its two load-bearing points.
for a in [-1.19,1.32,3.73,2.56]:
    loft('Belt • keeper','leather',linear(a-.066,a+.066,4),[-29,-25,-12,12,25,29],
         lambda u,k:belt(u,k,+6.-5*ease(23,29,abs(k))),'pelvis',stage=6,
         inside=lambda u,k:belt(u,k,-5))


def rounded(width,height,r,corner=4):
    result=[]
    for i,(sx,sy) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1))):
        for a in linear(i*pi/2,(i+1)*pi/2,corner):
            result.append(((width/2-r)*sx+r*cos(a),(height/2-r)*sy+r*sin(a)))
    return result


# The frame is closed on both sides of the overlapping tongue.
front_buckle=rounded(60,57,5)
cord('Belt • forged frame','brass',[[(x,-166,1065+z) for x,z in front_buckle]],
     4.1,'pelvis',count=8,loop=True,stage=6)
cord('Belt • tongue','gold',[[(-32,-167,1066),(-27,-173,1066),
      (-21,-173,1066),(-6,-169,1066),(0,-165,1066),(1,-156,1066)]],2.45,'pelvis',count=8,stage=6)
for a in [-.84,-.605,-.382,.0,.365,.59,.812]:
    centre=belt(a,0)
    axes=((cos(a),sin(a),0),(0,0,1))
    round_trim('Belt • burnished eyelet','edge',centre,axes,[(6,-1),(5.7,1.3),(4.3,2.1)],'pelvis',n=10,stage=6)
    round_trim('Belt • hole','black',centre,axes,[(3.6,1.6),(3.5,2.45)],'pelvis',n=10,stage=6)

# Saddle-stitched field pouch. Its local vertical slopes back slightly at the
# base. A pleated gusset nests between the back and front sheets.
satchel_origin=Vector((131,-85,955))
satchel_x=Vector((.855,.519,.015)).normalized()
satchel_y=Vector((-.064,.119,.99)).normalized()
satchel_out=satchel_x.cross(satchel_y).normalized()


def satchel(u,v,w):
    return satchel_origin+u*satchel_x+v*satchel_y+w*satchel_out


def pouch_solid(name,w,h,r,v0,slices):
    rim=rounded(w,h,r)
    def at(p,s):
        u,v=p
        inset,d=s
        return satchel(u*(1-2*inset/w),v0+v*(1-2*inset/h),d-.00048*u*u)
    loft(name,'leather',rim+rim[:1],slices,at,'Satchel',stage=6,wrap=True,caps=True)


pouch_solid('Satchel • bellows',124,151,16,-3,
            [(6,-7),(1,1),(1,9),(4,17),(3,24),(0,32),(1,45),(4,53),(2,61)])
pouch_solid('Satchel • strap root',127,183,15,8,
            [(5,-16),(1,-13),(1,-6),(3,2),(9,4)])
pouch_solid('Satchel • turned front',131,166,15,-4,
            [(6,41),(1,49),(0,58),(2,64),(8,68),(15,69)])
for h,w,r,d,z in [(169,133,16,57,-4),(149,114,11,68,-4)]:
    cord('Satchel • raised seam','edge' if d==57 else 'leather',
         [[satchel(u,v+z,d-.00048*u*u) for u,v in rounded(w,h,r)]],1.6,'Satchel',count=5,loop=True,stage=6)

def flap(q,s,off=0):
    # The lid wraps continuously from the strap round the lip of the pocket.
    v,w,rx=s
    u=q*rx
    settle=(v/100)*2*sin(3*q)-hump(v,17,18)*5*(1-q*q)
    # The lining follows the inward normal over the turn, then returns
    # on the back side. A fixed depth offset would fold it through the lip.
    along=ease(69,85,v)
    normal=(2*ease(16,64,w)-1)*(1-along)
    return satchel(u,v+settle+along*off,w+normal*off-.00083*u*u)


lid=[(15,74,49),(17,77,56),(25,78,64),(36,78,66),(66,75,67),
     (76,71,67),(83,64,67),(87,53,67),(87,12,67),(84,1,67),(78,-8,64),(67,-13,62)]
loft('Satchel • wrapped flap','leather',linear(-1,1,12),lid,flap,'Satchel',stage=6,
     inside=lambda u,s:flap(u,s,-6))
cord('Satchel • flap welt','edge',
     [[flap(-.95,s,1.45) for s in reversed(lid[2:])]+
      [flap(q,lid[1],1.4) for q in linear(-.95,.95,15)]+
      [flap(.95,s,1.45) for s in lid[2:]]],
     1.6,'Satchel',count=5,stage=6)
cord('Satchel • hand sewing','thread',[
    [flap(q,(23,78,57),1),flap(q+.069,(23,78,57),1)] for q in linear(-.86,.78,14)
]+[
    [satchel(u,-77,68-.00048*u*u),satchel(u+4,-77,68-.00048*(u+4)**2)] for u in range(-43,41,8)
],.68,'Satchel',count=4,stage=6)
round_trim('Satchel • keeper','bronze',satchel(0,35,76),(satchel_x,satchel_y),
           [(14,-2),(14,4),(11,7)],'Satchel',16,stage=6)
round_trim('Satchel • stud','brass',satchel(0,35,81),(satchel_x,satchel_y),
           [(10,1),(10,4),(8,7),(3,9)],'Satchel',16,stage=6)


def hanging(x,y,z):
    w=ease(1072,1028,z)
    return {'pelvis':1-w,'Satchel':w}


# Flexible suspension loops bridge the moving pocket and the stationary belt.
# Their two ends are weighted independently so the bag can pivot on sitting.
for s in (-1,1):
    a=.879+.204*s
    def strap(u,h,inset=0):
        fixed=Vector(belt(a+u*.067,26,6+inset))
        moving=satchel(32*s+11*u,60,14+inset)
        p=fixed.lerp(moving,1-h)
        out=Vector((sin(a),-cos(a),0))
        return p+out*(8*sin(h*pi))

    loft('Satchel • suspender','leather',linear(-1,1,4),linear(0,1,6),
         strap,hanging,inside=lambda u,h:strap(u,h,-6),stage=6)
    cord('Satchel • suspender welt','edge',[[strap(u,h) for h in linear(0,1,6)] for u in [-.93,.93]],
         1.2,hanging,count=5,stage=6)
    round_trim('Satchel • hanger stud','bronze',strap(0,.865),((cos(a),sin(a),0),(0,0,1)),
               [(5.1,-3),(5.1,2),(3.2,4)],'pelvis',10,stage=6)
