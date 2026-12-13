import * as T from 'three';
import {
  Fittings,
  aged,
  brass,
  burnish,
  crimson,
  edge,
  iron,
  kelp,
  leather,
  oxide,
  thread,
  type Point,
} from './fittings';
import { growth } from './gear-inlay';

const tau = 2 * Math.PI,
  half = Math.PI / 2;
const chalk = 0xbcb49b,
  slate = 0x485354,
  patina = 0x38504a;

/** A rope drum and hand wheel. The fixed fairlead holds the two lines on
 * the rim of the moving drum. The support is bolted into the shorter pier. */
function mooring(skin: T.Material) {
  const winch = new T.Group(),
    drum = new T.Group(),
    p = new Fittings();
  winch.userData.gear = 'winch';
  winch.position.set(18.7, 14.7, 7.4);
  winch.add(drum);
  for (const sign of [-1, 1]) {
    p.box([3.17 * sign, -2.18, -1.37], [0.89, 7.31, 4.88], patina, 0.47);
    p.box([3.17 * sign, -5.72, -1.24], [1.62, 0.97, 6.37], aged, 0.54);
    p.line(
      [
        [0, 0, 2.32],
        [2.7 * sign, -4.78, 1.73],
        [3.57 * sign, -6.17, -2.78],
      ],
      [0.59, 0.74, 0.78],
      iron,
      0.47,
    );
    p.oval([3.21 * sign, -5.13, 0.63], [0.4, 0.33, 0.43], edge, 0.53);
    p.oval([3.21 * sign, -5.13, -1.39], [0.42, 0.29, 0.43], brass, 0.52);
  }
  p.part(new T.CylinderGeometry(0.85, 0.88, 9.93, 10), iron, [0, 0, -0.17], 0.47, [half, 0, 0]);
  p.line(
    [
      [-2.9, 5.08, -4.78],
      [-2.74, 4.98, -1.26],
      [-2.48, 4.76, 0.09],
    ],
    0.51,
    aged,
    0.38,
  );
  p.part(new T.TorusGeometry(0.73, 0.22, 6, 13), brass, [-2.51, 4.91, 0.27], 0.48, [half, 0, 0]);
  p.line(
    [
      [-3.21, -5.68, -3.07],
      [-3.13, 1.11, -3.24],
      [-2.86, 5.29, -3.39],
    ],
    [0.51, 0.53, 0.41],
    patina,
    0.48,
    6,
    7,
  );
  p.line(
    [
      [-3.17, 1.12, -3.31],
      [-2.74, 4.93, -0.82],
    ],
    0.23,
    aged,
    0.4,
    2,
    6,
  );
  p.line(
    [
      [-2.92, 1.14, 0.29],
      [-2.33, 3.32, 0.27],
      [-2.52, 4.89, 0.25],
      [-2.5, 5.52, 0.21],
    ],
    0.24,
    thread,
    0,
    7,
    6,
  );
  for (let i = 0; i < 3; i++) {
    p.hoop(4.22 + i * 0.31, 0.47, 0.137, i === 2 ? brass : iron, 0.53, -2.89, -3.4);
    p.oval([3.56, -3.69 + 1.76 * i, -2.16], [0.24, 0.34, 0.33], aged, 0.48);
    p.oval([-3.56, -3.69 + 1.76 * i, -2.16], [0.24, 0.34, 0.33], aged, 0.48);
  }
  p.mount(winch, skin, true);
  p.turned(
    [
      [0, -1.54],
      [3.98, -1.54],
      [4.22, -1.19],
      [4.01, -0.89],
      [2.96, -0.89],
      [2.96, 1.38],
      [4.16, 1.42],
      [4.23, 1.78],
      [3.94, 2.03],
      [0, 2.03],
    ],
    aged,
    0.48,
    [0, 0, 0],
    [half, 0, 0],
  );
  for (let j = 0; j < 6; j++)
    p.part(new T.TorusGeometry(3.04, 0.25, 5, 18), j % 2 ? burnish : thread, [0, 0, -0.78 + j * 0.39]);
  p.part(new T.TorusGeometry(3.52, 0.29, 6, 22), iron, [0, 0, 2.08], 0.58);
  p.part(new T.TorusGeometry(4.48, 0.31, 6, 24), brass, [0, 0, 3.35], 0.57);
  p.part(new T.TorusGeometry(4.47, 0.098, 5, 24), edge, [0, 0, 3.63], 0.51);
  p.part(new T.CylinderGeometry(0.92, 0.85, 3.21, 8), iron, [0, 0, 3.18], 0.54, [half, 0, 0]);
  p.part(new T.CylinderGeometry(0.68, 0.72, 0.46, 6), brass, [0, 0, 4.88], 0.55, [half, 0, 0]);
  for (let j = 0; j < 8; j++) {
    const a = (tau * j) / 8;
    const radial = (r: number, z: number): Point => [r * Math.cos(a), r * Math.sin(a), z];
    p.line([radial(0.64, 3.36), radial(4.47, 3.36)], 0.207, brass, 0.53, 2, 6);
    p.oval(radial(4.46, 3.4), [0.39, 0.39, 0.39], aged, 0.53);
    p.oval(radial(3.51, 2.29), [0.31, 0.31, 0.29], edge, 0.48);
    if (!(j % 2)) {
      p.line([radial(4.41, 3.35), radial(5.41, 3.35)], [0.31, 0.21], leather, 0, 2, 5);
      p.oval(radial(5.4, 3.35), [0.28, 0.28, 0.28], aged, 0.52);
    }
  }
  p.mount(drum, skin, true);
  return { winch, drum };
}

/** Tide gauge broken open at the high-water line. The fastenings, flaked
 * enamel and split stones sit over the bases of the prisms. */
function headland(skin: T.Material, mineral: T.Material, rand: () => number) {
  const crown = new T.Group(),
    p = new Fittings();
  crown.userData.gear = 'crown';
  crown.position.set(-18.4, 42.8, -0.47);
  p.part(new T.CylinderGeometry(4.76, 4.41, 2.84, 8), patina, [0, -1.24, 0], 0.36);
  p.hoop(-1.98, 4.43, 0.31, aged, 0.57);
  p.hoop(-0.65, 4.66, 0.33, brass, 0.52);
  for (let i = 0; i < 12; i++) {
    const a = (tau * i) / 12,
      h = 0.71 + 2.74 * rand();
    p.part(
      new T.DodecahedronGeometry(1).scale(1.71, h, 1.82),
      i % 3 ? slate : chalk,
      [3.49 * Math.sin(a), 0.24, 3.47 * Math.cos(a)],
      0.08,
      [0.14, a, 0.36 * rand() - 0.18],
    );
    p.oval([4.53 * Math.sin(a), -1.41, 4.53 * Math.cos(a)], [0.34, 0.37, 0.37], edge, 0.5);
  }
  p.line(
    [
      [-4.2, -1.92, 1.77],
      [-5.73, 1.26, 2.26],
      [-4, 6.16, 2.8],
      [-2.79, 8.51, 2.18],
    ],
    [0.63, 0.66, 0.43, 0.17],
    aged,
    0.5,
    11,
  );
  p.line(
    [
      [-4.19, -1.79, -1.27],
      [-5.31, 1.82, -2.22],
      [-4.76, 5.14, -1.42],
      [-4.32, 5.71, -1.04],
    ],
    [0.66, 0.57, 0.41, 0.08],
    iron,
    0.53,
    9,
  );
  p.mount(crown, skin, true);
  growth(crown, mineral, [
    [[-0.81, -1.17, 0], [3.97, 24.6, -1.62], 2.79],
    [[0.42, -0.34, 0.59], [7.83, 16.31, 1.29], 2.27],
    [[-2.44, -0.72, 0.72], [-3.48, 13.61, 3.77], 1.56],
    [[-0.71, -1.31, 1.71], [2.01, 9.37, 6.09], 1.35],
    [[-1.21, -1.31, -1.91], [-3.11, 9.24, -6.19], 1.32],
    [[1.13, -1.46, -0.73], [7.94, 6.73, -3.7], 1.23],
    [[-2.35, -0.93, 1.73], [-5.21, 6.75, 2.91], 0.78],
  ]);
  return crown;
}

function gauge(p: Fittings, x: number, top: number) {
  const height = top - 4.42;
  p.part(new T.CylinderGeometry(4.16, 4.87, height, 9), slate, [x, 4.42 + height * 0.5, -0.49], 0.14);
  for (const y of [7.81, top - 1.72]) {
    p.hoop(y, 4.39, 0.53, iron, 0.48, x, -0.49);
    p.hoop(y + 0.53, 4.36, 0.19, brass, 0.58, x, -0.49);
  }
  for (const s of [-1, 1]) {
    const z = s * 4.31 - 0.44;
    p.box([x, 4.43 + 0.5 * height, z], [4.39, height - 0.37, 0.72], kelp, 0.19);
    p.box([x, 4.48 + 0.5 * height, z + s * 0.32], [3.73, height - 0.81, 0.27], chalk, 0.09);
    p.box([x + s * 0.98, 4.48 + 0.5 * height, z + s * 0.47], [0.68, height - 0.92, 0.09], crimson);
    for (let j = 0; j < (height - 2.31) / 1.06; j++) {
      const h = 5.97 + 1.06 * j;
      const w = j % 5 === 0 ? 1.92 : j % 2 === 0 ? 1.13 : 0.71;
      p.box([x + s * (w * 0.5 - 1.81), h, z + s * 0.49], [w, 0.18, 0.087], 0x222626);
    }
    // Nicks interrupt both the red flood stripe and the chalk ground.
    for (let j = 0; j < 12; j++) {
      const y = top - 1.73 - ((j * 6.07) % (height - 3.21));
      const u = j % 3 === 0 ? -0.77 : 1.17 + 0.37 * Math.sin(j * 1.71);
      p.part(
        new T.IcosahedronGeometry(1).scale(0.18 + 0.15 * Math.abs(u), 0.36 + 0.33 * Math.sin(j * 5.37), 0.12),
        j % 4 ? slate : aged,
        [x + s * u, y, z + s * 0.45],
        0.18,
        [0, 0.17, -0.31],
      );
    }
    for (const y of [5.61, top - 1.13])
      for (const u of [-1, 1]) p.oval([x + u * 1.48, y, z + s * 0.53], [0.281, 0.27, 0.19], aged, 0.54);
    p.line(
      [
        [x + s * 3.23, 3.11, z * 0.33],
        [x + s * 3.47, 12.46, z * 0.7],
        [x + s * 3.36, top - 3.18, z * 0.71],
        [x + s * 2.19, top - 1.33, z * 0.89],
      ],
      0.41,
      aged,
      0.57,
      13,
    );
  }
}

/** The gate is open at eye level from either bank. Only the inner, pierced
 * dial and the mooring drum move. The uprights and tide marks remain fixed. */
export function tideGate(root: T.Group, skin: T.Material, mineral: T.Material, rand: () => number) {
  const p = new Fittings(),
    inset = new Fittings();
  const dial = new T.Group(),
    { winch, drum } = mooring(skin);
  const crown = headland(skin, mineral, rand);
  const chalkLight = new T.MeshBasicMaterial({ vertexColors: true });
  dial.position.set(0, 28, 0);
  dial.userData.gear = 'dial';
  root.add(winch, crown, dial);
  gauge(p, -18.4, 42.73);
  gauge(p, 18.7, 28.76);
  const arc = (
    r: number,
    start: number,
    end: number,
    z: number,
    width: number,
    color: number,
    metal: number,
  ) => {
    const g = new T.TorusGeometry(r, width, 7, Math.ceil((end - start) * 9), end - start);
    p.part(g, color, [0, 28, z], metal, [0, 0, start]);
  };
  // One section of the outer ring sheared away on the right.
  for (const [a, b] of [
    [0.57, 4.15],
    [4.26, 6.39],
  ] as const) {
    arc(18.99, a, b, 0, 1.44, patina, 0.36);
    arc(19.64, a, b, 0.12, 0.84, aged, 0.48);
    for (const z of [-1.16, 1.16]) {
      arc(18.76, a, b, z, 0.48, brass, 0.57);
      arc(19.87, a, b, z, 0.23, edge, 0.44);
    }
  }
  for (let j = 0; j < 36; j++) {
    const a = (tau * j) / 36;
    if ((a > 0.14 && a < 0.565) || (a > 4.14 && a < 4.31)) continue;
    const section = (r: number, z: number): Point => [r * Math.cos(a), 28 + r * Math.sin(a), z];
    p.box(section(19.38, 0), [3.62, 0.79, 3.26], j % 3 ? iron : aged, 0.44, [0, 0, a]);
    for (const z of [-1.66, 1.66]) p.oval(section(19.24, z), [0.37, 0.37, 0.29], brass, 0.49);
  }
  p.line(
    [
      [16.2, 20.12, 7.71],
      [14.31, 31.22, 7.39],
      [5.06, 44.66, 3.42],
      [0.13, 49.23, 0.29],
    ],
    0.265,
    thread,
    0,
    16,
  );
  p.line(
    [
      [19, 17.26, 7.31],
      [22.63, 24.38, 4.03],
      [22.51, 28.53, 0.61],
      [18.31, 32.41, -0.19],
    ],
    [0.31, 0.23, 0.28, 0.12],
    burnish,
    0,
    14,
  );
  p.part(new T.TorusGeometry(2.17, 0.49, 7, 18), aged, [0.12, 48.71, 1.84], 0.57);
  p.part(new T.CylinderGeometry(0.78, 0.81, 5.44, 8), iron, [0.12, 48.71, 0.42], 0.53, [half, 0, 0]);
  for (const s of [-1, 1]) {
    const x = s > 0 ? 18.7 : -18.4;
    p.turned(
      [
        [0, -2],
        [6.87, -2],
        [6.71, 1.9],
        [6.11, 2.32],
        [6.06, 5.34],
        [5.71, 6.1],
        [0, 6.1],
      ],
      slate,
      0.11,
      [x, 0, -0.42],
      [0, 0, 0],
      11,
    );
    p.hoop(4.82, 6.02, 0.42, aged, 0.52, x, -0.42);
    for (let j = 0; j < 9; j++) {
      const a = (tau * j) / 9;
      p.part(
        new T.DodecahedronGeometry(1).scale(1.64 + rand() * 2.07, 2.26 + rand() * 3.4, 3.15),
        j % 3 ? kelp : slate,
        [x + 6.34 * Math.sin(a), 0.11, 6.34 * Math.cos(a)],
        0.13,
        [rand() * 0.27, a, 0.37 * rand()],
      );
    }
    const moor: Point = [x + s * 1.61, 2.82, s * 15.61];
    p.line([[x - 0.31, s > 0 ? 20 : 27, -0.37], [x + 2.43 * s, 12, s * 8.11], moor], 0.46, leather, 0.04);
    p.line(
      [[moor[0], -0.51, moor[2]], moor, [moor[0] + 0.49, 4.64, moor[2] + 0.36]],
      [1.05, 0.88, 0.77],
      iron,
      0.46,
    );
    for (let i = 0; i < 3; i++)
      p.hoop(2.13 + i * 0.5, 0.95, 0.31, i === 0 ? aged : burnish, 0.11, moor[0], moor[2]);
    for (let i = 0; i < 4; i++) {
      const a = s * 1.33 + i * 0.78;
      p.part(
        new T.DodecahedronGeometry(1).scale(1.46, 1.07, 1.81),
        slate,
        [moor[0] + 1.17 * Math.sin(a), 0.16, moor[2] + 1.12 * Math.cos(a)],
        0.14,
        [0.21, a, 0.31],
      );
    }
  }
  p.mount(root, skin, true);
  growth(root, mineral, [
    [[17.22, 24.98, 0], [14.72, 38.32, -0.9], 1.99],
    [[18.61, 27.31, 1.16], [20.43, 36.34, 2.91], 1.81],
    [[20.28, 27.02, 1.26], [23.63, 32.16, 3.4], 1.02],
    [[-17.74, 1.33, 4.24], [-13.23, 12.62, 8.69], 1.43],
    [[-17.88, 0.61, 4.43], [-16.82, 8.76, 9.77], 1.02],
    [[-17.39, 0.42, 4.24], [-12.25, 6.33, 7.43], 1.1],
    [[15.24, 1.13, -4.73], [9.35, 10.26, -7.38], 1.11],
    [[13.64, 0.42, -4.86], [11.28, 6.23, -9.74], 0.81],
  ]);
  p.part(new T.TorusGeometry(16.32, 0.7, 7, 54), oxide, [0, 0, 0], 0.53);
  for (const z of [-0.46, 0.46]) p.part(new T.TorusGeometry(16.54, 0.27, 6, 54), brass, [0, 0, z], 0.57);
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    const radial = (r: number, z: number): Point => [r * Math.cos(a), r * Math.sin(a), z];
    const w = i % 6 === 0 ? 2.27 : i % 2 === 0 ? 1.46 : 0.79;
    p.box(radial(16.41 - w * 0.5, 0), [w, 0.38, 0.74], aged, 0.59, [0, 0, a]);
    inset.box(radial(16.12 - w, 0), [0.62, 0.32, 0.51], i % 6 === 0 ? 0xd7ffe9 : 0x78cbb1, 0, [0, 0, a]);
    if (!(i % 6)) {
      p.part(new T.OctahedronGeometry(1).scale(1.71, 1.07, 0.71), brass, radial(15.53, 0), 0.46, [0, 0, a]);
      for (const z of [-0.63, 0.63])
        inset.part(new T.OctahedronGeometry(1).scale(0.88, 0.42, 0.28), 0xffe4ac, radial(15.49, z), 0, [
          0,
          0,
          a,
        ]);
    }
  }
  p.mount(dial, skin, true);
  inset.mount(dial, chalkLight);
  return (t: number) => {
    const pull = 0.061 * t + 0.022 * Math.sin(t * 1.13);
    drum.rotation.z = pull * 4.96;
    dial.rotation.z = -pull;
  };
}
