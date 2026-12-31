import * as T from 'three';
import {
  deckPoint,
  deckRise,
  groundHeight,
  type RiftSurface,
  type RiftBlock,
  type RiftDeck,
} from '@/generation/world-study/rift-surface';
import { grain } from './patina';

/** The workshop and the field build the same three batches. All dimensions
 * are in plan units. No extra collision, lights, textures or animation. */
export type Construction = Pick<
  RiftSurface,
  'cols' | 'rows' | 'unit' | 'heights' | 'decks' | 'structures' | 'districts'
>;
type Vertex = [number, number, number];
type Point = (along: number, across: number, height: number) => Vertex;
type Profile = Construction['districts']['archetype'];

const finishes = {
  grove: {
    face: 0x62422e,
    cap: 0x926649,
    pitch: 0x2b2321,
    edge: 0xc7a26e,
    signal: 0x81d9c3,
    ore: 0x336460,
    core: 0xb8fff5,
  },
  ridge: {
    face: 0xb95a3c,
    cap: 0x8d7764,
    pitch: 0x272932,
    edge: 0xffa328,
    signal: 0xff681f,
    ore: 0x504c4b,
    core: 0xffdf97,
  },
  inlet: {
    face: 0x677978,
    cap: 0x906749,
    pitch: 0x30282a,
    edge: 0xd2ac80,
    signal: 0xe9bd76,
    ore: 0x457878,
    core: 0xede0ba,
  },
} as const;

// Macro joints, abrasions and micro relief are evaluated once per visible
// fragment. Keep the filtering in physical units so the deck reads both at
// eye height and at the workshop's overhead distance.
const wear =
  grain +
  /* glsl */ `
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
    // The second UV tile identifies kilned clay without adding a texture
    // or splitting the draw. Edges of adjacent bricks run across panel seams.
    float upright=step(3.5,joinery.x);
    vec2 local=vec2(joinery.x-2.*(step(1.5,joinery.x)+upright),joinery.y);
    vec2 section=mix(vec2(site.x+site.z,site.y),vec2(site.y,site.x+site.z),upright);
    vec2 edge=min(local,1.-local);
    float border=scored(min(edge.x,edge.y),.038);
    float wearMark=border*smoothstep(.39,.85,stain+.31*pore);
    #ifdef ROOT
      vec2 bark=vec2(.72*section.y+.046*section.x+1.17*stain,.087*section.x);
      float resin=wornNoise(bark);
      float split=scored(sin(4.37*bark.x+1.54*stain),.158)*(.44+.46*stain);
      float moss=smoothstep(.68,.87,stain+.42*grainlet+.36*pore);
      coat*=max(.17,.79+.47*stain+.87*resin-.61*split);
      coat+=vec3(.18,.127,.071)*wearMark;
      coat=mix(coat,vec3(.087,.122,.024),moss*.52);
      tooth+=.225*resin-.17*split+.12*moss;
      polish+=.48*stain-.3*moss;
    #elif defined(FOUNDRY)
      float streaks=wornNoise(vec2(q.x*1.34,q.y*.077));
      float oxide=smoothstep(.54,.84,stain+.36*streaks+.2*pore);
      float clay=step(1.5,joinery.x)-upright;
      vec2 block=vec2((site.x+site.z)*.117,site.y*.246)+.029*grainlet;
      block.x+=.5*mod(floor(block.y),2.);
      vec2 joint=abs(fract(block)-.5);
      float tint=hash(floor(block));
      float groove=scored(.5-joint.y,.061);
      float mortar=max(groove,scored(.5-joint.x,.024));
      vec3 brick=mix(vec3(.136,.039,.021),vec3(.48,.119,.042),tint);
      brick=mix(brick,vec3(.036,.021,.017),mortar*.84);
      coat=mix(coat,vec3(.252,.044,.014),.66*oxide);
      coat+=vec3(.18,.128,.086)*wearMark;
      coat=mix(coat,brick,clay);
      tooth+=mix(.12*streaks-.082*oxide,.13*grainlet-.3*mortar,clay);
      polish+=.29*(1.-oxide)-.32*clay;
    #else
      float along=section.x;
      float warp=section.y+.39*stain+.11*grainlet;
      float fibres=wornNoise(vec2(along*.153,warp*1.78+.62*sin(along*.18)));
      float salt=smoothstep(.59,.92,stain+.45*fibres+.17*pore);
      float grain=scored(sin(warp*3.38+fibres*.84+stain),.13);
      coat*=max(.17,.83+.23*stain+fibres-.27*grain);
      coat=mix(coat,vec3(.472,.342,.219),.5*wearMark+.28*salt);
      coat=mix(coat,vec3(.044,.136,.119),.53*smoothstep(.77,1.,stain-fibres*.45));
      tooth+=.21*fibres+.078*salt-.077*grain;
      polish+=.3*stain;
    #endif
  #endif
  diffuseColor.rgb=coat*max(.22,.72+.51*stain+.27*pore+.34*grainlet);
`;

function finish(profile: Profile, crossing: boolean) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.84,
    metalness: profile === 'ridge' ? 0.31 : 0.055,
  });
  m.name = 'rift/' + profile + (crossing ? '/tread' : '/frame');
  m.customProgramCacheKey = () => m.name;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 joinery; varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        'joinery=uv; site=position;\n#include <project_vertex>',
      );
    shader.fragmentShader =
      (crossing ? '#define CROSSING\n' : '') +
      (profile === 'grove' ? '#define ROOT\n' : profile === 'ridge' ? '#define FOUNDRY\n' : '') +
      wear +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + surfaceFinish)
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=clamp(.96-.7*polish,.34,.96);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=fire+diffuseColor.rgb*.064;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `
          #include <normal_fragment_maps>
          vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
          vec3 tangentX=cross(sy,normal), tangentY=cross(normal,sx);
          float area=dot(sx,tangentX);
          float detail=1.-smoothstep(.28,1.86,max(length(sx),length(sy)));
          vec3 relief=tangentX*dFdx(tooth)+tangentY*dFdy(tooth);
          normal=normalize(normal-relief*sign(area)*detail/max(.00001,abs(area))*.59);`,
        );
  };
  return m;
}

class Parts {
  positions: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private color = new T.Color();

  quad(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    shade: number,
    gain = 1,
    u = 0,
    v = 0,
    size = 1,
    flip = false,
  ) {
    const i = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    if (size === 1) {
      // Reserve positive U tile 2 for brick and 4 for vertical timber.
      // Deck UVs already carry true distances and use a separate shader.
      if (shade === finishes.ridge.face) u += 2;
      else if (
        Math.max(Math.abs(b[1] - a[1]), Math.abs(d[1] - a[1])) >
        Math.max(Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]), Math.abs(d[0] - a[0]) + Math.abs(d[2] - a[2]))
      )
        u += 4;
    }
    this.uv.push(u, v, u, v + size, u + size, v + size, u + size, v);
    if (flip) this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    else this.index.push(i, i + 1, i + 3, i + 1, i + 2, i + 3);
    const { r, g, b: blue } = this.color.set(shade).multiplyScalar(gain);
    for (let j = 0; j < 4; j++) this.colors.push(r, g, blue);
  }
  panel(
    p: Point,
    u: number,
    v: number,
    w: number,
    d: number,
    base: number,
    top: number,
    shade: number,
    lean = 0,
    taper = 0,
  ) {
    const x0 = u - w / 2,
      x1 = u + w / 2,
      z0 = v - d / 2,
      z1 = v + d / 2;
    const a = p(x0, z0, base),
      b = p(x1, z0, base),
      c = p(x1, z1, base),
      e = p(x0, z1, base);
    const A = p(x0 + lean + taper, z0, top),
      B = p(x1 + lean - taper, z0, top);
    const C = p(x1 + lean - taper, z1, top),
      E = p(x0 + lean + taper, z1, top);
    this.quad(A, E, C, B, shade, 1.13);
    this.quad(e, a, b, c, shade, 0.6);
    this.quad(a, A, B, b, shade, 0.86);
    this.quad(c, C, E, e, shade, 0.93);
    this.quad(e, E, A, a, shade, 0.8);
    this.quad(b, B, C, c, shade);
  }
  /** Sweep a low-sided shaft between sockets. Local coordinates stay in
   * plan space until the final projection so curved roots can hug a ramp. */
  rod(p: Point, a: Vertex, b: Vertex, radius: number, shade: number, tip = radius, sides = 5) {
    const axis = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const h = new T.Vector3(0, 0, 1);
    if (Math.abs(axis.z) > 0.88) h.set(0, 1, 0);
    const x = new T.Vector3().crossVectors(h, axis).normalize();
    const y = new T.Vector3().crossVectors(axis, x);
    const point = (v: Vertex, r: number, i: number) => {
      const t = (i * Math.PI * 2) / sides;
      const c = Math.cos(t) * r,
        s = Math.sin(t) * r;
      return p(v[0] + x.x * c + y.x * s, v[1] + x.y * c + y.y * s, v[2] + x.z * c + y.z * s);
    };
    let u = point(a, radius, 0),
      v = point(b, tip, 0);
    for (let i = 1; i <= sides; i++) {
      const nextU = point(a, radius, i),
        nextV = point(b, tip, i);
      this.quad(u, v, nextV, nextU, shade, 0.77 + 0.31 * Math.sin(i * 1.82) ** 2);
      u = nextU;
      v = nextV;
    }
  }
  /** Rings share the same axis along a bend, so there are no gaps between
   * the segments of a branch, a rib or a slack cable. Radii taper to fit. */
  bow(p: Point, a: Vertex, control: Vertex, b: Vertex, radius: number, shade: number, tip = radius, count = 5) {
    const sides = 5;
    let previous: Vertex[] = [];
    for (let k = 0; k <= count; k++) {
      const t = k / count,
        s = 1 - t,
        r = radius * s + tip * t;
      const centre = a.map((n, i) => n * s * s + 2 * t * s * control[i]! + t * t * b[i]!);
      const dx = 2 * (s * (control[0] - a[0]) + t * (b[0] - control[0]));
      const dy = 2 * (s * (control[2] - a[2]) + t * (b[2] - control[2]));
      const scale = r / Math.max(0.001, Math.hypot(dx, dy));
      const ring: Vertex[] = [];
      for (let j = 0; j < sides; j++) {
        const theta = (j * Math.PI * 2) / sides;
        const q = Math.cos(theta) * scale;
        ring.push(p(centre[0]! + dy * q, centre[1]! + r * Math.sin(theta), centre[2]! - dx * q));
      }
      if (k)
        for (let j = 0; j < sides; j++) {
          const next = (j + 1) % sides;
          this.quad(previous[j]!, previous[next]!, ring[next]!, ring[j]!, shade, 0.93 + 0.17 * Math.cos(j));
        }
      previous = ring;
    }
  }

  /** Relief on a vertical face. An outer bevel, rim and recessed centre
   * serve as a rivet, barnacle or sealed bronze deadlight. */
  boss(
    p: Point,
    x: number,
    z: number,
    y: number,
    r: number,
    depth: number,
    shade: number,
    centre = shade,
    sides = 6,
  ) {
    const at = (i: number, k: number, d: number) => {
      const t = (i * Math.PI * 2) / sides;
      return p(x + Math.cos(t) * r * k, z + depth * d, y + Math.sin(t) * r * k);
    };
    if (centre === shade) {
      for (let j = 0; j < sides; j += 2)
        this.quad(at(j, 1, 0), at(j + 1, 1, 0), at(j + 2, 1, 0), at(0, 0, 0.93), shade, 1.06);
      return;
    }
    for (let j = 0; j < sides; j++) {
      this.quad(
        at(j, 1, 0),
        at(j + 1, 1, 0),
        at(j + 1, 0.75, 1),
        at(j, 0.75, 1),
        shade,
        0.85 + 0.35 * Math.sin(j),
      );
      this.quad(at(j, 0.75, 1), at(j + 1, 0.75, 1), at(j + 1, 0.57, 0.78), at(j, 0.57, 0.78), shade, 1.24);
    }
    for (let j = 0; j < sides; j += 2)
      this.quad(
        at(j, 0.57, 0.78),
        at(j + 1, 0.57, 0.78),
        at(j + 2, 0.57, 0.78),
        at(0, 0, 0.9),
        centre,
        1,
        0,
        0,
        1,
        false,
      );
  }

  /** Irregular closed cap over a pile. The foot is buried in the fill. */
  load(p: Point, x: number, z: number, lo: number, hi: number, r: number, shade: number, seed: number) {
    const at = (i: number, t: number) => {
      const a = (i * Math.PI) / 3 + seed * 0.235;
      const width = r * (1 + 0.19 * Math.cos(4 * a + seed)) * (1 - 0.53 * t * t);
      const y = lo + (hi - lo) * t * (0.86 + 0.14 * Math.sin(3 * a + seed));
      return p(x + Math.cos(a) * width + t * 0.31, z + Math.sin(a) * width, y);
    };
    for (let i = 0; i < 6; i++) {
      this.quad(at(i, 0), at(i + 1, 0), at(i + 1, 0.57), at(i, 0.57), shade, 0.68 + 0.19 * Math.cos(i + seed));
      this.quad(at(i, 0.57), at(i + 1, 0.57), at(i + 1, 1), at(i, 1), shade, 0.94 + 0.29 * Math.cos(i + seed));
      if (i % 2 === 0) this.quad(at(i, 1), at(i + 1, 1), at(i + 2, 1), p(x + 0.31, z, hi), shade, 1.18);
    }
  }
  mesh(name: string, profile: Profile, lit = false) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.index);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const material = lit
      ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      : finish(profile, name === 'crossing');
    const mesh = new T.Mesh(geometry, material);
    mesh.name = 'rift/' + name;
    mesh.castShadow = mesh.receiveShadow = !lit;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}

export function buildRiftStructures(s: Construction, separateLoad = false) {
  const profile = s.districts.archetype,
    c = finishes[profile];
  const frame = new Parts(),
    inlay = new Parts(),
    deck = new Parts();
  // Material and coordinates are identical on the inspection turntable.
  // Only the turntable asks to lift the cargo out of its retaining frame.
  const cargo = separateLoad ? new Parts() : frame;
  const grove = profile === 'grove',
    kiln = profile === 'ridge';
  const lift = (x: number, z: number, h: number): Vertex => [x, groundHeight(s, x, z) + h, z];

  // The feet of wet ribs, and hardware below the high-water line.
  function shell(p: Point, x: number, z: number, y: number) {
    for (const [i, dx, dy, r] of [
      [0, -1.53, 0.74, 1.07],
      [1, 0.26, 2.06, 1.52],
      [2, 1.5, -0.2, 0.96],
      [3, -0.29, -0.41, 0.76],
    ] as const)
      frame.boss(p, x + dx, z, y + dy, r, 1 + i * 0.16, c.core, i % 2 ? c.pitch : c.ore);
  }

  function roof(p: Point, l: number, w: number, base: number) {
    // Keep all load-bearing ribs *inside* the lintel. The underside can
    // recede between them, never descend into headroom or the window.
    const columns = Math.ceil(l / 8),
      rows = Math.ceil(w / 8);
    const crown = (v: number) =>
      base + 4.64 - 2.42 * Math.pow((Math.abs(v) * 2) / w, grove ? 1.75 : kiln ? 1 : 2);
    const tile: Point = (u, v, y) => p(u, v, crown(v) + y);
    for (let i = 0; i < columns; i++)
      for (let j = 0; j < rows; j++) {
        const x = (i * l) / columns - l * 0.5,
          end = x + l / columns;
        const z = (j * w) / rows - w * 0.5,
          far = z + w / rows;
        const lo = base + 0.78;
        const a = tile(x, z, 0),
          b = tile(x, far, 0),
          d = tile(end, far, 0),
          e = tile(end, z, 0);
        frame.quad(a, b, d, e, c.pitch);
        frame.quad(p(x, z, lo), p(x, far, lo), p(end, far, lo), p(end, z, lo), c.pitch, 0.71);
        if (i === 0 || i === columns - 1) {
          const u = i === 0 ? x : end;
          frame.quad(tile(u, z, 0), tile(u, far, 0), p(u, far, lo), p(u, z, lo), c.cap);
        }
        if (j === 0 || j === rows - 1) {
          const v = j === 0 ? z : far;
          frame.quad(tile(x, v, 0), tile(end, v, 0), p(end, v, lo), p(x, v, lo), c.ore);
        }
        if (grove) {
          // Hexagonal bark shakes overlap in staggered courses with a
          // scalloped leading edge. The exposed underside remains dark.
          const side = z < 0 ? -1 : 1,
            ridge = z < 0 ? far : z;
          const tip = z < 0 ? z : far;
          const length = (tip - ridge) * 0.82;
          const q = (t: number, v: number, h: number) => tile(x + (end - x) * t, v, h);
          const A = q(0.01, ridge, -0.07),
            B = q(0.99, ridge, 0.08);
          const C = q(0.99, ridge + length, 0.68),
            D = q(0.03, ridge + length, 0.77);
          const E = q(0.74, tip, 1.11),
            F = q(0.21, tip - side * 0.15, 0.91);
          const tint = (i + j) % 4 ? 0x4c5657 : 0x665858;
          frame.quad(A, B, C, D, tint);
          frame.quad(D, C, E, F, tint, 1.06);
          frame.quad(E, F, q(0.21, tip - side * 0.15, -0.12), q(0.74, tip, -0.12), c.pitch);
        }
      }
    for (const side of [-1, 1]) {
      const z = side * (w * 0.5 - 1.13);
      frame.panel(p, 0, z, l, 2.25, base, base + 1.43, c.pitch);
      if (grove) {
        const front: Point = (t, d, y) => p(side * (l * 0.5 - d), t, y);
        for (const sign of [-1, 1]) {
          frame.bow(
            front,
            [0, 1.1, base + 3],
            [sign * w * 0.36, 0.94, base + 4],
            [sign * (w * 0.5 - 1), 0.94, base + 0.6],
            0.8,
            c.cap,
            0.62,
            8,
          );
          frame.bow(
            front,
            [0, 0.96, base + 0.78],
            [sign * w * 0.25, 1, base + 1.9],
            [sign * (w * 0.5 - 1), 1, base + 1.3],
            0.53,
            c.face,
            0.43,
            8,
          );
        }
      }
      const u = side * (l * 0.5 - 1.87);
      for (let j = 0; j < rows; j++) {
        const v = ((j + 0.5) * w) / rows - w * 0.5;
        frame.panel(p, u, v, 3.7, w / rows, base, base + 1.85, c.ore);
        if (kiln) frame.boss((x, t, y) => p(side * t, x, y), v, l * 0.5 - 0.43, base + 1.67, 0.53, 0.43, c.edge);
      }
      if (!grove) {
        for (let j = 0; j < rows / 2; j++) {
          const v = (side * (j + 0.5) * w) / rows;
          frame.panel(tile, 0, v, l - 0.4, w / rows - 0.2, -0.18, 0.31, kiln ? c.cap : j % 3 ? c.face : 0x717069);
        }
      }
    }
    const ribs = Math.round(l / (kiln ? 14 : 22));
    for (let i = 0; i <= ribs; i++) {
      const x = (i / ribs - 0.5) * (l - 5.1);
      for (let j = 0; j < rows; j++) {
        const v = ((j + 0.5) * w) / rows - w * 0.5;
        if (!grove) frame.panel(tile, x, v, kiln ? 1.63 : 3.25, w / rows, -0.28, 1.27, kiln ? c.ore : c.edge);
        frame.panel(p, x, v, 3.24, w / rows, base, base + 1.18, kiln ? c.ore : c.face);
      }
      if (grove && i < ribs) {
        const y = base + 0.57;
        for (const sign of [-1, 1])
          frame.rod(p, [x, sign * (w * 0.5 - 2), y], [x + (l - 5.1) / ribs, 0, y], 0.56, c.cap, 0.43);
      }
    }
  }

  function block(b: RiftBlock) {
    const wide = b.sizeX >= b.sizeY,
      l = wide ? b.sizeX : b.sizeY,
      w = wide ? b.sizeY : b.sizeX;
    const p: Point = wide ? (u, v, h) => lift(b.x + u, b.y + v, h) : (u, v, h) => lift(b.x - v, b.y + u, h);
    if (b.kind === 'roof') {
      roof(p, l, w, b.bottom);
      return;
    }
    const supply = b.kind === 'supply',
      wall = b.kind === 'wall',
      high = wall || b.kind === 'post';
    const h = b.height,
      top = h - (supply ? (kiln ? 5 : 3) : 0),
      z = w * 0.5 - 3;
    const edge = l * 0.5 - (supply ? 2.1 : high ? 2 : 0);
    const count = Math.ceil(edge * 0.25);
    // Maintain a continuous core, even behind the wicker and cargo.
    for (let i = 0; i < count; i++) {
      const x = ((2 * (i + 0.5)) / count - 1) * edge;
      frame.panel(p, x, 0, (edge * 2) / count, z * 2, -0.6, top, kiln ? c.face : c.pitch);
    }

    if (supply) {
      if (kiln) {
        // The mound stays inside the actual sight-blocking volume.
        for (let i = 0; i < 11; i++)
          for (let j = 0; j < 3; j++) {
            const y = h - 0.18 - Math.sin(i * 4.6 + j) ** 2 * 2.28 - Math.abs(j - 1);
            cargo.load(
              p,
              (i - 5) * 3.56 + 0.63 * Math.cos(i + j),
              (j - 1) * 3.27,
              top - 0.11,
              y,
              2.46 + 0.52 * Math.sin(i + j * 5),
              (i + j) % 3 ? c.pitch : c.ore,
              i + j * 5,
            );
          }
      } else if (grove) {
        for (const x of [-12, -2]) {
          cargo.panel(p, x, 0, 9.8, 9.6, top - 0.3, h - 0.43, c.cap);
          for (const t of [-3.3, 3.3]) cargo.panel(p, x + t, 0, 1.06, 10, h - 0.86, h - 0.06, c.ore);
        }
        for (const x of [7, 14]) {
          cargo.load(p, x, 0, top - 0.31, h - 0.9, 4.04, c.edge, x);
          cargo.load(p, x + 0.24, 0, h - 1.23, h, 1.3, c.pitch, x);
        }
      } else {
        for (const v of [-4, 0, 4]) cargo.panel(p, 0, v, l - 3.77, 3.88, top - 0.4, h - 0.95, v ? c.face : c.cap);
        for (const x of [-17, 0, 17])
          for (const dx of [-0.88, 0, 0.88]) {
            const over: Point = (u, v, y) => p(x + dx + v, u, y);
            cargo.bow(over, [-7.21, 0, top - 1], [0, 0, h + 2.6], [7.21, 0, top - 1], 0.42, c.edge, 0.42, 8);
          }
      }
    }
    for (const side of [-1, 1]) {
      // Work in the outward-facing frame on both sides of a wall.
      const face: Point = (x, v, y) => p(x, side * v, Math.min(h, y));
      const end: Point = (x, v, y) => p(side * v, x, Math.min(h, y));
      const sections = high ? (wall ? 4 : 1) : kiln ? 3 : 2;
      const step = (l - 5.8) / sections;
      if (grove) {
        if (high)
          for (let i = 0; i < sections; i++) {
            const x = (i + 0.5 - sections / 2) * step,
              d = step * 0.5;
            frame.bow(
              face,
              [x - d * 0.67, z + 0.54, 0.56],
              [x + d * 1.16, z + 0.36, h * 0.4],
              [x - d * 0.65, z + 0.6, h - 0.86],
              2.2,
              c.face,
              1.47,
              7,
            );
            frame.bow(
              face,
              [x + d * 0.77, z + 0.3, 0.4],
              [x - d * 0.82, z + 0.86, h * 0.52],
              [x + d * 0.74, z + 0.31, h - 0.4],
              2.51,
              c.cap,
              1.87,
              7,
            );
            frame.bow(
              face,
              [x + d * 0.11, z + 0.96, h * 0.41],
              [x - d * 0.35, z + 0.91, h * 0.8],
              [x - d * 0.9, z + 0.58, h - 0.55],
              1.34,
              c.cap,
              0.66,
            );
            frame.bow(
              face,
              [x - d * 0.76, z + 0.62, 0],
              [x - d * 0.05, z + 0.99, h * 0.37],
              [x + d * 0.49, z + 1.32, h * 0.68],
              0.72,
              c.edge,
              0.24,
            );
            frame.rod(
              face,
              [x - d * 0.31, z + 1.72, h * 0.27],
              [x + d * 0.28, z + 1.75, h * 0.59],
              1.13,
              c.ore,
              0.2,
            );
            inlay.rod(
              face,
              [x - d * 0.31, z + 2.58, h * 0.27],
              [x + d * 0.28, z + 1.91, h * 0.59],
              0.37,
              c.signal,
              0.06,
            );
          }
        else
          for (let j = 0; j < 4; j++) {
            const y = 2 + j * 3.23;
            frame.bow(
              face,
              [-edge + 1.2, z + 0.8, y],
              [0, z + 2.24, y + (j % 2 ? -7 : 7)],
              [edge - 1.2, z + 0.8, y + 1.5],
              1.24,
              j % 2 ? c.cap : c.face,
              1.05,
              7,
            );
          }
      } else if (kiln && wall) {
        for (let i = 0; i < sections; i++) {
          const x = (i + 0.5 - sections / 2) * step;
          for (const sign of [-1, 1]) {
            const lean = sign * step * 0.94;
            frame.panel(face, x - lean * 0.5, z + 0.77, 2.72, 1.64, 2, h - 2, c.ore, lean);
          }
          frame.boss(face, x, z + 1.4, h * 0.5, 3.28, 1.16, c.ore, c.edge, 10);
        }
      } else if (!kiln) {
        const planks = Math.ceil(top / 5.2);
        for (let j = 0; j < planks; j++) {
          const y = (j * top) / planks;
          frame.panel(face, 0, z + 0.3, 2 * edge, 0.89, y, y + top / planks - 0.24, j % 3 ? c.face : c.cap);
        }
        if (wall)
          for (let i = 0; i < sections; i++) {
            const x = (i + 0.5 - sections / 2) * step;
            frame.boss(face, x, z + 0.56, h * 0.56, 6.81, 1.41, c.edge, c.ore, 16);
            for (let k = 0; k < 6; k++) {
              const t = (k * Math.PI) / 3;
              frame.boss(
                face,
                x + 5.12 * Math.cos(t),
                z + 1.81,
                h * 0.56 + 5.12 * Math.sin(t),
                0.53,
                0.39,
                c.core,
              );
            }
          }
        if (supply)
          for (const sign of [-1, 1]) {
            frame.rod(
              face,
              [0, z + 2.2, top * 0.5 + sign * 5.2],
              [side * step, z + 2.2, top * 0.5 - sign * 5.2],
              0.6,
              c.edge,
            );
          }
      }

      for (let i = 0; i <= sections; i++) {
        const x = (i - sections / 2) * step;
        if (high && grove) continue;
        if (grove) {
          frame.rod(face, [x, z + 1, -0.2], [x + 0.42, z + 1, h - 0.24], 1.64, c.face, 1.35, 6);
        } else if (kiln) {
          frame.panel(face, x, z + 1, 3.24, 2.29, 0.12, h - 0.41, c.ore);
          frame.panel(face, x, z + 1.2, 4.08, 3.24, -0.21, high ? 5 : 2.21, c.pitch, 0, 0.46);
          if (high || i === 0 || i === sections)
            frame.panel(
              face,
              x,
              z + 1,
              3.46,
              2.54,
              high ? h * 0.5 : h - 5.35,
              high ? h * 0.5 + 5 : h - 0.24,
              c.edge,
            );
          for (let k = 3; k < h - 1; k += 7.4) frame.boss(face, x, z + 2.1, k, 0.69, 0.67, c.cap);
        } else {
          if (high)
            frame.bow(
              face,
              [x, z + 0.94, 0.54],
              [x + (i === 0 ? 2.1 : -2.1), z + 0.94, h * 0.73],
              [x, z + 0.87, h - 0.38],
              1.98,
              c.edge,
              1.63,
            );
          else {
            frame.panel(face, x, z + 1.29, 3.31, 1.85, 0, h - 0.24, c.cap);
            frame.boss(face, x, z + 1.97, top - 1.7, 1.19, 0.95, c.ore, c.face);
          }
          if ((i + (side === 1 ? 1 : 0)) % 2 === 0 || supply) shell(face, x, z + 1.19, 1.57);
        }
        if (!kiln && !wall)
          for (let j = 0; j < 3; j++) {
            const y = (high ? h * 0.66 : top - 4) + j * 0.66;
            frame.rod(face, [x - 2.36, z + 2.27, y], [x + 2.36, z + 2.53, y + 0.23], 0.39, c.edge);
          }
      }
      const band = high ? 3.07 : 1.88;
      frame.panel(face, 0, z + 0.46, l - 0.18, 1.98, top - band, top - 0.05, kiln ? c.ore : c.cap);
      frame.panel(face, 0, z + 0.47, l - 0.18, 1.94, 0, 1.7, c.pitch);
      if (!high && !supply) frame.panel(face, 0, z + 0.8, l - 0.05, 3.91, h - 1.54, h, c.edge);
      if (high || supply) {
        frame.panel(end, 0, edge + 0.48, w - 1.68, 1.1, -0.3, top, kiln ? c.face : c.cap);
        if (grove && supply) {
          for (let i = 0; i < 3; i++)
            frame.bow(
              end,
              [-5.6, edge + 1.24, 1.24 + i * 4],
              [1, edge + 1.62, 5 + i * 4],
              [5.6, edge + 1.24, 2 + i * 4],
              0.69,
              c.face,
            );
        }
        if (kiln && supply) {
          frame.panel(end, 0, edge + 0.56, w - 1.7, 1.7, h - 5.73, h, c.edge);
          frame.bow(end, [-3.1, edge + 1, h - 6], [0, edge + 2.15, h - 14], [3.1, edge + 1, h - 6], 0.46, c.edge);
        } else {
          for (const sign of [-1, 1]) {
            const x = sign * (w * 0.5 - 2.7);
            frame.panel(end, x, edge + 0.98, 3, 1.78, -0.21, h - 0.12, kiln ? c.ore : c.face);
            if (kiln) {
              for (let k = 3; k < h - 1; k += 8) frame.boss(end, x, edge + 1.74, k, 0.71, 0.25, c.cap);
            } else if (high)
              frame.bow(
                end,
                [x, edge + 1.08, 1],
                [-x * 0.6, edge + 1.1, h * 0.73],
                [x, edge + 1, h - 0.42],
                0.91,
                grove ? c.cap : c.edge,
                0.7,
              );
          }
          if (kiln) {
            frame.panel(end, 0, edge + 1, w - 0.8, 1.94, h * 0.5, h * 0.5 + 5, c.edge);
            for (const x of [-2.1, 0, 2.1]) {
              frame.rod(end, [x, edge + 1.08, h * 0.5 + 4.9], [x, edge + 1.08, h - 0.38], 0.81, c.ore, 0.84, 6);
              for (const y of [h * 0.5 + 6.4, h * 0.87])
                frame.panel(end, x, edge + 1.18, 1.85, 1.56, y, y + 1.11, c.cap);
            }
          } else if (!grove) shell(end, -1, edge + 0.33, 1.6);
        }
      }
    }
  }

  function bridge(d: RiftDeck) {
    const { halfLength: l, halfWidth: w, span, rise } = d;
    const p: Point = (u, v, h) => {
      const a = deckPoint(d, u, d.axis === 'y' ? -v : v);
      // Even an outer rail cap takes its bearing on the centreline.
      const centre = deckPoint(d, u);
      return lift(a.x, a.y, h + deckRise(d, centre.x, centre.y));
    };
    function abutment(side: number, sign: number) {
      // Work in heights above the bank, not the ramp. Keep every
      // attachment behind the span cut and below the true walking plane.
      const bank: Point = (x, z, y) => {
        const u = sign * (span + x);
        const upper = rise * (1 - x / (l - span));
        return p(u, side * (w - 3 + z), Math.min(-0.26, y - upper));
      };
      if (grove) {
        frame.bow(bank, [3, 1.24, 0.48], [39, 0.76, 19], [3, 0.74, 43], 1.75, c.face, 1.86, 8);
        frame.bow(bank, [4, 1.02, 39], [36, 0.83, 28], [58, 0.6, 0.75], 1.91, c.cap, 1.45, 8);
        frame.bow(bank, [5, 1, 41], [5, 1, 16], [48, 0.86, 0.38], 1.68, c.face, 1.76, 8);
        frame.bow(bank, [12, 1.87, 33], [34, 1.55, 11], [67, 0.9, 0.5], 0.76, c.edge, 0.46, 7);
        frame.bow(bank, [8, 1.44, 6], [16, 1.66, 10], [17, 1.45, 28], 0.79, c.ore, 0.27);
        for (let j = 0; j < 3; j++) {
          const a: Vertex = [43 - j * 5, 1.45, 4 + j],
            b: Vertex = [20 + j * 2, 1.57, 23 - j * 1.5];
          frame.rod(bank, a, b, 1.39, c.ore, 0.47);
          inlay.rod(bank, [a[0], 2.62, a[2]], [b[0], 2, b[2]], 0.32, c.signal, 0.13);
        }
      } else if (kiln) {
        for (const x of [2.17, 21]) {
          frame.panel(bank, x + 19, 1.27, 3.37, 1.77, 4, 38 - x * 0.44, c.ore, -19);
          frame.panel(bank, x, 1.13, 3.8, 2.21, 0, 45 - x * 0.48, c.ore);
          for (let k = 3; k < 39 - x * 0.43; k += 7) frame.boss(bank, x, 2.15, k, 0.93, 0.64, c.cap);
        }
        frame.panel(bank, 25, 0.77, 35, 1.88, 0.48, 8.64, c.pitch);
        for (let i = 0; i < 12; i++) {
          const x = 9.4 + i * 2.83;
          frame.panel(bank, x, 1.8, 1.02, 1.17, 1, 8.62, c.ore);
          inlay.panel(bank, x + 1.4, 1.69, 1.27, 0.21, 1.4, 2.5 + 0.83 * Math.sin(i * 2), c.signal);
        }
        for (const y of [1.19, 7.61]) frame.panel(bank, 25, 1.54, 35.5, 1.94, y - 0.7, y + 0.7, c.cap);
      } else {
        for (let j = 0; j < 8; j++) {
          const far = ((rise - 5.1 * (j + 1)) * (l - span)) / rise;
          frame.panel(bank, far * 0.5 + 0.11, 0.06, far, 0.91, j * 5.1, j * 5.1 + 4.91, j % 3 ? c.face : c.cap);
        }
        for (const x of [3, 21]) {
          frame.bow(bank, [x + 15, 1.14, 0.38], [x + 4, 1.08, 23], [x, 1.36, 45 - x * 0.48], 1.75, c.edge, 1.45);
          for (let j = 0; j < 3; j++)
            frame.rod(bank, [x + 2, 2.27, 20 + j * 0.91], [x + 10, 2.46, 19 + j * 0.91], 0.47, c.cap);
          shell(bank, x + 12, 1.1, 2.14);
        }
        frame.panel(bank, 3, 1.09, 5.6, 1.86, 0, 44, c.cap);
        frame.boss(bank, 5.3, 1.54, 6.66, 3.86, 1.31, c.edge, c.pitch, 12);
        shell(bank, 3, 1.1, 1.84);
      }
    }

    const step = s.unit / 2;
    for (let a = -l; a < l; a += step) {
      const b = a + step,
        mid = (a + b) / 2,
        arch = Math.abs(mid) < span;
      const base = (u: number) => (arch ? -d.thickness : (-rise * (l - Math.abs(u))) / (l - span) - 0.4);
      const lowA = base(a),
        lowB = base(b);
      // Half-cell subdivisions include the sample centres and both ramp
      // folds. A quarter turn also swaps the triangle diagonal in plan.
      for (let v = -w; v < w; v += step) {
        deck.quad(
          p(a, v, 0),
          p(a, v + step, 0),
          p(b, v + step, 0),
          p(b, v, 0),
          c.cap,
          1,
          a,
          v,
          step,
          d.axis === 'y',
        );
        if (arch)
          frame.quad(
            p(a, v, lowA),
            p(a, v + step, lowA),
            p(b, v + step, lowB),
            p(b, v, lowB),
            a % 16 ? c.pitch : c.cap,
            1,
            0,
            0,
            1,
            d.axis === 'y',
          );
        if (Math.abs(a) === span) {
          // Flush courses on the two abutments leave the full clear width
          // below the span. The side beacons sit inside the retaining wall.
          const band = (lo: number, hi: number, shade: number, batch = frame) =>
            batch.quad(p(a, v, lo), p(a, v + step, lo), p(a, v + step, hi), p(a, v, hi), shade);
          const end = Math.abs(v + step * 0.5) > w - 5;
          band(-rise - 0.4, 6.5 - rise, c.pitch);
          band(6.5 - rise, 8 - rise, end ? c.signal : c.ore, end ? inlay : frame);
          band(8 - rise, 32 - rise, end ? c.pitch : v % 12 ? c.face : c.cap);
          band(32 - rise, 34 - rise, end ? c.edge : c.pitch);
          band(34 - rise, 0, c.ore);
        }
      }
      for (const side of [-1, 1]) {
        const v = side * w;
        if (arch) {
          const signal = Math.abs(mid) < 5 || Math.abs(mid) > span - 5;
          frame.quad(p(a, v, lowA), p(a, v, -3), p(b, v, -3), p(b, v, lowB), c.pitch);
          (signal ? inlay : frame).quad(
            p(a, v, -3),
            p(a, v, -1.87),
            p(b, v, -1.87),
            p(b, v, -3),
            signal ? c.signal : c.ore,
          );
          frame.quad(p(a, v, -1.87), p(a, v, 0), p(b, v, 0), p(b, v, -1.87), c.cap);
        } else {
          const inside = v - side * 3;
          frame.quad(p(a, inside, lowA), p(a, inside, 0), p(b, inside, 0), p(b, inside, lowB), c.face);
          const depth = (h: number) => Math.max(h, -3.66);
          frame.quad(p(a, v, depth(lowA)), p(a, v, 0), p(b, v, 0), p(b, v, depth(lowB)), kiln ? c.edge : c.cap);
          frame.quad(
            p(a, v, depth(lowA)),
            p(a, inside, depth(lowA)),
            p(b, inside, depth(lowB)),
            p(b, v, depth(lowB)),
            c.pitch,
          );
        }
        if (a % 8 === 0) {
          frame.panel(p, a + 4, side * (w - 2), 8, 3.54, -0.25, 1.71, c.pitch);
          if (a % 24 === 0) inlay.panel(p, a + 4, side * (w - 2), 4.3, 1.5, 1.65, 1.79, c.signal);
        }
      }
    }

    const bays = 9,
      pitch = (l * 2 - 6) / bays;
    for (const side of [-1, 1]) {
      const v = side * (w - 2.8);
      for (let offset = 0; offset <= bays; offset++) {
        const a = -l + 3 + offset * pitch;
        const turn = offset % 2 ? 1 : -1;
        const next = a + pitch;
        const high = grove ? 15.5 + 0.87 * Math.sin(offset * 2.4) : kiln ? 15.4 : 16;
        // The taller illuminated pier replaces the ordinary span socket.
        const pierSocket = Math.abs(Math.abs(a) - span) < 2;
        if (!pierSocket && grove) {
          frame.rod(p, [a, v, 0], [a + turn * 1.26, v, high], 1.94, c.face, 1.14, 6);
          frame.rod(p, [a + turn, v, high - 5], [a + turn * 2.5, v, high + 1.58], 1.49, c.ore, 0.14, 5);
          inlay.rod(
            p,
            [a + turn, v - side * 1.37, high - 5],
            [a + turn * 2.41, v - side * 0.2, high + 1.5],
            0.4,
            c.core,
            0.028,
          );
        } else if (!pierSocket) {
          frame.panel(p, a, v, 3.18, 3.41, 0, high + 0.32, kiln ? c.ore : c.cap);
          if (kiln)
            for (const y of [4.31, 9, 13.6]) frame.boss(p, a, v + side * 1.57, y, 0.73, side * 0.75, c.cap);
          frame.panel(p, a, v, 3.7, 3.82, high - 0.8, high + 0.84, c.pitch);
          frame.panel(p, a, v, 3.24, 3.46, high + 0.86, high + 1.05, c.edge);
          for (const y of [2, 10.4, 11.6])
            frame.panel(p, a, v, 3.47, 3.65, y, y + 0.87, y === 2 ? c.pitch : c.edge);
        }
        if (next > l) continue;
        if (grove) {
          const node: Vertex = [a + pitch * 0.5, v - side * 0.53, 13 + turn * 1.85];
          frame.rod(p, [a + turn * 1.26, v, high - 0.5], node, 1.46, c.cap, 1.1, 6);
          frame.rod(
            p,
            node,
            [next - turn * 1.26, v, 15.5 + 0.87 * Math.sin((offset + 1) * 2.4) - 0.5],
            1.1,
            c.cap,
            1.46,
            6,
          );
          frame.rod(p, [a, v, 1], node, 1.12, c.ore, 0.4);
          frame.rod(p, [next, v, 1], node, 1.19, c.face, 0.46);
          inlay.rod(p, [a, v - side, high - 0.94], [node[0], node[1] - side, node[2]], 0.16, c.signal, 0.06);
        } else if (kiln) {
          frame.panel(p, a + pitch * 0.5, v, pitch, 1.75, 13.9, 15.6, c.cap);
          frame.panel(p, a + pitch * 0.5, v, pitch, 1.42, 5.8, 6.72, c.cap);
          frame.panel(p, a + pitch * 0.5 - turn * 12, v, 1.7, 1.11, 1.15, 14, c.ore, turn * 24);
          for (let k = 0; k < 3; k++) frame.panel(p, a + 4 + k * 2.86, v, 1.3, 1.84, 13.89, 15.63, c.pitch, 1.14);
        } else {
          // Double rope lifeline between the old stanchions, with a sag
          // rather than a solid plank rising into the player's sight line.
          for (const y of [8, 14.5]) {
            const at = (t: number): Vertex => [a + pitch * t, v, y - (4.46 + turn * 0.45) * 4 * t * (1 - t)];
            for (let k = 0; k < 4; k++) frame.rod(p, at(k / 4), at((k + 1) / 4), y === 8 ? 0.45 : 0.6, c.edge);
          }
        }
      }
      for (const sign of [-1, 1]) {
        abutment(side, sign);
        const u = sign * span;
        frame.panel(p, u, v, 4.16, 4.2, 0, 12.7, c.pitch);
        if (grove) {
          frame.rod(p, [u, v, 11], [u + sign * 2.6, v, 18.88], 2.5, c.ore, 0.16, 6);
          inlay.rod(p, [u, v - side * 2.1, 12], [u + sign * 2.57, v - side * 0.16, 18.8], 0.55, c.core, 0.07);
        } else {
          inlay.panel(p, u, v, 3.5, 3.62, 12.7, 17.3, c.signal);
          frame.panel(p, u, v, 4.3, 4.26, 17.3, 18.2, c.pitch);
          frame.panel(p, u, v, 3.4, 3.4, 18.2, 18.8, c.edge);
          for (const k of [-1, 1]) frame.panel(p, u + k * 1.29, v, 0.31, 3.91, 12.65, 17.32, c.ore);
        }
      }
    }
  }

  s.structures.forEach(block);
  s.decks.forEach(bridge);
  const meshes: T.Mesh[] = [];
  if (frame.positions.length) meshes.push(frame.mesh('facilities', profile));
  if (separateLoad && cargo.positions.length) meshes.push(cargo.mesh('cargo', profile));
  if (deck.positions.length) meshes.push(deck.mesh('crossing', profile));
  if (inlay.positions.length) meshes.push(inlay.mesh('thresholds', profile, true));
  return meshes;
}
