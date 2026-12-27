"""Keeper · weather hood, respirator and pressure pack. Loaded by the keeper builder.

The garment is cut from the forehead around to the nape. Shared centre seams and
edge piping follow the same surface as the folds, including the neck blend.
Dimensions are in mm in the body A pose. X+ is the wearer's left.
"""
from math import cos, sin, sqrt, pi, exp, tau

from mathutils import Vector


X, Y, Z = (Vector(v) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))


def smooth(a, b, x):
    u = max(0, min(1, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


def gauss(x):
    return exp(-x * x)


def spline(c, t):
    n = len(c)
    i = max(0, min(n - 2, int(t)))
    f = t - i
    a, b, d, e = (Vector(c[k]) for k in (max(0, i - 1), i, i + 1, min(n - 1, i + 2)))
    return b + f * .5 * (d - a + f * ((2*a - 5*b + 4*d - e) + f * (3*b - a - 3*d + e)))


def curve(c, steps=3):
    return [spline(c, i / steps) for i in range((len(c)-1)*steps+1)]


def frame(axis):
    w = Vector(axis).normalized()
    x = X if abs(w.x) < .9 else Y
    x = (x - x.dot(w) * w).normalized()
    return x, w.cross(x), w


def surface(name, data, mat, rig='head', *, stage=6, cyclic=True, ends=False, flip=False, uv=None, loop=False, nape=False):
    # The first index follows the length of the object, the second its perimeter.
    n, m = len(data), len(data[0])
    faces = []
    for i in range(0,(n if loop else n-1)*m,m):
        for j in range(m if cyclic else m-1):
            a, b = i+j,i+(j+1)%m
            faces.append((a,b,(b+m)%(m*n),(a+m)%(m*n)))
    if ends:
        faces.extend((tuple(reversed(range(m))),tuple(range(m*(n-1),m*n))))
    if flip:
        faces = [tuple(reversed(f)) for f in faces]
    verts = [tuple(p) for row in data for p in row]
    if nape:
        # The two hood darts close into one seam. Preserve the UV split but
        # share the last vertex of mirrored rows so smooth normals continue.
        if uv is not None:
            uv = [uv[i] for face in faces for i in face]
        remap = []
        kept = []
        for i,v in enumerate(verts):
            if i%m==m-1 and i//m > n//2:
                remap.append(remap[(n-1-i//m)*m+m-1])
            else:
                remap.append(len(kept))
                kept.append(v)
        verts = kept
        faces = [tuple(remap[i] for i in face) for face in faces]
    obj = mesh(name, verts, faces, mat, rig, uv=uv, stage=stage)
    if obj is None:
        return
    if ends:
        for poly in obj.data.polygons[-2:]:
            poly.use_smooth = False
    return obj


def turn(name, mat, pivot, axis, profile, rig='head', sides=28, ends=True, loop=False):
    # Turned brass and rubber joints. The raised rims and recessed shoulders
    # in the cross section catch light without relying on a normal map.
    x, y, z = frame(axis)
    pivot = Vector(pivot)
    spokes = [x*cos(tau*j/sides) + y*sin(tau*j/sides) for j in range(sides)]
    rows = [[pivot + z*h + ray*r for ray in spokes] for h, r in profile]
    return surface(name, rows, mat, rig, ends=ends and not loop, loop=loop)


def tube(name, mat, pts, radius, rig='head', sides=6, stage=6, caps=True, loop=False):
    path = list(map(Vector, pts))
    rows = []
    x = None
    for i, p in enumerate(path):
        tangent = (path[(i+1)%len(path)] - path[i-1] if loop else
                   path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
        if loop:
            # Closed scarf piping follows the horizontal fold all the way around.
            x = Z
        elif x is None:
            x = frame(tangent)[0]
        x = (x - tangent*x.dot(tangent)).normalized()
        y = tangent.cross(x)
        r = radius(i/(len(path)-1)) if callable(radius) else radius
        rows.append([p + r*(x*cos(tau*j/sides) + y*sin(tau*j/sides)) for j in range(sides)])
    return surface(name, rows, mat, rig, stage=stage, ends=caps and not loop, loop=loop)


def cowl_weights(x, y, z):
    h = smooth(1465, 1570, z)
    n = (1-h)*smooth(1400, 1490, z)*.72
    return {'head': h, 'neck': n, 'chest': 1-h-n}


def hood():
    # Each control row sweeps over one temple, from the edge of the visor to
    # the rear centre seam. The curled lower lip runs down inside the scarf.
    pattern = [
        [(0,-181,1698),(0,-117,1733),(0,-63,1760),(0,-7,1772),(0,33,1768),(0,51,1762)],
        [(49,-167,1680),(61,-112,1716),(62,-57,1741),(53,3,1750),(29,50,1755),(0,65,1757)],
        [(88,-142,1647),(94,-91,1680),(98,-28,1714),(88,44,1727),(53,83,1731),(0,100,1732)],
        [(108,-96,1613),(116,-72,1642),(116,-15,1680),(108,62,1693),(71,110,1699),(0,129,1697)],
        [(123,-68,1576),(132,-34,1603),(130,13,1630),(126,77,1640),(79,129,1642),(0,152,1643)],
        [(113,-63,1547),(126,-21,1552),(132,37,1575),(116,96,1588),(73,138,1586),(0,155,1588)],
        [(94,-58,1504),(108,-24,1516),(114,33,1518),(108,82,1531),(72,118,1538),(0,131,1531)],
        [(76,-75,1474),(94,-39,1479),(100,29,1485),(93,80,1481),(64,112,1489),(0,123,1483)],
        [(39,-90,1429),(77,-42,1433),(81,19,1432),(76,65,1433),(54,92,1426),(0,105,1429)],
    ]
    cols = list(zip(*pattern))

    def point(u, v):
        # Signed u shares the seam normal and decouples the old folds on each side.
        side = -1 if u < 0 else 1
        t = abs(u)
        p = spline([spline(c, t) for c in cols], v)
        taper = smooth(0, .9, t)*smooth(5, 4.4, v)
        if t < 1:
            top = spline(pattern[0], v)
            p.z = top.z + (p.z-top.z) * (.25+.75*t)
        along = t + .12*sin(3*v + side) - .33*v
        drape = (3.8*sin(4.2*along + .6*side) + 1.4*sin(9*along + v) +
                 2.2*sin(4.6*v+.9*t) - 5*gauss((v-1.4-.35*side*sin(t))/ .19) +
                 9*gauss((t - 5.27-.42*sin(2.1*v+side))/ .37) -
                 9*gauss((t - 5.8-.32*sin(2.2*v+side))/ .26))
        drape += 1.2*sin(14*v+.5*t+sin(u*2))
        drape *= taper * (.18+.74*smooth(0,.80,v))
        p.x *= side*(1-.044*smooth(0,1,v))
        p.y -= 16*smooth(5,7,t)*smooth(1.5,5,v)
        n = Vector((p.x, p.y, .93*(p.z-1587))).normalized()
        return p + n * drape, n

    ru, rv = 42, 27
    def grid(i, j):
        return -8+16*i/(2*ru), j*5/rv
    outer, uv = [], []
    for i in range(ru*2 + 1):
        row = []
        for j in range(rv+1):
            u,v = grid(i,j)
            row.append(point(u,v)[0])
            uv.append((u*.166, v*.209))
        outer.append(row)
    surface('Hood · weatherproof twill',outer,'cloth',cowl_weights,stage=5,cyclic=False,flip=True,uv=uv,nape=True)

    # Inside return and dark liner seal the hood around the cheek. Avoid a
    # single flat black surface behind the filters, even at oblique angles.
    inner = []
    for row in outer:
        inner.append([p.lerp(Vector((0,3,1590)), .08) for p in row[::3]])
    surface('Hood · shaded lining',inner,'black',cowl_weights,stage=5,cyclic=False,nape=True)
    def edge(v, lift=0):
        pts = []
        for i in range(ru*2+1):
            p,n = point(grid(i,0)[0], v)
            pts.append(p+lift*n)
        return pts
    rim = edge(0)
    surface('Hood · turned facing',[rim, [p[0] for p in inner]],'leather',cowl_weights,stage=5,cyclic=False,flip=True)
    # Dark turned-under flap goes deep into the face shell. It masks the
    # opening between the two layers when viewed from either shoulder.
    flap = []
    for k in [0,.14,.45,1.]:
        row = []
        for pt in rim:
            goal=Vector((0,28,1598))
            p=pt.lerp(goal,.41*k)
            p.x *= 1-.11*sin(k*pi)
            p.y -= 1.8*sin(k*pi)
            p.z -= 3.4*sin(k*pi)
            row.append(p)
        flap.append(row)
    surface('Hood · inner gasket',flap,'black',cowl_weights,stage=5,cyclic=False,flip=True)
    tube('Hood · visor welt','cloth',rim,4.5,cowl_weights,7,stage=5)
    tube('Hood · buff piping','thread',edge(.022,3.5),1.5,cowl_weights,5,stage=5)
    tube('Hood · visor crease','scarf',edge(.21,0),2,cowl_weights,5,stage=5)

    ridge = []
    for j in range(rv+1):
        p,n = point(0,5*j/rv)
        ridge.append(p+n*1.5)
    # Continue the crown seam over the occipital fold.
    for i in range(1,ru+1):
        p,n = point(8*i/ru,5)
        ridge.append(p+n*1.5)
    tube('Hood · dorsal seam','cloth',ridge,3.6,cowl_weights,6,stage=5)
    for side in [-1,1]:
        tube('Hood · seam allowance','scarf',[p+X*side*3.8 for p in ridge],1.25,cowl_weights,5,stage=5)
    for i in range(2,len(rim)-3):
        if i%9==0:
            continue
        u = grid(i,0)[0]
        a,n = point(u,.14)
        b,m = point(u+.115,.14)
        tube('Hood · visor stitch','thread',[a+n*1.0,b+m*1.0],.95,cowl_weights,4,stage=5)
    for i in range(1,len(ridge)-2):
        p,q = ridge[i],ridge[i+1]
        side = X*(1 if i%2 else -1)
        tube('Hood · crown stitch','thread',[p+side*3.4,p.lerp(q,.7)+side*3.4],1.0,cowl_weights,4,stage=5)


def respirator():
    # Angled orbits and a projecting nose bridge blend into the chin bell.
    # The upper section also acts as a shadowed skull inside the open hood.
    outline = [
        (1489,48,-30,57),(1496,61,-43,77),(1518,70,-47,87),
        (1546,79,-41,90),(1570,92,-30,102),(1596,97,-22,106),
        (1620,98,-19,108),(1643,95,-17,108),(1667,89,-14,104),
        (1685,81,-12,99),(1704,72,-9,90),(1721,60,-6,75),
        (1737,43,-4,52),(1744,22,-5,24),
    ]
    rows = []
    for z,rx,cy,ry in curve(outline,2):
        row = []
        for j in range(44):
            t=tau*j/44
            a,b=sin(t),cos(t)
            x=rx*a
            orbit = gauss((abs(x)-47)/38)*gauss((z-1621)/54)
            nose = gauss(x/17)*gauss((z-1581)/53)
            chin = gauss(x/42)*gauss((z-1531)/36)
            cheek = gauss((abs(x)-.73*(z-1489))/11)*gauss((z-1552)/51)
            crest = 4*gauss((z-1640)/46)*gauss(x/10)
            crown = 4.2*gauss((z-1666+.0027*x*x)/8)
            crease = 3*gauss((abs(x)-.45*(z-1628))/7)*gauss((z-1663)/22)
            y=cy-ry*b - (14*orbit + 22*nose + 12*chin + 10*cheek + crest + crown + crease)*smooth(0,.45,b)
            row.append((x,y,z))
        rows.append(row)
    surface('Respirator · valved shell',rows,'rubber',ends=True)
    for s in (-1,1):
        socket = Vector((s*46,-118,1620))
        axis = Vector((s*.252,-1,.046))
        ox,oy,axis=frame(axis)
        turn('Orbit · rolled boot','black',socket,axis,
             [(-23,36),(-12,43),(-9,44),(-5,44),(-2,42),(0,40),(2,39)])
        turn('Orbit · ferrule','bronze',socket,axis,
             [(-1,38),(2,39),(5,39),(6,37.5),(12,37),(14,36.5),(15,35.5),(15,33)])
        turn('Orbit · bronze return','brass',socket,axis,
             [(4,38),(5,39.4),(7,39.4),(8,38)], sides=28)
        turn('Orbit · clamping lip','gold',socket,axis,
             [(10,36),(12,37.5),(14.5,37.5),(16,36),(16.3,34),(16,33)], sides=32)
        turn('Orbit · gasket','black',socket,axis,
             [(14,33.5),(16,34),(17,33.4),(17.3,32.1),(16.5,31.5)], sides=32)
        turn('Orbit · smoked glass','glass',socket,axis,
             [(16.5,32),(19.2,28),(23,20),(25.6,11),(26.5,5),(26.75,2)], sides=32)

        # Short interrupted reflections sit directly on the spherical lens.
        def lens(u, v):
            return socket + ox*u + oy*v + axis*(27.22-.0099*(u*u+v*v))
        for x,y,w,h in [(-10,14,4.6,6.1),(-3.7,15,4.0,7.8),(2.3,16,3.3,5.8),(-3.4,8,3.5,2.9)]:
            x-=s*2.5
            surface('Orbit · skylight',[[lens(x-w/2,y-h/2), lens(x+w/2,y-h/2)],
                                        [lens(x-w/2-.6,y+h/2), lens(x+w/2-.4,y+h/2)]],
                    'glint',cyclic=False)
        for k in (-.46,.08,.49):
            ray=ox*(s*cos(k))+oy*sin(k)
            turn('Orbit · fastener','steel',socket + ray*38.2 + axis*6.2,
                 ray,[(0,1.5),(2,1.8),(2.7,1.2)],sides=7)
        # Flexible seam, hinge and cast vane connecting cheek and chin bell.
        def mirrored(c):
            return [(s*x,y,z) for x,y,z in c]
        tube('Mask · edge cord','black',curve(mirrored([
            (83,-74,1604),(74,-90,1583),(62,-111,1564),
            (46,-126,1533),(30,-132,1512)])),5.9)
        tube('Mask · hinge flange','iron',curve(mirrored([
            (77,-89,1585),(63,-108,1567),(52,-121,1545)])),2.3)
        tube('Mask · nasofacial ridge','rubber',curve(mirrored([
            (7,-129,1616),(10,-144,1587),(18,-148,1564),
            (28,-146,1543),(34,-134,1519)])),7.2, sides=8)
        turn('Mask · hinge stud','brass',(s*65,-109,1566),(s*.7,-.59,.04),
             [(0,3.8),(2,3.8),(3,2.8)],sides=10)
        # Moulded temple and brow seams carry the eyepieces into the hood.
        tube('Mask · brow seam','black',curve(mirrored([
            (0,-139,1632),(5,-132,1645),(17,-126,1664),
            (38,-120,1668),(59,-106,1659),(77,-83,1646),
            (88,-67,1626),(94,-45,1611)])),2.55,sides=6)
        tube('Mask · temple','black',curve(mirrored([
            (82,-77,1642),(91,-60,1614),(89,-59,1593),(81,-77,1572),
            (64,-94,1541),(57,-94,1527)])),4.6,sides=6)
        tube('Mask · cheek joint','rubber',curve(mirrored([
            (64,-109,1589),(53,-121,1575),(36,-137,1556),
            (23,-142,1551)])),2.9,sides=6)
        turn('Mask · socket stud','iron',(s*82,-77,1579),(s*.75,-.62,.15),
             [(-5,6),(0,8),(3,8),(5,6)],sides=9)
        turn('Mask · socket pin','bronze',(s*82,-77,1579),(s*.75,-.62,.15),
             [(4,4.5),(6,5),(7.5,4)],sides=7)
    tube('Mask · flex bridge','iron',curve([
        (-14,-137,1620),(-8,-142,1623),(0,-146,1625),(8,-142,1623),(14,-137,1620)]),4.1,sides=8)
    tube('Mask · brow return','rubber',curve([
        (-19,-125,1656),(-12,-133,1643),(0,-140,1632),
        (12,-133,1643),(19,-125,1656)]),3.2,sides=6)
    turn('Mask · bridge shoe','bronze',(0,-147,1624),(0,-1,0),
         [(-6,5.3),(-2,6),(1,6),(3,5)],sides=10)
    turn('Mask · bridge pin','iron',(0,-147,1624),(0,-1,0),
         [(2,2.8),(3.5,3.3),(5,2.3)],sides=7)

    # Recessed grille. Bars curve forward with the valve housing, and a
    # burnished inner lip stays visible on dark backgrounds.
    seat = Vector((0,-133,1528))
    right,up,axis=frame((0,-1,-.13))
    turn('Filter · taper','black',seat,axis,[
        (-40,31),(-27,41),(-6,44),(1,43),(5,38),(10,38),(19,36),(21,36)],sides=30)
    for z in [8,15]:
        turn('Filter · bellows','rubber',seat,axis,
             [(z-3,37.6),(z-1,39.5),(z+1,39.5),(z+3,37)],sides=28)
    turn('Filter · cast cage','bronze',seat,axis,[
        (18,35),(19,37),(22,38),(24,36),(39,35),(40,35),(42,33)],sides=30)
    turn('Filter · cinch','brass',seat,axis,[
        (17,37),(19,39),(23,39),(25,37)],sides=30)
    turn('Filter · bead','gold',seat,axis,[
        (34,35),(36,36.5),(38,36.5),(39,35)],sides=30)
    turn('Filter · darkness','black',seat,axis,[(41.5,32),(44,32.5)],sides=30)
    turn('Filter · opening','brass',seat,axis,[
        (39,35),(48,35),(51,34),(52,32),(52,30),(50,29),(41,29),(39,35)],sides=30,ends=False)
    for x in [-24,-16,-8,0,8,16,24]:
        length=sqrt(31**2-x*x)
        pts = [seat + right*x + up*length*t + axis*(49+1.8*(1-t*t)) for t in [-1,0,1]]
        tube('Filter · slat','bronze',pts,1.4,sides=5)
    tube('Filter · bar','bronze',[seat+right*31*t+axis*(52-t*t) for t in (-1,0,1)],2.6)


def scarf():
    # One face of a heavily folded continuous wrap. The lower ring falls over
    # the clasp. Pleats are offset laterally from one another like gathered wool.
    profile = [
        (1386,110,118),(1390,125,130),(1396,139,138),(1409,149,150),
        (1421,148,149),(1430,135,138),(1436,136,139),(1445,154,152),
        (1458,164,155),(1474,159,150),(1480,139,132),(1485,137,130),
        (1490,144,133),(1498,150,138),(1510,146,133),(1519,140,123),
        (1524,129,114),(1525,108,96),(1517,92,90),(1489,75,76),
        (1421,68,72),
    ]
    def weights(x,y,z):
        t=.39*smooth(1390,1515,z)
        return {'chest':1-t,'neck':t}
    def sample(k,theta,lift=0):
        z,rx,ry=spline(profile,k)
        a,b=sin(theta),cos(theta)
        f=smooth(1397,1513,z)
        ridges = 2.4*sin(13*theta-.04*z)+2.9*sin(5*theta+.045*z)
        ridges += 5*sin(3*theta-.053*z)
        # The rear roll covers the nape during head turns. Its lower
        # front edge is tucked inside the cape at the dipped closure.
        ry += 24*smooth(-.2,-.9,b)*f - 35*smooth(1458,1418,z)*smooth(.12,1,b)
        # Let the lower fold fill the space above the clasp. Leave the
        # hose and the opening below the respirator clear of the wool.
        ry += 18*smooth(.18,.87,b)*gauss((z-1449)/31)
        rx -= 3*gauss((z-1452)/32)
        z -= (13+7*f)*b
        z += 6*b*f
        z += 11*sin(2*theta+2.63+.022*z) + 6*sin(4*theta+.042*z) + 4*cos(5*theta+.6*f)
        z += 9*sin(theta-.31)
        return Vector((a*(rx+ridges+lift),-9-b*(ry+ridges+lift),z))
    points=60
    rows=[[sample(i/2,tau*j/points) for j in range(points)] for i in range((len(profile)-1)*2+1)]
    surface('Scarf · folded wool', rows,'scarf',weights,stage=5,loop=True)
    tube('Scarf · rolled selvedge','scarf',[sample(9.1,tau*j/points,1) for j in range(points)],2.7,
         weights,stage=5,sides=5,loop=True)


def pressure_pack():
    # Mount follows the slope of the spine. The broad hoops share the load
    # with two saddle straps. Their rivet heads and rolled brass rims stand
    # proud of the body so they pick up grazing light from behind.
    origin = Vector((0,214,1234))
    right, forward, up = frame((0,-.093,1))

    def barrel(name,mat,profile,steps=28):
        turn('Accumulator · '+name, mat, origin, up, profile, 'chest', steps)

    barrel('reservoir','bronze',[
        (-145,34),(-142,44),(-134,52),(-126,60),(-121,64),
        (-107,67),(103,66),(124,63),(137,49),(144,37),(147,19)])
    for s in [-1,1]:
        def at(h):return origin+up*(s*h)
        def cuff(name,mat,profile):
            barrel(name,mat,[(s*h,r) for h,r in profile[::s]])
        cuff('beaded rim','brass',[(113,65),(114,69),(119,69),(121,64)])
        cuff('pad','black',[(55,65),(58,70),(95,70),(99,65)])
        cuff('cuff','iron',[(59,66),(60,71),(63,73),(93,73),(96,70),(97,68)])
        for edge in [60,95]:
            cuff('crimp','brass',[(edge-2,70),(edge,74),(edge+2,74),(edge+3,71)])
        for t in [-1.5,-.785,0,.785,1.5]:
            outward = forward*cos(t)+right*sin(t)
            turn('Accumulator · roundhead','brass',at(77)+outward*72,outward,
                 [(0,6),(1,6),(3.5,4),(4.5,2)],'chest',sides=9)
        for side in [-1,1]:
            axis = side*right
            turn('Accumulator · lug','iron',at(77)-forward*19+axis*51,axis,
                 [(0,14),(15,14),(18,12)],'chest',sides=10)
            turn('Accumulator · pivot','gold',at(77)-forward*19+axis*68,axis,
                 [(0,7),(3,7),(4,5)],'chest',sides=6)
    barrel('heel','iron',[(-148,33),(-146,40),(-142,42),(-139,40)])
    barrel('throat','iron',[(136,26),(146,28),(155,28),(158,24),(167,20)],18)
    barrel('nut','brass',[(148,27),(150,31),(160,31),(161,26)],8)
    barrel('socket','bronze',[(159,21),(160,24),(169,25),(173,23),(174,18)],18)

    center = origin + forward*55
    def dial(name,mat,profile,loop=False):
        turn('Gauge · '+name,mat,center,forward,profile,'chest',28,loop=loop)
    dial('flange','iron',[(-19,43),(8,44),(13,43),(15,41)])
    dial('rim','brass',[(10,40),(13,43),(17,43),(21,41.5),(22,39),(22,35),(20,34),(14,34),(10,36)],loop=True)
    dial('face','black',[(16,34.5),(18,34.5)])
    def at_angle(t):
        return right*sin(t)+up*cos(t)

    def mark(name,t,length,width,mat,depth):
        d=at_angle(t)
        tube('Gauge · '+name, mat, [center+forward*depth+d*k for k in length],
             width,'chest',sides=4)
    for i in range(24):
        mark('engraving',i*tau/24,[27 if i%3==0 else 29,31],1.4 if i%3==0 else 1,
             'red' if i in (3,4,5) else 'thread',18.3)
    mark('hand',-.75,[-8,23],2,'red',20)
    dial('spindle','brass',[(19,4.5),(22,4.5),(23,3)])
    for i in range(4):
        d=at_angle(.65+i*pi/2)
        turn('Gauge · screw','steel',center+d*38+forward*22,forward,[(0,2),(1.3,1.8)],'chest',sides=7)

    def sling_weight(x,y,z):
        # The upper saddle is connected to the rigid mounting lugs. The
        # last two hand spans of strap flex into the rear belt loops.
        waist = smooth(1170,1082,z)
        soft = 4*waist*(1-waist)*.52
        return {'pelvis': waist*(1-soft), 'spine': soft, 'chest': (1-waist)*(1-soft)}

    # A broad diagonal carrying sling passes over the cape, under its collar,
    # and finally behind the canister, where both sides meet the iron lugs.
    for s in [-1,1]:
        rails=curve([
            (s*108,-8,1434),(s*127,38,1453),(s*136,80,1447),
            (s*119,119,1412),(s*98,143,1366),(s*77,157,1321),
            (s*60,173,1280),(s*54,180,1210),(s*60,176,1160),
            (s*73,152,1132),(s*84,124,1115),(s*86,104,1092),(s*85,81,1059)],2)
        rows, edge_rows, uv = [], [[],[]], []
        length=0
        outline=[(-17,-4),(17,-4),(18,-2),(18,2),(16,4),(0,5),(-16,4),(-18,2),(-18,-2)]
        for i,p in enumerate(rails):
            if i: length+=(p-rails[i-1]).length
            tangent=(rails[min(i+1,len(rails)-1)]-rails[max(0,i-1)]).normalized()
            width=(X-X.dot(tangent)*tangent).normalized()
            norm=tangent.cross(width)
            norm.negate()
            rows.append([p+width*x+norm*y for x,y in outline])
            uv.extend([((x+20)/300,length/300) for x,_ in outline])
            for j in range(2):
                edge_rows[j].append(p+width*(14 if j else -14)+norm*4)
        surface('Accumulator · sling',rows,'leather',sling_weight,ends=True,uv=uv,flip=True)
        for row in edge_rows:
            tube('Sling · welt','edge',row,1.8,sling_weight,sides=4)
        for i in (6,9):
            tangent=(rails[i+1]-rails[i-1]).normalized()
            norm=X.cross(tangent).normalized()
            turn('Sling · rivet','brass',rails[i]+norm*4,norm,
                 [(0,5),(2,5),(4,3)],'chest',sides=8)

    # Corrugated breathing line. Each ridge is centred on the same curve as
    # the continuous flexible bore. The free bend tucks into the neck wrap.
    path = curve([origin+up*165,origin+up*191,(19,186,1443),
                  (76,139,1463),(146,77,1497),(171,27,1522),(178,-9,1526),
                  (174,-70,1500),(150,-129,1462),(119,-163,1439),
                  (83,-177,1423),(48,-171,1417),(19,-136,1415),(6,-110,1456),(0,-99,1524)],6)
    def weights(x,y,z):
        n=.22*smooth(-100,-159,y)*smooth(145,48,x)
        return {'chest':1-n, 'neck':n}
    # Blend by distance down the tube, not across individual rings. This
    # preserves a circular bore when the wearer turns to inspect the flame.
    influences=[]
    for i,p in enumerate(path):
        t=i/(len(path)-1)
        n=.22*smooth(.57,.75,t) + .78*smooth(.76,.96,t)
        h=.61*smooth(.84,1,t)
        influences.extend([{'chest':1-n, 'neck':n-h, 'head':h}]*11)
    tube('Breather · bore','rubber',path,lambda t:17.5-5*smooth(.80,.93,t),influences,sides=11)
    distances=np.cumsum(np.array([0]+[(b-a).length for a,b in zip(path,path[1:])]))
    def at_length(length):
        i=max(0,min(len(path)-2,int(np.searchsorted(distances,length))-1))
        return path[i].lerp(path[i+1],(length-distances[i])/(distances[i+1]-distances[i]))
    # Knurled union just above the mantle clasp. The flexible tail then
    # disappears between folds instead of terminating at a visible end cap.
    coupling = Vector((49,-171,1417))
    direction = Vector((1,-.19,.16)).normalized()
    turn('Breather · sleeve','black',coupling,direction,
         [(-31,19),(-14,23),(-5,24),(9,23),(17,20)],weights,16)
    turn('Breather · collar','bronze',coupling,direction,
         [(-6,21),(-5,24),(-2,25),(11,25),(13,22)],weights,10)
    turn('Breather · lip','brass',coupling,direction,
         [(10,21),(12,23),(15,23),(17,20)],weights,16)
    for k,d in enumerate(np.arange(13,distances[-1]-6,14)):
        if d>distances[-1]-170 and at_length(d).x<63:
            break
        a,b=at_length(d-6),at_length(d+6)
        turn('Breather · annulus','brass' if k%9==0 else 'bronze',at_length(d),b-a,
             [(-6.6,16.8),(-4.4,20),(2,20.7),(5.1,19.6),(6.8,16.8)],
             weights,sides=11,ends=False)


def balaclava():
    # A continuous close-fitting liner covers the space between hood and mask
    # when the head pivots. It also serves as the hood block for stage 05.
    profile = [(1390,81,96,0),(1442,82,100,-2),(1479,86,105,-2),(1524,89,101,-4),
               (1558,97,105,-6),(1600,97,108,-9),(1651,94,107,-7),(1698,77,94,-5),
               (1730,60,67,-3),(1748,28,39,1),(1751,10,19,3)]
    rows = []
    for z,rx,ry,cy in curve(profile,2):
        row = []
        for j in range(32):
            a = j*tau/32
            fold = 3.4*gauss((z-1483)/68) * sin(z*.17 + 2*sin(2*a))
            row.append(((rx+fold)*sin(a),cy-(ry+fold)*cos(a),z))
        rows.append(row)
    surface('Scarf · liner',rows,'black',cowl_weights,ends=True,stage=5)


hood()
scarf()
balaclava()
if args.stage >= 6:
    respirator()
    pressure_pack()
