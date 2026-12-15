import * as T from 'three';
import { runGait, runWeight, slowGait } from './keeper-pace';
import {
  type Foundry,
  type XYZ,
  beam,
  box,
  drum,
  group,
  hoop,
  mesh,
  oval,
  pipe,
  seed,
  tau,
  weld,
} from './forge';
const { sin, cos } = Math;
// A garment is lofted through fitted horizontal sections. The same displaced
// surface drives the stitched panels and the piping along the cut edges.
type Section = [height: number, width: number, depth: number, forward: number];
function tailor(g: T.Group, m: T.Material, sections: Section[], crease: number, drape = 0, res = 64) {
  const verts: number[] = [],
    index: number[] = [],
    rows = sections.length * 6;
  const sample = (theta: number, t: number): XYZ => {
    const u = (sections.length - 1) * T.MathUtils.clamp(t, 0, 1),
      i = Math.min(sections.length - 2, Math.floor(u));
    const at = (j: number, k: number) => sections[Math.max(0, Math.min(sections.length - 1, j))]![k]!;
    const dim = (k: number) => {
      const a = at(i, k),
        b = at(i + 1, k),
        start = (b - at(i - 1, k)) * 0.5,
        end = (at(i + 2, k) - a) * 0.5,
        x = u - i;
      return a + x * (start + x * (3 * (b - a) - 2 * start - end + x * (2 * (a - b) + start + end)));
    };
    const y = dim(0),
      a = sin(theta),
      b = cos(theta);
    const ridge = sin(theta * 7 + sin(t * 6) + t * 3) + 0.46 * sin(theta * 14 - 3 * t + 0.6 * sin(theta * 4));
    const fold = sin(47 * y + 4 * a + 3 * b + ridge * 0.65);
    const r =
      1 +
      crease *
        (ridge + 0.93 * fold - 1.55 * Math.pow(Math.max(0, fold), 6) + 0.22 * sin(121 * y + theta * 5)) *
        (1 - 0.48 * t);
    return [
      a * dim(1) * r,
      y + drape * (0.52 * b + 0.15 * a + 0.15 * ridge) * (1 - t),
      dim(3) + b * dim(2) * r,
    ];
  };
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < res; i++) {
      verts.push(...sample((tau * i) / res, j / rows));
      if (j === rows) continue;
      const a = j * res + i,
        b = j * res + ((i + 1) % res);
      index.push(a, b, a + res, b, b + res, a + res);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  mesh(g, geo, m);
  return (mat: T.Material, r: number, start: number, end: number, t0: number, t1: number) => {
    const points = Array.from({ length: 48 }, (_, i) =>
      sample(start + ((end - start) * i) / 47, t0 + ((t1 - t0) * i) / 47),
    );
    pipe(g, mat, r, points, 60, 6);
  };
}
export function keeper(scene: T.Scene, f: Foundry) {
  const root = group(scene),
    chest = group(root, 0, 0.93, 0),
    head = group(chest, 0, 0.57, 0.025),
    coat = group(chest),
    hood = group(head);
  const canvas = f.alloy(0x455049, 0.07, 0.72, 2.7, true),
    cape = f.alloy(0x873b21, 0.09, 0.61, 2.8, true),
    leather = f.alloy(0x40281e, 0.13, 0.48, 3),
    thread = f.alloy(0xc4a672, 0.08, 0.63, 3),
    rubber = f.black;
  const { bronze, iron } = f;
  const cut = tailor(
    coat,
    canvas,
    [
      [-0.22, 0.24, 0.17, -0.025],
      [-0.03, 0.199, 0.15, -0.01],
      [0.065, 0.18, 0.136, 0],
      [0.29, 0.238, 0.16, 0.01],
      [0.44, 0.25, 0.149, 0],
      [0.5, 0.18, 0.127, 0],
      [0.55, 0.09, 0.1, 0],
    ],
    0.049,
    0.055,
  );
  cut(leather, 0.009, 0, tau, 0.016, 0.016);
  for (const side of [-1, 1]) {
    cut(thread, 0.002, side * 0.5, side * 0.58, 0, 0.91);
    box(coat, leather, 0.114 * side, 0.066, 0.135, 0.165, 0.135, 0.069, 0.02);
    box(coat, canvas, 0.114 * side, 0.093, 0.17, 0.16, 0.072, 0.022, 0.011);
    oval(coat, bronze, 0.114 * side, 0.079, 0.185, 0.012, 0.012, 0.005);
  }
  tailor(
    coat,
    leather,
    [
      [0.012, 0.213, 0.164, 0],
      [0.027, 0.219, 0.166, 0],
      [0.082, 0.212, 0.165, 0],
      [0.093, 0.21, 0.161, 0],
    ],
    0.015,
  );
  box(coat, bronze, 0, 0.049, 0.171, 0.08, 0.059, 0.013, 0.006);
  const mantle = tailor(
    coat,
    cape,
    [
      [0.282, 0.384, 0.221, -0.009],
      [0.39, 0.362, 0.211, 0],
      [0.487, 0.288, 0.184, 0],
      [0.538, 0.176, 0.145, 0],
      [0.565, 0.144, 0.132, 0],
    ],
    0.034,
    0.079,
    96,
  );
  mantle(leather, 0.009, 0, tau, 0.006, 0.006);
  mantle(thread, 0.003, 0, tau, 0.064, 0.064);
  for (let i = 0; i < 8; i++) mantle(leather, 0.0025, (i * tau) / 8, (i * tau) / 8, 0.02, 1);
  for (let i = 0; i < 4; i++) {
    const y = 0.485 + i * 0.028;
    tailor(
      coat,
      leather,
      [
        [y, 0.159, 0.155, 0.02],
        [y + 0.032, 0.168, 0.16, 0.02],
        [y + 0.057, 0.137, 0.15, 0.01],
      ],
      0.056,
      0.035,
      48,
    );
  }
  // The same hand-sewn repair mark appears on the storm collar and the pack.
  for (let i = 0; i < 42; i++) {
    const u = 1.12 + i * 0.088;
    mantle(thread, 0.0018, u, u + 0.042, 0.117, 0.12);
  }
  for (let i = 0; i < 6; i++)
    mantle(leather, 0.0031, 1.62, i * 0.045 + 1.75, 0.26 + i * 0.036, 0.24 + i * 0.036);
  const rim = tailor(
    hood,
    canvas,
    [
      [-0.052, 0.172, 0.17, -0.012],
      [0.003, 0.145, 0.169, -0.017],
      [0.095, 0.133, 0.152, -0.006],
      [0.192, 0.134, 0.157, 0.019],
      [0.242, 0.119, 0.137, 0.022],
      [0.278, 0.081, 0.107, 0.017],
      [0.292, 0.038, 0.056, 0.02],
      [0.296, 0, 0, 0.016],
    ],
    0.078,
    0.049,
    128,
  );
  for (const s of [-1, 1]) {
    rim(leather, 0.004, s * 2.73, s * 2.39, 0, 0.92);
    rim(thread, 0.0015, s * 2.66, s * 2.31, 0, 0.92);
    rim(leather, 0.005, s * 1.45, s * 1.43, 0, 0.86);
  }
  rim(leather, 0.006, 0, tau, 0.015, 0.015);
  // Reinforced crown, mask webbing, tension buckles and repair stitches.
  for (let j = 0; j < 6; j++) rim(leather, 0.005, 1.14, tau - 1.14, 0.277 + 0.011 * j, 0.277 + 0.011 * j);
  rim(bronze, 0.0019, 1.14, tau - 1.14, 0.293, 0.293);
  for (let i = 0; i < 23; i++) {
    const t = 0.07 + i * 0.036;
    rim(thread, 0.0016, 2.707 - t * 0.365, 2.755 - t * 0.365, t, t + 0.013);
    rim(thread, 0.0016, -2.707 + t * 0.365, -2.755 + t * 0.365, t, t + 0.013);
  }
  for (const s of [-1, 1]) {
    const fitting = group(hood, 0.138 * s, 0.109, -0.018, s * 1.41);
    drum(fitting, leather, 0, 0, 0, 0.056, 0.025).rotation.x = Math.PI / 2;
    hoop(fitting, bronze, 0, 0, 0.012, 0.039, 0.005);
    drum(fitting, iron, 0, 0, 0.017, 0.032, 0.019).rotation.x = Math.PI / 2;
    for (let j = -2; j <= 2; j++) box(fitting, bronze, 0, j * 0.009, 0.029, 0.037, 0.002, 0.004);
    pipe(hood, rubber, 0.008, [
      [0.14 * s, 0.111, -0.049],
      [0.15 * s, 0.061, -0.118],
      [0.123 * s, -0.033, -0.157],
      [0.07 * s, -0.084, -0.111],
    ]);
  }
  const buckle = group(hood, 0.009, 0.122, -0.162);
  for (const s of [-1, 1]) {
    box(buckle, bronze, 0.032 * s, 0, 0, 0.006, 0.048, 0.008, 0.002);
    box(buckle, bronze, 0, 0.021 * s, 0, 0.068, 0.006, 0.008, 0.002);
  }
  box(buckle, bronze, 0, 0, 0, 0.006, 0.036, 0.008);
  // A hinged filter mask, nested eyepieces, smoked glass and copper breather.
  oval(hood, rubber, 0, 0.113, 0.138, 0.119, 0.145, 0.071, 44);
  const gasket = hoop(hood, leather, 0, 0.118, 0.147, 0.13, 0.018, 64);
  gasket.scale.y = 1.13;
  for (const side of [-1, 1]) {
    const eye = group(hood, 0.052 * side, 0.144, 0.193, side * 0.32);
    drum(eye, bronze, 0, 0, 0, 0.053, 0.036, 0.05, 48).rotation.x = Math.PI / 2;
    oval(eye, f.alloy(0x123536, 0.68, 0.13), 0, 0, 0.019, 0.044, 0.044, 0.017, 32);
    hoop(eye, rubber, 0, 0, 0.02, 0.046, 0.006);
    hoop(eye, bronze, 0, 0, 0.025, 0.042, 0.002);
    oval(eye, f.ice, -0.012, 0.014, 0.035, 0.008, 0.003, 0.002);
    const valve = group(hood, 0.065 * side, 0.044, 0.181, side * 0.68);
    for (let j = 0; j < 7; j++)
      drum(valve, j === 6 ? bronze : rubber, 0, 0, j * 0.008, 0.041 - j * 0.001, 0.006).rotation.x =
        Math.PI / 2;
  }
  oval(hood, iron, 0, 0.064, 0.191, 0.057, 0.065, 0.052);
  for (let i = -3; i <= 3; i++)
    box(hood, bronze, 0, 0.061 + i * 0.011, 0.241 - 0.001 * i * i, 0.056 - 0.002 * i * i, 0.004, 0.006);
  weld(hood);
  // Shoulder harness and field respirator on the spine.
  const pack = group(chest, 0, 0.256, -0.202);
  box(pack, leather, 0, -0.025, 0, 0.354, 0.377, 0.148, 0.044);
  box(pack, canvas, 0, -0.05, -0.057, 0.337, 0.293, 0.098, 0.03);
  box(pack, leather, 0, 0.008, -0.11, 0.353, 0.18, 0.039, 0.02);
  for (const s of [-1, 1]) {
    const x = 0.145 * s;
    for (let i = -2; i <= 2; i++) {
      pipe(coat, Math.abs(i) === 2 ? bronze : leather, 0.008, [
        [x + i * 0.012, 0.086, 0.133],
        [s * 0.2 + i * 0.012, 0.34, 0.171],
        [s * 0.197 + i * 0.012, 0.511, 0.077],
        [s * 0.19 + i * 0.012, 0.531, -0.045],
        [s * 0.169 + i * 0.012, 0.422, -0.2],
        [x + i * 0.012, 0.302, -0.236],
      ]);
    }
    const tank = group(pack, s * 0.194, -0.042, 0);
    drum(tank, iron, 0, 0, 0, 0.052, 0.289);
    for (const t of [-1, 1]) {
      oval(tank, bronze, 0, 0.14 * t, 0, 0.052, 0.033, 0.052);
      drum(tank, leather, 0, 0.081 * t, 0, 0.057, 0.038);
      for (let j = -1; j <= 1; j += 2) drum(tank, bronze, 0, 0.081 * t + j * 0.018, 0, 0.058, 0.005);
    }
    drum(tank, bronze, 0, 0.175, 0, 0.024, 0.028);
    pipe(
      pack,
      rubber,
      0.014,
      [
        [s * 0.19, 0.18, 0],
        [s * 0.227, 0.223, 0.03],
        [s * 0.26, 0.146, 0.091],
        [s * 0.223, -0.013, 0.089],
        [s * 0.15, -0.136, -0.079],
      ],
      32,
    );
    box(pack, leather, x, -0.038, -0.134, 0.038, 0.293, 0.015, 0.006);
    for (let i = 0; i < 8; i++) oval(pack, bronze, x, -0.159 + 0.032 * i, -0.144, 0.005, 0.005, 0.003, 10);
  }
  const roll = group(pack, 0, 0.145, -0.056);
  roll.rotation.z = 1.54;
  tailor(
    roll,
    canvas,
    [
      [-0.202, 0.059, 0.06, 0],
      [-0.181, 0.075, 0.072, 0],
      [0, 0.073, 0.073, 0],
      [0.18, 0.078, 0.072, 0],
      [0.202, 0.06, 0.06, 0],
    ],
    0.047,
  );
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++)
      hoop(roll, i % 2 ? leather : canvas, 0, 0.201 * s, 0, 0.012 * i + 0.006, 0.007).rotation.x =
        Math.PI / 2;
    drum(roll, leather, 0, 0.115 * s, 0, 0.081, 0.034);
    box(roll, bronze, 0, 0.115 * s, -0.082, 0.039, 0.042, 0.007);
  }
  const dial = group(pack, 0, -0.047, -0.131, Math.PI);
  drum(dial, iron, 0, 0, 0, 0.112, 0.043, 0.105, 56).rotation.x = Math.PI / 2;
  hoop(dial, bronze, 0, 0, 0.026, 0.099, 0.009);
  hoop(dial, f.gold, 0, 0, 0.028, 0.076, 0.003);
  for (let i = 0; i < 32; i++) {
    const tick = group(dial);
    tick.rotation.z = (tau * i) / 32;
    box(tick, i % 4 ? thread : bronze, 0, 0.065, 0.027, 0.003, i % 4 ? 0.009 : 0.02, 0.003);
  }
  box(dial, bronze, 0, 0, 0.031, 0.012, 0.112, 0.008).rotation.z = -0.64;
  oval(dial, f.gold, 0, 0, 0.04, 0.018, 0.018, 0.011);
  for (const side of [-1, 1]) {
    const x = side * 0.113;
    for (const y of [-0.023, 0.023]) box(pack, bronze, x + y, 0.149, -0.14, 0.005, 0.051, 0.006);
    for (const y of [-0.024, 0.024]) box(pack, bronze, x, 0.149 + y, -0.14, 0.049, 0.005, 0.006);
    for (let j = 0; j < 13; j++) box(pack, thread, x, -0.163 + j * 0.021, -0.132, 0.002, 0.009, 0.003);
    pipe(pack, bronze, 0.004, [
      [0.18 * side, 0.111, -0.03],
      [0.171 * side, 0.09, -0.101],
      [0.16 * side, 0.044, -0.148],
      [0.09 * side, -0.079, -0.149],
    ]);
  }
  const tag = group(pack, 0.116, -0.126, -0.157);
  tag.rotation.z = 0.22;
  box(tag, bronze, 0, 0, 0, 0.059, 0.082, 0.004, 0.002);
  for (const y of [-0.023, -0.014, -0.005, 0.004]) box(tag, rubber, 0, y, -0.003, 0.039, 0.002, 0.001);
  hoop(tag, iron, 0, 0.039, 0, 0.013, 0.004);
  weld(pack);
  weld(coat);
  const legs: T.Group[] = [],
    knees: T.Group[] = [],
    arms: T.Group[] = [],
    elbows: T.Group[] = [];
  for (const side of [-1, 1]) {
    const thigh = group(root, 0.109 * side, 0.923, 0),
      shin = group(thigh, 0, -0.441, 0.014);
    const sleeve = group(chest, side * 0.235, 0.4, 0),
      arm = group(sleeve, 0, -0.309, 0);
    legs.push(thigh);
    knees.push(shin);
    arms.push(sleeve);
    elbows.push(arm);
    const hip = group(thigh),
      upper = group(sleeve);
    tailor(
      hip,
      canvas,
      [
        [-0.45, 0.082, 0.092, 0],
        [-0.36, 0.092, 0.104, 0],
        [-0.12, 0.108, 0.123, 0],
        [0.01, 0.104, 0.108, 0],
      ],
      0.061,
    );
    oval(hip, leather, 0, -0.417, 0.076, 0.079, 0.096, 0.041);
    tailor(
      shin,
      leather,
      [
        [-0.425, 0.061, 0.081, 0],
        [-0.34, 0.065, 0.081, 0],
        [-0.179, 0.081, 0.097, -0.01],
        [-0.111, 0.081, 0.09, 0],
        [-0.01, 0.078, 0.082, 0],
        [0.044, 0.07, 0.072, 0],
      ],
      0.045,
    );
    box(shin, rubber, 0, -0.448, 0.039, 0.159, 0.058, 0.294, 0.026);
    oval(shin, leather, 0, -0.405, 0.049, 0.082, 0.075, 0.144);
    for (let i = 0; i < 4; i++) drum(shin, iron, 0, -0.115 - i * 0.058, 0, 0.092 - i * 0.003, 0.018);
    tailor(
      upper,
      canvas,
      [
        [-0.337, 0.07, 0.071, 0],
        [-0.236, 0.081, 0.091, 0],
        [-0.12, 0.089, 0.087, 0],
        [0.015, 0.071, 0.084, 0],
        [0.059, 0.035, 0.037, 0],
      ],
      0.071,
    );
    tailor(
      arm,
      leather,
      [
        [-0.28, 0.055, 0.059, 0],
        [-0.235, 0.061, 0.061, 0],
        [-0.123, 0.074, 0.077, 0],
        [-0.05, 0.079, 0.077, 0],
        [0.032, 0.06, 0.066, 0],
      ],
      0.047,
    );
    for (const y of [-0.21, -0.081]) drum(arm, bronze, 0, y, 0, y < -0.2 ? 0.067 : 0.082, 0.016);
    oval(arm, rubber, 0, -0.323, 0, 0.049, 0.083, 0.062);
    for (let i = 0; i < 4; i++)
      oval(arm, leather, -side * 0.012, -0.38 + i * 0.003, 0.04 - 0.024 * i, 0.033, 0.046, 0.014);
    oval(arm, leather, -side * 0.035, -0.332, 0.043, 0.019, 0.041, 0.023);
    weld(hip);
    weld(shin);
    weld(upper);
    weld(arm);
  }
  const lantern = group(elbows[1]!, 0, -0.38, 0);
  hoop(lantern, bronze, 0, -0.061, 0, 0.067, 0.005).rotation.y = Math.PI / 2;
  drum(lantern, f.gold, 0, -0.211, 0, 0.052, 0.149);
  for (const s of [-1, 1]) drum(lantern, bronze, 0, -0.21 + s * 0.084, 0, 0.074, 0.036, 0.061);
  for (let i = 0; i < 6; i++)
    drum(lantern, iron, 0.06 * cos((i * tau) / 6), -0.212, 0.06 * sin((i * tau) / 6), 0.005, 0.16);
  weld(lantern);
  f.glow(lantern, 0, -0.197, 0, 0.82);
  const { tool, infection, setAssimilation } = packIndicators(pack, f, 'satchel');
  let phase = 0,
    running = 0,
    stride = 0;
  return {
    root,
    parts: { chest, head, coat, hood, pack, lantern, tool, infection },
    lantern,
    tool,
    infection,
    setAssimilation,
    pose(time: number, dt: number, travel: number, sit: number) {
      // The older coat uses rigid thigh/shin pairs; the boot is welded to
      // the shin. Measure the front and back of that sole after the toe roll.
      const { smoothstep, damp, lerp } = T.MathUtils;
      const speed = travel / Math.max(0.001, dt);
      stride = damp(stride, Math.min(1, speed), 15, dt);
      running = runWeight(speed, running, dt);
      const cycle = lerp(slowGait.cycle, runGait.cycle, running);
      const next = phase + (travel * tau) / cycle;
      const landed = Math.floor(next / Math.PI) !== Math.floor(phase / Math.PI);
      phase = next % tau;
      const gait = stride * (1 - sit);
      const run = running * gait;
      const step = cos(phase) * gait;
      const transfer = sin(phase - 0.29) * gait;
      const breath = sin(time * 1.87 + 0.16 * sin(time * 0.89));
      const glance = sin(time * 0.77) * (1 - gait);
      const lean = Math.sin(sit * Math.PI);
      const look = (1 - stride) * (1 - sit) * smoothstep(sin(time * 0.66 - 1.45), 0.4, 0.95);
      const pitch = 0.058 + 0.026 * breath + gait * 0.1 + 0.18 * run + 0.126 * sit + 0.285 * lean;
      chest.rotation.set(pitch, -step * 0.184 + 0.063 * glance, 0.063 * transfer);
      chest.position.x = 0.045 * transfer - 0.021 * look;
      chest.position.y = 0.927 - 0.422 * sit + 0.008 * breath - 0.049 * step * step - 0.036 * lean;
      head.rotation.set(
        -0.053 + 0.052 * sin(time * 1.19) - 0.104 * gait - 0.151 * lean - 0.103 * look,
        0.238 * glance + step * 0.158 - 0.142 * look,
        -0.062 * transfer - 0.067 * look,
      );
      pack.rotation.x = 0.074 * sin(phase - 0.42) * gait - 0.156 * lean;
      pack.rotation.z = -0.089 * sin(phase - 0.85) * gait;
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        const u = (phase / tau + (i ? 0 : 0.5)) % 1;
        const off = lerp(slowGait.toeOff, runGait.toeOff, running);
        const flight = smoothstep(u, off, 1);
        const forward = (off / 2 - u + flight) * cycle * gait;
        const lift = (u <= off ? 0 : sin((Math.PI * (u - off)) / (1 - off)) ** 2) * gait;
        const knee = lerp(0.156 + (0.71 + 0.48 * running) * lift + 0.072 * gait + 0.21 * run, 1.299, sit);
        const hip = lerp(-Math.asin(forward / 0.91) - 0.5 * knee + 0.031, -1.472, sit);
        const shin = hip + knee;
        const sole = 0.441 * cos(hip) + 0.014 * sin(hip) + 0.477 * cos(shin)
          + (sin(shin) > 0 ? 0.186 : -0.108) * sin(shin);
        legs[i]!.position.y = sole + (0.134 + 0.12 * running) * lift;
        legs[i]!.rotation.x = hip;
        knees[i]!.rotation.x = knee;
        const guard = i ? look : 0.29 * lean;
        arms[i]!.rotation.set(
          0.08 + (i ? 0.28 : 0.47) * s * step - 0.63 * sit - 0.67 * guard,
          -s * 0.07 * guard,
          s * (0.149 + 0.033 * breath + 0.053 * gait + 0.108 * guard),
        );
        elbows[i]!.rotation.x = -0.37 - 0.152 * s * transfer - 0.37 * sit - 0.61 * guard - run * (i ? 0.38 : 0.85);
      }
      lantern.rotation.set(
        -pitch - arms[1]!.rotation.x - elbows[1]!.rotation.x + 0.207 * sin(phase - 0.7) * gait,
        0.089 * glance,
        -arms[1]!.rotation.z - 0.102 * transfer,
      );
      return { phase: phase / tau, stride: gait, running, landed: landed && gait > 0.35 };
    },
  };
}

// pack's local Y follows the cylinder axis on V3; -Z points towards the dial.
// The fallback has a broad flat leather panel with two vertical webbing straps.
export function packIndicators(pack: T.Group, f: Foundry, shape: 'reservoir' | 'satchel') {
  const tank = shape === 'reservoir';
  const tool = group(pack);
  tool.name = '随身工具';
  const x = tank ? -0.11 : -0.162,
    z = tank ? -0.047 : -0.17,
    tilt = tank ? -0.117 : -0.085;
  const shaft = group(tool, x, 0, z);
  shaft.rotation.z = tilt;
  pipe(
    shaft,
    f.iron,
    0.014,
    [
      [0, -0.302, 0],
      [0, -0.16, 0],
      [0, 0.256, 0],
      [-0.016, 0.324, 0],
      [-0.071, 0.34, 0],
      [-0.127, 0.295, 0],
    ],
    42,
  );
  drum(shaft, f.oxide, 0, -0.154, 0, 0.017, 0.271);
  // A pair of saddles runs from the load-bearing cuffs to collars on the shaft.
  const spacing = tank ? 0.077 : 0.067;
  for (const sign of [-1, 1]) {
    const h = sign * spacing;
    const y = h / cos(tilt);
    const end: XYZ = [x - y * sin(tilt), h, z];
    const foot: XYZ = tank ? [-0.054, h, -0.043] : [-0.145, h, -0.136];
    beam(tool, f.iron, foot, end, 0.014);
    beam(tool, f.bronze, foot, [foot[0] - 0.008, h, foot[2] - 0.007], 0.019);
    drum(shaft, f.black, 0, y, 0, 0.023, 0.034, undefined, 14);
    for (const dy of [-0.014, 0.014]) drum(shaft, f.bronze, 0, y + dy, 0, 0.024, 0.005, undefined, 14);
    drum(shaft, f.bronze, 0, y, -0.023, 0.006, 0.007, undefined, 6).rotation.x = Math.PI / 2;
  }
  weld(tool);

  // Seed the two main veins under the lower cuff. Their paths skirt the
  // pressure gauge. Branches emerge from points on those paths, in order.
  const infection = group(pack);
  infection.name = '同化纹';
  const glow = f.lit(0x2ae6c8, 1);
  const random = seed(103);
  function surface(side: number, u: number, t: number): XYZ {
    if (!tank) return [side * (0.145 + (u - 1) * 0.018), -0.128 + 0.202 * t, -0.1416];
    const radius = 0.0671 - 0.00054 * t;
    return [side * radius * sin(u), -0.06 + 0.12 * t, -radius * cos(u)];
  }
  const paths: XYZ[][] = [];
  const trunks = [-1, 1].map((side) => {
    const angles = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      return 0.41 + 0.54 * sin(t * Math.PI) + 0.18 * t + 0.16 * (random() - 0.5);
    });
    const line = angles.map((angle, i) => surface(side, angle, i / 16));
    paths.push(line);
    return { side, angles, line };
  });
  for (const { side, angles, line } of trunks) {
    for (const [index, direction] of [
      [5, 1],
      [11, -1],
      [8, 1],
      [3, -1],
    ] as const) {
      const angle = angles[index]!;
      const branch = [line[index]!];
      for (let i = 1; i <= 5; i++) {
        const u = angle + i * 0.073 + (random() - 0.5) * 0.16;
        branch.push(surface(side, u, (index + direction * i * 0.56) / 16));
      }
      paths.push(branch);
    }
  }
  const sides = 6;
  for (const [i, path] of paths.entries())
    pipe(infection, glow, i < 2 ? 0.00165 : 0.00107, path, 2 * (path.length - 1), sides);
  weld(infection, false);
  const geometry = (infection.children[0] as T.Mesh).geometry;
  const rings = geometry.index!.count / (sides * 6);
  // Grow along the surface by revealing complete tube segments. Scaling X
  // would detach the veins from the shell or bury them inside the metal.
  let lastAmount = -1;
  function setAssimilation(amount: number) {
    infection.visible = amount > 0;
    if (!infection.visible || amount === lastAmount) return;
    lastAmount = amount;
    const growth = Math.min(1, 0.3 + amount / 85);
    geometry.setDrawRange(0, Math.ceil(rings * growth) * sides * 6);
    glow.color.set(0x2ae6c8).multiplyScalar(0.38 + 0.86 * growth);
  }
  return { tool, infection, setAssimilation };
}
