import * as T from 'three';
import { type Foundry, type XYZ, group, box, pipe, drum, beam, hoop, seed, tau, weld } from './forge';
import { lantern, contours, course } from './tide-masonry';

/** A real vaulted service bench below the walk, connected to the east gallery. */
export function gallery(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const { iron, oxide, wood, plaster, black } = f,
    rand = seed(5216);
  const tin = f.alloy(0x5a5f66, 0.43, 0.58, 0.71);
  const lintel = f.alloy(0x50463c, 0.14, 0.69, 0.63);
  const tar = f.alloy(0x2a2420, 0.17, 0.69, 0.55);
  const base = group(scene);
  base.name = 'arcade';
  for (const [index, count] of [
    [6, 2],
    [7, 1],
    [10, 1],
  ] as const) {
    const ps = contours.upper;
    const { p, len } = course(base, ps[(index + 1) % ps.length]!, ps[index]!);
    p.position.y = 0;
    const w = len / count;
    for (let i = 0; i < count; i++) {
      const bay = group(p, w * (i + 0.5) - len / 2, 0, 0);
      const radius = w * 0.47,
        spring = 2.14 - radius;
      box(bay, black, 0, 1, -0.708, w, 2.3, 0.12);
      for (const side of [-1, 1]) {
        const x = side * (w / 2 - 0.081);
        box(bay, plaster, x, spring * 0.5, -0.153, 0.199, spring, 0.475);
        for (const h of [0.135, spring - 0.1]) box(bay, lintel, x, h, -0.16, 0.267, 0.207, 0.572, 0.024);
      }
      for (let j = 0; j < 13; j++) {
        const u = (Math.PI * (j + 0.5)) / 13;
        const stone = group(bay, Math.cos(u) * radius, Math.sin(u) * radius + spring, -0.18);
        stone.rotation.z = u;
        box(
          stone,
          j % 3 ? plaster : lintel,
          0,
          0,
          0,
          j === 6 ? 0.39 : 0.25,
          radius * 0.241,
          j === 6 ? 0.68 : 0.563,
          0.02,
        );
        if (j > 1 && j < 11) box(stone, iron, -0.122, 0, 0.218, 0.045, radius * 0.243, 0.13);
      }
      // Only the service bench has been kept clear. This side of the pump has lost pressure.
      if (index === 10) {
        for (const h of [0.35, 0.69, 1.28]) {
          beam(bay, iron, [-w * 0.48, h, -0.445], [w * 0.48, h, -0.445], 0.143);
          for (const x of [-0.78, 0.7]) drum(bay, oxide, x, h, -0.445, 0.188, 0.074).rotation.z = Math.PI / 2;
        }
        pipe(bay, oxide, 0.109, [
          [-0.69, 0, -0.241],
          [-0.69, 0.76, -0.241],
          [-0.4, 0.97, -0.241],
          [0.61, 0.97, -0.241],
          [0.92, 0.67, -0.241],
          [0.98, -0.12, -0.241],
        ]);
        const valve = group(bay, -0.49, 0.87, -0.092);
        hoop(valve, oxide, 0, 0, 0, 0.29, 0.033, 23);
        for (let k = 0; k < 3; k++)
          box(valve, iron, 0, 0, 0, 0.028, 0.57, 0.053).rotation.z = (k * tau) / 6 + 0.14;
        drum(valve, tin, 0, 0, -0.055, 0.078, 0.258, undefined, 7).rotation.x = Math.PI / 2;
        for (const x of [0.28, 0.34])
          pipe(bay, black, 0.021, [
            [x, 2.18, 0],
            [x + 0.19, 1.54, -0.094],
            [x, 0.36, 0.022],
            [x + 0.21, 0.26, 0.019],
            [x + 0.31, 1.2, -0.076],
            [x + 0.46, 1.75, -0.41],
          ]);
      } else if (index === 7) {
        for (const x of [-0.34, -0.13, 0.15, 0.34]) {
          const h = 1.2 + 0.6 * rand();
          pipe(bay, rand() < 0.65 ? iron : oxide, 0.086, [
            [x, 0, -0.28],
            [x, h - 0.45, -0.28],
            [x, h, -0.35],
            [x, h + 0.115, -0.76],
          ]);
          drum(bay, tar, x, h - 0.53, -0.28, 0.112, 0.078);
        }
        box(bay, wood, 0, 0.59, -0.14, w * 0.87, 0.137, 0.11).rotation.z = -0.24;
      } else if (i === 0) {
        for (let k = -4; k <= 4; k++) {
          const h = 1.94 - 0.051 * k * k - (k === -2 ? 0.87 : rand() * 0.11);
          box(bay, iron, k * 0.146, h / 2, -0.38, 0.052, h, 0.083).rotation.z = k === -2 ? 0.11 : 0;
        }
        for (const y of [0.25, 0.55, 0.8, 1.24]) {
          const plank = group(bay, 0, y, -0.183 + 0.04 * y);
          plank.rotation.z = y === 1.24 ? 0.42 : -0.12 + rand() * 0.08;
          box(plank, y < 0.48 ? tar : wood, 0, 0, 0, 1.49, 0.228, 0.074, 0.016);
          for (const x of [-0.54, 0.58])
            drum(plank, iron, x, 0, 0.046, 0.029, 0.023, undefined, 6).rotation.x = Math.PI / 2;
        }
      } else {
        for (const y of [0.18, 0.78, 1.23]) {
          box(bay, wood, 0, y, -0.344, w * 0.82, 0.077, 0.452);
          if (y === 0.78) continue;
          for (let k = 0; k < 4; k++) {
            const x = (k - 1.9) * 0.255,
              h = 0.14 + rand() * 0.22;
            if (y > 1 && k === 2) continue;
            drum(bay, k === 2 ? oxide : iron, x, y + 0.04 + h / 2, -0.26, 0.098, h, 0.088, 11);
            drum(bay, tin, x, y + 0.069 + h, -0.26, 0.052, 0.078, undefined, 9);
          }
        }
        for (let j = 0; j < 5; j++)
          hoop(bay, tar, -0.41, 0.988, -0.122 + j * 0.02, 0.184 - 0.011 * j, 0.018, 22);
        box(bay, tin, 0.24, 0.84, -0.223, 0.33, 0.048, 0.19);
      }
    }
  }
  weld(base);
  const shop = group(scene, 11.45, 2.6, -6.62);
  shop.name = 'workshop';
  // The line of the sea wall is unbroken below the workroom. The east end above was patched with tin.
  box(shop, lintel, 0, -1.64, -1.15, 6.56, 3.99, 2.71);
  box(shop, plaster, -1.04, 1.53, -1.15, 4.48, 2.46, 2.69);
  box(shop, tar, 2.11, 1.42, -1.15, 2.32, 2.41, 2.68);
  for (const side of [-1, 1]) {
    const gable = group(shop, side * 3.28, 0, -1.15, (side * Math.PI) / 2);
    box(gable, iron, 0, 1.32, 0, 2.66, 0.13, 0.11);
    box(gable, tar, 0.33, 1.62, 0.04, 1.58, 1.39, 0.097);
    for (let k = 0; k < 12; k++)
      box(gable, k === 8 ? oxide : iron, 0.33, 1.051 + 0.106 * k, 0.109, 1.483, 0.076, 0.19).rotation.x =
        0.39 + rand() * 0.23;
    for (const x of [-0.4, 0.61, 1.067]) box(gable, iron, x, 1.58, 0.149, 0.07, 1.45, 0.16);
    for (const x of [-1.13, -0.82]) {
      pipe(gable, x < -1 ? iron : oxide, 0.093, [
        [x, -2.71, 0.117],
        [x, 1.56, 0.117],
        [x, 2.6, 0.18],
        [x + 0.61, 2.91, 0.136],
        [x + 0.86, 2.72, -0.528],
      ]);
      for (const h of [-1.62, -0.36, 0.18, 1.87, 2.38]) drum(gable, iron, x, h, 0.132, 0.124, 0.111);
    }
    beam(gable, wood, [-1.22, 0.25, 0.21], [1.22, 0.81, 0.21], 0.149, 0.15);
  }
  for (let i = 0; i < 14; i++) {
    const x = -3.03 + i * 0.468;
    const height = i < 6 ? 5.97 : 5.45;
    box(shop, i % 4 === 1 ? iron : tar, x, height * 0.5 - 2.55, -2.495, 0.453, height, 0.09);
    box(shop, iron, x + 0.221, height * 0.5 - 2.5, -2.531, 0.034, height, 0.088);
    if (i < 5) continue;
    const slat = group(shop, x, 0.38, 0.224);
    slat.rotation.z = 0.05 * rand() - 0.02;
    const h = i < 9 ? 2.34 : 1.82 + rand() * 0.215;
    box(slat, i === 12 ? oxide : i < 9 ? wood : iron, 0, h / 2, 0, 0.482, h, 0.047);
    for (let j = 0; j < 4; j++) box(slat, tar, 0.117 * j - 0.217, h / 2, 0.026, 0.021, h, 0.035);
    for (const y of [0.11, h - 0.15])
      drum(slat, tin, 0.168, y, 0.045, 0.029, 0.035, undefined, 7).rotation.x = Math.PI / 2;
  }
  box(shop, iron, -1.82, 1.57, 0.197, 2.65, 1.78, 0.074);
  box(shop, black, -1.82, 1.56, 0.239, 2.42, 1.59, 0.045);
  const smoked = f.alloy(0x3a3d42, 0.28, 0.21, 0.81);
  const oil = f.lit(0xc4873a, 0.68);
  for (let i = 0; i < 7; i++) {
    for (let k = 0; k < 4; k++) {
      const x = -2.83 + 0.337 * i,
        y = 0.99 + 0.379 * k;
      const lit = (i === 4 || i === 5) && (k === 1 || k === 2);
      if (i !== 1 || k < 2) box(shop, lit ? oil : smoked, x, y, 0.27, 0.313, 0.36, 0.022);
    }
  }
  for (const [x, y, l, rot] of [
    [-2.45, 1.64, 1.77, 0.41],
    [-2.19, 1.24, 1.85, -0.22],
    [-2.52, 2.03, 1.46, -0.31],
    [-2.24, 0.93, 2.21, 0.02],
  ] as const) {
    const bar = group(shop, x, y, 0.298 + rand() * 0.057);
    bar.rotation.z = rot;
    box(bar, wood, 0, 0, 0, l, 0.194, 0.062, 0.011);
    for (const s of [-1, 1])
      drum(bar, iron, s * (l / 2 - 0.057), 0, 0.04, 0.016, 0.021, undefined, 7).rotation.x = Math.PI / 2;
  }
  // One lamp, a stack of manuals, an enamel cup and a waste rag left on the sill.
  box(shop, tar, -1.8, 0.743, 0.32, 2.96, 0.16, 0.397);
  for (let j = 0; j < 3; j++)
    box(shop, j === 2 ? wood : lintel, -1.06, 0.855 + j * 0.057, 0.395, 0.32, 0.052, 0.215).rotation.y =
      0.41 * rand();
  drum(shop, tin, -1.72, 0.921, 0.38, 0.078, 0.19, 0.094, 12);
  drum(shop, black, -1.72, 1.02, 0.38, 0.083, 0.014, undefined, 12);
  hoop(shop, iron, -1.81, 0.92, 0.38, 0.064, 0.015, 12);
  pipe(shop, black, 0.012, [
    [-1.49, 2.7, 0.48],
    [-1.33, 2.26, 0.562],
    [-1.33, 1.91, 0.562],
  ]);
  lantern(shop, f, -1.33, 1.44, 0.562, 0.84);
  drum(shop, iron, -1.33, 1.81, 0.562, 0.271, 0.153, 0.09, 18);
  pipe(shop, black, 0.022, [
    [-0.18, 2.68, 0.42],
    [0.82, 1.98, 0.327],
    [2.1, 1.6, 0.33],
    [2.52, 1.92, 0.389],
    [3.2, 2.32, 0.42],
  ]);
  for (const x of [-3.12, -0.29, 1.41, 3.05]) {
    const h = x > 1 ? 2.25 : 2.67;
    box(shop, iron, x, h * 0.5, 0.32, 0.147, h, 0.178);
    beam(shop, iron, [x, h - 0.71, 0.39], [x, h - 0.13, 1.07], 0.079, 0.087);
    for (const y of [0.11, h - 0.23]) box(shop, oxide, x, y, 0.32, 0.182, 0.162, 0.212);
  }
  box(shop, tar, 0.05, 2.44, 0.315, 6.52, 0.17, 0.157).rotation.z = -0.055;
  // Shed roof. Lower salvaged panels overlap the fractured rafters over the blind end.
  for (let i = 0; i < 16; i++) {
    const strip = group(shop, -3.39 + 0.45 * i, i < 10 ? 2.99 : 2.62, -0.602);
    strip.rotation.set(0.23 + 0.041 * rand(), 0, i === 10 ? -0.415 : i === 15 ? 0.169 : 0);
    const d = i === 12 ? 2.38 : 3.96 + rand() * 0.307;
    const roofMat = i === 11 ? oxide : i === 7 || i === 6 ? tin : iron;
    box(strip, roofMat, 0, 0, (d - 4) / 2, 0.478, 0.087, d);
    for (let k = 0; k < 4; k++) box(strip, roofMat, -0.225 + k * 0.115, 0.053, (d - 4) / 2, 0.031, 0.058, d);
    if (i % 2 === 1) box(strip, tar, 0.02, -0.115, -0.02, 0.109, 0.157, 3.85);
  }
  box(shop, iron, -1.47, 2.47, 1.231, 4.49, 0.188, 0.224);
  pipe(shop, oxide, 0.081, [
    [-3.52, 2.49, 1.22],
    [-3.21, 2.13, 1.04],
    [-3.15, 1.8, 0.533],
    [-3.15, -0.14, 0.52],
    [-3.15, -2.6, 0.41],
  ]);
  for (const y of [1.93, 1.125, 0.35, -1.28]) drum(shop, iron, -3.15, y, 0.52, 0.112, 0.117);
  const stack = group(shop, 1.85, 2.31, -1.5);
  stack.rotation.z = -0.118;
  drum(stack, iron, 0, 1.83, 0, 0.502, 3.66, 0.317, 27);
  drum(stack, black, 0, 3.67, 0, 0.311, 0.033, undefined, 24);
  for (const h of [0.86, 1.06, 2.45, 3.45, 3.66]) {
    const r = 0.55 - h * 0.049;
    drum(stack, h === 2.45 ? oxide : tar, 0, h, 0, r, 0.104, r, 27);
  }
  for (const x of [-0.87, -0.42]) {
    pipe(stack, oxide, 0.117, [
      [0, 1.53, 0],
      [x, 2, -0.22],
      [x, 2.58, -0.16],
      [x, 2.87, 0.34],
      [x, 3.2, 0.417],
    ]);
    drum(stack, iron, x, 3.19, 0.417, 0.156, 0.072);
  }
  box(shop, tar, -2.29, 3.29, -1.52, 1.47, 0.85, 1.51);
  for (let k = 0; k < 7; k++)
    box(shop, iron, -2.29, 3.25 + 0.063 * k, -0.76, 1.27, 0.04, 0.133).rotation.x = 0.52;
  box(shop, tin, -2.29, 3.78, -1.52, 1.62, 0.12, 1.69).rotation.z = -0.052;
  weld(shop);
  f.glow(scene, 10.12, 4.2, -5.862, 1.87, 0xe0a848, 0.48);
  const canopy = group(scene);
  canopy.name = 'vault';
  // The roof peeled away out to sea. One bent crane still carries a pulley.
  const joints: XYZ[] = [
    [15.02, 8.54, -9.36],
    [14.99, 7.3, -5.21],
    [15.04, 6.4, -2.18],
    [16.3, 4.32, 0.92],
  ];
  for (const [j, top] of joints.entries()) {
    const [x, y, z] = top;
    const foot: XYZ = [j === 3 ? 16.14 : 14.99, -2.6, z];
    drum(canopy, lintel, foot[0], -1.75, z, 0.69, 3.15, 0.49, 9);
    for (const side of [-1, 1]) {
      const dz = side * 0.24;
      beam(canopy, iron, [foot[0], foot[1], z + dz], [x, y, z + dz], 0.246, 0.121);
      beam(canopy, tar, [foot[0] - 0.098, foot[1], z + dz], [x - 0.098, y, z + dz], 0.057, 0.184);
    }
    for (let i = 0; i < Math.floor(y / 0.81); i++) {
      const dir = i % 2 === 1 ? 1 : -1,
        h = y - i * 0.81;
      beam(
        canopy,
        i % 4 ? iron : oxide,
        [x, h, z + dir * 0.226],
        [x, h - 0.81, z - dir * 0.226],
        0.061,
        0.083,
      );
    }
    for (const h of [0, 2.21, y - 1.02, y - 0.114]) box(canopy, iron, x, h, z, 0.36, 0.184, 0.711);
    if (j === 0) continue;
    const prev = joints[j - 1]!;
    beam(canopy, iron, prev, top, 0.203, 0.233);
    beam(canopy, tar, [prev[0], prev[1] - 1.11, prev[2]], [x, y - 0.28, z], 0.085, 0.133);
    if (j < 3) beam(canopy, oxide, [prev[0], 2.7, prev[2]], top, 0.088, 0.131);
  }
  for (const [k, a, b] of [
    [0, joints[0]!, [6.05, 6.09, -10.2]],
    [1, joints[1]!, [8.27, 7.97, -5.21]],
    [2, joints[2]!, [13.11, 5.78, -1.83]],
    [3, joints[3]!, [15.37, 4.93, 0.19]],
  ] satisfies [number, XYZ, XYZ][]) {
    const [x, y, z] = a;
    const [tx, ty, tz] = b;
    const depth = k < 2 ? 0.683 : 0.28;
    beam(canopy, iron, a, b, 0.171, 0.255);
    beam(canopy, k === 0 ? tar : iron, [x, y - depth, z], [tx, ty - depth, tz], 0.161, 0.246);
    beam(canopy, iron, [x, y - 2.81, z], [x - 1.48, y - depth, z], 0.15, 0.167);
    if (k === 0) beam(canopy, iron, [tx, -1, tz], b, 0.33, 0.42);
    const segments = Math.ceil((x - tx) / 0.77);
    for (let i = 0; i < segments; i++) {
      const at = (k: number): XYZ => [
        x + ((tx - x) * k) / segments,
        y + ((ty - y) * k) / segments - (k % 2) * depth,
        z + ((tz - z) * k) / segments,
      ];
      beam(canopy, i < 2 ? oxide : iron, at(i), at(i + 1), 0.067, 0.12);
      const joint = group(canopy, ...at(i));
      box(joint, iron, 0, 0, 0.136, 0.213, 0.267, 0.044);
      for (const side of [-1, 1])
        drum(joint, tin, side * 0.069, 0, 0.171, 0.026, 0.034, undefined, 6).rotation.x = Math.PI / 2;
    }
    if (k < 2) box(canopy, oxide, tx, ty - depth * 0.5, tz, 0.119, depth + 0.22, 0.303);
  }
  // What remains of the sheet covering hangs from two purlins.
  for (const x of [13.11, 14.74])
    beam(canopy, iron, [x, 8.4 - (15 - x) * 0.245, -9.36], [x, 7.36 + (15 - x) * 0.1, -5.21], 0.12, 0.145);
  for (let j = 0; j < 6; j++) {
    if (j === 3) continue;
    const sheet = group(canopy, 12.51 + 0.47 * j, 7.71 + 0.036 * j, -7.21);
    sheet.rotation.x = 0.043 * j + 0.05;
    sheet.rotation.z = j === 1 ? -0.44 : 0.013;
    const len = j === 4 ? 2.28 : 4.25;
    box(sheet, j === 0 ? oxide : iron, 0, 0, (len - 4.25) / 2, 0.51, 0.037, len);
    for (let i = 0; i < 3; i++) box(sheet, tar, 0.15 * (i - 1), 0.028, (len - 4.25) / 2, 0.032, 0.032, len);
  }
  weld(canopy);
  const cables = group(scene);
  cables.name = 'pennants';
  const hoist: XYZ = [9.09, 7.28, -5.21];
  for (const offset of [0, 0.151]) {
    pipe(
      cables,
      black,
      0.026,
      [[6.05, 6.06 + offset, -10.2], [7.07, 5.56 - 2 * offset, -8.33], [8, 5.79, -6.97 + offset], hoist],
      26,
    );
    pipe(
      cables,
      iron,
      0.022,
      [[15.03, 6.4, -2.18], [14.71, 4.74 - offset, -0.83], [15, 4.08 - 2 * offset, 0.09], joints[3]!],
      21,
    );
  }
  pipe(cables, black, 0.041, [
    [8.3, 7.91, -5.21],
    [10.13, 6.59, -5.02],
    [12.97, 6.16, -5.04],
    [14.99, 7.22, -5.21],
  ]);
  for (let i = 0; i < 5; i++) {
    const x = 11.43 + rand() * 1.22,
      y = 7.08 - (x - 11.43) * 0.1;
    pipe(
      cables,
      i === 3 ? oxide : black,
      0.019,
      [
        [x, y, -5.27],
        [x - 0.13, y - 0.3, -5.21],
        [x - 0.05, y - rand() * 0.9 - 0.67, -5.03],
      ],
      9,
      5,
    );
  }
  box(cables, iron, ...hoist, 0.56, 0.31, 0.46);
  for (const x of [-0.212, 0.212])
    drum(cables, oxide, hoist[0] + x, hoist[1], hoist[2], 0.147, 0.521).rotation.x = Math.PI / 2;
  weld(cables);
  const block = group(cables, ...hoist);
  for (const side of [-1, 1]) {
    beam(block, tar, [0.11 * side, -0.05, 0], [0.112 * side, -1.44, 0], 0.022);
    box(block, iron, 0, -1.49, 0.062 * side, 0.211, 0.336, 0.039, 0.018);
    drum(block, oxide, 0, -1.49, 0.083 * side, 0.046, 0.047, undefined, 6).rotation.x = Math.PI / 2;
  }
  drum(block, tar, 0, -1.51, 0, 0.132, 0.11).rotation.x = Math.PI / 2;
  pipe(block, iron, 0.033, [
    [0, -1.6, 0],
    [0, -1.78, 0],
    [-0.088, -1.9, 0],
    [-0.03, -2.013, 0],
    [0.111, -1.998, 0],
    [0.151, -1.91, 0],
  ]);
  weld(block);
  // A strip of tarred canvas is still tied to the torn end of the cover.
  const cloth = f.alloy(0x50463c, 0.04, 0.79, 0.83, true);
  const woven = cloth.onBeforeCompile;
  cloth.customProgramCacheKey = () => 'torn-tarp';
  cloth.onBeforeCompile = (shader, r) => {
    woven(shader, r);
    shader.uniforms.windTime = clock;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    float wave=position.y*4.+position.x*3.7+windTime*2.3;
    transformed.z-=position.y*(.15+.083*sin(wave)+.037*cos(position.x*11.+windTime*2.4));
    transformed.x+=position.y*(.127+.06*sin(wave*.52));`,
      );
  };
  const tarp = group(cables, 13.488, 6.79, -5.21);
  tarp.rotation.z = -0.078;
  for (let i = 0; i < 41; i++) {
    const t = i / 40;
    const h = (0.9 + 1.28 * t) * (0.89 + 0.11 * rand()) * ((i > 4 && i < 9) || i === 22 ? 0.45 : 1);
    box(tarp, cloth, (t - 0.5) * 1.92, -0.5 * h, 0.034 * Math.cos(t * 27), 0.05, h, 0.019);
  }
  weld(tarp);
  return {
    occluders: [base, shop],
    update: () => {
      block.rotation.z = 0.055 * Math.sin(clock.value * 1.68);
      block.rotation.x = 0.032 * Math.sin(clock.value * 1.74 + 0.21);
    },
  };
}
