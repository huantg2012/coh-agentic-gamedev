import { fieldProp } from '@/systems/crystal/sites/install';
import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { grain } from './patina';
import { randomStream } from './forest';
import { growth } from './gear-inlay';
import { fibreYaw } from './inlay';
import { ModelSlot, rigidCopy } from '../outfit/assets';
import { armorSlot, catalog, isWeapon } from '../arsenal/catalog';
import { WEAPON_DATA } from '@/generated/weapon-data';
import { apparition } from './reveal';
import { Fittings, type Point } from './fittings';

type Pile = RiftPresentationView['piles'][number];
type Knot = [x: number, y: number, z: number, r: number];
type Silhouette = 'taut' | 'split' | 'flat';
const graphite = 0x29394e,
  shadow = 0x101d2c,
  stone = 0x4f709a,
  peel = 0x85a6ce,
  chalk = 0xc0daee;
const tau = 2 * Math.PI;

// A strand's coordinates follow its bend, not the world axes. Highlights and
// dark fibres stay aligned across the folds, including at a broken end.
export function wetFibre() {
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: T.DoubleSide });
  skin.customProgramCacheKey = () => 'rift-fractured-fibres';
  skin.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 vFibre;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFibre=uv;');
    s.fragmentShader =
      grain +
      'varying vec2 vFibre;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 st=vFibre;
        float wet=noise2(st*vec2(.17,.43));
        float fleece=noise2(st*vec2(.18,1.74)+wet*.49);
        float warp=length(fwidth(st*vec2(.26,3.18)));
        float strand=mix(noise2(st*vec2(.26,3.18)+fleece*.59),.5,smoothstep(.23,.91,warp));
        float salt=mix(noise2(st*7.),.5,smoothstep(.11,.82,warp));
        float roots=noise2(st*vec2(.37,1.58)+vec2(.3,.57)*wet);
        float relief=sin((st.y+roots*.26)*16.+st.x*.21+fleece*1.81);
        float furrow=(.5+.5*relief)*(1.-smoothstep(.17,.93,warp));
        float split=smoothstep(.47,.74,.51*strand+.33*roots+.16*fleece);
        float mother=smoothstep(.16,.67,diffuseColor.b);
        diffuseColor.rgb*=.56+.38*fleece+.45*strand+.38*salt;
        diffuseColor.rgb*=1.-.68*split;
        diffuseColor.rgb*=1.-.42*furrow;
        diffuseColor.rgb+=vec3(.17,.21,.29)*smoothstep(.6,.76,.49*salt+.51*strand);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.031,.056),.49*smoothstep(.54,.72,wet));
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=clamp(.56-.33*wet+.19*split,.22,.81);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec3 crossFibre=dFdx(vViewPosition)*dFdy(st.x)-dFdy(vViewPosition)*dFdx(st.x);
        float crossLength=max(length(crossFibre),.00001);
        float ridge=.12*relief*(1.-smoothstep(.16,.79,warp))+.28*(strand-.5);
        normal=normalize(normal+crossFibre*(ridge/crossLength));
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        // A cold grazing reflection runs along the bent filaments even
        // under the keeper's warm lamp. Dark knots still absorb the light.
        vec3 look=normalize(vViewPosition);
        float across=1.-clamp(abs(dot(normal,look)),0.,1.);
        float lustre=mix(.06,.57,across*across)*(.13+.87*mother);
        vec3 pearl=mix(vec3(.17,.35,.53),vec3(.69,.6,.9),fleece);
        float thread=smoothstep(.54,.73,.61*strand+.39*salt);
        totalEmissiveRadiance+=pearl*lustre*(.46+.8*thread)*(1.-.63*split)
          +vec3(.049,.087,.15)*mother*(1.-.55*furrow);
      `,
        );
  };
  return skin;
}

/** Cross sections are ridged and flattened across the load. Filaments are
 * swept into one indexed skin per moving piece, with no joints per strand. */
class Fibres {
  private position: number[] = [];
  private tint: number[] = [];
  private uv: number[] = [];
  private index: number[] = [];
  constructor(private rand: () => number) {}
  strand(path: Knot[], colour: number, flat = 0.83, sides = 8, subdivisions = 4) {
    const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x, y, z)));
    const n = (path.length - 1) * subdivisions,
      base = this.position.length / 3;
    const pigment = new T.Color(colour),
      point = new T.Vector3(),
      tangent = new T.Vector3();
    const normal = new T.Vector3(),
      outward = new T.Vector3();
    const phase = this.rand() * tau;
    const radius = Math.max(...path.map((p) => p[3]));
    const longitudinal = this.rand() * 60,
      transverse = this.rand() * 86;
    let dist = 0;
    const last = curve.getPoint(0);
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        j = Math.min(Math.floor(i / subdivisions), path.length - 2);
      curve.getPoint(t, point);
      curve.getTangent(t, tangent);
      dist += point.distanceTo(last);
      last.copy(point);
      normal.set(-tangent.y, tangent.x, 0).normalize();
      outward.crossVectors(tangent, normal);
      const r = T.MathUtils.lerp(path[j]![3], path[j + 1]![3], i / subdivisions - j);
      for (let k = 0; k <= sides; k++) {
        const a = (tau * k) / sides,
          turn = a + 0.13 * Math.sin(phase + 5 * t) + 0.1 * phase;
        const bulge =
          1 +
          0.1 * Math.cos(3 * a + phase + t * 3) +
          0.09 * Math.sin(a * 5 - phase) +
          0.033 * Math.cos(t * 24 + phase);
        const u = Math.cos(turn) * bulge * r * flat,
          v = Math.sin(turn) * bulge * r;
        this.position.push(
          point.x + u * normal.x + v * outward.x,
          point.y + u * normal.y + v * outward.y,
          point.z + v * outward.z,
        );
        this.uv.push(longitudinal + dist, transverse + radius * a);
        const light =
          (0.33 + 0.67 * T.MathUtils.smoothstep(point.y, -0.8, 4.62)) *
          (0.86 + 0.22 * Math.cos(turn) + 0.17 * bulge);
        this.tint.push(pigment.r * light, pigment.g * light, pigment.b * light);
        if (k === sides || i === n) continue;
        const first = base + i * (sides + 1) + k,
          next = first + sides + 1;
        this.index.push(first, first + 1, next, next, first + 1, next + 1);
      }
    }
  }
  // Split a thick tow into irregular overlapping filaments near the fracture.
  tow(path: Knot[], colour: number, filaments: number, flat = 0.83) {
    this.strand(path, colour, flat, 12, 4);
    for (let j = 0; j < filaments; j++) {
      const a = (tau * (j + this.rand() * 0.36)) / filaments;
      const weight = 0.084 + 0.17 * this.rand();
      const fibre = path.map(([x, y, z, r], i): Knot => {
        const twist = a + 0.23 * Math.sin(i * 1.64 - a * 2);
        const loosen = 0.77 + 0.36 * this.rand();
        return [
          x - 0.45 * r * Math.cos(twist),
          y + Math.cos(twist) * r * loosen * flat,
          z + Math.sin(twist) * r * loosen,
          r * weight,
        ];
      });
      const tint = j % 5 === 0 ? peel : j % 3 === 1 ? stone : j % 3 === 2 ? graphite : colour;
      this.strand(fibre, tint, 0.68, 5, 3);
    }
  }
  attach(parent: T.Group, skin: T.Material) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.index);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, skin);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  }
}

function bedrock(bed: T.Group, skin: T.Material, mineral: T.Material, rand: () => number) {
  const base = new Fibres(rand);
  // The two feet meet just above the silt. Keep an actual void under the
  // tension arch, and thread the trailing fibres back into the riverbed.
  base.tow(
    [
      [-19, -0.56, 1, 0.27],
      [-14.2, 0.32, 1.04, 1.47],
      [-10.86, 1.78, 0.68, 2.27],
      [-6.66, 3.73, 0.22, 2.39],
      [-3.05, 5.19, -0.24, 1.81],
      [1.39, 5.4, -0.54, 1.36],
      [7.86, 6.83, -1.13, 0.04],
    ],
    graphite,
    8,
  );
  base.tow(
    [
      [14.68, -0.66, -0.94, 0.26],
      [11.55, 0.38, -0.86, 1.96],
      [8.24, 2.67, -0.77, 2.72],
      [4.62, 4.53, -0.12, 2.35],
      [1.12, 5.8, 0.13, 1.74],
      [-2.87, 5.52, -0.19, 0.09],
    ],
    stone,
    6,
  );
  for (const sign of [-1, 1]) {
    base.tow(
      [
        [-15.32, -0.5, sign * 5.74, 0.19],
        [-11.42, 0.31, sign * 3.49, 0.91],
        [-7.35, 1.36, sign * 2.46, 1.34],
        [-4.72, 3.66, sign * 1.67, 1.42],
        [-2.74, 5.28, sign * 1.17, 0.12],
      ],
      stone,
      4,
    );
    base.tow(
      [
        [14.68, -0.29, sign * 4.66, 0.18],
        [10.99, 0.68, sign * 3.55, 1.03],
        [8.72, 1.64, sign * 2.68, 1.46],
        [6.19, 3.88, sign * 1.38, 1.95],
        [4.82, 6.18, sign * 0.56, 0.04],
      ],
      graphite,
      5,
    );
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (3.19 + rand() * 4.92),
        z = sign * (0.55 + rand() * 2.43);
      const end = (x + side * rand() * 5) * 1.19;
      base.strand(
        [
          [x - 0.58 * side, 4.77 - rand() * 0.69, z, 0.039],
          [x + 0.43 * side, 3.46, z * 1.18, 0.16 + rand() * 0.42],
          [(x + end) * 0.46, 1.48, z * 1.54, 0.27 + rand() * 0.34],
          [end, 0.27, z * 1.79, 0.24],
          [end + side * (1.8 + rand() * 3), -0.61, z * 2.21, 0.013],
        ],
        i % 3 ? stone : peel,
        0.78,
        5,
        3,
      );
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const x = (rand() - 0.5) * 4.17 + (i % 2 ? 6.57 : -8.23);
      const tail = x + rand() * 4.13 - 2.97,
        z = s * (2.71 + rand() * 1.37);
      base.strand(
        [
          [x * 0.78, 3.89, z * 0.57, 0.061],
          [x * 0.92, 1.78, z * 0.85, 0.33],
          [x, 0.41, z, 0.23],
          [tail, 0.16, z + s * 0.67, 0.14],
          [tail + 1.87, -0.63, z + s * 1.37, 0.01],
        ],
        i % 3 ? graphite : peel,
        0.78,
        5,
        3,
      );
    }
  }
  base.attach(bed, skin);
  const debris = new Fittings();
  for (let i = 0; i < 26; i++) {
    const x = (i % 2 ? 1 : -1) * (4.4 + rand() * 9.81),
      z = rand() * 9.47 - 4.73;
    const h = 0.21 + rand() * 0.57;
    debris.part(
      new T.DodecahedronGeometry(1).scale(h * 1.67, h, 0.41 + h * 0.47),
      i % 3 ? graphite : shadow,
      [x, 0.04, z],
      0.15,
      [0.24, 0.57 * rand(), rand() * 0.29],
    );
  }
  debris.mount(bed, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 }), true);
  growth(bed, mineral, [
    [[-11.17, 0.14, 1.61], [-8.6, 2.13, 2.41], 0.47],
    [[-11.88, -0.38, 1.66], [-10.31, 1.12, 2.69], 0.34],
    [[8.48, 0.26, -3.31], [12.03, 2.46, -3.74], 0.61],
    [[9.55, 0.3, -3.26], [11.91, 1.59, -3.48], 0.29],
  ]);
}

function shell(rind: T.Group, skin: T.Material, mineral: T.Material, rand: () => number, form: Silhouette) {
  const high = new Fibres(rand),
    low = new Fibres(rand);
  high.tow(
    [
      [-17.77, -0.36, 0.33, 0.038],
      [-12.1, 1.89, 0.21, 1.36],
      [-7.18, 5.97, 0.31, 2.32],
      [-3.43, 8.63, 0.02, 2.48],
      [1.16, 9.81, -0.28, 2.17],
      [5.86, 11.42, -0.3, 1.82],
      [10.72, 14.46, -0.86, 0.041],
    ],
    stone,
    9,
    0.81,
  );
  low.tow(
    [
      [14.86, -0.37, -1.1, 0.04],
      [10.68, 1.29, -0.8, 1.45],
      [7.21, 3.98, -0.27, 1.76],
      [5.32, 7.47, 0.06, 2.73],
      [7.47, 9.94, 0.24, 2.24],
      [11.26, 12.91, -0.24, 0.04],
    ],
    stone,
    7,
    0.67,
  );
  for (const s of [-1, 1]) {
    high.tow(
      [
        [-14.26, -0.12, s * 3.94, 0.04],
        [-9.82, 2.63, s * 2.93, 0.87],
        [-5.81, 6.62, s * 2.29, 1.24],
        [-2.69, 8.39, s * 2.1, 1.39],
        [2.11, 9.46, s * 1.98, 1.29],
        [6.82, 11.91, s * 1.28, 0.62],
        [10.13, 13.81, s * 0.71, 0.014],
      ],
      peel,
      5,
      0.76,
    );
    high.strand(
      [
        [-11, 1.26, 3.39 * s, 0.02],
        [-7.79, 4.17, 3.17 * s, 0.46],
        [-4.37, 7.76, 2.96 * s, 0.61],
        [-1.12, 9.97, 2.26 * s, 0.78],
        [2.51, 10.73, 1.58 * s, 0.53],
        [8.52, 13.04, 0.42 * s, 0.019],
      ],
      chalk,
      0.77,
      7,
    );
    high.strand(
      [
        [-6.98, 4.36, s * 3.61, 0.01],
        [-5.64, 7.19, s * 3.34, 0.28],
        [-3.38, 8.88, s * 2.87, 0.52],
        [1.91, 10.28, s * 2.21, 0.41],
        [6.43, 12.16, s * 1.61, 0.014],
      ],
      peel,
      0.66,
    );
    low.tow(
      [
        [13.86, 0.32, s * 3.41, 0.021],
        [8.88, 1.87, s * 2.92, 0.84],
        [5.79, 4.36, s * 2.02, 1.26],
        [3.33, 6.47, s * 1.85, 1.48],
        [0.74, 6.92, s * 1.91, 0.91],
        [-4.87, 6.42, s * 1.89, 0.05],
      ],
      peel,
      5,
      0.62,
    );
    low.tow(
      [
        [10.08, 0.07, s * 4.33, 0.031],
        [8.73, 2.34, s * 3.22, 0.91],
        [7.16, 5.93, s * 2.26, 0.81],
        [6.23, 8.11, s * 2.03, 1.31],
        [8.89, 10.44, s * 1.41, 0.78],
        [13.46, 13.48, s * 0.28, 0.021],
      ],
      stone,
      5,
      0.71,
    );
    low.strand(
      [
        [-4.61, 6.14, s * 2.02, 0.024],
        [-0.76, 6.94, s * 2.51, 0.54],
        [3.24, 7.38, s * 2.69, 0.63],
        [6.82, 8.86, s * 2.33, 0.5],
        [10.63, 11.35, s * 1.29, 0.036],
      ],
      chalk,
      0.63,
    );
    // Snapped threads follow the pull before parting, exposing gaps between
    // the old flexible layers and the hard, newly cut facets.
    for (let i = 0; i < 11; i++) {
      const x = rand() * 11.81 - 5.9,
        y = 8.69 + x * 0.28 + rand() * 0.23;
      const width = rand() * 0.17 + 0.058;
      high.strand(
        [
          [x - 1.77, y + 0.63, 2.16 * s, 0.024],
          [x - 0.12, y, 2.52 * s, width],
          [x + 0.72, y - 0.64, 2.68 * s, width * 0.61],
          [x + 1.34, y - 1.51 * rand(), 2.46 * s, 0.012],
        ],
        i % 3 ? chalk : stone,
        0.71,
        4,
        3,
      );
    }
  }
  // A smaller split curves over the low end. Its interior, and the rim
  // of the main fracture on the opposite foot, remain legible end-on.
  high.tow(
    [
      [-16.72, -0.52, -2.14, 0.021],
      [-12.83, 1.79, -1.71, 0.78],
      [-10.19, 4.62, -1.77, 1.17],
      [-7.19, 7.32, -1.68, 1.31],
      [-3.33, 9.72, -1.13, 0.82],
      [0.31, 10.43, -0.27, 0.014],
    ],
    peel,
    5,
    0.78,
  );
  high.tow(
    [
      [-17.67, -0.41, 1.67, 0.016],
      [-12.77, 2.36, 1.86, 0.84],
      [-9.77, 5.16, 1.93, 1.08],
      [-6.83, 7.24, 1.89, 1.21],
      [-2.91, 9.43, 0.89, 0.86],
      [0.45, 10.82, 0.33, 0.021],
    ],
    stone,
    4,
    0.69,
  );
  low.tow(
    [
      [14.11, 0.11, -0.79, 0.028],
      [11.23, 1.69, -1.68, 0.83],
      [8.69, 4.03, -1.34, 1.36],
      [7.74, 7.91, -1.24, 1.17],
      [11.31, 12.26, -1.84, 0.017],
    ],
    peel,
    5,
    0.57,
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const d = rand() * 1.78,
        edge = rand() * 0.62,
        end = -8.13 + rand() * 6.58;
      high.strand(
        [
          [-12.72 - d, 1.21, s * (2.89 + edge), 0.03],
          [-9.52 - d, 3.13, s * (3.06 + edge), 0.109],
          [-7.54, 5.43 + d * 0.3, s * (3.27 + edge), 0.143],
          [end, 5.79 + d, s * (2.74 + edge), rand() * 0.135 + 0.07],
          [end + 0.73, 5.44 + d, s * 2.67, 0.01],
        ],
        i % 4 ? peel : chalk,
        0.78,
        5,
        3,
      );
      const x = 3.19 + rand() * 2.68,
        y = 7.47 - x * 0.41 + rand() * 0.78;
      low.strand(
        [
          [x - 1.51, y + 0.86, s * 1.71, 0.012],
          [x, y, s * 2.56, 0.11],
          [x + 0.86, y - 1.34, s * 2.97, 0.19],
          [x + 1.24, y - 2.13, s * 3.16, 0.09],
          [x + 1.22, y - 2.27 - rand(), s * 3.12, 0.008],
        ],
        i % 2 ? peel : stone,
        0.84,
        4,
        3,
      );
    }
  }
  // Long exposed filaments span the depressions between the taut bundles.
  // Both ends of each thread follow the same leaf as it opens. A few torn
  // ends spring back towards the water at the foot of the split.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const t = i / 8,
        r = 0.046 + 0.08 * rand();
      const lift = 0.51 + rand() * 1.17;
      const x = -12.7 + 6.8 * t;
      high.strand(
        [
          [x, 1.19 + 5.3 * t, s * 2.55, 0.02],
          [x + 1.72, 3.41 + 4.21 * t + lift, s * (3.3 + 0.59 * rand()), r],
          [x + 4.61, 5.49 + 4.42 * t + lift, s * (3.11 + 0.34 * rand()), r * 0.68],
          [x + 6.26, 6.39 + t * 4.58, s * 2.42, 0.018],
        ],
        i % 3 ? chalk : peel,
        0.55,
        4,
        4,
      );
    }
    for (let i = 0; i < 8; i++) {
      const x = 4.67 + i * 0.7,
        w = 0.046 + 0.071 * rand();
      low.strand(
        [
          [x - 1.11, 6.72 + 0.37 * i, s * 1.47, 0.02],
          [x + 0.38, 5.54 + 0.34 * i, s * (2.39 + 0.31 * rand()), w],
          [x + 1.01, 4.58 + 0.27 * i, s * 2.92, 0.071],
          [x + 0.34, 2.93 + 0.38 * i, s * 3.21, 0.037],
          [x + 0.41 + rand(), 2.37 + 0.39 * i - rand(), s * 3.34, 0.009],
        ],
        i % 3 === 1 ? chalk : peel,
        0.72,
        4,
        3,
      );
    }
  }
  // The split form has a second, shorter prong under separate tension.
  // Its socket and strands belong to the same moving half as the new cut.
  const sideCuts: Parameters<typeof growth>[2] = [];
  if (form === 'split') {
    for (const s of [-1, 1]) {
      high.tow(
        [
          [-13.8, 1.71, 1.74 * s, 0.09],
          [-10.2, 4.2, 2.36 * s, 1.34],
          [-7.49, 8.32, 2.51 * s, 1.47],
          [-5.52, 11.46, 2.31 * s, 1.11],
          [-2.61, 13.31, 2.07 * s, 0.05],
        ],
        s > 0 ? peel : stone,
        6,
        0.78,
      );
      high.strand(
        [
          [-9.7, 5.27, 2.15 * s, 0.12],
          [-8.12, 8.08, 3.63 * s, 0.26],
          [-5.33, 10.23, 3.11 * s, 0.14],
          [-3.96, 10.8, 2.18 * s, 0.03],
        ],
        chalk,
        0.76,
        5,
      );
      sideCuts.push(
        [
          [-7.68, 7.61, s * 2.26],
          [s < 0 ? -0.45 : 1.79, s < 0 ? 15.27 : 16.81, s * 2.11],
          s < 0 ? 1.21 : 1.32,
        ],
        [[-7.74, 8.46, s * 2.17], [-4.36, 14.27, s * 2.83], 0.72],
      );
    }
  } else if (form === 'flat') {
    // The low form is pulled out into thin sheaves. Each frayed end touches
    // the bed, and the long mineral faces run almost parallel to the ground.
    for (const s of [-1, 1]) {
      low.tow(
        [
          [-14.1, 0.42, 4.94 * s, 0.02],
          [-9.71, 1.17, 4.01 * s, 0.77],
          [-5.49, 3.99, 3.01 * s, 1.2],
          [-2.58, 5.68, 3.17 * s, 1.38],
          [2.92, 6.39, 2.81 * s, 0.07],
        ],
        peel,
        5,
        0.85,
      );
      for (let j = 0; j < 6; j++) {
        const d = j * 0.26;
        low.strand(
          [
            [-16 + d * 2, -0.43, (3.94 + d) * s, 0.04],
            [-11 + d, 1.41, (4.21 + d) * s, 0.21],
            [-5.31 + d, 3.42, (3.08 + d) * s, 0.19],
            [-2.4 + d, 5.25, (3.4 + d * 0.3) * s, 0.04],
          ],
          j % 3 ? peel : chalk,
          0.72,
          4,
          3,
        );
      }
    }
  }
  const upper = new T.Group(),
    lower = new T.Group();
  high.attach(upper, skin);
  low.attach(lower, skin);
  // Shared diagonal of the crystal-fibre world. The roots of each prism
  // disappear between the two leaves of the split, never on a stone cap.
  const highCut = growth(upper, mineral, [
    [[2.21, 8.04, -0.43], form === 'split' ? [14.71, 16.22, -1.52] : [17.44, 18.71, -1.52], 1.77],
    [[4.43, 8.66, 0.21], [14.65, 15.58, 1.28], 1.29],
    [[5.18, 8.89, -1.03], [12.73, 14.18, -2.42], 0.97],
    [[0.68, 8.32, 1.41], [8.26, 13.53, 2.39], 0.54],
    [[-1.44, 8.89, -1.64], [5.36, 13.77, -2.07], 0.56],
    [[-5.42, 8.79, 0.33], [-1.23, 11.66, 0.91], 0.64],
    [[-10.64, 4.92, -0.63], [-5.83, 8.79, -0.49], 0.81],
    [[-10.84, 4.73, -0.73], [-7.29, 7.38, -1.14], 0.62],
    ...sideCuts,
  ]);
  const lowCut = growth(lower, mineral, [
    [[4.18, 6.21, 0.48], form === 'flat' ? [16.63, 11.91, 2.92] : [13.72, 12.64, 2.42], 1.15],
    [[6.01, 6.49, -0.96], [11.92, 10.81, -2.37], 0.86],
    [[6.02, 5.38, -1.86], [10.33, 8.45, -2.78], 0.53],
    ...(form === 'flat'
      ? ([
          [[-5.07, 3.51, 3.02], [3.18, 7.35, 4.78], 0.83],
          [[-3.14, 4.36, -3.07], [6.92, 7.38, -4.62], 1.02],
          [[-4.21, 3.97, -3.11], [2.22, 6.89, -4.66], 0.61],
        ] as Parameters<typeof growth>[2])
      : []),
  ]);
  rind.add(upper, lower);
  return { upper, lower, highCut, lowCut };
}

// This colour is trapped in the broken lamina. Dark inclusions and the
// glints on the wet edges are fixed to the geometry, with no light source.
function amberSkin() {
  const m = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.36,
    metalness: 0.14,
    emissive: 0xf88417,
    emissiveIntensity: 0.47,
  });
  m.customProgramCacheKey = () => 'rift-residue';
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 vResin;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvResin=position;');
    s.fragmentShader =
      grain +
      'varying vec3 vResin;\n' +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 st=vec2(vResin.x+.82*vResin.z,vResin.y-.39*vResin.x+.16*vResin.z);
        float vein=noise2(st*vec2(1.48,3.42));
        float clarity=1.-smoothstep(.18,.63,length(fwidth(st)));
        float silt=mix(.5,noise2(st*vec2(4.51,9.66)+vein),clarity);
        float sap=smoothstep(.29,.75,.57*vein+.43*silt);
        diffuseColor.rgb*=mix(vec3(.33,.18,.09),vec3(1.27,1.04,.92),sap);
        diffuseColor.rgb+=vec3(.11,.074,.013)*smoothstep(.71,.89,silt);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        totalEmissiveRadiance*=.33+1.17*sap;
        totalEmissiveRadiance+=vec3(.79,.38,.095)*smoothstep(.65,.85,vein)*silt;
      `,
        );
  };
  return m;
}

function residue(seam: T.Group, rand: () => number) {
  const resin = new Fittings(),
    highlights = new Fittings();
  const amber = amberSkin();
  const hot = new T.MeshBasicMaterial({ vertexColors: true });
  for (const sign of [-1, 1]) {
    const line: Point[] = [
      [-5.1, 6.47, sign * 1.91],
      [-2.07, 7.11, sign * 2.42],
      [1.56, 7.79, sign * 2.52],
      [4.33, 8.71, sign * 2.53],
      [7.87, 11.14, sign * 1.61],
      [10.51, 13.22, sign * 0.44],
    ];
    resin.line(line, [0.013, 0.47, 0.72, 0.61, 0.31, 0.04], 0xe78321, 0.13, 18, 6);
    highlights.line(
      line.map(([x, y, z]) => [x, y + 0.07, z + sign * 0.52]),
      [0.012, 0.061, 0.137, 0.078, 0.033, 0.01],
      0xffd385,
      0,
      18,
      4,
    );
    for (let i = 0; i < 22; i++) {
      const x = -3.82 + rand() * 11.6,
        h = 0.081 + rand() * 0.33;
      const y = 7.58 + 0.223 * x + 0.047 * Math.max(0, x - 1.16) ** 2 + (rand() - 0.5) * 0.51;
      const z = (2.35 + 0.31 * rand() - 0.051 * Math.max(0, x - 3.67) ** 2) * sign;
      resin.part(
        new T.IcosahedronGeometry(1).scale(h * (1.24 + rand()), h * 0.77, h),
        i % 3 ? 0xd07522 : 0xf4ae5b,
        [x, y, z],
        0.08,
        [0.42, 0, 0.23 + x * 0.043],
      );
    }
  }
  const upperSplit: Point[] = [
    [-15.22, 1, 0.24],
    [-12.71, 2.79, 0.02],
    [-10.66, 4.79, 0.06],
    [-8.71, 6.58, 0.27],
    [-7.47, 7.13, 0.47],
    [-5.16, 8.51, 0.58],
  ];
  const lowerSplit: Point[] = [
    [12.63, 1.09, 0.34],
    [10.43, 2.88, 0.43],
    [8.83, 5.56, 0.68],
    [8.21, 8.62, 0.69],
    [10.62, 11.29, 0.71],
  ];
  resin.line(upperSplit, [0.014, 0.31, 0.47, 0.58, 0.44, 0.023], 0xc96c17, 0.09, 21, 6);
  resin.line(lowerSplit, [0.017, 0.26, 0.49, 0.4, 0.014], 0xd7812a, 0.12, 16, 6);
  for (let j = 0; j < 13; j++) {
    const x = -13.47 + rand() * 5.9,
      h = 0.09 + rand() * 0.28;
    resin.part(
      new T.IcosahedronGeometry(1).scale(h * 1.46, h * 0.71, h),
      j % 3 ? 0xc47922 : 0xe6a03d,
      [x, 2.41 + (x + 13.47) * 0.84, rand() * 0.94 - 0.41],
      0.08,
      [0.33, x, 0.69],
    );
  }
  for (let j = 0; j < 12; j++) {
    const y = 2.71 + rand() * 4.82,
      x = 10.93 - (y - 2.41) * 0.45,
      h = 0.127 + rand() * 0.29;
    resin.part(
      new T.IcosahedronGeometry(1).scale(h, h * 1.33, h * 0.74),
      j % 3 ? 0xc47922 : 0x75391a,
      [x, y, rand() * 0.84 + 0.08],
      0.07,
      [0.14, x, 0.64],
    );
  }
  resin.mount(seam, amber);
  highlights.mount(seam, hot);
  const fragments: T.Mesh[] = [];
  for (let j = 0; j < 3; j++) {
    const flecks = new Fittings();
    for (let i = 0; i < 7; i++) {
      const x = rand() * 3.21 - 1.5,
        h = 0.137 + 0.32 * rand();
      flecks.part(
        new T.OctahedronGeometry(1).scale(h * 1.61, h, h * 0.78),
        i % 3 ? 0xeeb361 : 0xa86a39,
        [x, x * 0.41 + rand() * 0.5, (rand() - 0.5) * 4.61],
        0.14,
        [0.18, x, 0.66],
      );
    }
    fragments.push(flecks.mount(seam, amber));
  }
  return fragments;
}

export function fibreSite(pile: Pile, skin: T.Material, mineral: T.Material) {
  const root = new T.Group(),
    seam = new T.Group(),
    rind = new T.Group(),
    bed = new T.Group();
  root.name = pile.id;
  root.position.set(pile.position.x, pile.position.elevation ?? 0, pile.position.y);
  // Only the surface determines the silhouette. Loot, grade and interaction
  // state never enter this choice, including after a save is reloaded.
  const cell = Math.round(pile.position.x / 32) + Math.round(pile.position.y / 32);
  const form = (['taut', 'split', 'flat'] as const)[Math.abs(cell) % 3]!;
  root.userData.fibreForm = form;
  const rand = randomStream(pile.position.x * 997 + pile.position.y);
  // Angle of the local fibre run in the XZ plane. All cuts follow it.
  root.rotation.y = fibreYaw;
  root.scale.set(1 + 0.14 * rand(), 1 + 0.16 * rand(), 1.37 + 0.16 * rand());
  if (form === 'split') root.scale.multiply(new T.Vector3(0.89, 1.07, 0.96));
  if (form === 'flat') root.scale.multiply(new T.Vector3(1.04, 0.74, 1.14));
  seam.userData.gear = 'fibre-seam';
  rind.userData.gear = 'fibre-rind';
  bed.userData.gear = 'fibre-bed';
  root.add(seam, rind, bed);
  bedrock(bed, skin, mineral, rand);
  const { upper, lower, highCut, lowCut } = shell(rind, skin, mineral, rand, form);
  const fragments = residue(seam, rand);
  root.add(fieldProp('grove', 'cradle'));
  const reveal = apparition(root, true);
  return {
    root,
    update(status: Pile, time: number, seek = false) {
      reveal(status.visibility, time, seek);
      if (!root.visible) return;
      // The same unknown contents remain hidden throughout the channel. Only
      // collection changes the silhouette permanently. Interruptions release
      // tension without exposing or removing the amber seam.
      const amount = T.MathUtils.smoothstep(status.progress, 0, 1);
      const spent = status.collected;
      seam.visible = !spent;
      const folded = spent ? 1 : 0.64 * T.MathUtils.smoothstep(status.progress, 0.88, 1);
      rind.scale.y = 1 - 0.58 * folded;
      rind.rotation.z = -0.025 * folded;
      highCut.visible = lowCut.visible = !spent;
      upper.rotation.z = spent ? -0.013 : 0.183 * amount;
      upper.position.y = spent ? 0.06 : 1.11 * amount;
      lower.rotation.z = spent ? 0.093 : -0.079 * amount;
      lower.position.y = spent ? 0 : -0.58 * amount;
      if (spent) return;
      seam.scale.y = (1 + 0.039 * amount) * rind.scale.y;
      for (let j = 0; j < fragments.length; j++) {
        const chip = fragments[j]!,
          pull = T.MathUtils.smoothstep(amount, 0.063 + j * 0.211, 0.54 + j * 0.224);
        chip.position.set(
          -1.58 + j * 3.03 + pull * 1.45,
          7.45 + j * 0.96 + pull * (4.1 + j),
          Math.sin(j * 2.57) * pull * 3.17,
        );
        chip.rotation.z = pull * (1.68 + j * 0.24);
        chip.scale.setScalar(1 - T.MathUtils.smoothstep(pull, 0.53, 1));
      }
    },
  };
}

// Scenery only. The object itself always comes from the workshop.
export function strandedItem(skin: T.Material) {
  const root = new T.Group();
  root.name = 'ground-item';
  const rand = randomStream(31787),
    curled = new Fibres(rand);
  curled.tow(
    [
      [-5.89, -0.18, 0.18, 0.04],
      [-3.78, 0.62, 0.51, 1.04],
      [-1.07, 1.13, 0.44, 1.58],
      [1.74, 1.05, 0.04, 1.45],
      [4.53, -0.21, 0.21, 0.03],
    ],
    stone,
    5,
  );
  for (const s of [-1, 1]) {
    curled.strand(
      [
        [-4.78, 0.01, s * 1.68, 0.03],
        [-2.11, 0.58, s * 1.94, 0.51],
        [0.24, 1.21, s * 1.36, 0.84],
        [2.42, 1.44, s * 1.15, 0.43],
        [4.76, 0.65, s * 1.12, 0.02],
      ],
      peel,
    );

    curled.strand(
      [
        [-3.79, 0.49, s * 0.91, 0.04],
        [-1.11, 1.41, s * 1.82, 0.21],
        [1.54, 1.78, s * 1.5, 0.34],
        [3.29, 2.53, s * 1.23, 0.18],
        [4.3, 2.88, s * 1.33, 0.01],
      ],
      chalk,
    );
  }
  curled.attach(root, skin);
  const sap = new Fittings();
  for (const s of [-1, 1]) {
    sap.line(
      [
        [-3.71, 0.81, s * 1.39],
        [-1.47, 1.72, s * 1.54],
        [0.14, 2.15, s * 1.59],
        [2.75, 2.91, s * 1.1],
        [3.76, 3.03, s * 0.47],
      ],
      [0.031, 0.24, 0.36, 0.23, 0.023],
      0xf3a646,
      0,
      11,
      6,
    );
    for (let j = 0; j < 10; j++) {
      const x = (rand() - 0.5) * 5;
      sap.part(
        new T.OctahedronGeometry(1).scale(0.38, 0.23, 0.22),
        j % 2 ? 0xf4c56a : 0x9e4a20,
        [x, 2.12 + x * 0.28, 1.68 * s + rand() * 0.24],
        0,
        [0.31, x, 0.63],
      );
    }
  }
  sap.mount(root, amberSkin());
  return displayDrop(root, fibreYaw);
}

export type PrepareDropModel = (model: T.Group) => Promise<unknown>;

/** A bare ground marker remains visible while the public GLB is loading.
 * An unrevealed shell is already projected to its public ID by the scene. */
export function displayDrop(root: T.Group, yaw: number) {
  const reveal = apparition(root, true);
  const holder = new T.Group();
  holder.name = 'workshop-slot';
  root.add(holder);
  let show: ReturnType<typeof apparition> | undefined;
  let prepareModel: PrepareDropModel | undefined;
  let pending: T.Group | undefined;
  let lastSeen = 0;
  function prepareVisible() {
    if (!pending || !prepareModel || !root.visible) return;
    const model = pending;
    pending = undefined;
    const revealReady = () => {
      if (model.parent === holder) holder.visible = true;
    };
    void prepareModel(model).then(revealReady, revealReady);
  }
  const slot = new ModelSlot((template, id) => {
    const base = catalog[id];
    const coat = base && !isWeapon(base) && armorSlot(base) === 'coat';
    const weapon = !!WEAPON_DATA[id] || !!(base && isWeapon(base));
    const model = rigidCopy(template, weapon ? 15 : coat ? 11.5 : 7.1);
    model.name = 'workshop/' + id;
    model.rotation.set(coat ? -1.09 : -0.43, -0.14, weapon ? 1.29 : 0.16);
    const bounds = new T.Box3().setFromObject(model);
    model.position.y = .96 - bounds.min.y;
    holder.add(model);
    show = apparition(model, true);
    if (prepareModel) {
      // A transfer can finish behind a wall. Compile only when visible.
      holder.visible = false;
      pending = model;
      prepareVisible();
    }
    return () => {
      pending = undefined;
      model.removeFromParent();
      // Only the private dissolve materials belong to this ground item.
      const materials = new Set<T.Material>();
      model.traverse(node => { if (node instanceof T.Mesh) materials.add(node.material); });
      materials.forEach(mat => mat.dispose());
      show = undefined;
    };
  });
  return {
    root, reveal,
    prepare(compile: PrepareDropModel) { prepareModel = compile; },
    release: () => slot.clear(),
    place(item: RiftPresentationView['groundItems'][number], time: number, offset = 0) {
      const a = offset * 2.4;
      const r = offset ? Math.min(8, 5 + offset) : 0;
      root.position.set(item.position.x + Math.sin(a) * r, item.position.elevation ?? 0, item.position.y + Math.cos(a) * r);
      root.rotation.y = yaw + a;
      reveal(item.visibility, time);
      let ready: Promise<void> | undefined;
      if (item.visibility > 0) {
        lastSeen = time;
        ready = slot.set(item.modelId);
        if (pending) prepareVisible();
      } else if (slot.modelId && (time < lastSeen || time - lastSeen >= 0.75)) {
        // Keep the model on a brief turn, but let the LRU reclaim distant drops.
        slot.clear();
      }
      holder.position.y = .43 + Math.sin(time * 1.72 + a) * .25;
      holder.rotation.y = .18 * Math.sin(time * .64 + a);
      show?.(item.visibility, time);
      return ready;
    },
  };
}
