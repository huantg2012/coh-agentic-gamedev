import * as T from 'three';
import { type XYZ, group, box, pipe, drum, mesh, beam, oval, hoop, seed, tau, weld } from './forge';
import { type Unit, type Stock, type Profile, lantern, flange, turn } from './tide-device-metal';

// A blade folds along its midrib, opening out and curling down at the end.
// Eight faces read as two planes of light even at the low resolution setting.
function leaf(
  g: T.Group,
  material: T.Material,
  x: number,
  y: number,
  z: number,
  size: number,
  azimuth: number,
  pitch: number,
) {
  const blade = new T.BufferGeometry();
  blade.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, 0, -0.19, 0.37, 0.05, 0, 0.4, -0.075, 0.19, 0.37, 0.05, -0.166, 0.721, 0.15, 0, 0.746, 0.06,
        0.166, 0.721, 0.15, 0, 1, 0.435,
      ],
      3,
    ),
  );
  blade.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 5, 4, 2, 3, 6, 2, 6, 5, 4, 5, 7, 5, 6, 7]);
  blade.computeVertexNormals();
  const arm = mesh(g, blade, material, x, y, z);
  arm.rotation.set(pitch, azimuth, 0, 'YXZ');
  arm.scale.setScalar(size);
}

function nursery(g: T.Group, stock: Stock) {
  const { f, patina } = stock,
    rand = seed(891);
  // Front pots have been harvested, two others lost to the salt. Only a
  // handful of pale seed heads remain in the shelter of the rear plates.
  const green = f.alloy(0x1a6b5c, 0.09, 0.65),
    olive = f.alloy(0x4f4835, 0.07, 0.69);
  green.color.lerp(olive.color, 0.43);
  for (let i = 0; i < 12; i++) {
    if (i === 0 || i === 3 || i === 9) continue;
    const pod = group(g, 0, 0, 0, (tau * i) / 12);
    const h = i === 1 || i === 11 ? 0.416 : 0.493 + 0.164 * rand();
    drum(pod, patina, 0, (h + 0.29) * 0.5, 0.831, 0.137, h - 0.29, 0.196, 10);
    drum(pod, f.bronze, 0, h, 0.831, 0.207, 0.035, 0.207, 10);
    for (let j = 0; j < 6; j++) {
      const x = (rand() - 0.5) * 0.266,
        z = 0.845 + (rand() - 0.5) * 0.205;
      const size = (0.38 + rand() * 0.68) * (i === 1 || i === 11 ? 0.31 : i === 8 ? 0.42 : 1);
      const top: XYZ = [x * 1.25, h + size, z - 0.063];
      beam(pod, green, [x, h - 0.07, z], top, 0.011);
      for (let l = 0; l < 6; l++) {
        const level = 0.127 * l;
        // Limit the spread of the leaves between the inner cylinder and each pane.
        const angle = j + l * 2.39;
        const reach = Math.cos(angle),
          start = z - 0.063 * level;
        const limit = (reach > 0 ? 1.15 - start : start - 0.49) / (1.1 * Math.abs(reach) + 0.14);
        leaf(
          pod,
          (l + j) % 3 ? green : olive,
          x * (1 + level * 0.25),
          h + size * level,
          start,
          Math.min(limit, (0.48 - 0.17 * level) * (0.56 + rand() * 0.53)),
          angle,
          0.48 + rand() * 1.03,
        );
      }
      if (j === 1 || j === 5) oval(pod, f.plaster, ...top, 0.017, 0.065, 0.018, 6);
    }
  }
}

export function conservatory(unit: Unit) {
  const { body, root, signal, stock } = unit;
  const { f, glass, brass, patina } = stock;
  const { iron, bronze } = f;
  const roof: Profile = [
    [1.193, 1.97],
    [1.16, 2.21],
    [1.07, 2.34],
    [0.86, 2.38],
    [0.493, 2.494],
    [0.168, 2.518],
  ];
  const sideCount = 12;
  const arc = tau / sideCount;
  const half = 1.19 * Math.tan(arc * 0.5);
  // Reclaimed panes sit under a shallow cap. A few cracked bays have
  // been closed off entirely, others bridged with scrap and putty.
  flange(body, iron, 0.084, 1.302, 0.168, bronze, 24);
  flange(body, patina, 0.244, 1.223, 0.184);
  flange(body, bronze, 0.354, 1.244, 0.053, brass, 24);
  turn(body, patina, roof, 36);
  for (const [r, y] of [roof[2]!, roof[4]!])
    hoop(body, bronze, 0, y, 0, r, 0.014, 36).rotation.x = Math.PI / 2;
  for (const y of [1.937, 2.012]) hoop(body, iron, 0, y, 0, 1.214, 0.056, 48).rotation.x = Math.PI / 2;
  for (let i = 0; i < sideCount; i++) {
    const bay = group(body, 0, 0, 0, (i - 0.19) * arc);
    const x = -half,
      z = 1.19;
    drum(bay, iron, x, 1.132, z, 0.031, 1.63, 0.031, 8);
    for (const h of [0.436, 1.846]) {
      drum(bay, bronze, x, h, z, 0.049, 0.165, 0.049, 8);
      drum(bay, brass, x, h, z, 0.065, 0.04, 0.065, 8);
    }
    const boarded = i === 3 || i === 5 || i === 6 || i === 10;
    const high = i === 2 || i === 4 || i === 7;
    box(bay, iron, 0, 1.909, z, 0.64, 0.089, 0.068);
    box(bay, glass, 0, 1.134, z, 0.616, 1.52, 0.011);
    box(bay, iron, 0, high ? 1.39 : 1.677, z, 0.65, 0.041, 0.053);
    if (boarded || high) {
      const h = boarded ? (i === 10 ? 0.68 : 1.49) : 0.49;
      const sheet = group(bay, 0, high ? 1.655 : 0.369 + 0.5 * h, z + 0.022);
      sheet.rotation.z = ((i % 4) - 2) * 0.017;
      box(sheet, i === 5 || i === 10 ? f.oxide : patina, 0, 0, 0, 0.632, h, 0.026);
      for (const s of [-1, 1]) {
        box(sheet, iron, s * 0.25, 0, 0.021, 0.043, h, 0.025);
        for (const side of [-1, 1])
          drum(sheet, bronze, s * 0.25, (h * 0.5 - 0.054) * side, 0.037, 0.017, 0.025, 0.017, 6).rotation.x =
            Math.PI / 2;
      }
      if (boarded) beam(sheet, iron, [-0.273, -h * 0.37, 0.032], [0.273, h * 0.32, 0.032], 0.066, 0.02);
    }
    if (i === 1 || i === 8 || i === 11) {
      // Stop-cracks disappear behind the replacement crossbar.
      const seam = group(bay, 0, 0, z + 0.011);
      const v = i === 1 ? -1 : 1;
      pipe(
        seam,
        f.plaster,
        0.006,
        [
          [0.31 * v, 1.68, 0],
          [0.212 * v, 1.521, 0],
          [0.231 * v, 1.417, 0],
          [0.089 * v, 1.232, 0],
        ],
        5,
        4,
      );
      pipe(
        seam,
        f.plaster,
        0.004,
        [
          [0.233 * v, 1.424, 0],
          [0.138 * v, 1.401, 0],
          [0.075 * v, 1.43, 0],
        ],
        4,
        4,
      );
      beam(seam, iron, [-0.314, 0.743, 0.018], [0.319, 0.801, 0.018], 0.037, 0.034);
    }
    if (i === 0) {
      // A full-height access hatch faces the landing.
      for (const y of [0.537, 1.723]) drum(bay, iron, x, y, z + 0.035, 0.049, 0.189, 0.049, 8);
      pipe(
        bay,
        bronze,
        0.019,
        [
          [0.245, 0.94, z],
          [0.245, 0.963, z + 0.069],
          [0.245, 1.235, z + 0.069],
          [0.245, 1.263, z],
        ],
        10,
        6,
      );
      box(bay, iron, 0.258, 1.08, z + 0.046, 0.101, 0.346, 0.041, 0.014);
      box(bay, signal, 0.259, 1.105, z + 0.069, 0.048, 0.088, 0.009);
    }
    const rib = group(bay, 0, 0, 0, -arc * 0.5);
    pipe(
      rib,
      iron,
      0.023,
      roof.map(([r, y]): XYZ => [0, y, r + 0.012]),
      16,
      6,
    );
  }
  flange(body, iron, 2.54, 0.311, 0.092, bronze, 10);
  drum(body, iron, 0, 2.679, 0, 0.194, 0.198);
  // An inlet gives the cap its asymmetric silhouette. A second hose hangs
  // slack against the rear, tied into the reclaimed iron sill.
  for (let i = 0; i < 2; i++) {
    const angle = ((i ? -3 : 2) - 0.19) * arc;
    const hose = group(body, 0, 0, 0, angle);
    const r = i ? 0.036 : 0.057;
    pipe(
      hose,
      i ? f.black : f.oxide,
      r,
      [
        [0, 2.69, 0.051],
        [0, 2.742, 0.555],
        [-0.04, 2.64, 0.978],
        [0.028, 2.347, 1.205],
        [0.033, 1.623, 1.245],
        [i ? 0.177 : 0.024, 0.588, 1.252],
        [0.033, 0.246, 1.196],
      ],
      28,
      8,
    );
    for (const h of [1.903, 2.24]) drum(hose, iron, 0.03, h, 1.239, r + 0.017, 0.064, r + 0.019, 10);
    drum(hose, iron, 0, 2.731, 0.536, r + 0.034, 0.075, r + 0.034, 10).rotation.x = Math.PI / 2;
  }
  nursery(body, stock);
  // A separate glass vessel isolates the specimen from the remaining pots.
  turn(body, patina, [
    [0.49, 0.35],
    [0.402, 0.71],
    [0.432, 0.77],
    [0.441, 0.821],
    [0.36, 0.848],
  ]);
  turn(body, glass, [
    [0.36, 0.834],
    [0.366, 1.758],
    [0.248, 1.928],
    [0.086, 1.966],
  ]);
  drum(body, iron, 0, 2.218, 0, 0.069, 0.602);
  for (const h of [0.83, 1.769]) hoop(body, brass, 0, h, 0, 0.373, 0.024).rotation.x = Math.PI / 2;
  for (const a of [1.51, -1.51, Math.PI]) {
    const rib = group(body, 0, 0, 0, a);
    drum(rib, iron, 0, 1.307, 0.372, 0.031, 1.045, 0.031, 8);
    pipe(
      rib,
      bronze,
      0.022,
      [
        [0, 1.72, 0.38],
        [0, 1.928, 0.312],
        [0, 1.971, 0.105],
        [0, 2.112, 0.052],
      ],
      9,
      6,
    );
  }
  // Suspended in the sealed inner vessel, a seed has begun to repeat the
  // shape of its own roots upside down. Keep it visible through the hatch.
  const bulb = group(root, 0, 1.362);
  const shell = f.alloy(0x0e4a3f, 0.22, 0.27);
  const seedHead = oval(bulb, shell, 0.02, 0, 0, 0.14, 0.243, 0.126, 14);
  seedHead.rotation.z = -0.226;
  for (let i = 0; i < 7; i++) {
    const branch = group(bulb, 0, 0, 0, (i * tau) / 7);
    const bend = i % 2 === 0 ? 0.234 : 0.166;
    pipe(
      branch,
      i % 3 ? shell : signal,
      0.023,
      [
        [0, -0.377, 0.083],
        [0.104, -0.228, bend],
        [0.026, -0.073, 0.138],
        [-0.022, 0.061, 0.137],
        [-0.124, 0.197, bend],
        [0.023, 0.35, 0.048],
      ],
      19,
      6,
    );
    oval(branch, signal, 0.097, -0.234, bend, 0.024, 0.047, 0.022, 9);
    leaf(branch, shell, -0.119, 0.17, bend, 0.127, 0.27, 0.126);
  }
  weld(bulb, false);
  const leak = f.glow(root, 0, 1.334, 0.36, 1.503, 0x7fffee, 0.268);
  return (t: number) => {
    bulb.position.y = 1.362 + 0.019 * Math.sin(t * 0.846);
    bulb.rotation.y = 0.33 * Math.sin(t * 0.356);
    bulb.scale.y = 1 + 0.025 * Math.sin(t * 2.07);
    leak.material.opacity = 0.284 + 0.051 * Math.sin(t * 2.07);
  };
}

export function strongbox(unit: Unit) {
  const { stock, root, body, signal } = unit;
  const { f, brass, patina } = stock;
  const { wood, iron, bronze, black } = f;
  const reddish = f.alloy(0x5d483e, 0.11, 0.57, 1.41);
  box(body, black, 0, 0.775, -0.05, 2.12, 1.433, 0.762, 0.034);
  for (const h of [0.101, 1.489]) {
    box(body, wood, 0, h, -0.02, 2.2, 0.116, 0.957, 0.034);
    box(body, bronze, 0, h, 0.455, 2.19, 0.054, 0.024);
  }
  for (const s of [-1, 1]) {
    for (const z of [-0.414, 0.386]) {
      box(body, iron, 1.04 * s, 0.777, z, 0.089, 1.544, 0.115, 0.015);
      for (const h of [0.14, 1.41]) box(body, brass, 1.04 * s, h, z, 0.12, 0.078, 0.142, 0.014);
    }
    for (let i = 0; i < 7; i++)
      box(body, i % 2 ? wood : reddish, 1.038 * s, 0.27 + i * 0.174, -0.021, 0.082, 0.167, 0.716);
    hoop(body, bronze, 1.108 * s, 0.839, -0.036, 0.139, 0.019, 18).rotation.y = Math.PI / 2;
    box(body, iron, 1.097 * s, 0.976, -0.036, 0.078, 0.071, 0.204);
  }
  // Separately framed shallow and deep drawers, with bail pulls and sight tabs.
  for (let j = 0; j < 4; j++) {
    const n = j < 2 ? 3 : 4,
      w = 1.968 / n;
    for (let i = 0; i < n; i++) {
      const drawer = group(body, (i - (n - 1) / 2) * w, 0.318 + 0.318 * j, 0.354);
      if (i === 1 && j === 2) {
        drawer.position.z += 0.024;
        drawer.rotation.z = 0.032;
      }
      if (i === 0 && j === 1) {
        // A missing drawer has left the cords and old filters in plain sight.
        box(drawer, iron, 0, 0, -0.049, w - 0.019, 0.306, 0.021);
        for (let k = 0; k < 3; k++) {
          drum(
            drawer,
            k === 0 ? f.plaster : patina,
            -0.213 + 0.191 * k,
            -0.037,
            0.018,
            0.084,
            0.154,
            0.084,
            10,
          ).rotation.x = Math.PI / 2;
          hoop(drawer, bronze, -0.213 + 0.191 * k, -0.037, 0.093, 0.067, 0.008, 12);
        }
        beam(drawer, wood, [-w * 0.5, -0.092, 0.11], [w * 0.5, 0.061, 0.11], 0.079, 0.039);
        continue;
      }
      box(drawer, (i + j) % 3 ? wood : reddish, 0, 0, 0, w - 0.019, 0.303, 0.107, 0.016);
      box(drawer, bronze, 0, 0.059, 0.063, 0.182, 0.084, 0.027, 0.011);
      box(drawer, i === 2 && j === 2 ? signal : f.plaster, 0, 0.059, 0.077, 0.132, 0.042, 0.011);
      for (const s of [-1, 1]) {
        drum(drawer, brass, 0.101 * s, -0.039, 0.072, 0.026, 0.058, 0.026, 8).rotation.x = Math.PI * 0.5;
        for (const h of [-0.101, 0.101])
          drum(drawer, bronze, (w * 0.5 - 0.066) * s, h, 0.055, 0.013, 0.013, 0.013, 6).rotation.x =
            Math.PI * 0.5;
      }
      pipe(
        drawer,
        brass,
        0.012,
        [
          [-0.101, -0.039, 0.083],
          [-0.087, -0.086, 0.106],
          [0, -0.094, 0.106],
          [0.087, -0.086, 0.106],
          [0.101, -0.039, 0.083],
        ],
        9,
        6,
      );
    }
  }
  // A copper-bound field case and rolled charts sit below the storehouse window.
  const c = group(body, 0.367, 1.55, -0.073, -0.114);
  box(c, patina, 0, 0.154, 0, 1.05, 0.317, 0.615, 0.051);
  box(c, iron, 0, 0.218, 0, 1.069, 0.042, 0.636, 0.013);
  for (const s of [-1, 1]) {
    box(c, bronze, 0.374 * s, 0.154, 0, 0.07, 0.331, 0.63, 0.017);
    box(c, brass, 0.374 * s, 0.204, 0.324, 0.088, 0.139, 0.039, 0.01);
  }
  hoop(c, brass, 0, 0.179, 0.322, 0.079, 0.013, 14);
  for (let i = 0; i < 3; i++) {
    const roll = group(
      body,
      -0.414,
      1.621 + (i === 2 ? 0.115 : 0),
      i === 2 ? -0.064 : -0.142 + i * 0.158,
      i * 0.14 + 0.039,
    );
    drum(roll, f.plaster, 0, 0, 0, 0.074, 0.638, 0.074, 12).rotation.z = Math.PI / 2;
    for (const s of [-1, 1])
      drum(roll, f.oxide, 0.153 * s, 0, 0, 0.077, 0.029, 0.077, 12).rotation.z = Math.PI / 2;
  }
  lantern(body, stock, -0.783, 1.668, 0.248, stock.lamp);
  f.glow(root, -0.783, 1.668, 0.336, 0.881, 0xe0a848, 0.32);
}
