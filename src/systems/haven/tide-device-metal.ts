import * as T from 'three';
import { type Foundry, type XYZ, group, box, pipe, drum, mesh, beam, hoop, seed, tau, weld } from './forge';

// Shared stock from the tidehouse. Keep broad islands of verdigris, bare copper on
// their edges and deep pitting below rivet lines visible from the walking camera.
export function tideStock(f: Foundry) {
  const patina = f.alloy(0x1a6b5c, 0.31, 0.56, 0.91);
  patina.color.lerp(new T.Color(0x5a5f66), 0.52);
  const weather = patina.onBeforeCompile;
  patina.customProgramCacheKey = () => 'tide-copper';
  patina.onBeforeCompile = (s, r) => {
    weather(s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      #include <metalnessmap_fragment>
      float run=texture2D(grime,vec2(st.x*1.63,p.y*.31+fine.r*.05)).r;
      float rot=.39*dirt.r+.30*run+.24*fine.r+.07*dirt.g;
      float exposed=smoothstep(.485,.55,rot);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.235,.079,.029)*(.35+fine.r),exposed);
      diffuseColor.rgb*=1.-.65*smoothstep(.55,.62,rot);
      metalnessFactor+=exposed*.21;
    `,
    );
  };
  const brass = f.alloy(0xb89040, 0.55, 0.46, 1.1);
  const glass = f.alloy(0x8a8f96, 0.18, 0.29);
  glass.transparent = true;
  glass.opacity = 0.18;
  glass.depthWrite = false;
  glass.forceSinglePass = true;
  // Gravity pulls condensate down each pane. Inside the human-height band,
  // salt has been wiped away, leaving a sight line into both pressure vessels.
  const anneal = glass.onBeforeCompile;
  glass.customProgramCacheKey = () => 'tide-condensation';
  glass.onBeforeCompile = (s, r) => {
    anneal(s, r);
    s.fragmentShader = s.fragmentShader.replace(
      '#include <metalnessmap_fragment>',
      `
      #include <metalnessmap_fragment>
      float streak=texture2D(grime,vec2(st.x*2.88,p.y*.24+fine.r*.029)).r;
      float fogged=smoothstep(.46,.68,.54*dirt.r+.33*streak+.13*fine.r);
      float sight=1.-smoothstep(.2,.57,abs(p.y-1.4+.24*(dirt.r-.5)));
      diffuseColor.a=.056+(.075+.43*fogged)*(1.-.78*sight);
      diffuseColor.rgb+=.13*fogged;
      roughnessFactor+=.24*fogged;
    `,
    );
  };
  const lamp = f.lit(0xe0a848, 1.26);
  return { f, patina, brass, glass, lamp };
}
export type Stock = ReturnType<typeof tideStock>;
export type Unit = { root: T.Group; body: T.Group; signal: T.MeshBasicMaterial; stock: Stock };
export type Profile = [radius: number, height: number][];

// Turn a continuous shell including rolled seams. Separate drums would close
// the bore and leave hard edges and internal caps across the shoulders.
export function turn(g: T.Group, m: T.Material, profile: Profile, n = 32) {
  return mesh(
    g,
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x, y)),
      n,
    ),
    m,
  );
}

export function flange(
  g: T.Group,
  m: T.Material,
  y: number,
  r: number,
  h: number,
  rivet?: T.Material,
  n = 16,
) {
  drum(g, m, 0, y, 0, r, h, r, 32);
  if (rivet)
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + 0.5)) / n;
      const stud = drum(g, rivet, r * Math.sin(a), y, r * Math.cos(a), h * 0.225, h * 0.28, h * 0.225, 6);
      stud.rotation.set(Math.PI * 0.5, a, 0, 'YXZ');
    }
}

function elbow(g: T.Group, stock: Stock, x: number, y: number, z: number, r: number, side: number) {
  const { f, brass } = stock,
    bend = 0.23;
  pipe(
    g,
    f.oxide,
    r,
    [
      [x, 0.02, z],
      [x, y - bend, z],
      [x + side * bend * 0.28, y - 0.28 * bend, z],
      [x + side * bend, y, z],
      [x + 0.48 * side, y, z],
    ],
    14,
    12,
  );
  for (const h of [0.07, y - bend - 0.035]) {
    drum(g, f.iron, x, h, z, r * 1.25, 0.093);
    drum(g, brass, x, h + 0.034, z, r * 1.28, 0.018);
  }
  drum(g, f.bronze, x + 0.32 * side, y, z, r * 1.27, 0.098).rotation.z = Math.PI * 0.5;
}

function valve(g: T.Group, stock: Stock, x: number, y: number, z: number, r: number) {
  const { f, brass } = stock;
  const face = group(g, x, y, z);
  drum(face, f.iron, 0, 0, -0.13, r * 0.5, 0.25).rotation.x = Math.PI * 0.5;
  drum(face, brass, 0, 0, -0.197, r * 0.8, 0.046).rotation.x = Math.PI * 0.5;
  drum(face, f.bronze, 0, 0, 0, r * 0.245, 0.13, r * 0.245, 6).rotation.x = Math.PI * 0.5;
  hoop(face, f.oxide, 0, 0, 0, r, 0.023, 26);
  hoop(face, brass, 0, 0, 0.019, r, 0.006, 26);
  for (let i = 0; i < 3; i++)
    box(face, f.oxide, 0, 0, 0, 0.028, 2 * r, 0.028).rotation.z = (i * tau) / 6 + 0.2;
}

function gauge(unit: Unit, x: number, y: number, z: number, r: number) {
  const {
    body,
    root,
    stock: { f, brass },
    signal,
  } = unit;
  const face = group(body, x, y, z);
  drum(face, f.iron, 0, 0, -0.086, r * 1.1, 0.176).rotation.x = Math.PI * 0.5;
  drum(face, signal, 0, 0, 0, r, 0.01).rotation.x = Math.PI * 0.5;
  hoop(face, brass, 0, 0, 0.005, r, 0.018, 24);
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.365;
    box(
      face,
      f.black,
      r * 0.79 * Math.sin(a),
      r * 0.79 * Math.cos(a),
      0.01,
      0.011,
      i % 3 ? 0.021 : 0.039,
      0.009,
    ).rotation.z = -a;
  }
  const needle = group(root, x, y, z + 0.02);
  box(needle, f.black, 0, r * 0.27, 0, 0.016, r, 0.011);
  drum(needle, f.black, 0, 0, 0, 0.021, 0.026, 0.021, 8).rotation.x = Math.PI * 0.5;
  return weld(needle, false);
}

export function beacon(unit: Unit) {
  const { body, root, stock } = unit;
  const { f, patina, brass, glass } = stock;
  const { bronze, iron, oxide } = f;
  // Riveted pressure drum and two dissimilar return pipes at the foot.
  turn(
    body,
    patina,
    [
      [1.04, 0],
      [1.03, 0.12],
      [0.967, 0.3],
      [0.967, 0.92],
      [0.934, 1.04],
      [0.84, 1.13],
      [0.58, 1.25],
      [0.54, 1.36],
      [0.54, 1.62],
    ],
    48,
  );
  flange(body, iron, 0.13, 1.065, 0.26, bronze, 20);
  flange(body, bronze, 0.3, 0.99, 0.05);
  flange(body, oxide, 0.925, 1, 0.09, brass, 28);
  flange(body, bronze, 1.286, 0.695, 0.085, brass);
  for (let i = 0; i < 12; i++) {
    const rib = group(body, 0, 0, 0, (tau * (i + 0.5)) / 12);
    pipe(
      rib,
      bronze,
      0.021,
      [
        [0, 0.27, 0.974],
        [0, 0.91, 0.974],
        [0, 1.07, 0.927],
        [0, 1.15, 0.823],
        [0, 1.28, 0.6],
      ],
      12,
      6,
    );
    box(rib, iron, 0, 1.465, 0.556, 0.071, 0.34, 0.104);
    box(rib, brass, 0, 1.464, 0.615, 0.024, 0.305, 0.021);
  }
  for (const side of [-1, 1]) {
    elbow(body, stock, 1.323 * side, 0.77, -0.075, 0.145, -side);
    elbow(body, stock, 1.201 * side, 0.52, 0.325, 0.099, -side);
    valve(body, stock, 0.58 * side, 0.625, 0.994, 0.158);
  }
  const dial = gauge(unit, 0, 0.635, 1.075, 0.171);

  // A split pressure sleeve. The thick iron cheeks leave a narrow inspection
  // slot between the clamps and a much smaller opening on the sea side.
  flange(body, iron, 1.662, 0.878, 0.195, bronze, 20);
  flange(body, iron, 3.711, 0.899, 0.194, bronze, 20);
  turn(
    body,
    glass,
    [
      [0.708, 1.754],
      [0.708, 3.63],
    ],
    40,
  );
  const sleeve = (r: number, y: number, h: number, start: number, angle: number, mat: T.Material) =>
    mesh(body, new T.CylinderGeometry(r, r, h, 24, 1, true, start, angle), mat, 0, y, 0);
  for (const side of [-1, 1]) {
    const start = side < 0 ? -2.912 : 0.719;
    const end = side < 0 ? -0.612 : 2.816;
    sleeve(0.76, 2.692, 1.86, start, end - start, side < 0 ? patina : iron);
    for (const h of [1.83, 2.118, 3.3, 3.554]) {
      sleeve(0.795, h, 0.148, start, end - start, iron);
      sleeve(0.801, h + 0.047, 0.022, start, end - start, bronze);
    }
    for (const a of [start, end, (start + end) * 0.5]) {
      const jaw = group(body, 0, 0, 0, a);
      box(jaw, iron, 0, 2.68, 0.766, 0.095, 1.91, 0.148, 0.015);
      for (const y of [1.859, 2.121, 3.301, 3.541]) {
        box(jaw, bronze, 0, y, 0.827, 0.179, 0.128, 0.092, 0.013);
        drum(jaw, iron, 0, y, 0.883, 0.049, 0.092, 0.049, 6).rotation.x = Math.PI / 2;
      }
    }
    const hinge = group(body, 0, 0, 0, side * 1.369);
    drum(hinge, iron, 0, 2.69, 0.849, 0.086, 2.24, 0.086, 10);
    for (const h of [1.828, 3.538]) {
      drum(hinge, bronze, 0, h, 0.849, 0.137, 0.284, 0.137, 10);
      box(hinge, iron, 0, h, 0.811, 0.292, 0.186, 0.392, 0.02);
    }
  }
  // A bolted patch on the left cheek and two heavy bypasses on the other.
  sleeve(0.817, 2.64, 0.762, -1.4, 0.728, f.oxide);
  for (const a of [-1.32, -0.767]) {
    const strip = group(body, 0, 0, 0, a);
    for (let i = 0; i < 4; i++)
      drum(strip, iron, 0, 2.331 + 0.209 * i, 0.824, 0.03, 0.037, 0.03, 6).rotation.x = Math.PI / 2;
  }
  turn(body, patina, [
    [0.858, 3.796],
    [0.85, 3.896],
    [0.71, 3.912],
    [0.518, 4.024],
    [0.501, 4.109],
    [0, 4.116],
  ]);
  flange(body, iron, 4.141, 0.544, 0.103, bronze, 12);
  drum(body, iron, -0.159, 4.265, -0.107, 0.156, 0.17, 0.156, 8);
  for (let i = 0; i < 2; i++) {
    const z = -0.073 + i * 0.312;
    pipe(
      body,
      i ? iron : oxide,
      0.106 - i * 0.04,
      [
        [0.24, 4.06, z],
        [0.388, 4.228, z],
        [0.924, 4.155, z],
        [1.207, 3.721, z],
        [1.274, 2.534, z],
        [1.24, 1.309, z],
        [0.898, 0.836, z],
      ],
      28,
      10,
    );
    for (const y of [1.485, 3.32]) drum(body, bronze, 1.245, y, z, 0.128 - i * 0.039, 0.063);
  }
  for (const h of [1.854, 3.491]) {
    // Deep collars and the fixed contacts of the old lamp.
    drum(body, iron, 0, h, 0, 0.524, 0.22);
    drum(body, bronze, 0, h, 0, 0.349, 0.412);
    drum(body, f.black, 0, h, 0, 0.19, 0.548);
  }
  // The glass of the original optic is being rewritten in slices. Its lifted
  // facets all pivot about the same filament, with their edges out of register.
  const heart = group(root, 0, 2.687, 0);
  const cold = f.lit(0x1aad96, 0.89);
  const coreLight = f.lit(0xb0fff5, 1.9);
  const rand = seed(4836);
  for (let j = -6; j <= 6; j++) {
    const h = 0.082 * j;
    const r = 0.17 + 0.182 * Math.sqrt(1 - (j / 6) ** 2);
    const layer = group(heart, (rand() - 0.5) * 0.128, h, (rand() - 0.5) * 0.154, rand() * 1.6);
    drum(layer, j % 3 === 0 ? cold : f.black, 0, 0, 0, r, 0.058, r * 0.91, 7);
    drum(layer, coreLight, 0, -0.033, 0, r + 0.014, 0.012, r, 7);
    for (let k = 0; k < 3; k++) {
      const a = rand() * tau;
      box(layer, cold, r * 1.31 * Math.cos(a), 0, r * 1.31 * Math.sin(a), 0.046, 0.027, 0.04);
    }
  }
  weld(heart, false);
  const filament = group(root, 0, 2.683, 0.437);
  for (const side of [-1, 1]) {
    pipe(
      filament,
      coreLight,
      0.016,
      [
        [0, -0.587, -0.333],
        [0.073 * side, -0.41, -0.131],
        [0.046 * side, -0.176, -0.012],
        [0.09 * side, 0.084, 0.003],
        [-0.059 * side, 0.239, -0.047],
        [0, 0.583, -0.341],
      ],
      20,
      6,
    );
  }
  weld(filament, false);
  const glow = f.glow(root, 0, 2.68, 0.559, 2.643, 0x7fffee, 0.46);
  return (t: number, h: number) => {
    dial.rotation.z = 1.87 - 3.22 * h + 0.053 * Math.sin(4 * t);
    heart.rotation.y = t * 0.122 + 0.12 * Math.sin(t * 0.89);
    heart.position.y = 2.687 + 0.025 * Math.sin(t * 1.56);
    filament.scale.x = 0.58 + 0.73 * h + 0.14 * Math.sin(3.18 * t);
    glow.material.opacity = 0.107 + 0.364 * h + 0.029 * Math.sin(t * 3.3);
    coreLight.color.set(0xb0fff5).multiplyScalar(0.31 + 1.76 * h);
  };
}

export function lantern(
  g: T.Group,
  stock: Pick<Stock, 'f' | 'brass'>,
  x: number,
  y: number,
  z: number,
  light: T.Material,
) {
  const { f, brass } = stock;
  drum(g, light, x, y, z, 0.079, 0.185, 0.093, 8);
  for (const s of [-1, 1]) {
    drum(g, f.iron, x, y + s * 0.101, z, 0.104, 0.035, 0.104, 8);
    drum(g, brass, x, y + s * 0.083, z, 0.096, 0.013, 0.096, 8);
    for (const t of [-1, 1])
      beam(
        g,
        f.iron,
        [x + 0.06 * s, y - 0.093, z + 0.06 * t],
        [x + 0.064 * s, y + 0.094, z + 0.064 * t],
        0.01,
      );
  }
  drum(g, f.bronze, x, y + 0.144, z, 0.112, 0.058, 0.049, 8);
  hoop(g, f.iron, x, y + 0.211, z, 0.047, 0.009, 12);
}

function sail(g: T.Group, stock: Stock) {
  const { f, brass } = stock;
  const canvas = f.alloy(0x8a8f96, 0.04, 0.77, 1.4, true);
  canvas.color.lerp(new T.Color(0x8a5c2a), 0.52);
  // Rope tension lifts the corners. Curved hems pull towards the middle;
  // missing cloth and loose flaps break the lower edge above the tanks.
  const rand = seed(2207);
  const point = (x: number, z: number): XYZ => {
    const tension = x * x * z * z;
    return [
      x * (1.44 + 0.14 * z * z),
      2.38 +
        0.24 * x * x +
        0.13 * z * z +
        0.1 * x +
        0.12 * z +
        0.094 * tension +
        0.032 * Math.cos(x * 16 + z * 3),
      z * (0.69 + 0.142 * x * x),
    ];
  };
  const nx = 40,
    nz = 14;
  const tarp = new T.PlaneGeometry(1, 1, nx, nz);
  const index: number[] = [];
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const a = j * (nx + 1) + i,
        b = a + nx + 1;
      const p = point((2 * i) / nx - 1, (2 * j) / nz - 1);
      if (j === nz || j === 0) p[1] -= 0.06 * rand() + (i === 9 || i === 32 || i === 15 ? 0.13 : 0);
      tarp.attributes.position!.setXYZ(a, ...p);
      if (i === nx || j === nz) continue;
      if (j < nz - 1 || rand() > 0.17) index.push(a, b, a + 1);
      if (j < nz - 1 || rand() > 0.26) index.push(a + 1, b, b + 1);
    }
  tarp.setIndex(index);
  tarp.computeVertexNormals();
  mesh(g, tarp, canvas);
  const rope = f.alloy(0x8a5c2a, 0.06, 0.82, 0.76, true);
  // Stitch rough scraps onto the same tensioned grid. Sample the displaced
  // corners again for the hems so the thread stays in contact with the cloth.
  const oilskin = f.alloy(0x4f4835, 0.04, 0.84, 1.87, true);
  function patch(x: number, z: number, w: number, d: number, skew: number) {
    const geo = new T.PlaneGeometry(1, 1, 9, 6);
    const seam = (u: number, v: number): XYZ => {
      const p = point(x + w * u + skew * v, z + d * v - 0.04 * u);
      p[1] += 0.014;
      return p;
    };
    for (let j = 0; j <= 6; j++)
      for (let i = 0; i <= 9; i++) geo.attributes.position!.setXYZ(10 * j + i, ...seam(i / 9, j / 6));
    geo.computeVertexNormals();
    mesh(g, geo, oilskin);
    for (const edge of [0, 1])
      for (let i = 0; i < 8; i++) {
        const v = i / 8 + 0.037;
        beam(g, f.plaster, seam(v, edge - 0.032), seam(v + 0.019, edge + 0.048), 0.006);
      }
  }
  patch(-0.83, -0.42, 0.542, 0.773, 0.087);
  patch(0.211, 0.103, 0.268, 0.649, -0.053);
  patch(0.392, -0.864, 0.244, 0.39, 0.028);
  for (const s of [-1, 1]) {
    pipe(
      g,
      rope,
      0.013,
      Array.from({ length: 17 }, (_, i) => point(i / 8 - 1, s)),
      22,
      5,
    );
    pipe(
      g,
      rope,
      0.011,
      Array.from({ length: 13 }, (_, i) => point(s, i / 6 - 1)),
      14,
      5,
    );
    for (const u of [-1, 1]) {
      const top = point(s, u);
      const x = 1.332 * s,
        z = 0.569 * u;
      beam(g, f.iron, [x, 0, z], [x, top[1] + 0.092, z], 0.035);
      drum(g, brass, x, top[1], z, 0.056, 0.081, 0.056, 10);
      drum(g, f.iron, x, 0.132, z, 0.084, 0.264, 0.084, 10);
      beam(g, rope, top, [x, top[1], z], 0.022);
      beam(g, rope, top, [x, top[1] - 0.52, z], 0.011);
      drum(g, f.iron, x, top[1] + 0.094, z, 0.047, 0.034, 0.046, 6);
    }
  }
}

export function purifier(unit: Unit) {
  const { body, root, stock, signal } = unit;
  const { f, patina, brass } = stock;
  const { iron, bronze, oxide } = f;
  sail(body, stock);
  const dials: T.Group[] = [];
  for (const s of [-1, 1]) {
    const tank = group(body, s * 0.644, 0, -0.035);
    turn(tank, patina, [
      [0.505, 0.12],
      [0.505, 1.387],
      [0.462, 1.5],
      [0.392, 1.567],
      [0.205, 1.64],
      [0.118, 1.653],
      [0, 1.653],
    ]);
    flange(tank, iron, 0.122, 0.564, 0.245, bronze);
    flange(tank, bronze, 0.31, 0.527, 0.065, brass);
    flange(tank, bronze, 1.368, 0.535, 0.069, brass);
    flange(tank, iron, 1.659, 0.155, 0.086, brass, 8);
    for (let j = 0; j < 8; j++) {
      const rib = group(tank, 0, 0, 0, ((j + 0.5) * tau) / 8);
      pipe(
        rib,
        bronze,
        0.016,
        [
          [0, 0.26, 0.507],
          [0, 1.37, 0.505],
          [0, 1.5, 0.464],
          [0, 1.58, 0.375],
          [0, 1.65, 0.133],
        ],
        12,
        6,
      );
    }
    // Left and right return into a common filter column below the feed bridge.
    pipe(
      body,
      oxide,
      0.105,
      [
        [s * 0.644, 1.63, -0.035],
        [s * 0.644, 1.939, -0.035],
        [s * 0.559, 2.048, -0.035],
        [s * 0.41, 2.073, -0.035],
        [0, 2.073, -0.035],
      ],
      12,
      12,
    );
    drum(body, bronze, s * 0.644, 1.814, -0.035, 0.131, 0.049);
    drum(body, bronze, s * 0.333, 2.07, -0.035, 0.132, 0.059).rotation.z = Math.PI * 0.5;
    pipe(
      body,
      oxide,
      0.064,
      [
        [s * 1.13, 0.71, 0],
        [s * 1.215, 0.71, 0],
        [s * 1.247, 0.643, 0],
        [s * 1.247, 0.035, 0],
      ],
      12,
    );
    drum(body, bronze, s * 1.247, 0.386, 0, 0.083, 0.051);
    valve(body, stock, s * 0.633, 0.661, 0.634, 0.198);
    dials.push(gauge(unit, s * 0.633, 1.125, 0.566, 0.128));
    // Tapered glass sight level, between the opaque chambers.
    const sight = group(body, s * 0.274, 0, 0.367);
    drum(sight, iron, 0, 0.824, 0, 0.058, 0.95);
    for (const h of [0.405, 1.24]) drum(sight, brass, 0, h, 0, 0.075, 0.067);
    drum(sight, s < 0 ? stock.lamp : signal, 0, 0.75, 0.054, 0.022, 0.614, 0.022, 8);
    for (let k = 0; k < 5; k++) box(sight, bronze, 0, 0.551 + k * 0.132, 0.079, 0.061, 0.019, 0.025);
  }
  drum(body, oxide, 0, 1.831, -0.035, 0.076, 0.574);
  pipe(
    body,
    iron,
    0.096,
    [
      [0, 1.68, -0.035],
      [0, 1.534, 0.27],
      [0, 1.129, 0.328],
      [0, 0.339, 0.328],
      [0, 0.14, 0.343],
    ],
    16,
    10,
  );
  for (const h of [0.39, 0.88, 1.37, 1.79, 2.098])
    drum(body, brass, 0, h, h > 1.42 ? -0.035 : 0.328, 0.113, 0.056);
  lantern(body, stock, 1.332, 2.029, 0.695, stock.lamp);
  beam(body, bronze, [1.332, 2.35, 0.56], [1.332, 2.35, 0.695], 0.018);
  beam(body, bronze, [1.332, 2.35, 0.695], [1.332, 2.254, 0.695], 0.012);
  f.glow(root, 1.332, 2.029, 0.8, 0.974, 0xe0a848, 0.36);
  return (t: number, h: number) => {
    dials.forEach(
      (needle, i) => (needle.rotation.z = 1.63 - h * (2.34 + i * 0.45 + 0.184 * Math.sin(t * 2.05 + i * 3))),
    );
  };
}
