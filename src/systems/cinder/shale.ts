import { Clay, type Point, type Ink, paint, sin, cos, TAU } from './craft';

/** A piece of fracture with a conchoidal edge, lying across a slip plane.
 * The blistered top is sun-bleached, the vacated underside is almost black. */
export function shale(
  out: Clay,
  random: () => number,
  p: Point,
  a: number,
  w: number,
  h: number,
  b: number,
  color: Ink,
) {
  const n = 6,
    scale = 0.26 + random() * 0.29;
  const dx = cos(a),
    dz = sin(a);
  const lift = h * (random() - 0.5);
  const points = Array.from({ length: n }, (_, j): Point => {
    const t = (j * TAU) / n + 0.5 + random() * 0.28;
    const x = (0.61 + random() * 0.74) * w * cos(t);
    const z = (0.63 + random() * 0.37) * w * scale * sin(t);
    return [
      p[0] + x * dx - z * dz,
      p[1] + h * (1 + 0.29 * random()) + b * x + lift * sin(t),
      p[2] + x * dz + z * dx,
    ];
  });
  const floor = (q: Point): Point => [q[0], q[1] - h * 1.34, q[2]];
  const top = out.point([p[0], p[1] + 1.83 * h, p[2]], paint(color, 1.48));
  const foot = out.point(p, paint(color, 0.21));
  for (let i = 0; i < n; i++) {
    const u = points[i]!,
      v = points[(i + 1) % n]!;
    const s = paint(color, 0.65 + random() * 0.69);
    out.face(top, out.point(v, s), out.point(u, color));
    out.face(foot, out.point(floor(u), paint(s, 0.26)), out.point(floor(v), paint(s, 0.17)));
    out.quad(floor(u), u, v, floor(v), paint(color, 0.49), paint(s, 0.9));
  }
}

/** Windward lamellae splay from a keel. Draw the dark inner face and a
 * lighter, broken edge on every layer, even for very small ground clumps. */
export function ledge(
  g: Clay,
  rand: () => number,
  at: Point,
  angle: number,
  breadth: number,
  depth: number,
  height: number,
  layers: number,
  cuts = 8,
) {
  const phase = rand() * TAU;
  const strip = Array.from({ length: cuts + 1 }, () => rand());
  const dx = cos(angle),
    dz = sin(angle);
  function section(u: number, t: number, x: number, y: number): Point {
    const width = t * breadth * 1.04 + 0.057 * breadth * u;
    return [at[0] + width * dx - x * dz, at[1] + y, at[2] + width * dz + x * dx];
  }
  for (let i = 0; i < layers; i++) {
    const u = (i + 1) / layers;
    const rim = i === layers - 2 && rand() > 0.39;
    const flint = rand() < 0.38 ? 0x633024 : rand() < 0.65 ? 0x943d20 : 0x40272a;
    const color = rim ? 0xceaa83 : flint;
    const tooth = rand() * 0.17;
    let prev: Point[] | undefined;
    for (let j = 0; j <= cuts; j++) {
      const t = (j / cuts) * 2 - 1;
      const arch = Math.pow(1 - t * t, 0.57);
      const crack = strip[j]!;
      const y =
        height *
        (arch * (u * (0.84 + 0.184 * sin(t * 5.7 + phase) + 0.13 * crack) + 0.04 * sin(4 * t + u * 1.5)) -
          0.081);
      const x =
        depth *
        arch *
        (0.35 +
          0.78 * u ** 3 -
          0.225 * sin(u * 3.35) +
          0.19 * sin(t * 6.14 + u * 0.87 + phase) +
          0.15 * crack);
      const lip = depth * (tooth + 0.03 + 0.097 * rand()) * (1.1 + sin(phase + t * 4.11) * 0.44) * arch;
      const h = (height / layers) * arch;
      const line = [
        section(u, t, x - 0.56 * depth, y * 0.81 - h * 1.18),
        section(u, t, x, y - h * 0.87),
        section(u, t, x + lip, y - 0.18 * h + 0.096 * h * rand()),
        section(u, t, x + lip * (0.63 + rand() * 0.32), y + 0.056 * h),
        section(u, t, -depth * 0.14 * arch, y * 0.87 - 0.067 * h),
      ];
      if (prev) {
        const shading = [0.19, 0.42, 1.39, 0.93];
        for (let k = 0; k < 4; k++) {
          const s = shading[k]! * (0.75 + 0.41 * crack);
          const shade = paint(color, s);
          g.quad(
            prev[k]!,
            line[k]!,
            line[k + 1]!,
            prev[k + 1]!,
            shade,
            paint(shade, k === 1 ? 1.75 : k === 3 ? 0.31 : 0.66 + rand() * 0.48),
          );
        }
        if (i === layers - 1) {
          const ground = (pt: Point): Point => [
            pt[0] + depth * 0.35 * dz,
            at[1] - 0.46,
            pt[2] - depth * 0.35 * dx,
          ];
          g.quad(prev[4]!, line[4]!, ground(line[4]!), ground(prev[4]!), 0x412523, 0x271b21);
        }
      }
      prev = line;
    }
  }
}
