import * as T from 'three';
import { deckPoint, deckRise, groundHeight, type RiftSurface, type RiftBlock, type RiftDeck } from '@/generation/world-study/rift-surface';
import { grain } from './patina';

/** The workshop and the field build the same three batches. All dimensions
 * are in plan units. No extra collision, lights, textures or animation. */
export type Construction = Pick<RiftSurface, 'cols' | 'rows' | 'unit' | 'heights' | 'decks' | 'structures' | 'districts'>;
type Vertex = [number, number, number];
type Point = (along: number, across: number, height: number) => Vertex;
type Profile = Construction['districts']['archetype'];

const finishes = {
  grove: { face:0x42565a, cap:0x839781, pitch:0x172a35, edge:0xc3c6a0, signal:0x88ffe0, ore:0x428f86, core:0xb8fff5 },
  ridge: { face:0x95422d, cap:0x676567, pitch:0x262831, edge:0xd8a15d, signal:0xff932d, ore:0x414250, core:0xffdf97 },
  inlet: { face:0x327575, cap:0x926846, pitch:0x23353e, edge:0xd7b78b, signal:0xf9bd70, ore:0x606e6d, core:0xffeca7 },
} as const;

// Macro joints, abrasions and micro relief are evaluated once per visible
// fragment. Keep the filtering in physical units so the deck reads both at
// eye height and at the workshop's overhead distance.
const wear = grain + /* glsl */ `
varying vec2 joinery;
varying vec3 site;
float wornNoise(vec2 p) {
  float width=max(length(dFdx(p)),length(dFdy(p)));
  return (noise2(p)-.5)*(1.-smoothstep(.18,1.,width));
}
float scored(float x, float radius) {
  float w=max(radius,.67*fwidth(x));
  return (1.-smoothstep(.42*w,1.55*w,abs(x)))*radius/w;
}
`;

const surfaceFinish = /* glsl */ `
  vec2 q=vec2(site.x+.69*site.z,site.y+site.z*.45-site.x*.38);
  float pore=wornNoise(q*2.9);
  float grainlet=wornNoise(q*.91+2.1);
  float stain=noise2(.084*q)+.37*grainlet;
  vec3 coat=diffuseColor.rgb;
  float tooth=.043*pore+.06*grainlet;
  float polish=.19+.21*stain;
  vec3 fire=vec3(0.);
  #ifdef CROSSING
    // Centreline and section fitted to the real plan, including both ramps.
    float u=joinery.x, v=joinery.y;
    float rim=abs(v);
    #ifdef ROOT
      float fibre=v+1.3*sin(.093*u+v*.23)+2.6*noise2(vec2(u*.045,v*.18));
      float joint=scored(sin(.77*fibre),.108);
      float vein=scored(sin(.227*fibre+.5),.037)*smoothstep(.27,.72,stain);
      float resin=wornNoise(vec2(u*.12,fibre*.94));
      float stone=smoothstep(.32,.79,stain+.72*resin);
      coat=mix(vec3(.039,.048,.058),vec3(.205,.162,.107),.58+.4*resin);
      coat=mix(coat,vec3(.034,.202,.184),stone*.86);
      coat*=1.-joint*.71;
      fire=vec3(.028,.27,.19)*vein;
      tooth+=.26*resin-.12*joint+.07*vein;
      polish+=.44*stone;
    #elif defined(FOUNDRY)
      float seam=scored(sin(u*.392699),.092);
      float foot=abs(rim-11.8);
      float flange=scored(foot,1.54);
      float steel=scored(foot,.68);
      float tread=scored(sin((v+.72*u)*1.53)*sin((v-.72*u)*1.53),.13);
      float stripe=(1.-smoothstep(1.9,2.1,abs(rim-23.6)))*smoothstep(.14,.28,sin(.5*(u+rim)));
      coat=mix(vec3(.071,.06,.053),vec3(.145,.169,.19),stain);
      coat*=1.+.58*tread-.75*seam;
      coat=mix(coat,vec3(.704,.315,.048),stripe*smoothstep(.09,.43,stain+.22*pore));
      coat=mix(coat,vec3(.042,.048,.057),flange);
      coat+=vec3(.32,.3,.265)*steel;
      tooth+=.068*tread-.13*seam+.24*flange+.13*steel;
      polish+=.53*steel;
    #else
      float plank=floor((u+4.)/8.);
      float shift=hash(vec2(plank,5.61));
      float y=u+.22*grainlet;
      float pitch=scored(cos(y*.392699),.086);
      float fibre=wornNoise(vec2(v*.22,y*2.52+.72*sin(.41*v)+shift*18.));
      float nail=scored(length(vec2(abs(rim-20.),mod(u+4.,8.)-4.)),.45);
      float paint=smoothstep(.39,.8,stain+.56*fibre+.18*pore)*smoothstep(.15,.79,shift);
      coat=mix(vec3(.155,.069,.038),vec3(.367,.245,.156),shift);
      coat=mix(coat,vec3(.029,.183,.185),paint);
      coat*=max(.17,.96+fibre*1.08-.87*pitch);
      coat=mix(coat,vec3(.06,.064,.058),nail);
      tooth+=.16*fibre-.28*pitch-.09*nail;
      polish+=.32*paint+.19*nail;
    #endif
    coat*=1.-smoothstep(21.,32.,rim)*.57;
  #else
    vec2 edge=min(joinery,1.-joinery);
    float border=scored(min(edge.x,edge.y),.041);
    float wearMark=border*smoothstep(.39,.85,stain+.31*pore);
    #ifdef ROOT
      vec2 bark=vec2(.64*q.x+.13*q.y+2.65*stain,.091*q.y);
      float resin=wornNoise(bark);
      float split=scored(sin(5.61*bark.x+1.64*stain),.15);
      coat*=max(.21,.89+.36*stain+.77*resin-.46*split);
      coat+=vec3(.114,.18,.145)*wearMark;
      tooth+=.21*resin-.11*split;
      polish+=.29*stain;
    #elif defined(FOUNDRY)
      float streaks=wornNoise(vec2(q.x*1.34,q.y*.077));
      float oxide=smoothstep(.48,.86,stain+.38*streaks+.17*pore);
      coat=mix(coat,vec3(.248,.048,.015),.56*oxide);
      coat+=vec3(.257,.198,.139)*wearMark;
      tooth+=.12*streaks-.082*oxide;
      polish+=.31*(1.-oxide);
    #else
      float fibres=wornNoise(vec2(q.x*.126,q.y*1.57+.77*stain));
      float salt=smoothstep(.61,.93,stain+.41*fibres+.14*pore);
      coat*=.86+.28*stain+.81*fibres;
      coat=mix(coat,vec3(.472,.342,.219),.51*wearMark+.37*salt);
      tooth+=.15*fibres+.071*salt;
      polish+=.17*stain;
    #endif
  #endif
  diffuseColor.rgb=coat*max(.22,.72+.51*stain+.27*pore+.34*grainlet);
`;

function finish(profile: Profile, crossing: boolean) {
  const m = new T.MeshStandardMaterial({vertexColors:true, side:T.DoubleSide, roughness:.84,
    metalness:profile === 'ridge' ? .31 : .055});
  m.name = 'rift/' + profile + (crossing ? '/tread' : '/frame');
  m.customProgramCacheKey = () => m.name;
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 joinery; varying vec3 site;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', 'joinery=uv; site=position;\n#include <project_vertex>');
    shader.fragmentShader = (crossing ? '#define CROSSING\n' : '') +
      (profile === 'grove' ? '#define ROOT\n' : profile === 'ridge' ? '#define FOUNDRY\n' : '') + wear +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + surfaceFinish)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(.92-.75*polish,.19,.94);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fire+diffuseColor.rgb*.064;')
        .replace('#include <normal_fragment_maps>', /* glsl */ `
          #include <normal_fragment_maps>
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 tangentX=cross(sy,normal), tangentY=cross(normal,sx);
          float area=dot(sx,tangentX);
          float detail=1.-smoothstep(.28,1.86,max(length(sx),length(sy)));
          vec3 relief=tangentX*dFdx(tooth)+tangentY*dFdy(tooth);
          normal=normalize(normal-relief*sign(area)*detail/max(.00001,abs(area))*.59);`);
  };
  return m;
}

class Parts {
  positions: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private color = new T.Color();

  quad(a:Vertex, b:Vertex, c:Vertex, d:Vertex, shade:number, gain = 1,
    u = 0, v = 0, size = 1, flip = false) {
    const i = this.positions.length/3;
    this.positions.push(...a, ...b, ...c, ...d);
    this.uv.push(u,v, u,v+size, u+size,v+size, u+size,v);
    if (flip) this.index.push(i,i+1,i+2,i,i+2,i+3);
    else this.index.push(i,i+1,i+3,i+1,i+2,i+3);
    const {r,g,b:blue} = this.color.set(shade).multiplyScalar(gain);
    for (let j = 0; j < 4; j++) this.colors.push(r,g,blue);
  }
  panel(p:Point, u:number, v:number, w:number, d:number, base:number, top:number, shade:number,
    lean = 0, taper = 0) {
    const x0 = u - w / 2, x1 = u + w / 2, z0 = v - d / 2, z1 = v + d / 2;
    const a = p(x0,z0,base), b = p(x1,z0,base), c = p(x1,z1,base), e = p(x0,z1,base);
    const A = p(x0 + lean + taper,z0,top), B = p(x1 + lean - taper,z0,top);
    const C = p(x1 + lean - taper,z1,top), E = p(x0 + lean + taper,z1,top);
    this.quad(A,E,C,B,shade,1.13);
    this.quad(e,a,b,c,shade,.6);
    this.quad(a,A,B,b,shade,.86);
    this.quad(c,C,E,e,shade,.93);
    this.quad(e,E,A,a,shade,.8);
    this.quad(b,B,C,c,shade);
  }
  /** Sweep a low-sided shaft between sockets. Local coordinates stay in
   * plan space until the final projection so curved roots can hug a ramp. */
  rod(p:Point, a:Vertex, b:Vertex, radius:number, shade:number, tip = radius, sides = 5) {
    const axis = new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
    const h = new T.Vector3(0,0,1);
    if (Math.abs(axis.z) > .88) h.set(0,1,0);
    const x = new T.Vector3().crossVectors(h,axis).normalize();
    const y = new T.Vector3().crossVectors(axis,x);
    const point = (v:Vertex, r:number, i:number) => {
      const t = i * Math.PI * 2 / sides;
      const c = Math.cos(t)*r, s = Math.sin(t)*r;
      return p(v[0]+x.x*c+y.x*s, v[1]+x.y*c+y.y*s, v[2]+x.z*c+y.z*s);
    };
    let u = point(a,radius,0), v = point(b,tip,0);
    for (let i=1;i<=sides;i++) {
      const nextU = point(a,radius,i), nextV = point(b,tip,i);
      this.quad(u,v,nextV,nextU,shade,.77+.31*Math.sin(i*1.82)**2);
      u=nextU; v=nextV;
    }
  }
  mesh(name:string, profile:Profile, lit = false) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = lit ? new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide})
      : finish(profile,name==='crossing');
    const mesh = new T.Mesh(geometry,material);
    mesh.name = 'rift/' + name;
    mesh.castShadow = mesh.receiveShadow = !lit;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}

export function buildRiftStructures(s: Construction) {
  const profile = s.districts.archetype, c = finishes[profile];
  const frame = new Parts(), inlay = new Parts(), deck = new Parts();
  const grove = profile === 'grove', kiln = profile === 'ridge';
  const lift = (x:number,z:number,h:number):Vertex => [x,groundHeight(s,x,z)+h,z];

  function block(b:RiftBlock) {
    const wide = b.sizeX >= b.sizeY, l = wide ? b.sizeX : b.sizeY, w = wide ? b.sizeY : b.sizeX;
    const p:Point = wide ? (u,v,h) => lift(b.x+u,b.y+v,h) : (u,v,h) => lift(b.x-v,b.y+u,h);
    const roof = b.kind === 'roof', high = b.kind === 'wall' || b.kind === 'post';
    const h = b.height+b.bottom, base = b.bottom;
    const cols = Math.ceil(l/8), rows = Math.ceil(w/8);
    // Carve each wall finish inside the footprint. The low sill and roof
    // underside stay continuous, with an unobstructed window between them.
    for (let i=0;i<cols;i++) for (let j=0;j<rows;j++) {
      const length=l-(roof ? 5.6 : high ? 3.65 : 0);
      const u=((i+.5)/cols-.5)*length, depth=w-(roof ? 0 : 3.2);
      const v=((j+.5)/rows-.5)*depth;
      const width=length/cols, layer=depth/rows, lo=roof ? base : -.6, hi=roof ? h-1.6 : h;
      const a=u-width/2, z=v-layer/2, x=u+width/2, end=v+layer/2;
      frame.quad(p(a,z,hi),p(a,end,hi),p(x,end,hi),p(x,z,hi),roof ? c.face : c.pitch);
      if (roof) frame.quad(p(a,z,lo),p(a,end,lo),p(x,end,lo),p(x,z,lo),c.pitch,.82);
      if (j===0 || j===rows-1) {
        const edge=j===0 ? z : end;
        frame.quad(p(a,edge,lo),p(x,edge,lo),p(x,edge,hi),p(a,edge,hi),c.pitch);
      }
      if (!high && !roof && (i===0 || i===cols-1)) {
        const edge=i===0 ? a : x;
        frame.quad(p(edge,z,lo),p(edge,end,lo),p(edge,end,hi),p(edge,z,hi),c.ore);
      }
    }
    if (roof) {
      // The lit fasciae and the two unbroken jambs frame each open end.
      for (const sign of [-1,1]) {
        const u=sign*(l/2-1.5);
        for(let j=-6;j<6;j++) {
          const v=(j+.5)*8;
          frame.panel(p,u,v,2.77,8,base,h,c.pitch);
          if (Math.abs(v)<32) {
            const angle=grove ? Math.sin(j*1.7)*1.5 : kiln ? 1.15 : .22;
            frame.quad(p(sign*l/2,v-3,base+2),p(sign*l/2,v+2,base+2),
              p(sign*l/2,v+2+angle,base+4.4),p(sign*l/2,v-3+angle,base+4.4),c.edge);
            inlay.panel(p,sign*(l/2-.22),v,.44,grove ? 3.1 : 4.5,base+1,base+1.68,c.signal);
          }
        }
      }
      for (let i=0;i<cols;i++) {
        const u=((i+.5)/cols-.5)*l;
        for (const side of [-1,1]) {
          const end=side*(w/2-1.7);
          if (grove) {
            frame.rod(p,[u,0,h-1.3],[u+Math.sin(i)*2,end,h-1.3],1.3,c.cap,.72,6);
            frame.rod(p,[u,0,h-1.2],[u+2.4,end*.68,h-1.5],.56,c.ore,.17);
          } else if (kiln) {
            frame.panel(p,u,side*w*.25,7.8,w*.49,h-1.64,h-.82,c.ore);
            frame.panel(p,u,side*w*.25,1.2,w*.49,h-1.1,h,c.face);
          } else {
            frame.panel(p,u,side*w*.25,l/cols-.53,w*.49,h-1.7,h-(i%3)*.42,i%3 ? c.cap : c.face);
          }
        }
      }
      return;
    }

    const bays=Math.max(2,Math.round(l/(grove?13:22))), step=l/bays;
    for (const sign of [-1,1]) {
      const z=sign*(w/2-1);
      for(let i=0;i<bays;i++) {
        const u=(i+.5)*step-l/2;
        if (grove) {
          // Faceted buttresses pinch into branching, mineral-filled cuts.
          const kink=step*.22*Math.sin(i*2.6+sign);
          frame.panel(p,u,z,step*.91,1.6,-.5,h-.72,i%2?c.face:c.cap,kink,step*.24);
          const knot:Vertex=[u+kink*.4,z,h*.42];
          frame.rod(p,[u-.28*step,z,.2],knot,.86,c.ore,.94);
          for(const dir of [-1,1])
            frame.rod(p,knot,[u+dir*step*.4,z,h-.8],.9,dir===sign?c.edge:c.face,.27);
          if(high && i%2===0) inlay.rod(p,[u,z+sign*.84,h*.27],[u+kink,z+sign*.84,h*.78],.16,c.signal,.04);
        } else if(kiln) {
          const flutes=5;
          for(let k=0;k<flutes;k++) {
            const x=u+(k/flutes-.5)*step, end=x+step/flutes, centre=(x+end)/2;
            for (const e of [x,end]) frame.quad(p(e,z-sign*.46,0),p(e,z-sign*.46,h),
              p(centre,z+sign*.37,h),p(centre,z+sign*.37,0),i%3 ? c.face : c.ore);
          }
          frame.panel(p,u-step*.41,z,1.9,1.8,-.5,h-.21,c.pitch);
          const lean=(i%2 ? 1 : -1)*step*.72;
          frame.panel(p,u-lean*.5,z+sign*.67,1.9,.63,1,h-1,c.ore,lean);
          for(const y of [.13,.81]) frame.panel(p,u-step*.41,z+sign*.91,.88,.18,h*y,h*y+.87,c.edge);
        } else {
          const boards=Math.ceil(h/5.4);
          for(let j=0;j<boards;j++) {
            const y=j*h/boards;
            frame.panel(p,u,z,step-.17,1.27,y,y+h/boards-.28,(j+i)%4===0 ? c.face : c.cap);
          }
          const x=u-step*.4;
          frame.panel(p,x,z+sign*.47,1.88,.99,-.35,h,c.pitch,1.84);
          for(const y of [.18,.78]) frame.panel(p,x+y*1.84,z+sign*.91,.98,.18,h*y,h*y+.88,c.edge);
          // Sealed bronze deadlights distinguish the hull from the actual
          // open window opposite. Their dark centres stay solid.
          if(b.kind==='wall' && i%2===1) {
            const y=h*.63, r=6.4;
            for(let j=0;j<12;j++) {
              const at=(k:number,radius:number) => p(u+radius*Math.cos(k*Math.PI/6),
                z+sign*.88,y+radius*Math.sin(k*Math.PI/6));
              frame.quad(at(j,r),at(j+1,r),at(j+1,r-1.26),at(j,r-1.26),c.edge);
              frame.quad(at(j,r-1.26),at(j+1,r-1.26),at(j+1,.09),at(j,.09),c.pitch);
            }
          }
        }
        // Two-tone lintel below the real window, with no extra bars above.
        const cap = high ? c.pitch : b.kind==='cover' ? c.edge : c.ore;
        frame.panel(p,u,z,step,1.94,h-(high ? 3.4 : 2.1),h-.08,cap);
        frame.panel(p,u,z,step,1.89,0,1.85,c.pitch);
        if (b.kind==='supply') inlay.panel(p,u,z+sign*.97,2,.06,h-.82,h-.24,c.signal);
      }
    }
    if(high) for(const sign of [-1,1]) {
      const u=sign*(l/2-1.3);
      frame.panel(p,u,0,2.24,w-.24,0,h-.04,c.ore);
      for (const t of [.14,.69]) {
        frame.panel(p,u,0,2.5,w-.09,h*t,h*t+1.4,c.edge);
        inlay.panel(p,sign*(l/2-.14),0,.28,6,h*t+.17,h*t+1.18,c.signal);
      }
    }
  }

  function bridge(d:RiftDeck) {
    const {halfLength:l,halfWidth:w,span,rise}=d;
    const p:Point=(u,v,h) => {
      const a=deckPoint(d,u,d.axis==='y' ? -v : v);
      // Even an outer rail cap takes its bearing on the centreline.
      const centre=deckPoint(d,u);
      return lift(a.x,a.y,h+deckRise(d,centre.x,centre.y));
    };
    const step=s.unit/2;
    for(let a=-l;a<l;a+=step) {
      const b=a+step, mid=(a+b)/2, arch=Math.abs(mid)<span;
      const base=(u:number)=>arch ? -d.thickness : -rise*(l-Math.abs(u))/(l-span)-.4;
      const lowA=base(a), lowB=base(b);
      // Half-cell subdivisions include the sample centres and both ramp
      // folds. A quarter turn also swaps the triangle diagonal in plan.
      for(let v=-w;v<w;v+=step) {
        deck.quad(p(a,v,0),p(a,v+step,0),p(b,v+step,0),p(b,v,0),c.cap,1,a,v,step,d.axis==='y');
        if (arch) frame.quad(p(a,v,lowA),p(a,v+step,lowA),p(b,v+step,lowB),p(b,v,lowB),
          a%16 ? c.pitch : c.cap,1,0,0,1,d.axis==='y');
        if (Math.abs(a)===span) {
          // Flush courses on the two abutments leave the full clear width
          // below the span. The side beacons sit inside the retaining wall.
          const band=(lo:number,hi:number,shade:number,batch=frame) =>
            batch.quad(p(a,v,lo),p(a,v+step,lo),p(a,v+step,hi),p(a,v,hi),shade);
          const end=Math.abs(v+step*.5)>w-5;
          band(-rise-.4,6.5-rise,c.pitch);
          band(6.5-rise,8-rise,end ? c.signal : c.ore,end ? inlay : frame);
          band(8-rise,32-rise,end ? c.pitch : v%12 ? c.face : c.cap);
          band(32-rise,34-rise,end ? c.edge : c.pitch);
          band(34-rise,0,c.ore);
        }
      }
      for (const side of [-1,1]) {
        const v=side*w;
        if (arch) {
          const signal=Math.abs(mid)<5 || Math.abs(mid)>span-5;
          frame.quad(p(a,v,lowA),p(a,v,-3),p(b,v,-3),p(b,v,lowB),c.pitch);
          (signal ? inlay : frame).quad(p(a,v,-3),p(a,v,-1.87),p(b,v,-1.87),p(b,v,-3),
            signal ? c.signal : c.ore);
          frame.quad(p(a,v,-1.87),p(a,v,0),p(b,v,0),p(b,v,-1.87),c.cap);
        } else {
          frame.quad(p(a,v,lowA),p(a,v,0),p(b,v,0),p(b,v,lowB),
            Math.abs(mid)>l-5 ? c.pitch : a%16===0 ? c.ore : c.face);
        }
        if (a%8===0) {
          frame.panel(p,a+4,side*(w-2),8,3.54,-.25,1.71,c.pitch);
          if (a%24===0) inlay.panel(p,a+4,side*(w-2),4.3,1.5,1.65,1.79,c.signal);
        }
      }
    }

    const bays=12, pitch=(l*2-6)/bays;
    for (const side of [-1,1]) {
      const v=side*(w-2.8);
      for (let offset=0;offset<=bays;offset++) {
        const a=-l+3+offset*pitch;
        const turn=offset%2 ? 1 : -1;
        const next=a+pitch;
        const high=grove ? 15.5+.87*Math.sin(offset*2.4) : kiln ? 15.4 : 16;
        // The taller illuminated pier replaces the ordinary span socket.
        const pierSocket=Math.abs(Math.abs(a)-span)<2;
        if(!pierSocket && grove) {
          frame.rod(p,[a,v,0],[a+turn*1.26,v,high],1.94,c.face,1.14,6);
          frame.rod(p,[a+turn,v,high-5],[a+turn*2.5,v,high+1.58],1.49,c.ore,.14,5);
          inlay.rod(p,[a+turn,v-side*1.37,high-5],[a+turn*2.41,v-side*.2,high+1.5],.4,c.core,.028);
        } else if (!pierSocket) {
          frame.panel(p,a,v,3.18,3.41,0,high+.32,kiln ? c.ore : c.cap);
          frame.panel(p,a,v,3.7,3.82,high-.8,high+.84,c.pitch);
          frame.panel(p,a,v,3.24,3.46,high+.86,high+1.05,c.edge);
          for(const y of [2,10.4,11.6]) frame.panel(p,a,v,3.47,3.65,y,y+.87,y===2 ? c.pitch : c.edge);
        }
        if(next>l) continue;
        if(grove) {
          const node:Vertex=[a+pitch*.5,v-side*.53,13+turn*1.85];
          frame.rod(p,[a+turn*1.26,v,high-.5],node,1.46,c.cap,1.1,6);
          frame.rod(p,node,[next-turn*1.26,v,15.5+.87*Math.sin((offset+1)*2.4)-.5],1.1,c.cap,1.46,6);
          frame.rod(p,[a,v,1],node,1.12,c.ore,.4);
          frame.rod(p,[next,v,1],node,1.19,c.face,.46);
          inlay.rod(p,[a,v-side,high-.94],[node[0],node[1]-side,node[2]],.16,c.signal,.06);
        } else if(kiln) {
          frame.panel(p,a+pitch*.5,v,pitch,1.75,13.9,15.6,c.edge);
          frame.panel(p,a+pitch*.5,v,pitch,1.42,5.8,6.72,c.face);
          frame.panel(p,a+pitch*.5-turn*9.5,v,1.7,1.11,1.15,14,c.ore,turn*19);
          for(let k=0;k<3;k++) frame.panel(p,a+4+k*2.86,v,1.3,1.84,13.89,15.63,c.pitch,1.14);
        } else {
          // Double rope lifeline between the old stanchions, with a sag
          // rather than a solid plank rising into the player's sight line.
          for(const y of [8,14.5]) {
            const at=(t:number):Vertex=>[a+pitch*t,v,y-(2.3+turn*.45)*4*t*(1-t)];
            for(let k=0;k<4;k++) frame.rod(p,at(k/4),at((k+1)/4),y===8?.45:.6,c.edge);
          }
        }
      }
      for(const sign of [-1,1]) {
        const u=sign*span;
        frame.panel(p,u,v,4.16,4.2,0,12.7,c.pitch);
        if(grove) {
          frame.rod(p,[u,v,11],[u+sign*2.6,v,18.88],2.5,c.ore,.16,6);
          inlay.rod(p,[u,v-side*2.1,12],[u+sign*2.57,v-side*.16,18.8],.55,c.core,.07);
        } else {
          inlay.panel(p,u,v,3.5,3.62,12.7,17.3,c.signal);
          frame.panel(p,u,v,4.3,4.26,17.3,18.2,c.pitch);
          frame.panel(p,u,v,3.4,3.4,18.2,18.8,c.edge);
          for(const k of [-1,1]) frame.panel(p,u+k*1.29,v,.31,3.91,12.65,17.32,c.ore);
        }
      }
    }
  }

  s.structures.forEach(block);
  s.decks.forEach(bridge);
  const meshes:T.Mesh[]=[];
  if(frame.positions.length) meshes.push(frame.mesh('facilities',profile));
  if(deck.positions.length) meshes.push(deck.mesh('crossing',profile));
  if(inlay.positions.length) meshes.push(inlay.mesh('thresholds',profile,true));
  return meshes;
}
