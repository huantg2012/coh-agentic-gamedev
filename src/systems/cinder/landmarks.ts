import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { flare } from '../crystal/actors';
import { randomStream } from '../crystal/forest';
import { apparition } from '../crystal/reveal';
import { displayDrop } from '../crystal/gear-fibres';
import { watchLandmarks } from '../crystal/tide-relics';
import { Clay, TAU, paint, polar, sin, cos, seat, type Point, type Ink } from './craft';
import { fired } from './fired';
import { shale } from './shale';
import { throat } from './works';

type Pile = RiftPresentationView['piles'][number];
const verdigris = 0x60eee3;
function glowing() {
  return new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
}

// The inner face and the outside of each piece have independent normals.
// Ragged thickness, a fired rim and a continuous grid of glaze cracks are
// preserved when a seam opens and the plate rolls away from the core.
export function glaze(
  g: Clay,
  rand: () => number,
  a: number,
  width: number,
  r: number,
  h: number,
  offset: number,
  color: Ink,
  turn = 1,
) {
  const n = 16,
    m = 8;
  const ph = rand() * TAU;
  const rough = Array.from({ length: n + 1 }, () => rand() - 0.5);
  const porcelain = paint(color);
  const lip = paint(0xbe8761, 0.87 + rand() * 0.38);
  const skin = porcelain.clone().lerp(new T.Color(0x634739), 0.42);
  function stitch(x: number, y: number) {
    const u = x / n,
      v = y / m,
      t = 2 * u - 1;
    const rim = x === 0 || x === n || y === m;
    const arch = Math.sqrt(Math.max(0, 1.1 - t * t));
    const angle =
      a + t * width * (0.19 + 0.81 * Math.sqrt(v)) + 0.411 * turn * v + 0.028 * sin(t * 5 + v * 2.7);
    const chip = rough[x]! * v * v * v + (rand() - 0.5) * 0.12;
    const curve = 1 - cos(v * 1.67);
    const z =
      offset +
      r *
        (sin(v * 1.58) * (0.84 + 0.11 * arch) -
          0.041 * curve +
          0.036 * sin(t * 6.7 + ph + v * 1.92) +
          chip * 0.066);
    const height =
      0.08 +
      h *
        (curve * (0.49 + 0.47 * arch + 0.071 * sin(4.21 * t + ph)) + 0.089 * chip + 0.066 * sin(t * 3.3) * v);
    const thickness = 0.46 - 0.21 * v + 0.09 * sin(t * 1.9 + ph) + rand() * 0.071;
    const shell = paint(porcelain, 0.27 + 0.84 * v + 0.21 * t + 0.067 * sin(t * 12.61));
    if (v < 0.43) shell.lerp(new T.Color(0x288b88), 0.51 * (1 - v / 0.43));
    const inner = g.point(polar(0, height, 0, z, angle), rim ? paint(lip, 1.41) : shell, u, v);
    const outer = g.point(
      polar(0, height - thickness * 0.62, 0, z + thickness * curve, angle),
      rim ? lip : paint(skin, 0.31 + 0.56 * v),
      u,
      v,
    );
    return [inner, outer];
  }
  let last: number[][] = [];
  for (let y = 0; y <= m; y++) {
    const row: number[][] = [];
    for (let x = 0; x <= n; x++) {
      const p = stitch(x, y);
      row.push(p);
      if (x && y) {
        const a = last[x - 1]!,
          b = last[x]!,
          c = row[x - 1]!;
        g.face(a[0]!, b[0]!, p[0]!, c[0]!);
        g.face(c[1]!, p[1]!, b[1]!, a[1]!);
      }
      if (x && y === m) g.face(row[x - 1]![0]!, p[0]!, p[1]!, row[x - 1]![1]!);
      if (y && (x === 0 || x === n)) g.face(last[x]![1]!, last[x]![0]!, p[0]!, p[1]!);
    }
    last = row;
  }
}

export function pellet(g: Clay, p: Point, r: number, color: Ink, n = 6, stretch = 1) {
  const top = g.point([p[0], p[1] + r * stretch, p[2]], paint(color, 1.53));
  const base = g.point([p[0], p[1] - r * stretch, p[2]], paint(color, 0.22));
  const a = [],
    b = [];
  for (let i = 0; i < n; i++) {
    const t = (i * TAU) / n;
    a.push(g.point(polar(p[0], p[1] + r * 0.56 * stretch, p[2], r * 0.86, t), color));
    b.push(g.point(polar(p[0], p[1] - r * 0.43 * stretch, p[2], r * 0.93, t + 0.23), paint(color, 0.74)));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    g.face(top, a[i]!, a[j]!);
    g.face(a[j]!, a[i]!, b[i]!, b[j]!);
    g.face(base, b[j]!, b[i]!);
  }
}

export function nest(pile: Pile, texture: T.Texture) {
  const root = new T.Group(),
    plates = new T.Group(),
    heart = new T.Group();
  root.name = pile.id;
  root.position.set(pile.position.x, 0, pile.position.y);
  const rand = randomStream(pile.position.x * 3571 + pile.position.y);
  root.rotation.y = -1.82 + rand() * 0.81;
  const roll = (Math.floor(pile.position.x / 43) + Math.floor(pile.position.y / 37)) % 3;
  const flat = roll === 2;
  root.rotation.y += (roll - 1) * 0.64;
  root.scale.set(0.94 + rand() * 0.19, flat ? 0.69 : 1.03 + rand() * 0.19, 0.97 + rand() * 0.35);
  root.userData.kilnForm = flat ? 'wind-scoured' : 'rolled';
  heart.userData.gear = 'cold-seam';
  plates.userData.gear = 'shell';
  root.add(heart, plates);
  const field = new Clay(),
    flecks = new Clay(),
    seam = new Clay();
  const crust = fired('porcelain'),
    sand = fired('kiln');
  const lamellae: T.Mesh[] = [];
  for (let j = 0; j < 3; j++) {
    const shell = new Clay(),
      n = roll === 1 ? 6 - j : 5 - j;
    const k = 1 - j * 0.28;
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n - j * 0.48 + rand() * 0.36;
      const back = 0.5 - 0.5 * cos(a);
      const gap = back < 0.28;
      const h = (gap ? 1.1 : 4.7 + back * 4.88) * (0.85 + rand() * 0.43 - j * 0.21);
      const ink = j === 0 ? (roll === 1 ? 0xb9c6ce : 0xb5b2ad) : j === 1 ? 0xa2b0b7 : 0x8bbdbf;
      glaze(
        shell,
        rand,
        a,
        0.69 + 0.16 * rand(),
        k * (9.3 + rand() * 3.42),
        h,
        k * 2.33,
        paint(ink, 0.85 + rand() * 0.32),
        0.61 + rand() * 0.41,
      );
    }
    const leaf = seat(plates, shell.geometry(), crust, 'glaze');
    leaf.matrixAutoUpdate = true;
    lamellae.push(leaf);
  }
  for (let j = 0; j < 31; j++) {
    const a = rand() * TAU,
      r = 11 + rand() * 6;
    const radius = 0.32 + rand() ** 1.54 * 3.22;
    shale(
      field,
      rand,
      polar(0, 0.01, 0, r, a),
      a + rand(),
      radius,
      radius * 0.11,
      rand() * 0.14,
      paint(j % 3 ? 0xad937d : 0x854329, 0.61 + 0.47 * rand()),
    );
  }
  for (let j = 0; j < 342; j++) {
    const d = j % 3 === 1;
    const a = rand() * TAU;
    const r = d ? rand() * 13 : 2 + rand() ** 1.28 * 13;
    const x = d ? (rand() - 0.5) * (4 + r * 0.71) : r * sin(a);
    const z = d ? r : r * cos(a);
    const h = rand() ** 1.8 * 0.69 + 0.089;
    const color = j % 7 === 1 ? 0xab613e : j % 5 ? 0x6e4231 : 0x332624;
    pellet(
      field,
      [x, h * 0.61 + rand() * (1 - r / 15) * 1.29, z],
      h,
      paint(color, 0.52 + rand() * 0.96),
      j % 2 ? 5 : 6,
    );
  }
  // The cold glaze is in a break through the bed, never above its surface.
  for (let j = 0; j < 39; j++) {
    const w = j / 39,
      t = w * 11.54;
    const r = 3.41 - w * 3.2;
    const x = r * sin(t),
      y = 0.84 + w * 2.92 + 0.28 * cos(t),
      z = r * cos(t) + 2;
    pellet(seam, [x, y, z], 0.24 + rand() * 0.34, j % 4 ? 0x2ab6b4 : 0x9afbf1);
  }
  for (let i = 0; i < 25; i++) {
    const w = i / 25,
      z = 3 + w * 7;
    const x = sin(w * 9.47) * 0.71;
    pellet(
      seam,
      [x, 1.29 - w * 0.71, z],
      (0.54 + rand() * 0.47) * (1 - w),
      paint(verdigris, 0.75 + rand() * 0.76),
    );
  }
  for (let i = 0; i < 43; i++) {
    const a = rand() * TAU;
    pellet(
      flecks,
      polar(0, 1 + rand() ** 2 * 6.86, 0, 1 + rand() * 3.74, a),
      0.033 + rand() * 0.118,
      i % 2 ? 0xbffff6 : 0x4bd6d3,
      4,
    );
  }
  seat(root, field.geometry(), sand, 'ironstone');
  seat(heart, seam.geometry(), glowing(), 'celadon', 0, 0, 0, 1, 0, false);
  const embers = seat(heart, flecks.geometry(), glowing(), 'pores', 0, 0, 0, 1, 0, false);
  embers.matrixAutoUpdate = true;
  const spark = flare(heart, texture, 0x5af9ea, 20, 3.91, 1.76);
  const reveal = apparition(root, true);
  return {
    root,
    update(status: Pile, time: number) {
      reveal(status.visibility, time);
      if (!root.visible) return;
      const gone = status.collected;
      heart.visible = !gone;
      const f = status.progress;
      for (let j = 0; j < lamellae.length; j++) {
        const leaf = lamellae[j]!;
        const curl = gone ? 1 : T.MathUtils.smoothstep(f, 0.47 - j * 0.21, 1 - j * 0.13);
        leaf.rotation.y = curl * (0.14 + j * 0.31);
        leaf.scale.set(1 + curl * 0.13, gone ? 0.21 : 0.98 - (0.32 + j * 0.17) * curl, 1 + curl * 0.17);
        leaf.position.y = gone ? -0.28 : curl * (0.69 + j * 0.56);
        (leaf.material as T.MeshStandardMaterial).color.set(gone ? 0x554439 : 0xffffff);
      }
      if (gone) return;
      const swell = sin(time * 2.13 + pile.position.x);
      embers.rotation.y = time * 0.53;
      embers.position.y = 0.47 * swell + 3.1 * f;
      heart.position.y = f * 1.82;
      spark.position.y = 3.98 + 0.26 * swell;
      spark.scale.setScalar(19 + 1.27 * swell + 13 * f);
    },
  };
}

export function reentry(frame: Pick<RiftPresentationView, 'exit'>, texture: T.Texture) {
  const root = new T.Group(),
    crown = new T.Group(),
    draft = new T.Group();
  root.position.set(frame.exit.position.x, 0, frame.exit.position.y);
  root.name = 'exit';
  root.add(crown, draft);
  const rand = randomStream(3571);
  const foundation = new Clay(),
    white = new Clay(),
    light = new Clay(),
    hoops = new Clay(),
    filament = new Clay();
  for (let i = 0; i < 27; i++) {
    const a = (i * TAU) / 27,
      b = a + (TAU / 27) * 0.977;
    const r = 12.8 + 0.6 * rand();
    foundation.brick(
      a,
      b,
      -0.47,
      1.21 + rand() * 0.41,
      r + 0.32,
      r - 0.1,
      4.62,
      paint(0x8c482d, 0.57 + rand() * 0.83),
    );
    light.brick(a, b, 1.58, 1.95, r, r, 0.57, 0xadfbee);
    for (let j = 0; j < 2; j++) {
      const u = a + j * 0.12;
      shale(
        foundation,
        rand,
        polar(0, 0.03, 0, 14 + rand() * 6.1, u),
        u + rand(),
        0.56 + rand() * 3.1,
        0.31,
        0.21,
        0x94715e,
      );
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = (i * TAU) / 9,
      h = 5.23 + 5.14 * rand(),
      r = 13;
    glaze(white, rand, a, 0.37, 6, h, 9, 0xadc9c8, 0.17);
    const p = polar(0, 1, 0, r, a);
    const q = polar(0, h + 1.13, 0, r + 2, a);
    hoops.rod(p, q, 0.53, 0x59372c, 6, 0.37);
    pellet(light, q, 0.49, 0xdffffe, 6, 1.72);
    // Each plumb line stops above head height. Players can occupy the
    // entire extraction radius without looking through a solid doorway.
    const b = a + 0.13;
    const l = 45 + rand() * 7;
    const top = polar(0, 57, 0, 12, b);
    const end = polar(0, l, 0, 12, b);
    hoops.rod(top, end, 0.11, 0x544344, 5);
    hoops.rod(end, polar(0, l - 3, 0, 12, b), 0.64, 0xe0cdc1, 6, 1.46, false);
    pellet(light, polar(0, l - 3.41, 0, 12, b), 0.38, 0x91fff0, 6, 2.48);
  }
  for (let i = 0; i < 11; i++) {
    const theta = rand() * TAU,
      t = rand() * 6.21;
    const at = (u: number): Point => {
      const angle = theta + u * 3.54;
      const r = 1.39 + 8.1 * sin(Math.PI * u) + sin(u * 8.7 + t) * 2;
      return polar(0.83 * sin(u * 6), u * 66, 2.52 * cos(u * 5), r, angle);
    };
    for (let j = 0; j < 19; j++) {
      const k = j / 19;
      if (rand() < 0.1 && i % 2) continue;
      filament.rod(
        at(k),
        at((j + 1) / 19),
        0.04 + rand() * 0.188,
        i % 2 ? 0x67dccc : 0xd9fff3,
        4,
        0.051 + rand() * 0.137,
        false,
      );
    }
    for (let j = 0; j < 8; j++) pellet(filament, at(rand()), 0.074 + rand() * 0.31, 0xf9ffff, 5, 1.65);
  }
  for (let i = 0; i < 3; i++) {
    const r = 11 + i * 2.3;
    hoops.band(55 + i * 4, 1.5, r, 1.5, 0x4a2920);
    light.band(54.6 + i * 4, 0.48, r, 0.77, 0xc3fff5);
  }
  seat(root, foundation.geometry(), fired('kiln'), 'exit/bank');
  seat(root, white.geometry(), fired('porcelain'), 'exit/rim');
  seat(root, hoops.geometry(), fired('iron'), 'exit/bells');
  seat(root, light.geometry(), glowing(), 'exit/inlay', 0, 0, 0, 1, 0, false);
  seat(crown, throat(1), fired('kiln'), 'exit/hood', 0, 65, 0, 0.343, 0.31);
  seat(draft, filament.geometry(), glowing(), 'exit/current', 0, 0, 0, 1, 0, false);
  const glow = flare(root, texture, 0x6bfde3, 67, 12),
    second = flare(crown, texture, 0xbaffea, 63, 56);
  const beam = new T.PointLight(0x76e7d7, 440, 82, 1.45);
  beam.position.y = 11;
  root.add(beam);
  const reveal = apparition(root, true);
  return {
    root,
    update(value: number, t: number) {
      beam.intensity = reveal(value, t) * (428 + 29 * sin(1.2 * t));
      if (!root.visible) return;
      crown.rotation.y = 0.058 * t;
      crown.position.y = sin(t * 1.4) * 1.1;
      draft.rotation.y = -0.24 * t;
      glow.scale.setScalar(69 + 7.1 * sin(t * 2.33));
      second.scale.setScalar(72 + 6.3 * sin(t * 1.7));
    },
  };
}

export function recovered() {
  const root = new T.Group(),
    splinter = new T.Group(),
    flake = new T.Group();
  root.name = 'ground-item';
  root.add(splinter, flake);
  const rand = randomStream(3135);
  const cradle = new Clay(),
    gap = new Clay(),
    steel = new Clay(),
    relic = new Clay();
  for (let i = 0; i < 13; i++) {
    const a = (i * TAU) / 13;
    glaze(cradle, rand, a, 0.38, 2.4 + rand() * 0.73, 1.1 + rand() * 0.74, 1.72, 0xb8ada4, 0.4);
    pellet(gap, polar(0, 1.52, 0, 3.66, a), 0.21, 0x90f2e6);
  }
  steel.rod([-4.7, 1.87, 0], [3.5, 2.64, 0], 0.45, 0x8d644d, 8);
  steel.rod([3.5, 2.64, 0], [4.4, 2.61, 1.56], 0.46, 0xb89a85, 8, 0.22);
  pellet(relic, [0, 1.97, 0], 1.71, 0x52877e, 7, 0.89);
  seat(root, cradle.geometry(), fired('porcelain'), 'drop/ash');
  seat(root, gap.geometry(), glowing(), 'drop/glaze', 0, 0, 0, 1, 0, false);
  seat(splinter, steel.geometry(), fired('iron'), 'drop/iron');
  seat(flake, relic.geometry(), fired('kiln'), 'drop/relic');
  return displayDrop(root, splinter, flake, -0.81);
}

export function kilnLandmarks(scene: T.Scene, initial: RiftPresentationView, texture: T.Texture) {
  const piles = initial.piles.map((pile) => {
    const item = nest(pile, texture);
    scene.add(item.root);
    return item;
  });
  const exit = reentry(initial, texture);
  scene.add(exit.root);
  return watchLandmarks(scene, piles, exit, recovered);
}
