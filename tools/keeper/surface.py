# sRGB, roughness, metal, linear emission strength
palette = {
    'cloth':('30505f',.76,0,0), 'scarf':('393b43',.88,0,0), 'trouser':('3c4549',.84,0,0),
    'cape':('9d3927',.68,0,0), 'leather':('613f30',.58,0,0), 'edge':('956442',.57,0,0),
    'rubber':('2d2929',.53,0,0), 'black':('171719',.71,0,0), 'iron':('585356',.49,.72,0),
    'bronze':('996039',.44,.76,0), 'brass':('c3894e',.37,.78,0), 'gold':('e5af67',.31,.73,0),
    'steel':('92857a',.41,.84,0), 'rust':('934521',.82,.25,0), 'enamel':('363333',.29,.33,0),
    'glass':('102b36',.17,.68,.025),'glint':('68a6b3',.23,.43,.16),
    'thread':('a07a51',.9,0,0), 'stitch':('d3b98e',.83,0,0), 'red':('e4542d',.44,.16,.14),
    'ember':('f8781a',.26,.22,1.6),'flame':('ffe092',.25,0,4),'smoke':('ce782c',.19,.18,.36),
}

def rgb(s):
    a=np.array(list(bytes.fromhex(s)),dtype=float)/255
    return tuple(np.where(a>.04045, ((a+.055)/1.055)**2.4,a/12.92))

def surface(key):
    if key in materials: return materials[key]
    hexcode,rough,metal,power=palette[key]
    color=rgb(hexcode)
    m=bpy.data.materials.new(key)
    materials[key]=m
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    n=m.node_tree.nodes.get('Principled BSDF').inputs
    n['Base Color'].default_value=(*color,1)
    n['Roughness'].default_value=rough
    n['Metallic'].default_value=metal
    if power:
        n['Emission Color'].default_value=(*color,1)
        n['Emission Strength'].default_value=power
    if key=='smoke':
        n['Alpha'].default_value=.23
        m.surface_render_method='BLENDED'
        m.use_backface_culling=True
    return m
