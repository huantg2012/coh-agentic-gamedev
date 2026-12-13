import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { inlayGeometry, inlayMaterial } from './inlay';
import { grain } from './patina';

type XYZ = [number, number, number];
export type Finish = 'stone' | 'iron' | 'spar' | 'distance' | 'wheel' | 'fern' | 'shingle';
export interface FordPart {
  geometry: T.BufferGeometry;
  material: T.Material;
  finish: Finish;
}
export interface FordModel {
  id: string;
  label: string;
  parts: FordPart[];
  animated: boolean;
  distant: boolean;
}
const ivory = 0xe7d7b1,
  rust = 0x8b4d2a,
  iron = 0x433939,
  oxide = 0x53666a,
  coal = 0x24282b;
const tau = 2 * Math.PI;
const Y = new T.Vector3(0, 1, 0);
const at = (a: XYZ) => new T.Vector3(...a);

// Pigment and wear live in object space. The station beyond the forest has its own
// fog ceiling; it cannot lighten the playable terrain or disclose actors.
function finish(kind: Finish, time: T.Uniform<number>) {
  if (kind === 'spar') return inlayMaterial();
  const distant = kind === 'distance' || kind === 'wheel';
  const metal = kind === 'iron' || kind === 'wheel';
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    metalness: metal ? 0.55 : 0.08,
    roughness: metal ? 0.41 : 0.77,
  });
  m.customProgramCacheKey = () => 'ford-' + kind;
  m.onBeforeCompile = (s) => {
    s.uniforms.fordTime = time;
    s.vertexShader =
      'uniform float fordTime;varying vec3 vFord;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vFord=position;
      ${
        kind === 'fern'
          ? `
        float phase=0.;
        #ifdef USE_INSTANCING
          phase=dot(instanceMatrix[3].xz,vec2(.047,-.031));
        #endif
        transformed.xz+=vec2(1.,.24)*(.93*sin(fordTime*1.36-phase)+.24*cos(fordTime*3.11+position.x))*
          smoothstep(.05,8.,position.y);`
          : ''
      }
      ${
        kind === 'wheel'
          ? `
        vec2 pivot=vec2(0.,119.);
        float turn=fordTime*.16+.045*sin(fordTime*1.8);
        mat2 rot=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
        transformed.xy=pivot+rot*(position.xy-pivot);
        vNormal=normalMatrix*vec3(rot*normal.xy,normal.z);
        #ifdef USE_INSTANCING
          vNormal=normalMatrix*mat3(instanceMatrix)*vec3(rot*normal.xy,normal.z);
        #endif`
          : ''
      }
      `,
      );
    s.fragmentShader =
      'varying vec3 vFord;\n' +
      grain +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 p=vFord.xy+vFord.z*vec2(.73,.29);
      float broad=noise2(p*vec2(.44,.12));
      float fine=noise2(p*2.5);
      float cut=mix(.5,noise2(p*9.32),1.-smoothstep(.035,.14,length(fwidth(p))));
      float wear=(broad*.44+fine*.33+cut*.23);
      diffuseColor.rgb*=.44+.92*wear;
      ${metal ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.097,.033),.73*smoothstep(.53,.76,wear));' : ''}
      ${
        distant
          ? `
        // Tide marks follow elevation. Long rivulets, salt, mortar losses
        // and pea-sized pits are attached to the stones or the turning rim.
        vec2 wall=vec2(vFord.x-.67*vFord.z,vFord.y);
        float wash=noise2(wall*vec2(.066,.024)+broad*.27);
        float drip=noise2(wall*vec2(.41,.026)+vec2(.28*wash,.63*broad));
        float patina=smoothstep(.51,.77,drip*.55+wash*.31+wear*.28);
        float pitted=smoothstep(.52,.8,.48*broad+.23*cut+.29*fine);
        float line=wall.y-72.-6.*wash-2.*wear;
        float brine=(1.-smoothstep(.1,2.7,abs(line)))*(.29+.71*pitted);
        float dark=1.-smoothstep(-21.,18.,line);
        vec3 salt=vec3(.24,.25,.21);
        bool copper=diffuseColor.r>1.27*diffuseColor.b;
        vec3 oxide=copper ? vec3(.031,.118,.102) : vec3(.104,.042,.023);
        diffuseColor.rgb*=.48+.81*wash+.47*drip;
        diffuseColor.rgb=mix(diffuseColor.rgb,oxide,.76*patina);
        diffuseColor.rgb*=1.-.72*pitted;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.026,.026),.72*dark);
        diffuseColor.rgb+=salt*(brine+.49*smoothstep(.66,.87,.39*fine+.36*broad+.25*drip));
      `
          : ''
      }
      ${
        kind === 'stone'
          ? `
        float flakes=noise2(p*vec2(1.79,.48)+.67*fine);
        float chalk=smoothstep(.56,.8,wear+.078*flakes);
        float spall=smoothstep(.68,.83,.49*flakes+.36*fine+.15*cut);
        float run=noise2(p*vec2(2.44,.096));
        float tideLine=abs(vFord.y-9.3-.55*fine-1.2*broad);
        vec3 rustStain=vec3(.133,.048,.021);
        diffuseColor.rgb*=.53+.62*flakes;
        diffuseColor.rgb+=vec3(.109,.091,.068)*chalk;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.04,.039),.82*spall);
        diffuseColor.rgb=mix(diffuseColor.rgb,rustStain,.65*smoothstep(.47,.83,run*wear*1.54));
        diffuseColor.rgb*=.26+.74*smoothstep(.23,13.,vFord.y);
        diffuseColor.rgb+=vec3(.12,.102,.093)*(1.-smoothstep(0.,.45,tideLine))*flakes;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.066,.083,.036),.69*smoothstep(.62,.82,broad)*(1.-smoothstep(4.,15.,vFord.y)));`
          : ''
      }
      ${kind === 'fern' ? 'diffuseColor.rgb*=.44+.66*smoothstep(0.,8.,vFord.y);' : ''}
      ${
        kind === 'shingle'
          ? `
        vec2 bed=vFord.xz*vec2(.37,1.34);
        float mineral=noise2(bed+vec2(broad,fine*.17));
        float etch=abs(noise2(bed*vec2(1.1,1.83)+.26*mineral)-.48);
        diffuseColor.rgb*=.48+.56*mineral;
        diffuseColor.rgb*=.43+.57*smoothstep(.004,.044,etch+.021*fine);
        diffuseColor.rgb+=vec3(.063,.057,.043)*smoothstep(.59,.77,wear);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.046,.054,.03),.71*smoothstep(.6,.92,broad));
      `
          : ''
      }
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.34*(wear-.5)${kind === 'shingle' ? '- .34*step(.38,broad)' : ''},.18,.94);`,
        );
    if (distant)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <fog_fragment>',
        `
      #ifdef USE_FOG
        float falloff=1.-exp(-min(1.83,fogDensity*fogDensity*vFogDepth*vFogDepth));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,falloff);
      #endif`,
      );
  };
  return m;
}

// All submeshes that share a finish are welded into one draw per spatial batch.
class Builder {
  pieces = new Map<Finish, T.BufferGeometry[]>();
  put(
    kind: Finish,
    source: T.BufferGeometry,
    pos: XYZ,
    size: XYZ,
    tint: number,
    rot: T.Quaternion | XYZ = [0, 0, 0],
  ) {
    const q = rot instanceof T.Quaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot));
    const g = source.index ? source.toNonIndexed() : source;
    if (g !== source) source.dispose();
    g.applyMatrix4(new T.Matrix4().compose(at(pos), q, at(size)));
    const n = g.attributes.position!.count;
    if (!g.getAttribute('uv')) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.getAttribute('color')) {
      const col = new T.Color(tint),
        array = new Float32Array(3 * n);
      for (let i = 0; i < n; i++) col.toArray(array, i * 3);
      g.setAttribute('color', new T.BufferAttribute(array, 3));
    }
    if (!this.pieces.has(kind)) this.pieces.set(kind, []);
    this.pieces.get(kind)!.push(g);
  }
  box(kind: Finish, pos: XYZ, size: XYZ, color: number, rot?: XYZ) {
    this.put(kind, new T.BoxGeometry(), pos, size, color, rot);
  }
  beam(kind: Finish, a: XYZ, b: XYZ, r: number, c: number, sides = 7, taper = 1) {
    const axis = at(b).sub(at(a));
    this.put(
      kind,
      new T.CylinderGeometry(taper, 1, 1, sides),
      at(a).lerp(at(b), 0.5).toArray(),
      [r, axis.length(), r],
      c,
      new T.Quaternion().setFromUnitVectors(Y, axis.normalize()),
    );
  }
  ring(kind: Finish, p: XYZ, r: number, w: number, c: number, rot: XYZ = [0, 0, 0]) {
    this.put(kind, new T.TorusGeometry(r, w, 6, 22), p, [1, 1, 1], c, rot);
  }
  crystal(a: XYZ, b: XYZ, r: number, seed: number) {
    const axis = at(b).sub(at(a));
    this.put(
      'spar',
      inlayGeometry(seed),
      a,
      [r, axis.length(), r * 0.87],
      0xffffff,
      new T.Quaternion()
        .setFromUnitVectors(Y, axis.normalize())
        .multiply(new T.Quaternion().setFromAxisAngle(Y, seed * 2.4)),
    );
  }
  strand(path: XYZ[], radius: number, tint: number, segments = 9) {
    const line = new T.CatmullRomCurve3(path.map(at));
    const g = new T.TubeGeometry(line, segments, radius, 5);
    const p = g.getAttribute('position');
    const q = new T.Vector3();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        centre = line.getPointAt(t);
      const scale =
        (0.21 + 0.79 * Math.pow(Math.sin(t * Math.PI), 0.53)) * (0.94 + 0.13 * Math.sin(12 * t + radius));
      for (let j = 0; j <= 5; j++) {
        const k = i * 6 + j;
        q.fromBufferAttribute(p, k).sub(centre).multiplyScalar(scale);
        q.y *= 0.72;
        q.add(centre);
        p.setXYZ(k, q.x, q.y, q.z);
      }
    }
    g.computeVertexNormals();
    this.put('shingle', g, [0, 0, 0], [1, 1, 1], tint);
  }
  build(id: string, label: string, materials: Map<Finish, T.Material>, time: T.Uniform<number>): FordModel {
    const parts: FordPart[] = [];
    for (const [key, list] of this.pieces) {
      const geometry = mergeGeometries(list);
      if (!geometry) throw new Error('无法合并林床景物 ' + id);
      geometry.name = label + ' / ' + key;
      for (const piece of list) piece.dispose();
      if (!materials.has(key)) materials.set(key, finish(key, time));
      parts.push({ finish: key, geometry, material: materials.get(key)! });
    }
    return {
      id,
      label,
      parts,
      distant: this.pieces.has('distance'),
      animated: this.pieces.has('wheel') || this.pieces.has('fern'),
    };
  }
}

// The ruler breaks along the same oblique joint as the stone behind it.
function gauge(broken: boolean) {
  const b = new Builder(),
    height = broken ? 28 : 49;
  const core = new T.BoxGeometry(13, height, 10.8, 9, 27, 7),
    p = core.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = p.getY(i) + height * 0.5;
    const bevel = Math.max(0, 1.87 - Math.hypot(6.5 - Math.abs(x), 5.4 - Math.abs(z)));
    const cut = Math.max(0, 1 - Math.abs(y - 21 - x * 1.19) / 4.5) * Math.max(0, z / 5.4);
    const pit = 0.1 * Math.sin(8 * x + 41 * y + 7 * z) + 0.14 * Math.cos(y * 0.92 + x * 1.73);
    const top = Math.pow(y / height, 7) * (broken ? 3.4 : 1.2);
    p.setXYZ(
      i,
      x + Math.sign(x) * (pit - 0.43 * bevel) - cut * 0.71,
      p.getY(i) - top * (1 + 0.56 * Math.cos(x + z) + 0.085 * x),
      z + Math.sign(z) * (pit - 0.5 * bevel) - cut * 2.36,
    );
  }
  core.computeVertexNormals();
  b.put('stone', core, [0, height * 0.5 - 0.75, 0], [1, 1, 1], 0x888375);
  for (const y of [2, 6.5, ...(broken ? [] : [42])]) {
    b.box('iron', [0, y, 0], [13.37, 1.27, 11.07], iron);
    b.box('iron', [0, y + 0.42, 0], [13.51, 0.14, 11.21], rust);
  }
  for (let i = 0; i < (broken ? 9 : 22); i++) {
    const y = 1.25 + 2 * i;
    if (i >= 8 && i <= 12) continue;
    b.box('stone', [1.73, y, 5.56], [3.13, 1.99, 0.58], ivory);
    b.box('stone', [2.44 - (i % 2) * 0.41, y, 5.876], [1.57 + (i % 2) * 0.82, 0.35, 0.079], coal);
    if (i % 3 === 0) b.beam('iron', [0.54, y, 5.75], [0.54, y, 6.04], 0.17, iron);
    b.box('stone', [4.16, y, 5.31], [0.97, 1.98, 0.48], 0xaa4123);
  }
  b.box('iron', [-3.39, 13, 5.51], [4.43, 5.12, 0.96], iron);
  for (const j of [-1, 1])
    for (const k of [-1, 1])
      b.beam(
        'iron',
        [-3.39 + 1.52 * j, 13 + 1.87 * k, 5.93],
        [-3.39 + 1.52 * j, 13 + 1.87 * k, 6.31],
        0.31,
        rust,
        6,
      );
  b.ring('iron', [-3.39, 13, 6.78], 1.42, 0.44, rust, [0, 1.57, 0]);
  b.ring('iron', [-3.39, 10.2, 7.79], 2.19, 0.39, 0x794329, [-0.18, 0.12, 0]);
  b.crystal([0.02, 18.11, 3.07], [7.93, 29.23, 7.58], 1.94, 1);
  b.crystal([-0.98, 17.93, 3.92], [3.36, 23.21, 8.03], 1.04, 2);
  b.crystal([2.29, 21.98, 3.54], [5.97, 27.46, 8.36], 0.86, 4);
  b.crystal([4.34, 22.89, 2.64], [8.32, 26.77, 4.36], 0.91, 5);
  // The broken measuring scale shares the same embedded mineral seam as
  // the fibre banks. Leave the cast-iron ring and upper marks uncovered.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const opening = j * 0.46,
        bend = Math.sin(j * 7.6);
      b.strand(
        [
          [side * (9.2 + 2.3 * bend), -0.8, 3.51 + 1.67 * j],
          [side * (5.8 + opening), 2.83, 5.1 + opening],
          [side * (5.76 + 0.81 * bend), 6.78 + j * 0.64, 4.73 + opening],
          [side * (6.23 + 0.38 * bend), 13.27, 3.4 + opening],
          [side * (5.5 - 0.54 * j), 17.6 + 3 * side, 4.1 + opening],
          [side * 1.73, 20 + 1.9 * side, 4.63],
        ],
        j % 2 ? 0.41 : 0.92,
        j === 2 ? 0x948570 : 0x4b473e,
        14,
      );
    }
  }
  for (let i = 0; i < 25; i++) {
    const x = i * 0.384 - 3.03,
      side = i % 2 ? 1 : -1,
      y = 20.1 + x * 1.19 + side * (1.81 + 0.74 * Math.sin(i * 5));
    if (y > height - 3) continue;
    b.put(
      'stone',
      new T.DodecahedronGeometry(),
      [x, y, 4.48],
      [0.78 + Math.abs(Math.sin(i)), 0.68, 0.82 + 0.47 * Math.cos(i)],
      i % 3 ? 0x655c4c : 0xbca781,
      [0.3, i, 0.87],
    );
  }
  if (broken)
    for (const x of [-4.1, -2.86, 3])
      b.beam('iron', [x, 19, -1], [x - 0.47, 27.8 + 1.92 * Math.sin(x), -1.76], 0.19, rust);
  return b;
}

// Each course springs from a pier and converges on the centre of the span.
// The fracture terminates the masonry, the facing, and the parapet together.
function hangingLine(b: Builder, start: XYZ, end: XYZ, slack: number, radius: number, tint: number) {
  const p = at(start),
    q = at(end);
  let last = start;
  for (let i = 1; i <= 9; i++) {
    const t = i / 9;
    const dot = p.clone().lerp(q, t);
    dot.y -= slack * 4 * t * (1 - t);
    dot.z += Math.sin(Math.PI * t) * 1.8;
    const next = dot.toArray();
    b.beam('distance', last, next, radius, tint, 4);
    last = next;
  }
}

function arcade(breach: boolean) {
  const b = new Builder(),
    k = 'distance';
  const course = (side: number, i: number, wall: boolean) => {
    const geo = new T.BoxGeometry(2, 2, wall ? 24 : 29.2),
      p = geo.getAttribute('position');
    const da = Math.PI / 20;
    for (let v = 0; v < p.count; v++) {
      const a = da * (i + (p.getY(v) + 1) * 0.5) + (wall ? 0 : -0.002 * p.getY(v));
      const r = wall ? 78 : p.getX(v) > 0 ? 83 : 64.5 + (i === 9 ? -3 : 1.57 * Math.sin(6.92 * i + side));
      const x = side * Math.cos(a) * r;
      const y = wall && p.getX(v) > 0 ? 181.3 : 100 + Math.sin(a) * r;
      p.setXYZ(v, x, y, p.getZ(v) * (wall ? 1 : 1 + 0.042 * Math.sin(4 * i + side)));
    }
    geo.computeVertexNormals();
    b.put(k, geo, [0, 0, 0], [1, 1, 1], wall ? 0x4e595c : i % 3 === 1 ? 0x929386 : 0x707c7b);
  };
  for (const side of [-1, 1]) {
    const x = side * 74,
      collapsed = breach && side > 0;
    b.box(k, [x, 2, 0], [19.3, 204, 28], 0x4b5a5e);
    b.box(k, [x, 8, 0], [23, 112, 32], 0x3c4e56);
    b.box(k, [x, 76, 13.8], [11, 45, 1.5], 0x3a4346);
    for (const [h, w, d] of [
      [34, 29, 38],
      [61, 25, 35],
      [95, 22, 32],
      [101, 26, 34],
      [173, 25, 32],
    ] as const) {
      if (collapsed && h > 101) continue;
      b.box(k, [x, h, 0], [w, 4.4, d], 0x7b827f);
      b.box(k, [x, h - 3.6, 0], [w - 3, 2.83, d - 3], 0x454f52);
    }
    if (collapsed) {
      for (let i = -2; i < 3; i++) {
        const rise = 107 + 4 * Math.cos(i * 4.8);
        b.box(k, [x + 3.67 * i, rise, 0], [3.8, 9.8, 25], i % 2 ? 0x505a59 : 0x77786d, [0, 0, i * 0.083]);
        b.beam(
          k,
          [x + 3 * i, 102, 7],
          [x + 4.51 * i, 131 + 7 * Math.sin(i * 3.85), 7 - i * 1.91],
          0.72,
          iron,
          5,
        );
      }
      hangingLine(b, [x - 7, 119, 9], [x + 5, 103, 16], 23, 0.48, iron);
      b.crystal([x - 5, 101, -4], [x - 19, 128, -2], 3.2, 31);
      b.crystal([x + 2, 102, -6], [x - 9, 120, -6], 2.51, 32);
      continue;
    }
    b.box(k, [x, 141, 0], [19.3, 80, 28], 0x59666b);
    b.beam(k, [x + side * 7, 49, 15], [x + side * 7, 183, 15], 1.84, iron);
    for (let j = 0; j < 8; j++)
      b.beam(k, [x + side * 7, 56 + j * 17, 15], [x + side * 7, 58 + j * 17, 15], 2.69, rust);
    const count = breach ? 6 : 10;
    for (let j = 0; j < 4; j++) {
      const start = side * (61 + Math.sin(j * 4.5) * 4);
      const top = 100 + Math.sqrt(64.5 ** 2 - start ** 2) + 7;
      const end = 95 - j * 7 + 3 * Math.sin(j * 1.42);
      hangingLine(
        b,
        [start, top, 11 - j * 4],
        [start + side * 7.7, end, 15 - j * 4],
        16.7 + 4.68 * j,
        0.62 - j * 0.074,
        j % 2 ? 0x79755f : 0x333634,
      );
    }
    for (let i = 0; i < count; i++) {
      course(side, i, true);
      course(side, i, false);
    }
    const reach = breach ? 42 : 0,
      pieces = breach ? 5 : 10;
    const length = (84 - reach) / pieces;
    for (let i = 0; i < pieces; i++) {
      const u = side * (84 - length * (i + 0.5));
      b.box(k, [u, 183, 0], [length + 0.12, 6.7, 32], (i + side) % 3 ? 0x737a78 : 0x676e6e);
      b.box(k, [u, 180, 0], [length + 0.1, 1.5, 33], 0x373e3d);
      b.beam(k, [u, 186, 13], [u, 196, 13], 0.62, iron, 5);
      b.box(k, [u, 196, 13], [length + 0.14, 0.95, 1.2], i % 2 ? 0x593728 : iron);
    }
    // Frayed hanging lines break the rhythm of the upper edge.
    if (breach) {
      for (let j = 0; j < 7; j++) {
        const px = side * (45 + j * 4.56);
        const start: [number, number, number] = [px, 182, 13];
        const knee: [number, number, number] = [px + 4.8 * Math.cos(j * 1.32), 148 + j * 3.3, 17 + j * 0.7];
        b.beam(k, start, knee, 0.61, iron, 5);
        b.beam(
          k,
          knee,
          [knee[0] + 4 * Math.cos(j), 93 + 24 * Math.sin(j * 5.4), knee[2] + 1.2],
          0.42,
          rust,
          5,
        );
      }
    }
  }
  if (!breach) {
    hangingLine(b, [-73, 195, 13], [32, 195, 13], 26, 0.64, iron);
    hangingLine(b, [-73, 195, 13], [32, 195, 13], 18, 0.39, 0x403c39);
    hangingLine(b, [32, 195, 13], [71, 196, 13], 16, 0.41, iron);
    b.crystal([-25, 173, 4], [-6, 202, 7], 3.7, 4);
    b.crystal([-17, 176, 6], [-5, 194, 9], 2.44, 5);
  }
  return b;
}
function pump() {
  const b = new Builder(),
    k = 'distance';
  b.beam(k, [0, -95, 0], [0, 97, 0], 15, oxide, 13, 0.77);
  b.beam(k, [0, 97, 0], [0, 163, 0], 17, 0x814733, 19);
  for (const y of [82, 96, 100, 128, 159, 164]) b.beam(k, [0, y, 0], [0, y + 2.2, 0], 18.4, iron, 20);
  b.beam(k, [0, 166, 0], [0, 172, 0], 17, 0x624538, 18, 0.49);
  b.beam(k, [0, 171, 0], [0, 177, 0], 6, oxide, 10);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      x = 17 * Math.sin(a),
      z = 17 * Math.cos(a);
    b.beam(k, [x, 97, z], [x, 163, z], 0.61, 0x4d3e36, 5);
  }
  for (const side of [-1, 1]) {
    const x = side * 30;
    b.beam(k, [x, -70, 9], [x, 99, 9], 2.2, iron);
    b.beam(k, [x, 72, 9], [0, 97, 9], 1.37, iron);
    b.beam(k, [x, 96, -9], [x, 157 + side * 14, -9], 3.25, 0x603f2d, 9);
    b.beam(k, [x, 157 + side * 14, -9], [4 * side, 157 + side * 14, -9], 3.4, iron, 9);
    for (let h = 115; h < 145 + side * 14; h += 14) b.beam(k, [x, h, -9], [x, h + 1.6, -9], 4.1, iron);
  }
  b.box(k, [0, 97, 6], [71, 4, 40], 0x5e5550);
  // Interrupted maintenance stair and the unreeled hose under the gallery.
  for (const x of [-27, -20]) {
    b.beam(k, [x, 48, 25], [x, 102, 25], 0.83, iron);
    b.beam(k, [x, 56, 25], [x, 56, 7], 0.71, iron);
  }
  for (let y = 51; y < 95; y += 5.3)
    if (y < 65 || y > 72) b.beam(k, [-27, y, 25], [-20, y, 25], 0.52, 0x865539);
  hangingLine(b, [-22, 96, 24], [24, 97, 24], 31, 1.21, 0x332622);
  hangingLine(b, [-14, 96, 21], [31, 97, 17], 19, 0.49, 0x814832);
  hangingLine(b, [-29, 141, -9], [-14, 159, 9], 15, 0.74, 0x584137);
  for (let j = 0; j < 3; j++)
    b.crystal([j * 2, 163, 3], [10 + j * 5, 182 + 8 * Math.sin(j * 2.1), 4 + j], 3.37 - j * 0.49, 8 + j);
  for (const y of [86, 136, 152]) {
    const n = y === 86 ? 13.3 : 16.8;
    for (let j = 0; j < 14; j++) {
      const a = (j / 14) * tau;
      b.box(k, [n * Math.cos(a), y, n * Math.sin(a)], [1.58, 2.4, 1.58], 0xb09064, [0, -a, 0]);
    }
  }
  for (let i = -4; i <= 4; i++) b.beam(k, [8 * i, 98, 23], [8 * i, 111, 23], 0.67, iron, 5);
  b.box(k, [0, 111, 23], [66, 1.2, 1.2], iron);
  b.beam(k, [0, 119, 14], [0, 119, 24], 2.14, coal, 12);
  b.ring('wheel', [0, 119, 21], 13.14, 1.25, 0x934227);
  b.ring('wheel', [0, 119, 21], 4.4, 0.86, iron);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    b.beam('wheel', [0, 119, 21], [Math.cos(a) * 13, 119 + Math.sin(a) * 13, 21], 0.72, 0xc47843, 5);
    b.box('wheel', [Math.cos(a) * 14, 119 + Math.sin(a) * 14, 21], [3.48, 2, 4.7], iron, [0, 0, a]);
  }
  return b;
}

// A frond is attached to the ground at a single fixed point; the distal
// leaflets and rachis receive exactly the same bend field.
function fern() {
  const b = new Builder(),
    points: number[] = [],
    colors: number[] = [],
    uv: number[] = [];
  const face = (p: T.Vector3, q: T.Vector3, r: T.Vector3, c: number) => {
    const col = new T.Color(c);
    for (const v of [p, q, r]) {
      points.push(v.x, v.y, v.z);
      colors.push(col.r, col.g, col.b);
      uv.push(v.x, v.z);
    }
  };
  for (let j = 0; j < 5; j++) {
    const a = j * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a),
      size = 1 - 0.106 * j;
    const leaf = (t: number, lateral = 0) =>
      new T.Vector3(
        8 * t * t * dx + lateral * dz,
        t * (16 - (8.7 + 2.1 * Math.cos(j * 4.5)) * t),
        t * t * 8 * dz - lateral * dx,
      ).multiplyScalar(size);
    for (let i = 0; i < 10; i++) {
      const t = i / 10,
        p = leaf(t),
        n = leaf(t + 0.1),
        left = leaf(t, 0.12),
        right = leaf(t + 0.1, 0.12);
      face(p, n, left, 0x87745c);
      face(left, n, right, 0x87745c);
      if (!i) continue;
      for (const s of [-1, 1]) {
        const l = s * (0.27 + 1.47 * Math.pow(Math.sin(t * 2.59 + 0.54), 0.67)),
          v = leaf(t + 0.127, l),
          h = leaf(t + 0.033, l * 0.55);
        v.y += 0.43 * size;
        h.y += 0.21;
        const c = j % 2 ? (i < 4 ? 0x697a70 : 0xaeb493) : i < 3 ? 0xb4aa8c : 0xe4d9b3;
        const mid = leaf(t + 0.074, l * 0.51);
        mid.y += 0.38 * size;
        face(p, mid, h, i % 2 ? 0x808771 : 0x8a7f63);
        face(h, mid, v, c);
        face(p, mid, leaf(t + 0.061), c);
        face(mid, v, leaf(t + 0.061), i % 3 ? c : 0xd4c7a5);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, arr, n] of [
    ['position', points, 3],
    ['color', colors, 3],
    ['uv', uv, 2],
  ] as const)
    g.setAttribute(name, new T.Float32BufferAttribute(arr, n));
  g.computeVertexNormals();
  b.put('fern', g, [0, 0, 0], [1, 1, 1], ivory);
  return b;
}

function shelf(steps: boolean) {
  const b = new Builder();
  for (let i = 0; i < (steps ? 5 : 3); i++) {
    if (steps) {
      const block = new T.BoxGeometry(6.27, 0.82, 4.18, 4, 2, 4);
      const p = block.attributes.position!;
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j),
          z = p.getZ(j);
        const top = p.getY(j) > 0.2;
        const bevel = top ? 0.33 + 0.13 * Math.sin(x + z + i) : 0;
        p.setXYZ(
          j,
          x + 0.33 * Math.sin(z * 7 + i) - (bevel * x) / 3.2,
          p.getY(j) + 0.127 * Math.sin(x * 2 + z) - 0.06 * Math.abs(z),
          z + 0.31 * Math.cos(7 * x + i * 1.7) - (bevel * z) / 2.1,
        );
      }
      block.computeVertexNormals();
      b.put(
        'shingle',
        block,
        [3.45 * (i % 2 ? 1 : -1) + 0.64 * Math.sin(i * 4), 0.08 + 0.047 * Math.cos(i), (i - 2) * 2.51],
        [1, 1, 1],
        i % 2 ? 0x737272 : 0x606062,
        [0.029, 0.137 * Math.sin(i * 4.28), -0.044],
      );
    } else {
      b.put(
        'shingle',
        new T.DodecahedronGeometry(),
        [i * 1.34, 0.51 - i * 0.13, 0],
        [5 - i * 0.59, 0.89, 0.83 + i * 0.35],
        i % 2 ? 0x5e696c : 0x84827b,
        [0.22, 0.1 * i, 0.042 * i],
      );
    }
  }
  if (!steps) {
    b.crystal([0.1, 0.28, 0], [3.37, 4.63, 0.94], 0.84, 7);
    b.crystal([1.4, 0.49, 0], [3.72, 3.07, -0.45], 0.69, 3);
    b.crystal([-0.31, 0.47, 0.3], [1.05, 2.89, 0.83], 0.45, 1);
  }
  return b;
}

// Low, laterally torn layers of the forest floor. No amber seam: it must be
// possible to distinguish them from a searchable deposit in half-light.
function seams() {
  const b = new Builder();
  for (let i = 0; i < 8; i++) {
    const bend = Math.sin(2.4 * i),
      side = Math.cos(i * 4.7);
    b.strand(
      [
        [-22 + i * 1.63, -0.58, 3.46 * side],
        [-11 + i * 0.47, 0.82 + 0.34 * bend, 1.53 * side + 2.65],
        [-3.5 + bend, 1.25 + 0.53 * side, 1.8 * bend],
        [3 + 1.47 * side, 1.74 + 0.69 * bend, 2.1 * side],
        [11 + 1.36 * bend, 0.74 + 0.28 * side, -3.1 + 2.87 * bend],
        [17 + i * 0.75, -0.64, 3.2 * side - 2.6],
      ],
      i % 2 ? 0.46 : 1.14,
      [0x6c675b, 0x938b77, 0x444646, 0x554944][i % 4]!,
      10,
    );
  }
  for (let i = 0; i < 4; i++) {
    const x = 2.31 * i - 1.37,
      z = Math.cos(i * 4.3);
    b.crystal([x, 0.58, z], [x + 4.6 - i * 0.31, 5.3 - 0.74 * i, z + 0.83], 0.84 - 0.059 * i, i + 1);
  }
  return b;
}

export function fordModels(time: T.Uniform<number>) {
  const mats = new Map<Finish, T.Material>();
  return {
    ruler: gauge(false).build('ruler', '斜断测潮尺', mats, time),
    stump: gauge(true).build('stump', '残尺与系缆环', mats, time),
    span: arcade(false).build('span', '高架引水渠', mats, time),
    breach: arcade(true).build('breach', '断渠与垂筋', mats, time),
    pump: pump().build('pump', '逆转泵塔', mats, time),
    fern: fern().build('fern', '银叶潮蕨', mats, time),
    steps: shelf(true).build('steps', '沉没的石板路', mats, time),
    shelf: shelf(false).build('shelf', '晶根板岩', mats, time),
    seam: seams().build('seam', '林床纤维浅脊', mats, time),
  };
}
