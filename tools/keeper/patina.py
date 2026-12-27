"""Tileable pigment, pitting, weave, tangent normals and baked cavity values.
Only portable glTF metallic/roughness channels are used. No external image files.
"""
from math import pi
from mathutils.bvhtree import BVHTree

rng=np.random.default_rng(7428)
N=384
v,u=np.mgrid[0:N,0:N]/N
tau=2*pi
def noise(count,ratio=1):
    # Periodic bicubic lattice, so atlas offsets need no padding at repetition.
    x,y=count*u,round(count*ratio)*v
    if count>=N and ratio==1:return rng.standard_normal(u.shape)
    table=rng.standard_normal((round(count*ratio),count))
    i,j=x.astype(int),y.astype(int)
    x-=i;y-=j
    x=x*x*(3-2*x);y=y*y*(3-2*y)
    a=table[j,i]*(1-x)+table[j,(i+1)%count]*x
    b=table[(j+1)%len(table),i]*(1-x)+table[(j+1)%len(table),(i+1)%count]*x
    return a*(1-y)+b*y

def smooth(f):
    t=np.clip(f,0,1)
    return t*t*(3-2*t)

def tone(s):
    return np.frombuffer(bytes.fromhex(s),np.uint8)/255

def pigment(a,b,f):
    f=np.clip(f,0,1)[:,:,None]
    return a*(1-f)+b*f

def image(name,data,linear=True):
    slot=bpy.data.images.new(name, width=N,height=N,alpha=False,float_buffer=False)
    if linear:slot.colorspace_settings.name='Non-Color'
    pixels=np.ones((N,N,4),dtype=np.float32)
    pixels[:,:,:3]=np.clip(data,0,1)
    slot.pixels.foreach_set(pixels.ravel())
    slot.update()
    slot.pack()
    return slot

def relief(heights):
    def grad(k):return (np.roll(heights,1,k)-np.roll(heights,-1,k))*.5
    g=np.stack([grad(1),grad(0),np.ones_like(u)],axis=-1)
    return .5+.5*g/np.linalg.norm(g,axis=-1,keepdims=True)

def maps(group):
    large,soft,spot,small=[noise(x) for x in [5,14,42,164]]
    grain=noise(N)
    fine=noise(110,3)
    warp=noise(9)*.0009
    scratches=np.clip(noise(18,18)-1.38,0,1)
    decay=large*.42+soft*.45+spot*.38+small*.55+grain*.32
    freckles=smooth((decay-1.1)*2.3)
    chips=smooth((.53*soft+.55*spot+.54*small+.42*grain-1.36)*3.5)
    base=.88+.06*large+.063*soft+.048*spot+.045*small
    if group in ['cloth','cape','trouser','scarf','leather','edge']:
        leather=group in ['leather','edge']
        weave=np.cos((u+warp)*tau*182)*np.cos((v+warp)*tau*157)
        twill=np.sin(tau*(155*u-144*v+warp*95))
        stains=noise(31,.14)*.058
        if leather:
            furrow=np.clip(abs(spot*1.6+small*.6),0,1)
            value=base+small*.07+fine*.064+grain*.054+scratches*.29+furrow*.11+stains
            h=small*.34+fine*.10+grain*.09+.17*furrow-scratches*.38
            rough=.57+.05*large+small*.069-chips*.14
        else:
            value=base+grain*.077+weave*.093+twill*.073+fine*.038+stains
            h=grain*.12+small*.19+spot*.34+weave*.26+twill*.14
            rough=(.81 if group in ['scarf','trouser'] else .66)+.081*soft+.054*grain-freckles*.17
        color=value[:,:,None]*tone(dict(cloth='263e48',cape='782e21',scarf='2e3038',trouser='343d41',leather='473329',edge='69422d')[group])
        # Oil bloom and abraded fibres below the upper layer of wax.
        color=pigment(color,tone('9f7851'),freckles*(.11 if leather else .048))
        color=pigment(color,tone('c09669'),chips*(.29 if leather else .14)+scratches*.072)
        metal=np.zeros_like(u)
    else:
        rust=smooth((decay-.54)*1.32)
        verdigris=smooth((-soft-.69*large-.37*small-1.38)*1.35)
        iron=group=='iron'
        color=(base+.058*grain+.12*scratches)[:,:,None]*tone('665f59' if iron else 'a67946')
        oxide=pigment(tone('6c2f19'),tone('c37439'),.38+.24*spot+.22*grain)
        color=pigment(color,oxide,rust*(.95 if iron else .46))
        color=pigment(color,tone('40554b'),verdigris*(.18 if iron else .74))
        color=pigment(color,tone('edbe79'),chips*.32)
        rough=.39+.042*small+.035*grain+rust*.39+verdigris*.17
        metal=.85-.61*rust-.53*verdigris
        h=.11*small+.046*grain+.25*rust-.37*chips-.16*scratches
    packed=np.stack([np.ones_like(u),rough,metal],axis=-1)
    return image(group+' | pigment',color,False),image(group+' | grain',relief(h)),image(group+' | oxide and roughness',packed)

def connect(m,textures):
    nt=m.node_tree
    p=nt.nodes.get('Principled BSDF')
    link=nt.links.new
    tex=[]
    for i,t in enumerate(textures):
        node=nt.nodes.new('ShaderNodeTexImage')
        node.image=t;node.location=(-990,480-i*360)
        tex.append(node.outputs[0])
    normal=nt.nodes.new('ShaderNodeNormalMap');normal.location=(-530,-160)
    link(tex[1],normal.inputs['Color'])
    link(normal.outputs[0],p.inputs['Normal'])
    separate=nt.nodes.new('ShaderNodeSeparateColor');separate.location=(-535,-455)
    link(tex[2],separate.inputs[0])
    link(separate.outputs[1],p.inputs['Roughness'])
    link(separate.outputs[2],p.inputs['Metallic'])
    link(tex[0],p.inputs['Base Color'])

def finish():
    cache={}
    families={'cloth':'cloth','cape':'cape','leather':'leather','edge':'edge','scarf':'scarf','trouser':'trouser',
              'brass':'brass','bronze':'brass','iron':'iron'}
    for key,m in materials.items():
        if key in families:
            group=families[key]
            if group not in cache:cache[group]=maps(group)
            connect(m,cache[group])
    points=[];faces=[]
    for ob in parts:
        if ob['finish'] in ['smoke','ember','flame','glint']:continue
        start=len(points)
        points.extend(v.co.copy() for v in ob.data.vertices)
        faces.extend([i+start for i in f.vertices] for f in ob.data.polygons)
    bvh=BVHTree.FromPolygons(points,faces)
    rays=[Vector((np.sqrt(1-z*z)*np.cos(a),np.sqrt(1-z*z)*np.sin(a),z))
          for z,a in [((i+.55)/9,i*2.39996) for i in range(9)]]
    for ob in parts:
        m=ob.data
        key=ob['finish']
        col=m.color_attributes.new(name='Cavities',type='BYTE_COLOR',domain='POINT')
        for i,vtx in enumerate(m.vertices):
            x,y,z=vtx.co
            if key in ['ember','flame','smoke','glint','glass','red']:
                col.data[i].color=(1,1,1,1)
                continue
            n=vtx.normal
            p=vtx.co+n*.0011
            basis=n.to_track_quat('Z','Y')
            ao=0
            for ray in rays:
                dist=bvh.ray_cast(p,basis @ ray,.084)[3]
                if dist is not None: ao+=(1-dist/.084)**1.5
            shade=max(.24,1-.077*ao)
            dirt=np.clip((.17-z)*4.5,0,.65)
            tint=np.array((1-dirt*.13,1-dirt*.30,1-dirt*.46))
            if key=='bronze':tint*=np.array((.48,.43,.36))
            if key=='leather': tint*=.80
            if key=='trouser': tint*=.79
            # A bright horizontal strap visually cuts the leg at the ankle.
            # Keep highlights on the brass, the polished toe and the welt.
            if z<.24 and key in ('edge','leather'):
                tint*=.34 if key=='edge' else .70
                if ob.name.startswith('Boot upper'):
                    tint*=.81+.23*smooth((-y-.065)/.085)
            if key=='cape':
                # Keep the lit ridgeline legible against the dark collar.
                tint*=.58+.27*smooth((z-1.26)/.18)
            if key=='cloth':
                salt=np.clip((.655-z)*7.5,0,1)*(.70+.18*np.sin(x*55)+.1*np.sin(y*103))
                tint*=np.array((.71+.57*salt,.78+.14*salt,.79-.06*salt))
            col.data[i].color=(*np.clip(shade*tint,0,1),1)
    print('Baked contact and material response',len(points),len(faces),len(cache))
