import * as T from 'three';
import { LAST_LIGHT_OBSTACLES } from '../last-light-layout';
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
} from './forge';
import { flange, turn, lantern } from './tide-device-metal';

function bench(root: T.Group, g: T.Group, f: Foundry) {
  const { iron, wood, bronze } = f;
  // Keep the load-bearing planks level at 46 cm, with a clear centre for both
  // the landing of the pelvis and the lantern carried on the keeper's hip.
  const oak = f.alloy(0x8a5c2a, 0.067, 0.61, 0.94);
  const linen = f.alloy(0xb89040, 0.037, 0.71, 1.6, true);
  const stripe = f.alloy(0x5d483e, 0.053, 0.82, 1.6, true);
  linen.color.lerp(new T.Color(0x8a8f96), 0.26);
  for (let i = 0; i < 6; i++) {
    const z = 0.246 - 0.137 * i;
    box(g, i % 3 ? oak : wood, 0.098, 0.414, z, 2.671, 0.092, 0.132, 0.012);
    for (const x of [-1.041, 1.18]) drum(g, iron, x, 0.462, z, 0.012, 0.006, 0.012, 6);
  }
  for (const x of [-1.041, 1.18]) {
    box(g, wood, x, 0.324, -0.091, 0.126, 0.101, 0.817, 0.009);
    for (const z of [-0.4, 0.215]) {
      box(g, wood, x, 0.155, z, 0.117, 0.312, 0.101, 0.014);
      box(g, iron, x, 0.049, z, 0.133, 0.098, 0.118, 0.013);
      box(g, iron, x, 0.277, z, 0.128, 0.034, 0.111, 0.007);
      beam(g, wood, [x, 0.117, z], [x - 0.267 * Math.sign(x), 0.365, z], 0.062, 0.069);
    }
  }
  box(g, wood, 0.071, 0.17, -0.089, 2.264, 0.084, 0.078, 0.009);

  // Fold a striped oilskin over the back edge; the hem hangs free of the seat.
  const edge: XYZ[] = [
    [0, 0.469, 0.246],
    [0, 0.469, -0.25],
    [0, 0.47, -0.46],
    [0, 0.449, -0.521],
    [0, 0.308, -0.559],
    [0, 0.163, -0.546],
    [0, 0.092, -0.579],
  ];
  const drape = new T.PlaneGeometry(1, 1, 20, edge.length - 1);
  const p = drape.attributes.position!;
  for (let j = 0; j < edge.length; j++) {
    const [, y, z] = edge[j]!;
    for (let i = 0; i < 21; i++) {
      const u = i / 20,
        ripple = Math.sin(i * 0.87 + j * 0.23);
      p.setXYZ(
        j * 21 + i,
        0.732 + 0.568 * u + 0.012 * Math.sin(j),
        y + 0.009 * ripple + (j === 6 ? 0.031 * Math.cos(i * 0.68) : 0),
        z + 0.007 * j * ripple,
      );
    }
  }
  drape.computeVertexNormals();
  mesh(g, drape, linen);
  for (const i of [2, 4, 17]) {
    const points: XYZ[] = edge.map((_, j) => {
      const a = j * 21 + i;
      return [p.getX(a), p.getY(a) + 0.006, p.getZ(a) - 0.004];
    });
    pipe(g, stripe, 0.007, points, 19, 6);
  }
  // A half-mended oilskin, an awl and waxed twine. Everything stays on the
  // free end of the seat, out of reach of the keeper’s coat and swinging lamp.
  const scrap = group(g, 0.965, 0.483, 0.091, -0.136);
  box(scrap, stripe, 0, 0, 0, 0.213, 0.013, 0.146, 0.006);
  for (let i = 0; i < 6; i++)
    beam(scrap, linen, [-0.083 + i * 0.027, 0.009, 0.055], [-0.077 + i * 0.027, 0.012, 0.076], 0.0031);
  const spool = group(g, 1.133, 0.482, -0.075);
  drum(spool, bronze, 0, 0.041, 0, 0.036, 0.083, 0.036, 12);
  for (const y of [0.009, 0.093]) drum(spool, wood, 0, y, 0, 0.048, 0.016, 0.048, 12);
  for (let i = 0; i < 8; i++)
    hoop(spool, stripe, 0, 0.022 + 0.008 * i, 0, 0.032, 0.006, 12).rotation.x = Math.PI / 2;
  pipe(
    g,
    stripe,
    0.0035,
    [
      [1.12, 0.522, -0.037],
      [1.101, 0.482, 0.011],
      [1.134, 0.482, 0.098],
      [1.11, 0.482, 0.164],
      [1.037, 0.492, 0.173],
    ],
    16,
    5,
  );
  const awl = group(g, 0.916, 0.496, -0.134, 0.563);
  drum(awl, wood, -0.053, 0, 0, 0.016, 0.129, 0.025, 10).rotation.z = Math.PI / 2;
  drum(awl, bronze, 0.013, 0, 0, 0.017, 0.027, 0.016, 8).rotation.z = Math.PI / 2;
  drum(awl, iron, 0.082, 0, 0, 0.002, 0.114, 0.007, 8).rotation.z = Math.PI / 2;
  // Stoneware mug, two log books, and a storm lantern.
  const cup = group(g, 0.654, 0.46, -0.196);
  turn(
    cup,
    f.plaster,
    [
      [0.052, 0],
      [0.059, 0.137],
      [0.051, 0.137],
      [0.049, 0.009],
      [0, 0.009],
    ],
    16,
  );
  hoop(cup, bronze, 0, 0.134, 0, 0.056, 0.006, 16).rotation.x = Math.PI / 2;
  drum(cup, f.black, 0, 0.081, 0, 0.05, 0.006, 0.05, 16);
  hoop(cup, iron, 0.073, 0.082, 0, 0.036, 0.009, 12);
  for (let i = 0; i < 2; i++) {
    const book = group(g, -0.617, 0.488 + 0.057 * i, -0.146, i * 0.327 - 0.212);
    box(book, linen, 0, 0, 0, 0.306, 0.043, 0.213, 0.007);
    for (const y of [-0.024, 0.024]) box(book, i ? stripe : iron, 0, y, 0, 0.329, 0.008, 0.228, 0.004);
    box(book, i ? stripe : iron, -0.158, 0, 0, 0.018, 0.057, 0.228, 0.007);
  }
  lantern(g, { f, brass: bronze }, -0.982, 0.582, -0.156, f.lit(0xe0a848, 1.15));
  f.glow(root, -0.982, 0.605, -0.231, 0.843, 0xe0a848, 0.312);
}

function brazier(root: T.Group, g: T.Group, f: Foundry, clock: { value: number }) {
  const { iron, black, bronze, oxide } = f;
  const rand = seed(1356);
  turn(g, iron, [
    [0.18, 0.263],
    [0.287, 0.298],
    [0.369, 0.406],
    [0.355, 0.426],
    [0.236, 0.35],
    [0, 0.346],
  ]);
  for (let i = 0; i < 4; i++) {
    const leg = group(g, 0, 0, 0, ((i + 0.5) * tau) / 4);
    beam(leg, iron, [0, 0.008, 0.374], [0, 0.395, 0.284], 0.046, 0.064);
    drum(leg, iron, 0, 0.027, 0.367, 0.061, 0.054, 0.061, 8);
    beam(leg, bronze, [0, 0.2, 0.331], [0, 0.282, 0.124], 0.016);
  }
  for (let i = 0; i < 16; i++) {
    const bar = group(g, 0, 0, 0, (tau * i) / 16);
    beam(bar, iron, [0, 0.381, 0.335], [0, 0.789, 0.451], 0.041, 0.046);
    if (i === 2 || i === 3 || i === 4) {
      box(bar, oxide, 0, 0.619, 0.408, 0.164, 0.227, 0.019).rotation.x = 0.278;
      drum(bar, iron, 0, 0.599, 0.423, 0.016, 0.026, 0.016, 6).rotation.x = Math.PI / 2;
    }
  }
  for (const [r, h] of [
    [0.354, 0.422],
    [0.394, 0.573],
    [0.439, 0.737],
  ] as const) {
    turn(g, h === 0.573 ? oxide : iron, [
      [r - 0.017, h - 0.03],
      [r + 0.011, h - 0.03],
      [r + 0.019, h + 0.032],
      [r - 0.012, h + 0.032],
      [r - 0.017, h - 0.03],
    ]);
    for (let i = 0; i < 16; i++) {
      const a = (tau * i) / 16;
      oval(g, bronze, (r + 0.022) * Math.sin(a), h, (r + 0.022) * Math.cos(a), 0.014, 0.014, 0.014, 6);
    }
  }
  const coal = f.lit(0xc4873a, 0.91);
  for (let i = 0; i < 36; i++) {
    const a = i * 2.39,
      r = Math.sqrt(i / 36) * 0.269;
    oval(
      g,
      i % 3 === 0 ? coal : black,
      Math.sin(a) * r,
      0.396 + 0.062 * rand(),
      Math.cos(a) * r,
      0.087,
      0.069,
      0.089,
      6,
    );
  }
  for (let i = 0; i < 7; i++) {
    const log = group(g, 0, 0.457 + i * 0.016, 0, i * 1.599);
    const bark = drum(log, black, 0, 0, 0.12, 0.045, 0.496, 0.049, 8);
    bark.rotation.z = 1.34;
    box(log, coal, 0, 0.031, 0.112, 0.38, 0.013, 0.012).rotation.z = -0.232;
  }

  // Sweep independent lobes up from the coals. The vertex shader bends and
  // stretches each tongue continuously while leaving the bed and ironwork fixed.
  const fire = group(root);
  const heat = new T.ShaderMaterial({
    uniforms: { time: clock },
    vertexShader: `
    uniform float time;
    varying float hot;
    void main(){
      vec3 p=position;
      float u=uv.y, phase=uv.x;
      float stepTime=time*6.9+phase;
      float wave=sin(5.4*u-stepTime);
      p.x+=u*(.076*wave-.084*u);
      p.z+=u*.053*cos(phase+stepTime-3.*u);
      p.y+=u*(.061*sin(stepTime)+.052*sin(phase*2.+time*9.));
      hot=clamp(1.07-u+.136*wave+.184*sin(phase),.0,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader: `
    varying float hot;
    void main(){
      vec3 ember=mix(vec3(.52,.021,.003),vec3(1.96,.334,.017),hot);
      gl_FragColor=vec4(mix(ember,vec3(2.34,1.23,.281),pow(hot,4.)),.24+.57*hot);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  f.materials.add(heat);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39,
      r = Math.sqrt(i / 16) * 0.271;
    const h = 0.311 + 0.221 * rand() - 0.58 * r;
    const shape = new T.SphereGeometry(1, 8, 8);
    const p = shape.attributes.position!,
      uv = shape.attributes.uv!;
    for (let j = 0; j < p.count; j++) {
      const u = (p.getY(j) + 1) * 0.5;
      p.setXYZ(j, p.getX(j) * 0.113 * (1 - u), u * h, p.getZ(j) * 0.122 * (1 - u));
      uv.setXY(j, a, u);
    }
    mesh(fire, shape, heat, r * Math.sin(a), 0.432, r * Math.cos(a));
  }
  weld(fire, false);
  const sparks = group(root, 0, 0.565, 0);
  const spark = f.lit(0xe0a848, 1.49);
  spark.onBeforeCompile = (program) => {
    program.uniforms.t = clock;
    program.vertexShader =
      'uniform float t;\n' +
      program.vertexShader.replace(
        '#include <begin_vertex>',
        `
      float age=fract(uv.x+t*(.46+.35*uv.y));
      vec3 transformed=position*(1.-age*age);
      transformed+=vec3(.22*sin(73.*uv.x+age*5.)-.26*age*age,age*(.54+uv.y),.273*cos(33.*uv.y+age*2.));
    `,
      );
  };
  for (let i = 0; i < 19; i++) {
    const sparkGeo = new T.OctahedronGeometry(0.004 + rand() * 0.005);
    const uv = sparkGeo.attributes.uv!,
      phase = rand(),
      speed = rand();
    for (let j = 0; j < uv.count; j++) uv.setXY(j, phase, speed);
    mesh(sparks, sparkGeo, spark).scale.y = 1.43 + rand();
  }
  weld(sparks, false);
  // Dynamic vertices travel beyond the static geometry's bounds.
  sparks.children[0]!.frustumCulled = false;
  const halo = f.glow(root, 0, 0.776, 0, 1.743, 0xc4873a, 0.349);
  return () => {
    const t = clock.value;
    halo.material.opacity = 0.321 + 0.049 * Math.sin(7.93 * t) + 0.043 * Math.sin(13.77 * t);
    halo.position.y = 0.704 + 0.039 * Math.sin(7.56 * t);
  };
}

function cargo(g: T.Group, f: Foundry) {
  for (let j = 0; j < 5; j++) {
    box(g, f.wood, 0, 0.071 + 0.135 * j, 0, 0.621, 0.128, 0.616, 0.009);
    box(g, f.wood, (j - 2) * 0.124, 0.664, 0, 0.12, 0.04, 0.615, 0.008);
  }
  for (const s of [-1, 1]) {
    for (const h of [0.069, 0.617]) box(g, f.iron, 0, h, s * 0.319, 0.695, 0.093, 0.056);
    for (const k of [-1, 1]) {
      box(g, f.iron, s * 0.316, 0.34, k * 0.288, 0.066, 0.681, 0.069);
      for (const y of [0.068, 0.609]) oval(g, f.bronze, s * 0.303, y, k * 0.346, 0.017, 0.018, 0.011, 8);
    }
    beam(g, f.wood, [-0.301, 0.089, s * 0.315], [0.28, 0.586, s * 0.315], 0.091, 0.034);
    hoop(g, f.bronze, s * 0.343, 0.395, 0, 0.087, 0.014, 16).rotation.y = Math.PI / 2;
    box(g, f.iron, s * 0.317, 0.474, 0, 0.069, 0.05, 0.108);
  }
}

export function hearth(scene: T.Scene, f: Foundry, clock: { value: number }) {
  const devices = new Map<string, T.Group>();
  const mount = (id: string) => {
    const o = LAST_LIGHT_OBSTACLES.find((o) => o.id === id)!;
    const root = group(scene, ...(o.position as XYZ), o.yaw);
    root.name = id;
    devices.set(id, root);
    return { body: group(root), root };
  };
  const seat = mount('rest'),
    pot = mount('furnace'),
    crate = mount('supply-crate'),
    can = mount('supply-can');
  bench(seat.root, seat.body, f);
  const update = brazier(pot.root, pot.body, f, clock);
  cargo(crate.body, f);
  // A wet hawser wound onto the lid and secured through the lashing ring.
  const rope = f.alloy(0x8a5c2a, 0.048, 0.82, 1.23, true);
  const coil: XYZ[] = Array.from({ length: 61 }, (_, i) => {
    const a = (i * tau) / 12,
      r = 0.074 + 0.00274 * i;
    return [r * Math.cos(a), 0.702, r * Math.sin(a)];
  });
  coil.push([0.323, 0.685, 0.054], [0.364, 0.598, 0.014], [0.356, 0.406, -0.023], [0.379, 0.29, -0.052]);
  pipe(crate.body, rope, 0.016, coil, 126, 6);
  drum(can.body, f.oxide, 0, 0.424, 0, 0.25, 0.846);
  for (const h of [0.03, 0.287, 0.553, 0.82]) flange(can.body, f.iron, h, 0.268, 0.043);
  for (const h of [0.327, 0.494]) flange(can.body, f.plaster, h, 0.252, 0.018);
  drum(can.body, f.bronze, 0.149, 0.863, 0, 0.049, 0.042, 0.049, 8);
  for (const g of devices.values()) weld(g.children[0] as T.Group);
  return { devices, update };
}
