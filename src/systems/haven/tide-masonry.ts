import * as T from 'three';
import { LAST_LIGHT_DATA as plan } from '../../generated/tide-layout';
import {
  type Foundry,
  type XYZ,
  box,
  group,
  hoop,
  mesh,
  weld,
  beam,
  seed,
  drum,
  oval,
  pipe,
  tau,
} from './forge';

export const contours = plan.contours as Record<keyof typeof plan.contours, XYZ[]>;
const [a, b, , d] = contours['west-ramp'];
export const stair = {
  x: (a![0] + d![0]) / 2,
  z: (a![2] + d![2]) / 2,
  yaw: Math.atan2(a![0] - b![0], a![2] - b![2]),
  height: b![1],
  run: Math.hypot(a![0] - b![0], a![2] - b![2]),
  width: Math.hypot(a![0] - d![0], a![2] - d![2]),
};
export function course(g: T.Object3D, a: XYZ, b: XYZ) {
  const p = group(
    g,
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
    Math.atan2(a[2] - b[2], b[0] - a[0]),
  );
  return { p, len: Math.hypot(b[0] - a[0], b[2] - a[2]) };
}
export function ground(g: T.Object3D, m: T.Material, includeStairs = false) {
  const verts: number[] = [];
  for (const tri of plan.walk)
    if (includeStairs || tri.route !== 'west-ramp')
      for (const point of tri.points.slice().reverse()) verts.push(...point);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  const plane = mesh(g, geo, m);
  plane.name = 'floor';
  plane.receiveShadow = true;
  return plane;
}
function wetStone(f: Foundry, clock: { value: number }) {
  const tiles = f.alloy(0x5a5f66, 0.047, 0.64, 0.41);
  const base = tiles.onBeforeCompile;
  tiles.customProgramCacheKey = () => 'tide-paving';
  tiles.onBeforeCompile = (s, r) => {
    base.call(tiles, s, r);
    s.uniforms.tideTime = clock;
    s.fragmentShader =
      'uniform float tideTime;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
    vec2 uv=localP.xz * vec2(.74,1.13);
    uv += .055*(fine.r-.5)+.022*(dirt.g-.5);
    uv.x+=.5*mod(floor(uv.y),2.)+.23*sin(floor(uv.y)*17.);
    vec2 cell=floor(uv), gap=abs(fract(uv)-.5);
    float d=max(gap.x,gap.y)*.92+.08*length(gap);
    float block=fract(sin(dot(cell,vec2(127.1,311.7)))*43758.55);
    float wet=smoothstep(.5,.625,.49*dirt.r+.38*texture2D(grime,localP.xz*.13).r+.15*fine.r+block*.09);
    float stone=1.-smoothstep(.48,.498,d);
    float chips=smoothstep(.421,.478,d)*smoothstep(.35,.72,fine.r+.18*dirt.g);
    // Tangled cracks follow the bedding planes. Salt accumulates at their lips.
    vec2 fault=localP.xz*vec2(.9,1.26)+.42*dirt.r+.11*fine.r;
    float fissure=abs(texture2D(grime,fault*.31).r-.39);
    float split=(1.-smoothstep(.002,.016,fissure))*smoothstep(.37,.64,block)*smoothstep(.15,.42,d);
    float ring=1.-smoothstep(.01,.058,abs(wet-.63));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.22,.18),.46*chips+.15*ring);
    diffuseColor.rgb*=1.-.53*split;
    diffuseColor.rgb*=mix(.19,1.,stone)*mix(vec3(.59,.69,.68),vec3(1.28,1.06,.84),block)*(1.-.56*wet);
    // Work lanes have lost their salt crust. The margins stay tar-stained.
    vec2 pos=localP.xz;
    float lane=abs(length(pos-vec2(3.14,.98))-2.43);
    float trampling=1.-smoothstep(.05,.68,lane+.24*(dirt.r-.5));
    float dampEdge=smoothstep(.29,.77,texture2D(grime,pos*.097).r+.21*dirt.r);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.42,.38,.27),dampEdge);
    diffuseColor.rgb*=1.+.46*trampling;
    diffuseColor.rgb*=.56+.44*smoothstep(.18,1.46,abs(pos.y+1.95)+max(0.,10.6-pos.x));
    #include <roughnessmap_fragment>`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    vec2 slope=vec2(dFdx(d),dFdy(d));
    normal=normalize(normal+vec3(normalize(slope+vec2(.000001))*.36,0.)*smoothstep(.45,.48,d)*stone);
    float ripple=texture2D(grime,localP.xz*.9+vec2(tideTime*.023,0.)).r-.5;
    vec2 dropCell=localP.xz*1.43;
    vec2 delta=fract(dropCell)-.5;
    float delay=fract(sin(dot(floor(dropCell),vec2(24.355,7.193)))*4375.464);
    float age=fract(tideTime*.72+delay*47.);
    float front=length(delta)-.45*age;
    float crest=sin(front*107.)*exp(-abs(front)*32.)*(1.-age)*step(.54,delay);
    vec3 rain=normalize(vec3(.09*ripple+crest*delta.x,1.,.046*(fine.r-.45)+crest*delta.y));
    normal=normalize(mix(normal,mat3(viewMatrix)*rain,.91*wet));
    roughnessFactor=mix(.74,.378,wet);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    vec3 eye=normalize(cameraPosition-localP);
    vec3 reflected=reflect(-eye,rain);
    // The puddles catch the work light, the horizon band and the low eclipse.
    float fres=pow(1.-max(eye.y,0.),3.);
    float roll=pow(max(0.,dot(reflected,normalize(vec3(-.735,.295,-1.)))),45.);
    float sky=.32+.68*smoothstep(.14,.5,reflected.y+.18*ripple);
    vec3 sheen=vec3(.16,.21,.235)*sky+vec3(.28,.335,.36)*roll;
    vec3 lamp=normalize(vec3(10.12,4.2,-6.1)-localP);
    float windows=pow(max(0.,dot(lamp,reflected)),36.);
    sheen+=windows*vec3(.38,.154,.045)*smoothstep(.2,.6,fine.r);
    outgoingLight=mix(outgoingLight,min(outgoingLight,vec3(.67)),.74+.22*smoothstep(.46,.71,eye.y));
    outgoingLight+=sheen*wet*stone*(.046+.52*fres);
    #include <opaque_fragment>`,
        );
  };
  return tiles;
}
export function lantern(parent: T.Object3D, f: Foundry, x: number, y: number, z: number, size = 1) {
  const u = group(parent, x, y, z);
  u.scale.setScalar(size);
  drum(u, f.gold, 0, 0.225, 0, 0.107, 0.28, 0.14, 6);
  for (const [h, r] of [
    [0, 0.115],
    [0.08, 0.142],
    [0.374, 0.163],
    [0.411, 0.13],
  ] as const)
    drum(u, f.iron, 0, h, 0, r, 0.046, r, 6);
  drum(u, f.bronze, 0, 0.47, 0, 0.149, 0.11, 0.03, 6);
  oval(u, f.bronze, 0, 0.55, 0, 0.032, 0.05, 0.032, 8);
  for (let i = 0; i < 6; i++) {
    const g = group(u, 0, 0, 0, (i * tau) / 6);
    beam(g, f.iron, [0, 0.07, 0.109], [0, 0.378, 0.145], 0.012);
  }
}
// The cover is bolted down flush with the paving. The right-hand quarter was
// replaced with a coarse drain grate. Water collects in the recessed channels.
function serviceCover(scene: T.Scene, f: Foundry) {
  const cover = group(scene, 3.14, 0.004, 0.98, -0.28);
  cover.name = 'compass';
  const rust = f.alloy(0x5d483e, 0.39, 0.53, 0.84),
    steel = f.alloy(0x4a4e55, 0.42, 0.46, 0.73);
  const paint = f.alloy(0x8a5c2a, 0.16, 0.58, 0.76);
  const random = seed(1508);
  const sector = (r: number, width: number, y: number, m: T.Material, start = 0, length = tau) => {
    const geo = new T.RingGeometry(
      r - width,
      r,
      Math.max(3, Math.ceil((112 * length) / tau)),
      1,
      start,
      length,
    );
    mesh(cover, geo, m, 0, y, 0).rotation.x = -Math.PI / 2;
  };
  drum(cover, f.black, 0, -0.065, 0, 2.265, 0.134, 2.265, 80);
  for (let i = 0; i < 8; i++) {
    const begin = (i * tau) / 8;
    sector(2.28, 0.16, 0.009, i === 5 || i === 2 ? rust : steel, begin, 0.769);
    if (i !== 2 && i !== 7) sector(2.22, 0.012, 0.011, f.black, begin, 0.764);
    sector(2.07, 0.074, 0.013, i === 6 ? rust : f.iron, begin, 0.776);
    if (i !== 3) sector(1.98, 0.12, 0.011, i < 2 ? steel : rust, begin, 0.763);
    if (i !== 2 && i !== 3) sector(1.835, 1.49, 0.006, i === 5 ? steel : f.iron, begin, 0.774);
    const side = group(cover, 0, 0, 0, begin);
    for (let j = 0; j < 5; j++) {
      const lug = group(side, 0, 0, 0, 0.079 + j * 0.155);
      drum(lug, j % 2 ? f.black : rust, 0, 0.016, 2.157, 0.037, 0.017, 0.033, 6);
      if (i === 4 || i === 5) {
        box(lug, steel, 0, 0.012, 1.12, 0.043, 0.019, 1.51);
        box(lug, f.iron, 0, 0.008, 1.12, 0.089, 0.009, 1.51);
      }
    }
    if (i === 5 || i === 4) continue;
    const brace = group(side, 0, 0, 0, 0.01);
    box(brace, rust, 0, 0.009, 1.12, 0.081, 0.009, 1.65);
    for (const s of [-1, 1]) {
      box(brace, steel, s * 0.037, 0.017, 1.12, 0.015, 0.012, 1.65);
      for (const d of [0.51, 1.68]) drum(brace, f.black, s * 0.028, 0.024, d, 0.014, 0.012, undefined, 6);
    }
  }
  for (let j = 0; j < 5; j++) sector(0.57 + j * 0.291, 0.032, 0.016, steel, Math.PI / 2, Math.PI / 2);
  for (let i = 0; i < 75; i++) {
    const a = random() * tau;
    if (a > 3.48 && a < 5.2) continue;
    sector(2.25, 0.026 * random() + 0.009, 0.013, paint, a, 0.018 + random() * 0.084);
  }
  // Seal ring, two pairs of lever sockets and a cracked pressure plate.
  drum(cover, rust, 0, 0.019, 0, 0.39, 0.022, undefined, 36);
  drum(cover, f.black, 0, 0.035, 0, 0.313, 0.011, undefined, 36);
  drum(cover, steel, 0, 0.041, 0, 0.207, 0.012, undefined, 10);
  box(cover, f.black, 0, 0.048, 0, 0.239, 0.005, 0.071);
  for (const side of [-1, 1]) {
    box(cover, steel, side * 1.34, 0.021, 0.12, 0.24, 0.025, 0.51);
    box(cover, f.black, side * 1.34, 0.035, 0.12, 0.107, 0.005, 0.304);
    box(cover, rust, side * 1.34, 0.041, 0.12, 0.059, 0.012, 0.31);
  }
  for (const [x, z, w, l, a] of [
    [0.23, 1.25, 0.68, 0.48, -0.31],
    [0.23, 1.65, 0.65, 0.31, -0.22],
    [-0.66, -1.52, 0.83, 0.26, 0.47],
  ] as const) {
    const patch = group(cover, x, 0.025, z, a);
    box(patch, steel, 0, 0, 0, w, 0.018, l);
    for (let i = 0; i < 7; i++) box(patch, rust, 0, 0.011, ((i - 3) * l) / 7, w, 0.007, 0.013);
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        drum(patch, f.black, i * (w / 2 - 0.049), 0.013, j * (l / 2 - 0.054), 0.024, 0.021, undefined, 6);
  }
  weld(cover, false).children.forEach((c) => (c.receiveShadow = true));
}

// Projecting fittings are kept below the lip or beyond the legal foot circle.
function rail(
  p: T.Object3D,
  f: Foundry,
  span: number,
  slope: number,
  high: boolean,
  light: boolean,
  random: () => number,
) {
  const n = Math.ceil(span / 1.67),
    h = high ? 0.86 : 0.59;
  const post: XYZ[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n - 0.5;
    const x = t * span + (i > 0 && i < n && !slope ? (random() - 0.5) * 0.22 : 0),
      y = slope * t;
    const lean = slope ? 0 : (random() - 0.5) * 0.21;
    const h1 = h + (slope ? 0 : (random() - 0.55) * 0.16);
    const pos: XYZ = [x + lean, y + h1, 0];
    post.push(pos);
    const r = i === 0 || i === n ? 0.048 : 0.034;
    beam(p, f.iron, [x, y - 0.035, 0], pos, r);
    box(p, f.black, x, y + 0.015, 0, 0.159, 0.06, 0.16);
    drum(p, random() > 0.5 ? f.oxide : f.iron, x + lean * 0.16, y + 0.093, 0, r * 1.4, 0.116, undefined, 8);
    drum(p, f.iron, pos[0], pos[1], 0, r * 1.5, 0.078, undefined, 8);
    if (i === 0 && light) lantern(p, f, pos[0], pos[1] + 0.028, 0, 0.63);
    else if (!slope) hoop(p, f.oxide, pos[0], pos[1] - 0.044, 0, 0.063, 0.013, 10).rotation.y = Math.PI / 2;
  }
  for (let i = 0; i < n; i++) {
    const a = post[i]!,
      b = post[i + 1]!,
      mid: XYZ = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, -0.024];
    if (slope || (high && random() > 0.37)) {
      beam(p, slope ? f.iron : f.oxide, a, b, 0.037);
      if (slope || random() > 0.45) beam(p, f.iron, [a[0], a[1] - 0.392, 0], [b[0], b[1] - 0.392, 0], 0.019);
      if (random() > 0.46) {
        const t = group(p, ...mid);
        t.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
        for (let k = -3; k <= 3; k++)
          drum(t, k === 0 ? f.oxide : f.wood, 0.022 * k, 0, 0, 0.046, 0.021, 0.046, 8).rotation.z =
            Math.PI / 2;
      }
    } else if (random() > 0.21) {
      mid[1] -= 0.12 + random() * 0.22;
      pipe(p, f.black, 0.023, [a, mid, b], 10, 6);
      if (high)
        pipe(
          p,
          f.oxide,
          0.014,
          [
            [a[0], a[1] - 0.27, 0],
            [mid[0], mid[1] - 0.36, -0.064],
            [b[0], b[1] - 0.27, 0],
          ],
          8,
          5,
        );
    } else {
      pipe(p, f.black, 0.021, [a, [a[0] + 0.16, a[1] - 0.24, -0.2], [a[0] + 0.29, -0.47, -0.325]], 9, 6);
    }
  }
}
export function masonry(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const floor = ground(scene, wetStone(f, clock));
  const block = group(scene),
    rails = group(scene),
    steps = group(scene, stair.x, 0, stair.z, stair.yaw);
  block.name = 'substructure';
  rails.name = 'balustrade';
  steps.name = 'stair';
  const random = seed(417),
    stones = [f.plaster, f.alloy(0x4a4e55, 0.07, 0.62, 0.46), f.alloy(0x8a8f96, 0.1, 0.54, 0.5)];
  const moss = f.alloy(0x4f4835, 0.01, 0.93, 1.27);
  for (const layer of ['main', 'upper'] as const) {
    const ps = contours[layer],
      high = layer === 'upper';
    ps.forEach((a, i) => {
      const b = ps[(i + 1) % ps.length]!;
      // Matched stair ends are open. Recesses on the upper level are vaulted separately.
      if ((high && i === 8) || (!high && [4, 5, 6, 7, 8, 9].includes(i))) return;
      const { p, len } = course(block, a, b),
        crack = !high && i >= 17 && i <= 21;
      const wall = high && [6, 7, 10].includes(i);
      if (wall) {
        box(p, f.black, 0, -1.5, 0.78, len, 2.99, 0.2);
        box(p, stones[1]!, 0, -4.19, 0.32, len, 3.3, 0.15);
      } else box(p, stones[1]!, 0, -2.61, 0.22, len + 0.02, 5.17, 0.35);
      const count = Math.ceil(len / 0.78),
        w = len / count;
      for (let row = 0; row < (wall ? 1 : high ? 11 : 6); row++)
        for (let j = 0; j < count; j++) {
          const x = (j + 0.5) * w - len * 0.5;
          box(
            p,
            stones[Math.floor(random() * 3)]!,
            x,
            -0.195 - row * 0.39,
            (row ? 0.092 : 0.02) - random() * 0.07,
            w - 0.012,
            0.38,
            0.26 + random() * 0.09,
            row ? 0 : 0.022,
          );
          if (!row && random() < 0.46 && !wall) {
            for (let k = 0; k < 8; k++) {
              const h = random() * 0.53;
              oval(
                p,
                moss,
                x + random() * 0.38 - 0.19,
                -0.14 - h,
                -0.116,
                0.031 + random() * 0.06,
                h + 0.07,
                0.048,
                6,
              );
            }
          }
        }
      if (!crack && !high && len > 1.44) {
        box(p, f.iron, 0, -0.464, -0.108, len, 0.056, 0.084);
        for (let j = 0; j < count; j++) {
          const x = (j + 0.5) * w - len * 0.5;
          box(p, f.iron, x, -0.47, -0.185, 0.116, 0.441, 0.054);
          for (const h of [-0.303, -0.48, -0.636])
            drum(p, f.bronze, x, h, -0.218, 0.037, 0.036, 0.036, 6).rotation.x = Math.PI / 2;
          if (j % 4 === 0) hoop(p, f.oxide, x, -0.618, -0.247, 0.154, 0.032, 15);
        }
      }
      if (!crack && len > 1.26 && !(high && [3, 4, 9].includes(i))) {
        const q = course(rails, a, b).p;
        rail(q, f, len - 0.12, 0, high || (!high && i > 9 && i < 14), !high && i === 11, random);
      }
    });
  }
  // The support plane passes through each tread midpoint.
  const { run, width, height } = stair,
    n = 16;
  for (let j = 0; j < n; j++) {
    const h = ((j + 0.5) * height) / n,
      z = (-(j + 0.5) * run) / n;
    box(steps, stones[1]!, 0, h * 0.5 - 0.066, z, width, h + 0.1, run / n + 0.002);
    const seam = Math.sin(j * 11.8) * 0.49;
    for (const side of [-1, 1]) {
      const w = width / 2 - seam * side;
      const mat = j === 9 && side === -1 ? f.iron : stones[random() > 0.45 ? 0 : 2]!;
      box(
        steps,
        mat,
        seam + w * side * 0.5,
        h - 0.051,
        z,
        w - 0.008,
        0.103,
        run / n + 0.012,
        0.012 + random() * 0.019,
      );
    }
    if ([2, 3, 4, 11, 12].includes(j)) {
      const x = j < 8 ? 0.65 : -0.75;
      box(steps, f.iron, x, h + 0.004, z, 0.65, 0.012, 0.27);
      for (const side of [-1, 1])
        drum(steps, f.oxide, x + 0.27 * side, h + 0.013, z, 0.021, 0.009, undefined, 6);
    }
    if (j === 1 || j === 2 || j === 12)
      box(steps, f.iron, -0.57, h - 0.058, z + (run / n) * 0.5 + 0.011, 1.12, 0.054, 0.028);
  }
  for (const side of [-1, 1]) {
    const p = group(rails, stair.x, 0, stair.z, stair.yaw);
    const bar = group(p, width * 0.483 * side, height / 2, -run / 2, Math.PI / 2);
    rail(bar, f, run, height, true, side === -1, random);
    beam(bar, f.plaster, [-run / 2, -height / 2 + 0.035, 0], [run / 2, height / 2 + 0.035, 0], 0.14, 0.135);
  }
  weld(block);
  weld(steps);
  weld(rails);
  serviceCover(scene, f);
  return { floor, occluders: [floor, block, steps] };
}
