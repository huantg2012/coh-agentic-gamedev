import * as T from 'three';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
import { grain } from './patina';

export type Vertex = [number, number, number];
export type Point = (along: number, across: number, height: number) => Vertex;
type Profile = RiftSurface['districts']['archetype'];

export const finishes = {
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

type Front = Pick<NonNullable<RiftSurface['weather']>, 'sky' | 'intensity' | 'wind'>;
type Shelter = { bounds: T.Vector4; outer: T.Vector2 };
type Coating = { weather?: T.Vector4 };
const coatings = new WeakMap<T.Material, Coating>();

/** Opt in once per live construction. A material owns its weather uniform, so
 * two previews, a static exhibit and a live trip can share shader programs
 * without sharing the phase of a storm. Only the uniform changes on the clock. */
export function bindStructureWeather(meshes: readonly T.Mesh[]) {
  const values: T.Vector4[] = [];
  for (const { material } of meshes) {
    if (Array.isArray(material)) continue;
    const coat = coatings.get(material);
    if (!coat) continue;
    if (!coat.weather) {
      coat.weather = new T.Vector4(0, 0, 0, 0);
      material.needsUpdate = true;
    }
    values.push(coat.weather);
  }
  return (front?: Front) => {
    const sky = front?.sky;
    const amount = front ? Math.min(1, Math.max(0, front.intensity * 0.01)) : 0;
    const rain = sky === 'rain' ? amount : 0;
    const snow = sky === 'snow' ? amount : 0;
    const ash = sky === 'ash' ? amount : 0;
    const wind = front ? front.wind * 0.01 : 0;
    for (const v of values) v.set(rain, snow, ash, wind);
  };
}

// Project the plan footprints onto posts, low windows and cargo at the
// vertex stage. Each roof or railing exempts its own interval of the indexed
// batch, regardless of the slope below it. Preserve the archived UVs and
// topology. A little drifting material can settle at the exposed lip.
const shelterMask = /* glsl */ `
  skyAccess = 1.;
  #if SHELTERS > 0
    for (int i = 0; i < SHELTERS; ++i) {
      vec2 outside = abs(position.xz - canopy[i].xy) - canopy[i].zw;
      bool ownsTop = float(gl_VertexID) >= outerSpan[i].x && float(gl_VertexID) < outerSpan[i].y;
      if (!ownsTop) skyAccess = min(skyAccess, smoothstep(-7., 5., max(outside.x, outside.y)));
    }
  #endif
`;

// The geometric normal already faces the visible side of the sheet. Never
// use abs(normal.y) here: a ceiling viewed from below must stay dry.
const deposition = /* glsl */ `
  float waterFilm = 0.;
  if (skyAccess > 0. && dot(siteWeather.xyz, vec3(1.)) > 0.) {
    vec3 outward = normal * mat3(viewMatrix);
    float openTop = skyAccess * smoothstep(.23, .94, outward.y);
    // Pigment and pooling follow fixed seams. Gusts bias the lee side;
    // the grain itself never slides with the front or the camera.
    float furrow = clamp(.45 - tooth * 2.5 + .21 * grainlet, 0., 1.);
    float bank = stain * .66 + furrow * .34 + pore * .38 + .17 * siteWeather.w * outward.x;
    float drift = smoothstep(.30, .75, bank);
    if (siteWeather.x > 0.) {
      waterFilm = openTop * siteWeather.x * (.64 + .36 * drift);
      diffuseColor.rgb *= vec3(1.) - vec3(.33, .39, .42) * waterFilm;
      roughnessFactor = mix(roughnessFactor, .21 + .19 * (1. - drift), waterFilm);
    } else {
      float powder = siteWeather.y + siteWeather.z;
      float packedDust = powder * openTop * (.12 + .81 * smoothstep(.43 - .18 * powder, .79, bank));
      #ifdef CROSSING
        // Powder is scuffed through on the walking line. The crystal vein
        // and the steel wheel tracks shed more powder than the seams.
        float verge = smoothstep(6., 25., rim + (stain - .5) * 11.);
        packedDust *= mix(.37, .94, verge);
        #ifdef ROOT
          packedDust *= 1. - .65 * max(vein, .7 * stone);
        #elif defined(FOUNDRY)
          packedDust *= 1. - .62 * steel;
        #endif
      #endif
      vec3 frost = vec3(.42, .53, .59) + diffuseColor.rgb * .49;
      vec3 cinders = vec3(.25, .213, .166) + diffuseColor.rgb * .54;
      vec3 dust = siteWeather.z > 0. ? cinders : frost;
      diffuseColor.rgb = mix(diffuseColor.rgb, dust * (.81 + .29 * drift + .15 * grainlet), packedDust);
      roughnessFactor = mix(roughnessFactor, .94, packedDust);
      metalnessFactor *= 1. - packedDust;
    }
  }
`;

// There is no cubemap in the field. Add a broad reflection of the sky
// along the wind on top of the direct light's real specular lobe. Keep it
// proportional to the available light, with no emission in dark interiors.
const wetSheen = /* glsl */ `
  if (waterFilm > 0.) {
    vec3 incoming = isOrthographic ? vec3(0., 0., -1.) : -normalize(vViewPosition);
    vec3 r = reflect(incoming, normal) * mat3(viewMatrix);
    vec3 direction = normalize(vec3(-.46 + .58 * siteWeather.w, .6, -.73));
    float glancing = 1. - clamp(dot(-incoming, normal), 0., 1.);
    float flash = pow(max(0., dot(r, direction)), 6.);
    vec3 incident = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    float available = min(.36, dot(incident, vec3(.33, .54, .13)));
    reflectedLight.indirectSpecular += vec3(.78, .92, 1.) * available * waterFilm
      * (.14 + .86 * flash) * (.46 + 2.9 * glancing * glancing);
  }
`;

function finish(profile: Profile, crossing: boolean, shelters: readonly Shelter[]) {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.84,
    metalness: profile === 'ridge' ? 0.31 : 0.055,
  });
  m.name = 'rift/' + profile + (crossing ? '/tread' : '/frame');
  const coat: Coating = {};
  coatings.set(m, coat);
  m.customProgramCacheKey = () => (coat.weather ? m.name + '/weather/' + shelters.length : m.name);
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
    if (!coat.weather) return;
    shader.uniforms.siteWeather = { value: coat.weather };
    shader.uniforms.canopy = { value: shelters.map((s) => s.bounds) };
    shader.uniforms.outerSpan = { value: shelters.map((s) => s.outer) };
    shader.vertexShader =
      '#define SHELTERS ' + shelters.length + '\n' +
      /* glsl */ `
      varying float skyAccess;
      #if SHELTERS > 0
        uniform vec4 canopy[SHELTERS];
        uniform vec2 outerSpan[SHELTERS];
      #endif
      ` +
      shader.vertexShader.replace('#include <project_vertex>', shelterMask + '\n#include <project_vertex>');
    shader.fragmentShader =
      'uniform vec4 siteWeather; varying float skyAccess;\n' +
      shader.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n' + deposition)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + wetSheen);
  };
  return m;
}

// Leave the wear band at the perimeter of a continuous sheet. Reserve a
// quarter of the UV interval for each end cell so a long roof doesn't
// magnify a narrow scuff into a metre-wide streak.
const sheetUV = (i: number, count: number) =>
  i === 0 ? 0 : i === count ? 1 : 0.25 + (0.5 * i) / count;

/** In the original board's UV space cut at terrain sample centres, then at
 * x + z = n * unit inside each bent cell. Project each new corner through
 * the same local frame as the original board, including rotated windows. */
function sillFaces(point: (u: number, v: number) => Vertex, unit: number) {
  const at = (u: number, v: number) => ({ u, v, p: point(u, v) });
  type Face = ReturnType<typeof at>[];
  function split(face: Face, project: (p: Vertex) => number) {
    const parts: Face[] = [];
    const coords = face.map(a => project(a.p));
    const start = Math.floor(Math.min(...coords) / unit) + 1, end = Math.max(...coords);
    for (let edge = start * unit; edge < end - 1e-8; edge += unit) {
      const left: Face = [], right: Face = [];
      let a = face[face.length - 1]!;
      for (const b of face) {
        const x = project(a.p) - edge, y = project(b.p) - edge;
        if (x * y < 0 && Math.min(Math.abs(x), Math.abs(y)) > 1e-8) {
          const t = x / (x - y);
          const q = at(a.u + t * (b.u - a.u), a.v + t * (b.v - a.v));
          left.push(q);
          right.push(q);
        }
        if (y <= 1e-8) left.push(b);
        if (y >= -1e-8) right.push(b);
        a = b;
      }
      if (left.length >= 3) parts.push(left);
      face = right;
    }
    parts.push(face);
    return parts;
  }
  const a = at(0, 0), b = at(0, 1), c = at(1, 1), d = at(1, 0);
  const cells = split([a, b, c, d], p => p[0] - unit / 2)
    .flatMap(row => split(row, p => p[2] - unit / 2));
  const y = a.p[1], du = d.p[1] - y, dv = b.p[1] - y;
  if (cells.every(f => f.every(q => Math.abs(q.p[1] - y - q.u * du - q.v * dv) < 1e-7))) return;
  return cells.flatMap(f => Math.abs(f[0]!.p[1] + f[2]!.p[1] - f[1]!.p[1] - f[3]!.p[1]) < 1e-7
    ? [f] : split(f, p => p[0] + p[2]));
}

export class Parts {
  positions: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  private color = new T.Color();
  private shelters: Shelter[] = [];

  shelter(start: number, x: number, z: number, halfX: number, halfZ: number) {
    this.shelters.push({
      bounds: new T.Vector4(x, z, halfX, halfZ),
      outer: new T.Vector2(start / 3, this.positions.length / 3),
    });
  }

  /** A tessellated skin follows terrain without wearing at every subdivision. */
  sheet(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    shade: number,
    column: number,
    columns: number,
    row = 0,
    rows = 1,
    gain = 1,
    flip = false,
  ) {
    const u = sheetUV(column, columns), v = sheetUV(row, rows);
    this.quad(a, b, c, d, shade, gain, u, v, sheetUV(column + 1, columns) - u, flip, sheetUV(row + 1, rows) - v);
  }

  quad(
    a: Vertex,
    b: Vertex,
    c: Vertex,
    d: Vertex,
    shade: number,
    gain = 1,
    u = 0,
    v = 0,
    width = 1,
    flip = false,
    height = width,
  ) {
    const i = this.positions.length / 3;
    this.positions.push(...a, ...b, ...c, ...d);
    if (width === 1 && height === 1) {
      // Reserve positive U tile 2 for brick and 4 for vertical timber.
      // Deck UVs already carry true distances and use a separate shader.
      if (shade === finishes.ridge.face) u += 2;
      else if (
        Math.max(Math.abs(b[1] - a[1]), Math.abs(d[1] - a[1])) >
        Math.max(Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]), Math.abs(d[0] - a[0]) + Math.abs(d[2] - a[2]))
      )
        u += 4;
    }
    this.uv.push(u, v, u, v + height, u + width, v + height, u + width, v);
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
  /** Only the long courses of a low sill. Preserve the six original faces
   * on a plane and never close a cut inside a board with an extra end cap. */
  sill(p: Point, z: number, width: number, depth: number, base: number, top: number, shade: number, unit: number) {
    const faces = sillFaces((u, v) => p((u - 0.5) * width, z + (v - 0.5) * depth, base), unit);
    if (!faces) return this.panel(p, 0, z, width, depth, base, top, shade);
    const height = top - base;
    const upper = ([x, y, z]: Vertex): Vertex => [x, y + height, z];
    for (const face of faces) {
      for (const cap of [true, false]) {
        const first = this.positions.length / 3;
        const { r, g, b } = this.color.set(shade).multiplyScalar(cap ? 1.13 : 0.6);
        for (const q of face) {
          this.positions.push(...(cap ? upper(q.p) : q.p));
          this.colors.push(r, g, b);
          this.uv.push(q.u, cap ? q.v : 1 - q.v);
        }
        for (let j = 2; j < face.length; j++) {
          if (cap) this.index.push(first, first + j - 1, first + j);
          else this.index.push(first, first + j, first + j - 1);
        }
      }
      let end = face[face.length - 1]!;
      for (const start of face) {
        const a = start.p, b = end.p;
        if (start.v === end.v && (start.v === 0 || start.v === 1)) {
          this.quad(a, upper(a), upper(b), b, shade, start.v ? 0.93 : 0.86,
            start.v ? 1 - start.u : start.u, 0, Math.abs(start.u - end.u), false, 1);
        } else if (start.u === end.u && (start.u === 0 || start.u === 1)) {
          const w = Math.abs(start.v - end.v);
          // quad assigns the upright timber UV tile itself on an uncut end.
          const tile = w < 1 && height > depth ? 4 : 0;
          this.quad(a, upper(a), upper(b), b, shade, start.u ? 1 : 0.8,
            tile + (start.u ? start.v : 1 - start.v), 0, w, false, 1);
        }
        end = start;
      }
    }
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
      : finish(profile, name === 'crossing', this.shelters);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = 'rift/' + name;
    mesh.castShadow = mesh.receiveShadow = !lit;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }
}
