import * as T from 'three';
import { LAST_LIGHT_WALK, LAST_LIGHT_OBSTACLES } from '../last-light-layout';
import {
  type Foundry,
  type XYZ,
  group,
  box,
  pipe,
  drum,
  mesh,
  beam,
  oval,
  hoop,
  seed,
  tau,
  weld,
  v,
} from './forge';
import type { LastLightState } from '../../scenes/last-light-visual';

function deck(scene: T.Scene, f: Foundry) {
  const tiles = f.alloy(0x69716b, 0.32, 0.37, 0.67);
  const base = tiles.onBeforeCompile;
  tiles.customProgramCacheKey = () => 'flooded';
  tiles.onBeforeCompile = (s, r) => {
    base.call(tiles, s, r);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `
 vec2 slab=localP.xz*vec2(.92,1.64);
 slab.x+=.5*mod(floor(slab.y),2.);
 vec2 joint=fract(slab+.018*(fine.r-.5));
 vec2 gap=min(joint,1.-joint);
 float gr=min(gap.x,gap.y*.65);
 float mortar=smoothstep(.003,.015,gr);
 float brick=fract(sin(dot(floor(slab),vec2(18.32,13.64)))*263.92);
 float wet=smoothstep(.35,.53,dirt.r+fine.r*.13);
 diffuseColor.rgb*=mix(vec3(.14),mix(vec3(.72,.61,.58),vec3(1.2,1.,.87),brick),mortar);
 diffuseColor.rgb*=1.-.53*wet;
 diffuseColor.rgb+=vec3(.12,.17,.15)*wet*smoothstep(.8,1.,fine.g)*.33;
 #include <roughnessmap_fragment>`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 roughnessFactor=mix(.7,.18,wet);
 normal=normalize(normal+mat3(viewMatrix)*vec3(sign(.5-joint.x)*step(gap.x,gap.y),0.,sign(.5-joint.y)*step(gap.y,gap.x))*.45*(1.-smoothstep(.006,.026,gr)));`,
      );
  };
  const structure = group(scene);
  const verts: number[] = [],
    edges = new Map<string, [XYZ, XYZ] | null>();
  for (const tri of LAST_LIGHT_WALK) {
    for (let i = 0; i < 3; i++) {
      const a = tri.points[i]! as XYZ,
        b = tri.points[(i + 1) % 3]! as XYZ;
      verts.push(...a);
      const key = [a.join(), b.join()].sort().join('|');
      edges.set(key, edges.has(key) ? null : [a, b]);
    }
  }
  const top = new T.BufferGeometry();
  top.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  top.computeVertexNormals();
  const floor = mesh(scene, top, tiles);
  floor.receiveShadow = true;
  const under = group(scene);
  for (const pair of edges.values()) {
    if (!pair) continue;
    const [a, b] = pair,
      length = v(...a).distanceTo(v(...b));
    if (length < 0.03 || Math.abs(a[1] - b[1]) > 0.45) continue;
    const p = group(
      structure,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      Math.atan2(a[2] - b[2], b[0] - a[0]),
    );
    box(p, f.plaster, 0, -0.22, 0, length + 0.02, 0.421, 0.18);
    box(p, f.iron, 0, -0.06, 0, length + 0.04, 0.135, 0.24);
    box(p, f.oxide, 0, -0.365, 0, length + 0.03, 0.07, 0.212);
    if (length > 0.51 && a[1] > 2 && b[1] > 2 && Math.min(a[0], b[0]) > 4.44) {
      for (let j = 0; j <= Math.ceil(length / 1.4); j++) {
        const x = length * (j / Math.ceil(length / 1.4) - 0.5);
        box(p, f.iron, x, 0.43, 0, 0.058, 1.16, 0.058);
        drum(p, f.bronze, x, 1, 0, 0.055, 0.086);
      }
      for (const y of [0.45, 0.99]) box(p, f.iron, 0, y, 0, length, 0.045, 0.051);
    }
  }
  for (const s of [-1, 1]) {
    const x = 2 + 0.873 * s,
      z = -0.5 + 0.3742 * s;
    for (const h of [-0.12, 0.56, 0.95])
      beam(
        structure,
        h > 0.9 ? f.bronze : f.iron,
        [x, h, z],
        [x + 1.5, h + 2.6, z - 3.5],
        h < 0 ? 0.135 : 0.036,
      );
    for (let j = 0; j <= 5; j++) {
      const u = j / 5;
      drum(structure, f.iron, x + 1.5 * u, 0.46 + 2.6 * u, z - 3.5 * u, 0.04, 1.19);
      drum(structure, f.bronze, x + 1.5 * u, 0.99 + 2.6 * u, z - 3.5 * u, 0.064, 0.093);
    }
  }
  for (let j = 1; j < 22; j++) {
    const u = j / 22;
    box(structure, f.wood, 2 + 1.5 * u, 0.044 + 2.6 * u, -0.5 - 3.5 * u, 1.72, 0.038, 0.18).rotation.set(
      0.599,
      -0.405,
      0,
      'YXZ',
    );
  }
  for (let i = 0; i < 8; i++) {
    box(under, f.iron, 4.88 + i * 1.1, 2.37, -5.24, 0.21, 0.36, 4.2);
    box(under, f.oxide, 4.88 + i * 1.1, 2.21, -5.24, 0.29, 0.08, 4.2);
  }
  under.name = 'substructure';
  structure.name = 'deck';
  floor.name = 'floor';
  weld(under);
  weld(structure);
  return floor;
}

export function pumpingHouse(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const floor = deck(scene, f);
  const { iron, bronze, black, wood, oxide, plaster, gold, ice } = f;
  const random = seed(6113),
    shell = group(scene),
    lamps: XYZ[] = [],
    devices = new Map<string, T.Group>();
  const telltales = new Map<string, T.MeshBasicMaterial>();
  const flames: T.Mesh[] = [],
    spinning: T.Group[] = [],
    shimmers: T.Sprite[] = [];
  const wheel = (g: T.Group, x: number, y: number, z: number, r: number, m: T.Material) => {
    hoop(g, m, x, y, z, r, r * 0.076);
    for (let j = 0; j < 4; j++) box(g, m, x, y, z, r * 0.08, r * 2, 0.04).rotation.z = (j * tau) / 8;
    drum(g, bronze, x, y, z, r * 0.234, r * 0.4).rotation.x = Math.PI / 2;
  };
  function vessel(g: T.Group, x: number, z: number, r: number, h: number, m: T.Material) {
    drum(g, m, x, h * 0.48, z, r, h * 0.89, r, 40);
    oval(g, m, x, h * 0.91, z, r, r * 0.63, r, 32);
    for (const u of [0.09, 0.29, 0.79, 0.91]) {
      drum(g, iron, x, h * u, z, r * 1.075, 0.092);
      drum(g, bronze, x, h * u + 0.04, z, r * 1.09, 0.018);
      for (let j = 0; j < 12; j++)
        oval(
          g,
          bronze,
          x + r * 1.08 * Math.sin((j * tau) / 12),
          h * u,
          z + r * 1.08 * Math.cos((j * tau) / 12),
          0.023,
          0.023,
          0.023,
          8,
        );
    }
  }
  // Broken nave with missing roof bays. The openings frame the city at both heights.
  for (const x of [-5.54, 15.5])
    for (const z of [-7.8, -2.4, 3, 8.4]) {
      const s = x < 0 ? 1 : -1;
      const bay = group(shell, x, 0, z);
      for (let k = 0; k < 19; k++) box(bay, plaster, 0, -2.77 + k * 0.495, 0, 0.96, 0.476, 0.96, 0.035);
      for (const y of [-0.3, 0.41, 4.71, 5.9]) box(bay, iron, 0, y, 0, 1.2, 0.24, 1.17);
      for (let k = 0; k < 3; k++) {
        const h = 6.1 + k * 0.26;
        pipe(
          bay,
          k === 1 ? oxide : iron,
          0.129,
          [
            [0, 5, 0],
            [s * 0.39, h, 0],
            [s * 2, h + 1.49, 0],
            [s * 5.3, h + 2.13, 0],
            [s * 10.51, h + 2.55, 0],
          ],
          26,
        );
      }
      if (z < 8) {
        for (const y of [4.91, 5.49, 5.92]) box(bay, iron, 0, y, 2.7, 0.32, 0.17, 5.4);
        for (let j = 0; j < 5; j++)
          box(bay, oxide, 0, 5.42, 0.54 + j * 1.08, 0.18, 0.14, 1.48).rotation.x = (j % 2 ? 1 : -1) * 0.742;
        for (let k = 0; k < 10; k++)
          box(
            bay,
            iron,
            s * (k * 0.51 + 0.51),
            6.97 + 2.27 * Math.sqrt(k * 0.1),
            2.69,
            0.58,
            0.102,
            5.39,
          ).rotation.z = s * 0.28;
      }
      for (let i = 0; i < 3; i++) {
        const dx = s * (0.63 + i * 0.21);
        drum(bay, i === 1 ? bronze : oxide, dx, 1.83, 0, 0.106, 7.7);
        for (const y of [0.42, 2.72, 4.97]) drum(bay, iron, dx, y, 0, 0.134, 0.136);
      }
      wheel(bay, 0.77 * s, 1.24, 0.19, 0.285, oxide);
    }
  for (const z of [-7.84, 8.48]) {
    for (let i = 0; i < 4; i++) {
      const y = 5.6 + i * 0.31;
      pipe(
        shell,
        black,
        0.028,
        [
          [-5.4, y, z],
          [0.2, y - 1.46 - i * 0.32, z + 0.24],
          [7.6, y - 0.65, z],
          [15.3, y + 0.46, z],
        ],
        40,
      );
    }
    for (let i = 0; i < 3; i++)
      beam(shell, i === 0 ? bronze : iron, [-5.5, -0.38 - i * 0.31, z], [15, -0.38 - i * 0.31, z], 0.16);
  }
  const cable: XYZ[] = [
    [-5.5, 5.5, -2.4],
    [-1, 3.83, -1.9],
    [3, 4.53, -2.1],
    [8, 5.6, -2.2],
    [12, 4.38, -2.1],
    [15.5, 5.9, -2.4],
  ];
  pipe(shell, black, 0.024, cable, 48);
  const line = new T.CatmullRomCurve3(cable.map((p) => v(...p)));
  for (let i = 1; i < 18; i++) {
    const a = line.getPointAt(i / 18);
    lamps.push([a.x, a.y - 0.15, a.z]);
  }
  for (const [x, y, z] of lamps) {
    drum(shell, iron, x, y + 0.102, z, 0.129, 0.09, 0.047);
    oval(shell, gold, x, y, z, 0.055, 0.095, 0.055, 12);
    f.glow(scene, x, y, z, 1.33);
  }
  for (let i = 0; i < 6; i++) {
    const z = -7.22 + i * 0.64;
    beam(shell, i % 2 ? iron : oxide, [4.6, 2.14, z], [12.9, 2.14, z], 0.104);
  }
  // Woven tarpaulins on the gallery, with uneven, rain-heavy folds.
  const tar = f.alloy(0x963c1c, 0.05, 0.73, 1.6, true);
  for (const [x, z, width, len] of [
    [6.9, -3, 2.8, 1.41],
    [10.98, -2.22, 2.3, 1.61],
    [-4.72, -1, 1.86, 3.28],
    [13.4, 7.8, 2.7, 4.3],
  ] as const) {
    const geo = new T.PlaneGeometry(width, len, 44, 22),
      p = geo.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        t = 0.5 - p.getY(i) / len;
      p.setXYZ(
        i,
        u,
        p.getY(i) - t * (0.25 * Math.cos(3 * u) + 0.071 * random()),
        0.113 * Math.sin(13 * u + t) + 0.16 * t,
      );
    }
    geo.computeVertexNormals();
    mesh(shell, geo, tar, x, (len > 2 ? 5.9 : 3.49) - len / 2, z);
  }
  // Steam return under the gallery and the flexible run to the pump.
  for (let i = 0; i < 4; i++) {
    const z = -3.61 - i * 0.29;
    pipe(
      shell,
      i % 2 ? oxide : iron,
      0.093,
      [
        [4.76, 1.94, z],
        [7.93, 1.96, z],
        [11.45, 1.96, z],
        [13.11, 2.13, z],
        [13.48, 2.87, z],
        [13.7, 4.31, z],
      ],
      28,
    );
  }
  for (const x of [5.28, 7.01, 8.38, 9.63, 11.21, 12.4]) {
    box(shell, iron, x, 2.13, -4.18, 0.067, 0.56, 1.89);
    drum(shell, bronze, x, 1.79, -3.44, 0.123, 0.11);
    oval(shell, gold, x, 1.681, -3.44, 0.069, 0.11, 0.069);
    f.glow(scene, x, 1.661, -3.42, 1.65, 0xff883a, 0.93);
  }
  for (let i = 0; i < 3; i++) {
    const u = i * 0.085;
    pipe(
      shell,
      i === 2 ? oxide : black,
      0.036,
      [
        [4.71, 0.036, -4.87],
        [4.54 + u, 0.061, -2.15],
        [5.43 + u, 0.041, -0.83],
        [7.32, 0.037, -0.44 + u],
        [10.2, 0.048, -0.02 + u],
        [12.42, 0.09, 0.63 + u],
        [13.37, 0.1, 3.14],
      ],
      65,
    );
  }
  for (let j = 0; j < 2; j++) {
    const cover = group(shell, 3.86 + j * 0.61, 0.029, 2.15, -0.14);
    box(cover, iron, 0, 0, 0, 0.593, 0.048, 0.93);
    for (let i = 0; i < 12; i++) box(cover, black, 0, 0.029, -0.36 + i * 0.065, 0.45, 0.012, 0.036);
    for (const s of [-1, 1])
      for (const k of [-1, 1]) drum(cover, bronze, 0.242 * s, 0.032, 0.401 * k, 0.022, 0.013, 0.022, 6);
  }
  shell.name = 'shell';
  weld(shell);
  for (const o of LAST_LIGHT_OBSTACLES) {
    const [x, y, z] = o.position as XYZ,
      g = group(scene, x, y, z, o.yaw),
      body = group(g),
      id = o.id;
    devices.set(id, g);
    const panel = f.lit(0xff942f, 3);
    telltales.set(id, panel);
    if (id.startsWith('pier')) {
      const h = id.startsWith('pier-under') ? 2.5 : 4.8;
      drum(body, iron, 0, h / 2, 0, 0.197, h);
      for (const t of [0.1, h - 0.2]) drum(body, bronze, 0, t, 0, 0.273, 0.24);
      for (const s of [-1, 1]) beam(body, iron, [0, h - 1, 0], [s * 0.97, h, 0], 0.081);
    } else if (id.startsWith('shelf')) {
      const w = o.bounds[2]! - 0.08;
      for (const s of [-1, 1]) box(body, iron, s * w, 1.1, 0, 0.07, 2.23, 0.65);
      for (let j = 0; j < 5; j++) {
        box(body, wood, 0, 0.24 + j * 0.451, 0, w * 2, 0.069, 0.69);
        for (let i = -w + 0.14; i < w - 0.12; i += 0.257) {
          if (random() < 0.27) continue;
          const h = 0.11 + random() * 0.25;
          if (random() < 0.54)
            drum(body, random() < 0.5 ? iron : bronze, i, 0.274 + j * 0.451 + h / 2, 0.045, 0.102, h);
          else box(body, wood, i, 0.274 + j * 0.451 + h / 2, 0, 0.24, h, 0.49);
        }
      }
    } else if (id === 'rest') {
      for (let j = 0; j < 6; j++) box(body, wood, 0, 0.414, -0.42 + j * 0.14, 2.59, 0.092, 0.129, 0.015);
      for (const s of [-1, 1]) box(body, iron, s, 0.2, 0, 0.152, 0.48, 0.69);
      for (const h of [0.61, 0.79]) box(body, wood, 0, h, -0.415, 2.59, 0.164, 0.071, 0.014);
      box(body, tar, -0.83, 0.49, 0, 0.63, 0.114, 0.78, 0.05);
    } else if (id === 'furnace') {
      box(body, iron, 0, 0.25, 0, 1.56, 0.54, 0.96, 0.09);
      for (const s of [-1, 1]) box(body, plaster, s * 0.67, 0.535, 0, 0.16, 0.4, 0.98, 0.04);
      for (let j = 0; j < 13; j++) {
        const t = random() - 0.5;
        const tongue = mesh(g, new T.SphereGeometry(1, 10, 12), gold, t, 0.667, 0.4 * (random() - 0.5));
        const verts = tongue.geometry.attributes.position!;
        for (let i = 0; i < verts.count; i++) {
          const h = (verts.getY(i) + 1) * 0.5;
          verts.setXYZ(
            i,
            verts.getX(i) * (1 - h) + h * 0.22 * Math.sin(h * 7 + j),
            h,
            verts.getZ(i) * (1 - h),
          );
        }
        flames.push(tongue);
        oval(body, j % 2 ? panel : oxide, t, 0.548, 0.6 * (random() - 0.5), 0.184, 0.119, 0.157, 10);
        const glow = f.glow(g, t, 0.592 + random() * 0.21, 0.04, 1.4, 0xff6218, 0.54);
        shimmers.push(glow);
      }
      for (let i = 0; i < 11; i++) box(body, iron, -0.54 + i * 0.108, 0.49, 0.489, 0.028, 0.4, 0.052);
    } else if (id === 'core') {
      drum(body, iron, 0, 0.184, 0, 1.54, 0.34, 1.33, 48);
      vessel(body, 0, -0.28, 1.04, 3.69, oxide);
      for (const s of [-1, 1]) {
        vessel(body, s * 1.27, 0.27, 0.34, 2.8, iron);
        pipe(body, bronze, 0.115, [
          [s * 1.27, 2.7, 0.27],
          [s * 1.27, 3.4, 0.24],
          [s * 0.46, 3.93, 0],
          [0, 4.02, 0],
        ]);
      }
      for (const y of [4.1, 4.42, 4.75]) drum(body, iron, 0, y, -0.28, 0.68, 0.19, 0.61);
      for (let j = 0; j < 3; j++)
        hoop(body, j === 1 ? panel : bronze, 0, 1.99, 0.872, 0.941 - 0.105 * j, 0.063, 64);
      oval(body, black, 0, 1.99, 0.751, 0.834, 0.836, 0.21);
      oval(body, panel, 0, 1.99, 0.924, 0.5, 0.5, 0.12);
      const fan = group(g, 0, 1.99, 1.113);
      wheel(fan, 0, 0, 0, 0.711, iron);
      weld(fan);
      spinning.push(fan);
      f.glow(g, 0, 1.99, 1.31, 3.94);
    } else if (id === 'storage') {
      box(body, iron, 0, 0.934, 0, 2.21, 1.72, 1.45, 0.085);
      for (let j = 0; j < 4; j++)
        for (let i = -1; i <= 1; i++) {
          const h = 0.315 + 0.398 * j;
          box(body, wood, i * 0.703, h, 0.735, 0.678, 0.374, 0.1, 0.024);
          box(body, bronze, i * 0.703, h, 0.809, 0.243, 0.074, 0.056, 0.017);
          box(body, panel, i * 0.703, h + 0.11, 0.79, 0.11, 0.022, 0.011);
        }
      for (const s of [-1, 1]) {
        box(body, bronze, 1.1 * s, 0.921, 0, 0.064, 1.82, 1.57);
        const doors = group(body, 1.14 * s, 0.12, 0, (s * Math.PI) / 2);
        for (const u of [-0.36, 0.36]) {
          box(doors, iron, u, 0.812, 0.011, 0.694, 1.63, 0.055, 0.035);
          for (let j = 0; j < 5; j++) box(doors, black, u, 1.27 + j * 0.049, 0.042, 0.43, 0.024, 0.024);
          box(doors, wood, u, 0.83, 0.056, 0.6, 0.48, 0.045, 0.021);
          box(doors, bronze, u, 0.81, 0.098, 0.18, 0.094, 0.052, 0.017);
          box(doors, panel, u, 0.969, 0.087, 0.16, 0.033, 0.013);
          for (const j of [-1, 1]) box(doors, bronze, u + j * 0.252, 0.41, 0.042, 0.024, 0.491, 0.027);
        }
      }
    } else if (id === 'purifier') {
      for (const s of [-1, 1]) {
        vessel(body, s * 0.87, 0, 0.444, 1.53, iron);
        pipe(body, bronze, 0.079, [
          [s * 0.88, 1.46, 0],
          [s * 0.75, 1.91, 0],
          [s * 0.21, 1.86, 0],
          [0, 1.49, 0],
        ]);
        wheel(body, s * 0.867, 0.94, 0.489, 0.22, oxide);
      }
      drum(body, ice, 0, 0.971, 0, 0.298, 1.03);
      for (let j = 0; j < 9; j++)
        hoop(body, bronze, 0, 0.451 + j * 0.125, 0, 0.329, 0.037).rotation.x = Math.PI / 2;
      drum(body, iron, 0, 0.293, 0, 0.434, 0.485);
      hoop(body, panel, 0, 0.61, 0, 0.34, 0.021).rotation.x = Math.PI / 2;
      f.glow(g, 0, 1, 0.41, 2.9, 0x34ffe9);
    } else if (id === 'offering') {
      box(body, wood, 0, 0.433, 0, 1.85, 0.845, 1.029, 0.047);
      for (const u of [-0.81, -0.45, 0, 0.45, 0.81]) box(body, bronze, u, 0.436, 0.53, 0.047, 0.811, 0.057);
      for (const h of [0.14, 0.816]) box(body, iron, 0, h, 0.528, 1.87, 0.065, 0.075);
      for (const u of [-0.64, -0.23, 0.23, 0.64]) hoop(body, bronze, u, 0.51, 0.57, 0.103, 0.016);
      for (let i = -2; i <= 2; i++) {
        const h = 2.61 - Math.abs(i) * 0.32;
        drum(body, bronze, i * 0.317, h * 0.5, -0.415, 0.129, h);
        drum(body, black, i * 0.317, h, -0.415, 0.144, 0.123);
      }
      for (let j = 0; j < 4; j++) {
        const u = (j - 1.5) * 0.415;
        drum(body, iron, u, 0.903, 0.119, 0.167, 0.113, 0.192);
        drum(body, panel, u, 1.02, 0.119, 0.033, 0.188);
        f.glow(g, u, 1.16, 0.119, 0.8);
      }
      hoop(body, bronze, 0, 1.806, -0.23, 0.639, 0.043);
    } else if (id === 'growth') {
      vessel(body, 0, 0, 0.61, 1.12, iron);
      for (let i = 0; i < 3; i++) {
        const orbit = group(g, 0, 1.906, 0);
        hoop(orbit, i === 1 ? panel : bronze, 0, 0, 0, 0.78 - i * 0.13, 0.027).rotation.x = 0.33 + i * 0.749;
        weld(orbit);
        spinning.push(orbit);
      }
      oval(body, gold, 0, 1.906, 0, 0.216, 0.216, 0.216);
      f.glow(g, 0, 1.92, 0.211, 2.7);
    } else if (id === 'supply-can') vessel(body, 0, 0, 0.271, 0.69, iron);
    else {
      box(body, wood, 0, 0.37, 0, 0.7, 0.71, 0.71);
      for (const s of [-1, 1]) box(body, iron, s * 0.27, 0.37, 0, 0.045, 0.743, 0.751);
    }
    weld(body);
  }
  // A rent in the air continues the split in the deck. Nested moving
  // streamlines pull up into the same narrow throat without solid facets.
  const rift = group(scene, 1.86, 0, 5.26, 0.31);
  devices.set('rift', rift);
  const seam = group(rift);
  const abyss = f.alloy(0x071214, 0.26, 0.59, 0.5);
  const filament = f.lit(0x40c6c1, 1.25);
  for (let i = 0; i < 26; i++) {
    const angle = (i * tau) / 26,
      phase = i * 1.7;
    pipe(
      seam,
      i % 6 === 0 ? filament : abyss,
      i % 6 === 0 ? 0.011 : 0.038 + random() * 0.044,
      Array.from({ length: 19 }, (_, j) => {
        const u = j / 18,
          t = angle + u * 2.12 + 0.46 * Math.sin(7 * u + phase),
          r = Math.sin(u * Math.PI) ** 0.72 * (1 + 0.25 * Math.cos(11 * u + phase));
        return [
          (0.53 * Math.cos(t) + 0.17 * Math.sin(u * 7)) * r,
          u * 3.5 - 0.12,
          0.36 * r * Math.sin(t) + 0.74 * (1 - u),
        ] as XYZ;
      }),
      32,
      6,
    );
  }
  for (let i = 0; i < 13; i++) {
    const a = (i * tau) / 13;
    pipe(
      seam,
      i % 4 ? black : filament,
      0.006,
      [
        [0, 0, 0.32],
        [0.7 * Math.cos(a), 0.7, 0.6 * Math.sin(a)],
        [0.82 * Math.cos(a + 0.5), 1.43, 0.81 * Math.sin(a + 0.5)],
        [0.49 * Math.cos(a + 1), 2.17, 0.64 * Math.sin(a + 1)],
        [0, 3.35, 0],
      ],
      28,
    );
  }
  weld(seam, false);
  f.glow(rift, 0, 1.31, 0, 4, 0x4be5d7);
  const flare = f.glow(scene, 0, 0, 0, 5);
  let pulseAge = 0;
  return {
    devices,
    floor,
    pulse: (target: string, p: T.Vector3) => {
      flare.position.copy(devices.get(target.toLowerCase())?.position ?? p);
      flare.position.y += 1.4;
      pulseAge = 1;
    },
    update: (state: LastLightState, dt: number) => {
      const t = clock.value;
      seam.rotation.y = t * 0.47;
      seam.scale.set(0.88 + 0.18 * Math.sin(1.51 * t), 0.91 + 0.11 * Math.sin(t), 1);
      spinning.forEach((o, i) => {
        if (!i) o.rotation.z = t * 0.19 * state.moduleHealth.core;
        else o.rotation.y = t * (0.26 + i * 0.19);
      });
      for (const [id, h] of Object.entries(state.moduleHealth)) {
        const m = telltales.get(id)!;
        m.color.set(h < 0.5 ? 0xfa3512 : 0xff982a).multiplyScalar(0.09 + 3 * h + 0.35 * state.thickenLevel);
      }
      telltales
        .get('offering')!
        .color.set(0xff9937)
        .multiplyScalar(0.51 + state.offeringCharge * 5);
      telltales
        .get('growth')!
        .color.set(0xffb341)
        .multiplyScalar(1 + 0.24 * Object.values(state.growthLevels).reduce((a, b) => a + b, 0));
      flames.forEach((s, i) => {
        const l = Math.sin(t * 11 + i) + 0.5 * Math.sin(t * 17 + i * 4);
        s.scale.set(0.067, 0.187 + l * 0.105, 0.058);
        s.rotation.z = 0.28 * Math.sin(t * 6 + i) + 0.19 * l;
      });
      shimmers.forEach((s, i) => {
        s.position.y = 0.744 + 0.146 * Math.sin(t * 4.6 + i);
        s.material.opacity = 0.29 + 0.18 * Math.sin(t * 8.1 + i);
      });
      pulseAge = Math.max(0, pulseAge - dt);
      flare.material.opacity = pulseAge;
      flare.visible = pulseAge > 0;
    },
  };
}
