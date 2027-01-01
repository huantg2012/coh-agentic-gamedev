import type { P, SiteTool, V } from '../design';

// Soaked oak is nearly black on the broken edges. The green is the last
// vestige of the hull paint, most visible on the sheltered plank faces.
export const tar: P = ['wood', 0x302b29];
export const oak: P = ['wood', 0x594237];
export const heartwood: P = ['wood', 0x865f48];
export const wale: P = ['wood', 0x53605a];
export const clinker: P = ['wood', 0x3c4e4c];
export const pitch: P = ['bark', 0x402623];
export const strap: P = ['iron', 0x483936];
export const iron: P = ['iron', 0x312e2e];
export const copper: P = ['bronze', 0x926547];
export const brass: P = ['bronze', 0xbe9161];
export const patina: P = ['bronze', 0x537369];
export const crest: P = ['shell', 0xd8c3a2];
export const nacre: P = ['shell', 0xc49b84];
export const bone: P = ['shell', 0xad9780];
export const root: P = ['shell', 0x776251];
export const wine: P = ['membrane', 0x703441];
export const vein: P = ['membrane', 0x572833];
export const flesh: P = ['membrane', 0x9b5357];
export const hemp: P = ['rope', 0x88694d];
export const tow: P = ['rope', 0xa08061];
export const tide: P = ['jade', 0x388579];
export const tau = 2 * Math.PI;

export const offset = ([u, v, h]: V, [x, y, z]: V, t = 1): V => [u + x * t, v + y * t, h + z * t];
export const blend = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const line = (steps: number, at: (t: number) => V): V[] =>
  Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
const unit = ([x, y, z]: V): V => {
  const r = Math.hypot(x, y, z);
  return [x / r, y / r, z / r];
};
const cross = ([x, y, z]: V, [u, v, h]: V): V => [y * h - z * v, z * u - x * h, x * v - y * u];

export function web(s: SiteTool, a: V[], b: V[], p: P, closed = true) {
  for (let i = closed ? 0 : 1; i < a.length; i++) {
    const j = i === 0 ? a.length - 1 : i - 1;
    s.quad(a[j]!, a[i]!, b[i]!, b[j]!, p);
  }
}

/** Each strand follows the centreline on a separate helix. The pole is
 * the mast axis on level coils, or the axle across a hanging span. */
export function cable(s: SiteTool, path: V[], radius: number, pole: V, pitchLength: number) {
  const plies: V[][] = [[], [], []];
  let turn = 0;
  for (const [i, here] of path.entries()) {
    const before = path[i - 1] ?? here;
    const after = path[i + 1] ?? here;
    turn += (Math.hypot(...offset(here, before, -1)) * tau) / pitchLength;
    const tangent = unit(offset(after, before, -1));
    const a = unit(cross(pole, tangent));
    const b = cross(tangent, a);
    for (const [k, ply] of plies.entries()) {
      const phase = turn + (k * tau) / 3;
      ply.push(offset(offset(here, a, 0.46 * radius * Math.cos(phase)), b, 0.46 * radius * Math.sin(phase)));
    }
  }
  for (const [i, ply] of plies.entries()) s.tube(ply, 0.56 * radius, i === 0 ? tow : hemp, 4);
}

/** A continuous helical seizing and a diagonal frapping turn. */
export function seize(s: SiteTool, [u, v, h]: V, radius: number, wire: number, turns = 3) {
  const path = line(turns * (radius < 1.7 ? 9 : 12), (t) => [
    u + radius * Math.cos(t * tau * turns),
    v + radius * Math.sin(t * tau * turns),
    h + (t - 0.5) * turns * wire * 1.89,
  ]);
  s.tube(path, wire, hemp, radius < 1.7 ? 4 : 5);
  s.tube(
    line(6, (t) => [
      u + radius * Math.cos(t * 2.1 + 0.48),
      v + (radius + wire * 1.2) * Math.sin(t * 2.1 + 0.48),
      h + (t - 0.5) * turns * wire * 2.35,
    ]),
    wire * 0.85,
    tow,
    5,
  );
}

export function rivet(s: SiteTool, [u, v, h]: V, r: number, p: P = copper) {
  s.oval([u, v, h], [r, 0.6 * r, r], p, r < 0.3 ? 6 : 7, 3);
}

/** Turned lip and recessed throat of a hawse pipe. Its centre remains open. */
export function ferrule(
  s: SiteTool,
  [u, v, h]: V,
  r: number,
  bore: number,
  depth: number,
  side: number,
  studs: number,
) {
  const count = r < 3.5 ? 18 : studs > 6 ? 28 : 22;
  const rim = (radius: number, d: number) =>
    Array.from(
      { length: count },
      (_, i): V => [
        u + radius * Math.cos((tau * i) / count),
        v + d * side * depth,
        h + radius * Math.sin((tau * i) / count),
      ],
    );
  const outer = rim(r, 0.6),
    face = rim(r * 0.935, 0.9),
    inner = rim(bore, 1);
  web(s, rim(r * 0.99, -0.12), outer, strap);
  web(s, outer, face, brass);
  web(s, face, inner, copper);
  web(s, inner, rim(bore, -0.12), iron);
  s.ring([u, v + 0.95 * side * depth, h], 'v', bore, r * 0.05, brass, count, r < 3.5 ? 5 : 6);
  for (let i = 0; i < studs; i++) {
    const a = (tau * i) / studs;
    const radius = (r + bore) * 0.49;
    rivet(s, [u + radius * Math.cos(a), v + side * depth * 0.97, h + radius * Math.sin(a)], 0.082 * r, brass);
  }
}

// Longitudinal ribs in a bent, calcified ship's knee. The mouldings
// diverge at the roots and taper separately, following the load path.
export function rib(s: SiteTool, path: V[], radii: number[], out: V) {
  s.tube(path, radii, bone, 11);
  for (const shift of [-0.64, 0.08, 0.63]) {
    const moulding = path.map((node, i) => {
      const here = node[2] === 0 ? offset(node, [0, 0, 0.22]) : node;
      const tangent = unit(offset(path[i + 1] ?? node, path[i - 1] ?? node, -1));
      const edge = unit(cross(tangent, out));
      const rake = shift + 0.045 * Math.sin(i * 1.23 + shift * 8);
      const r = radii[i]!;
      return offset(offset(here, edge, rake * r), out, Math.sqrt(1 - rake * rake) * r * 0.98);
    });
    s.tube(
      moulding,
      radii.map((r, i) => r * (0.108 + 0.026 * Math.sin(i * 2.54 + shift))),
      shift < 0 ? root : crest,
      5,
    );
  }
}

/** An irregular cup with a dark aperture. Used singly on exposed timber
 * and in families at a wet joint. */
export function barnacle(s: SiteTool, p: V, r: number, axis: V = [0, 0.5, 1]) {
  const n = unit(axis);
  const across = unit(cross(n, [1, 0, 0]));
  const up = cross(n, across);
  const phase = 1.4 * p[0] + p[1];
  const rim = (width: number, height: number) =>
    Array.from({ length: 9 }, (_, i): V => {
      const a = phase + (tau * i) / 9;
      const d = r * width * (0.94 + 0.11 * Math.cos(i * 2.8 + phase));
      const ledge = offset(p, n, r * height * (1 + 0.1 * Math.cos(a * 4)));
      return offset(offset(ledge, across, d * Math.cos(a)), up, d * Math.sin(a));
    });
  const foot = rim(1, -0.11);
  const lip = rim(0.53, 0.72),
    throat = rim(0.33, 0.66);
  web(s, foot, lip, bone);
  web(s, lip, throat, crest);
  const hollow = offset(p, n, r * 0.28);
  for (let i = 0; i < throat.length; i++) s.tri(hollow, throat[i]!, throat[(i + 1) % throat.length]!, iron);
}

/** Fans grow from a buried hinge. The shell flares, hollows and curls
 * back under a fluted two-layer lip. Tilt turns the tip to the right,
 * yaw turns the opening from the front towards the end of the ship. */
export function oyster(
  s: SiteTool,
  hinge: V,
  reach: number,
  halfWidth: number,
  tilt: number,
  yaw = 0,
  depth = 1,
) {
  const face: V = [Math.sin(yaw), Math.cos(yaw), 0];
  const side: V = [Math.cos(yaw), -Math.sin(yaw), 0];
  const up: V = [0, 0, 1];
  const phase = hinge[0] * 1.85 + hinge[2] * 0.4;
  const steps = reach < 2 ? 10 : 18;
  const contour = (t: number, lip: number) =>
    line(steps, (q) => {
      const a = (2 * q - 1) * 1.33;
      const flute = 0.037 * Math.cos(q * tau * 7 + phase) + 0.028 * Math.sin(q * tau * 5);
      const spread = Math.sin(a) * halfWidth * (0.05 + 0.95 * Math.sqrt(t)) * (1 + flute * t);
      const y = reach * t * (0.49 + 0.51 * Math.cos(a) + flute);
      const bowl =
        reach * (t * (0.27 + 0.24 * Math.sin(a) ** 2 + 0.82 * flute) + lip + 0.084 * Math.sin(t * tau));
      return offset(
        offset(offset(hinge, face, bowl * depth), side, spread * Math.cos(tilt) + y * Math.sin(tilt)),
        up,
        y * Math.cos(tilt) - spread * Math.sin(tilt),
      );
    });
  const layers = [
    contour(0, -0.02),
    contour(0.52, -0.06),
    contour(0.86, 0.064),
    contour(1, 0.08),
    contour(0.97, -0.024),
    contour(0.57, -0.21),
  ];
  const colors = [root, nacre, crest, bone, root, bone];
  for (let i = 0; i < layers.length; i++) {
    const a = layers[i]!,
      b = layers[(i + 1) % layers.length]!;
    web(s, a, b, colors[i]!, false);
    if (i > 0 && i < layers.length - 1) for (const j of [0, steps]) s.tri(layers[0]![j]!, a[j]!, b[j]!, bone);
  }
}

/** A sail is lofted between tension lines. A torn cell is remeshed
 * around an actual oval hole, leaving a raised, fibrous rim. */
export function sail(
  s: SiteTool,
  columns: number,
  rows: number,
  at: (x: number, y: number) => V,
  tears: [number, number][],
  wire: number,
  tucked = false,
) {
  const grid = Array.from({ length: columns + 1 }, (_, i) => line(rows, (t) => at(i / columns, t)));
  for (let x = 0; x < columns; x++)
    for (let y = 0; y < rows; y++) {
      const corners: V[] = [grid[x]![y]!, grid[x + 1]![y]!, grid[x + 1]![y + 1]!, grid[x]![y + 1]!];
      if (!tears.some(([a, b]) => a === x && b === y)) {
        s.quad(corners[0]!, corners[1]!, corners[2]!, corners[3]!, wine);
        continue;
      }
      const mouth = Array.from({ length: 8 }, (_, i): V => {
        const t = (tau * (i - 3)) / 8;
        const p = 0.5 + (0.31 + 0.084 * Math.cos(y + 2 * x + i)) * Math.cos(t);
        const q = 0.5 + (0.32 + 0.064 * Math.sin(y + x + 2 * i)) * Math.sin(t);
        return blend(blend(corners[0]!, corners[1]!, p), blend(corners[3]!, corners[2]!, p), q);
      });
      for (let i = 0; i < 4; i++) {
        const a = corners[i]!,
          b = corners[(i + 1) % 4]!;
        const c = mouth[(i * 2 + 2) % 8]!,
          d = mouth[i * 2 + 1]!,
          e = mouth[i * 2]!;
        s.quad(a, b, c, d, wine);
        s.tri(d, e, a, flesh);
      }
      s.tube([...mouth, mouth[0]!], wire * 0.42, vein, 4, false);
    }
  if (tucked) {
    s.tube(
      grid.map((row) => row[0]!),
      wire,
      vein,
      5,
    );
    return;
  }
  s.tube(grid[0]!, wire, vein, 6);
  s.tube(grid[columns]!, wire, vein, 6);
  for (const j of [0, rows])
    s.tube(
      grid.map((row) => row[j]!),
      wire,
      vein,
      6,
    );
}

/** A solid, weathered limpet has radial fluting and an off-centre peak.
 * Its broad basal flange can bridge a joint between two smaller shells. */
export function limpet(s: SiteTool, p: V, r: number, axis: V) {
  const n = unit(axis);
  const a = unit(cross(n, [1, 0, 0]));
  const b = cross(n, a);
  const ridge = (width: number, h: number) =>
    Array.from({ length: 16 }, (_, i): V => {
      const angle = (tau * i) / 16 + 0.25 * h;
      const k = r * width * (i % 2 === 0 ? 1 : 0.83);
      return offset(
        offset(offset(p, n, h * r), a, k * Math.cos(angle) + r * h * 0.22),
        b,
        k * 0.88 * Math.sin(angle),
      );
    });
  const base = ridge(1, -0.08),
    lip = ridge(0.98, 0.16),
    shell = ridge(0.58, 0.48);
  web(s, base, lip, root);
  web(s, lip, shell, bone);
  const peak = offset(offset(p, n, 0.72 * r), a, 0.24 * r);
  for (let i = 0; i < 16; i++) s.tri(shell[i]!, shell[(i + 1) % 16]!, peak, i % 2 === 0 ? crest : bone);
}

/** A tide mark grows along a seam in the timber. Different lengths of
 * dripstone hang from a common shelf. */
export function salts(s: SiteTool, a: V, b: V, size: number, side: number) {
  const count = Math.max(6, Math.round(Math.hypot(...offset(b, a, -1)) / (0.88 * size)));
  const shelf: V[] = [],
    back: V[] = [],
    fringe: V[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = blend(a, b, t),
      k = Math.sin(t * Math.PI) ** 0.52 * size;
    const phase = i * 2.39 + p[0] * 0.28;
    const depth = k * (0.43 + 0.17 * Math.cos(phase));
    const drop = k * (0.42 + 0.17 * Math.sin(phase) + 1.46 * Math.max(0, Math.cos(phase * 1.49)) ** 6);
    back.push(offset(p, [0, -0.17 * side, k * (0.27 + 0.26 * Math.sin(phase))]));
    shelf.push(offset(p, [0, side * depth, 0.19 * k * Math.cos(phase)]));
    fringe.push(offset(p, [0, side * 0.28 * depth, -drop]));
  }
  web(s, back, shelf, crest, false);
  web(s, shelf, fringe, bone, false);
}
