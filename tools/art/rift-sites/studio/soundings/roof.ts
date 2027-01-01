import type { P, Room, SiteTool, V } from '../design';
import { crust, tooth } from './calcification';
import {
  barnacle,
  bone,
  clinker,
  crest,
  copper,
  strap,
  flesh,
  hemp,
  line,
  oak,
  offset,
  pitch,
  rib,
  root,
  sail,
  salts,
  seize,
  tar,
  tide,
  vein,
  wale,
  web,
} from './shipyard';

/** Water is stopped by a continuous half-elliptic vault beneath the
 * overlapping boards. A short level eave closes both outer edges. */
export function roofHeight(v: number, depth: number, height = 50) {
  const radius = depth / 2 - 3.2;
  return height + 3.1 + 11.6 * Math.sqrt(Math.max(0, 1 - (v / radius) ** 2));
}

function vault(s: SiteTool, { height: h, roofLength, depth, length }: Room) {
  const r = roofLength / 2,
    d = depth / 2,
    l = length / 2;
  const stations = [
    -d,
    ...Array.from({ length: 25 }, (_, i) => (d - 3.2) * Math.sin(Math.PI * (i / 24 - 0.5))),
    d,
  ];
  const upper = (u: number) => stations.map((v): V => [u, v, roofHeight(v, depth, h)]);
  const lower = (u: number) =>
    stations.map((v): V => {
      // The ends spring upwards outside the clear through lane. The
      // boarded soffit over the passage stays close to the lintel datum.
      const t = Math.max(0, 1 - (r - Math.abs(u)) / 4);
      const apron = Math.min(1, Math.max(0, (Math.abs(v) - d + 7) / 3));
      return [u, v, h + 0.86 + apron * 1.51 + 9.64 * t * Math.sqrt(Math.max(0, 1 - (v / (d - 7)) ** 2))];
    });
  for (let u = -r; u < r; u += 4) {
    web(s, upper(u), upper(u + 4), tar, false);
    web(s, lower(u), lower(u + 4), u % 12 ? tar : oak, false);
    for (const i of [0, stations.length - 1]) {
      s.quad(upper(u)[i]!, upper(u + 4)[i]!, lower(u + 4)[i]!, lower(u)[i]!, pitch);
    }
  }
  for (const side of [-1, 1]) {
    web(s, lower(side * (r - 2.4)), upper(side * (r - 2.4)), tar, false);
    const boards = (t: number, x: number) => {
      const a = lower(side * r),
        b = upper(side * r);
      return a.map((p, i): V => [side * (r - x), p[1], p[2] + (b[i]![2] - p[2]) * t]);
    };
    for (let i = 0; i < 2; i++) {
      web(s, boards(i / 2, 2.1), boards(i / 2 + 0.413, 1.72), i ? clinker : wale, false);
      web(s, boards(i / 2 + 0.413, 1.72), boards(i / 2 + 0.5, 2.17), pitch, false);
    }
    s.box([0, side * (d - 9), h + 1.12], [2 * r - 1, 9.18, 2.24], tar, 0.26);
    s.box([0, side * (d - 14.61), h + 1.11], [2 * r - 4.4, 2.41, 2.22], oak, 0.22);
  }
  for (const t of [-0.94, -0.52, 0, 0.52, 0.94]) {
    s.box([l * t, 0, h + 1.12], [3.88, depth - 9.62, 2.24], oak, 0.24);
    for (const side of [-1, 1]) {
      s.box([l * t, side * (d - 13.74), h + 1.19], [4.19, 2.44, 2.38], tar, 0.25);
    }
  }
  // Three pockets of the inverted sea trapped in the forward eave.
  const c = l - 24;
  for (const j of [-1, 0, 1]) {
    const a = (c * (j - 0.48) * 2) / 3,
      b = (c * (j + 0.48) * 2) / 3;
    const belly = (t: number, q: number): V => {
      const u = a + (b - a) * t;
      const y = Math.sin(t * Math.PI) ** 0.68;
      const sag = y * (0.91 + 0.078 * Math.cos(13 * t + j) + 0.039 * Math.sin(21 * t + 4 * q));
      const depth = j === 0 ? 6.38 : j < 0 ? 5.14 : 4.21;
      return [u, d - 6.93 + 6.58 * q, h + 2.44 - depth * sag * Math.sin(q * Math.PI) ** 0.65];
    };
    for (let i = 0; i < 18; i++)
      web(
        s,
        line(8, (q) => belly(i / 18, q)),
        line(8, (q) => belly((i + 1) / 18, q)),
        tide,
        false,
      );
    const anchor = belly(j === 0 ? 0.49 : 0.57, 0.55);
    s.oval(anchor, [0.83, 0.68, 0.44], tide, 8, 4);
    s.tube(
      [anchor, offset(anchor, [0.12, 0.05, -0.64]), offset(anchor, [0.19, 0.06, -1.84 + 0.52 * j])],
      [0.45, 0.21, 0.07],
      tide,
      5,
    );
    s.oval(offset(anchor, [0.19, 0.06, -1.88 + 0.52 * j]), [0.2, 0.19, 0.28], tide, 7, 4);
  }
}

/** The half-vault is sheathed as an upturned clinker-built boat. The
 * lower plank edge projects over the scarf of the course beneath it. */
function planking(s: SiteTool, { height: h, depth, roofLength }: Room) {
  const r = roofLength / 2,
    d = depth / 2;
  const tones: P[] = [clinker, ['wood', 0x4b5550], wale, ['wood', 0x42504d], ['wood', 0x404747]];
  for (const side of [-1, 1]) {
    s.box([0, side * (d - 2.94), h + 2.95], [2 * r - 2, 4.12, 1.59], tar, 0.25);
    const ends = [-r + 1.24, -0.42 * r, 0.32 * r, r - 1.24];
    for (let i = 0; i < 7; i++)
      for (let j = 0; j < 3; j++) {
        const joint = (k: number) =>
          ends[k]! + (k === 0 || k === 3 ? 0 : Math.sin(i * 1.81 + k * 4.88) * 10.37);
        const lo = joint(j),
          hi = joint(j + 1);
        const section = (x: number): V[] => {
          const u = lo + (hi - lo) * x;
          const f = 1.71 * i + u * 0.079 + side;
          const gap = 0.017 * Math.sin(f) + 0.008 * Math.cos(3.52 * f);
          const point = (row: number, lap: number): V => {
            const t = ((i + row) * Math.PI) / 14 + gap;
            const delta = lap + 0.08 * Math.sin(f * 3.64) + 0.11 * Math.cos(f * 1.37);
            return [u, side * (d - 3.2 + delta) * Math.cos(t), h + 3.1 + (11.6 + delta) * Math.sin(t)];
          };
          return [
            point(0.07, -0.49),
            point(-0.056, 0.92),
            point(0.04, 1.32),
            point(0.47, 1.06),
            point(1.07, 0.54),
            point(1.09, -0.37),
          ];
        };
        const n = Math.ceil((hi - lo) / 5.32);
        let a = section(0);
        for (let k = 1; k <= n; k++) {
          const b = section(k / n);
          for (let p = 1; p < a.length; p++) {
            s.quad(
              a[p - 1]!,
              a[p]!,
              b[p]!,
              b[p - 1]!,
              p === 1 ? pitch : p === 2 ? oak : tones[(i + 2 * j) % tones.length]!,
            );
          }
          if (k === 1 || k === n) {
            const end = k === 1 ? a : b;
            s.quad(end[0]!, end[1]!, end[2]!, end[5]!, tar);
            s.quad(end[2]!, end[3]!, end[4]!, end[5]!, tar);
          }
          a = b;
        }
      }
    for (const t of [-0.89, -0.56, 0.08, 0.44, 0.77]) {
      const x = t * r;
      salts(s, [x - 4.49, side * (d - 0.82), h + 3.38], [x + 4.84, side * (d - 0.82), h + 3.72], 1.09, side);
    }
  }
}

function endArches(s: SiteTool, { height: h, depth, roofLength }: Room) {
  const r = roofLength / 2,
    d = depth / 2;
  for (const side of [-1, 1]) {
    const arch = line(24, (t) => {
      const theta = Math.PI * (t - 0.5);
      return [side * (r - 1.84), (d - 2.21) * Math.sin(theta), h + 3.16 + 12.62 * Math.cos(theta)];
    });
    rib(
      s,
      arch,
      arch.map((_, i) => 1.29 + 0.19 * Math.cos(i * 1.71)),
      [side, 0, 0],
    );
    // The arch rises steeply at either end. The recessed boards, oak
    // inner ring and forged straps sit at three different depths.
    const spring = (theta: number): V => [
      side * (r - 1.63),
      (d - 7.21) * Math.sin(theta),
      h + 0.76 + 10.33 * Math.cos(theta),
    ];
    const lintel = line(32, (t) => spring(Math.PI * (t - 0.5)));
    s.tube(lintel, 1.46, oak, 10);
    // The underside springs back to the level boards in two steps.
    // These narrower inner ribs reveal the depth of the main lintel.
    for (const inset of [1.53, 3.14]) {
      const path = line(24, (t) => {
        const theta = (t - 0.5) * Math.PI;
        const a = 1 - inset / 4;
        return [side * (r - inset), (d - 7.48) * Math.sin(theta), h + 0.91 + a * 9.61 * Math.cos(theta)];
      });
      s.tube(path, inset < 2 ? 0.86 : 0.71, inset < 2 ? oak : tar, 8);
      s.tube(
        path.map((p) => offset(p, [side * 0.57, 0, -0.41])),
        0.17,
        inset < 2 ? root : oak,
        5,
      );
    }
    const plateAt = (t: number, q: number, x: number) => {
      const p = spring(t);
      return offset(p, [side * x, 0.48 * q * Math.sin(t), q]);
    };
    for (const angle of [-1.07, -0.57, 0, 0.57, 1.07]) {
      const wide = Math.abs(angle) > 0.8 ? 0.138 : 0.083;
      const shape = (z: number, w: number): V[] => [
        plateAt(angle - w, z, 0.69),
        plateAt(angle - w, z, 1.16),
        plateAt(angle - 0.77 * w, z, 1.31),
        plateAt(angle + 0.77 * w, z, 1.31),
        plateAt(angle + w, z, 1.16),
        plateAt(angle + w, z, 0.69),
      ];
      const strips = [
        shape(-1.41, 0.41 * wide),
        shape(-0.92, wide),
        shape(1.36, wide * 0.88),
        shape(1.91, 0.21 * wide),
      ];
      for (let j = 1; j < strips.length; j++) web(s, strips[j - 1]!, strips[j]!, strap);
      for (const dir of [-1, 1])
        s.oval(plateAt(angle + 0.5 * wide * dir, 0.19, 1.38), [0.24, 0.52, 0.52], copper, 7, 4);
    }
    for (const j of [3, 6, 22, 27, 29]) {
      const p = lintel[j]!;
      crust(s, p, [0, 2.11, Math.cos(j * 0.1) * 1.36], [0, 0, 1.28], [side * 1.52, 0, 0]);
      barnacle(s, offset(p, [0.71 * side, 0.21, 0.75]), 0.85, [side, 0.26, 0.69]);
    }
    s.tube(
      lintel.map((p) => offset(p, [side * 1.19, 0, 0.52])),
      0.26,
      bone,
      6,
    );
    s.tube(
      lintel.map((p) => offset(p, [side * 1.13, 0, -0.42])),
      0.2,
      root,
      5,
    );
    for (const i of [3, 8, 11, 12, 18, 22]) {
      const p = arch[i]!;
      crust(
        s,
        offset(p, [0.43 * side, 0, 0.87]),
        [0, 3.21, 1.26 * Math.cos(0.13 * i)],
        [0, 0, 1.32],
        [side * 1.28, 0, 0],
      );
    }
    for (const i of [1, 4, 8, 12, 19, 23]) {
      const p = arch[i]!;
      barnacle(s, offset(p, [0.99 * side, 0, 0.37]), 0.72, [side, 0.14, 0.89]);
      s.tube(
        [p, offset(p, [0.51 * side, 0.07, -1.89]), offset(p, [0.38 * side, 0, -2.73 - 0.92 * Math.sin(i)])],
        [0.61, 0.26, 0.041],
        bone,
        5,
      );
    }
  }
}

/** Lay out the two tacks and the scalloped bolt ropes in plan. Across
 * the vault the skin rides the wood. Along its length it is lifted at
 * the tacks, relaxing with a power curve in each direction. */
function drape({ height: h, depth, roofLength }: Room) {
  const r = roofLength / 2,
    d = depth / 2;
  const left = -r + 2.79,
    low = (-7 * r) / 64,
    high = r - 3.56;
  const uAt = (x: number) =>
    x <= 0.4375 ? left + ((low - left) * x) / 0.4375 : low + ((high - low) * (x - 0.4375)) / 0.5625;
  const base = (v: number) => roofHeight(v, depth, h) + 1.68;
  const liftA = h + 25.13 - base(0.655 * d),
    liftB = h + 29.13 - base(-0.54 * d);
  const edges = (u: number): [number, number] => {
    const west = u < low;
    const t = west ? (u - left) / (low - left) : (u - low) / (high - low);
    const sag = 4 * t * (1 - t);
    const back = west ? 0.82 - 0.24 * t - 0.19 * sag : 0.58 - 0.04 * t - 0.177 * sag;
    const front = west ? 0.82 - 0.165 * t - 0.221 * sag : 0.655 + 0.19 * t - 0.309 * sag;
    return [-d * back, d * front];
  };
  const surface = (u: number, y: number): V => {
    const [rear, front] = edges(u);
    const v = rear + (front - rear) * y;
    const west = u < low;
    const t = west ? (u - left) / (low - left) : (u - low) / (high - low);
    const a = west ? t ** 1.83 : (1 - t) ** 2.16;
    const b = west ? 0 : t ** 2.42;
    const pull = liftA * a * y ** 1.94 + liftB * b * (1 - y) ** 1.83;
    const billow = Math.sin(Math.PI * y) * Math.sin(Math.PI * t);
    const fold =
      0.24 * Math.sin(29 * y + 7.7 * t) +
      0.19 * Math.sin(49 * y + 3.8 * t) +
      0.22 * Math.cos(21 * t - 14 * y);
    return [u, v, base(v) + pull + billow * (0.47 + fold)];
  };
  return { left, low, high, edges, surface, at: (x: number, y: number) => surface(uAt(x), y) };
}

function membrane(s: SiteTool, r: Room) {
  const { at } = drape(r);
  const tears: [number, number][] = [
    [1, 24],
    [4, 26],
    [6, 27],
    [13, 26],
    [17, 25],
    [18, 26],
    [23, 27],
    [25, 26],
    [28, 19],
    [32, 26],
    [36, 27],
    [43, 25],
    [46, 18],
    [43, 2],
    [44, 1],
    [40, 1],
    [36, 4],
    [35, 2],
    [31, 0],
    [25, 1],
    [9, 1],
    [6, 3],
  ];
  sail(s, 48, 28, at, tears, 0.29);
  const lift = (p: V, z: number) => offset(p, [0, 0, z]);
  // Forked tendons carry forces from both raised tacks. They diminish
  // towards the centre of each gored panel instead of crossing the ribs.
  for (const high of [false, true]) {
    const x = high ? 1 : 0.4375;
    const pin = at(x, high ? 0 : 1);
    const foot: V = [
      pin[0] + (high ? 0.69 : -2.07),
      pin[1] + (high ? -1.09 : 1.64),
      roofHeight(pin[1], r.depth, r.height) - 0.13,
    ];
    const up = line(9, (t) => [
      foot[0] + (pin[0] - foot[0]) * t - 0.62 * Math.sin(t * Math.PI),
      foot[1] + (pin[1] - foot[1]) * t + 0.42 * Math.sin(t * Math.PI),
      foot[2] + (pin[2] - foot[2]) * t,
    ]);
    rib(
      s,
      up,
      up.map((_, k) => 1.51 - 0.068 * k),
      [0, high ? -1 : 1, 0],
    );
    seize(s, lift(pin, -0.43), 1.08, 0.234, 3);
    s.oval(pin, [1.56, 1.24, 0.87], bone, 12, 6);
    for (let i = 0; i < 8; i++) {
      const reach = high ? -0.08 - 0.049 * i : -0.32 + 0.088 * i;
      const sweep = high ? 0.91 - 0.115 * i : 0.83 - 0.137 * Math.abs(i - 3.51);
      const tendon = (t: number, split: number) => {
        const dx = reach * t + 0.011 * Math.sin(t * 7.31 + i) * Math.sin(t * Math.PI);
        const dy = sweep * t + 0.014 * Math.sin(t * 9 + i) * Math.sin(t * Math.PI) + split;
        return lift(at(x + dx, high ? dy : 1 - dy), 0.048);
      };
      const path = line(12, (t) => tendon(t, 0));
      s.tube(
        path,
        path.map((_, k) => 0.251 - 0.016 * k),
        i % 3 ? vein : flesh,
        5,
      );
      for (const start of i % 2 === 0 ? [0.31, 0.62] : [0.52]) {
        s.tube(
          line(5, (t) => tendon(start + t * 0.22, t * (start < 0.4 ? 0.069 : -0.059))),
          [0.118, 0.106, 0.093, 0.071, 0.057, 0.021],
          vein,
          4,
        );
      }
    }
  }
  // Short bindings loop around the edge cord at irregular intervals.
  for (const border of [0, 1])
    for (let i = 1; i < 20; i++) {
      const x = (i + 0.12 * Math.cos(4 * i)) / 20;
      const p = at(x, border);
      const t = border === 1 ? 1 : -1;
      s.tube(
        [
          offset(p, [-0.41, -0.22 * t, 0.19]),
          offset(p, [-0.16, 0.37 * t, 0.31]),
          offset(p, [0.12, 0.48 * t, -0.19]),
          offset(p, [0.18, 0.16 * t, -0.71]),
          offset(p, [0.45, -0.39 * t, -0.67]),
        ],
        0.148,
        hemp,
        5,
      );
      if (i % 4 === 1) {
        const q = offset(p, [0.08, 0.51 * t, -0.27]);
        s.tube(
          [q, offset(q, [-0.11, 0.51 * t, -1.06]), offset(q, [0.08, 0.49 * t, -1.76])],
          [0.16, 0.12, 0.038],
          root,
          5,
        );
      }
    }
}

/** The rigid hoops pass over the skin. Their springing lines meet the
 * four exterior knees on the back wall. They constrict the membrane
 * locally and run back into the hull at either eave. */
function hoops(s: SiteTool, r: Room) {
  const { height: h, length, depth } = r;
  const l = length / 2,
    d = depth / 2;
  const { edges, surface } = drape(r);
  for (const [index, x] of [-l + 6.46, -l * 0.318, l * 0.318, l - 6.46].entries()) {
    const profile = (t: number): V => {
      const angle = Math.PI * (t - 0.5);
      const u = x + (index % 2 === 0 ? 1 : -1) * 2.57 * Math.cos(angle) + 0.78 * Math.sin(angle * 2);
      const v = (d - 2.53) * Math.sin(angle);
      const [a, b] = edges(u);
      const q = Math.max(0, Math.min(1, (v - a) / (b - a)));
      const skin = surface(u, q);
      const edgeFactor =
        v < a ? (d - 2.53 + v) / (d - 2.53 + a) : v > b ? (d - 2.53 - v) / (d - 2.53 - b) : 1;
      const gain = (skin[2] - roofHeight(skin[1], depth, h)) * Math.max(0, edgeFactor) ** 0.62;
      return [u, v, h + 3.65 + 11.97 * Math.cos(angle) + gain];
    };
    const spine = line(32, profile);
    const path = spine.map((p, i): V => {
      if (i === 0 || i === 32) return p;
      return [p[0], p[1], 0.48 * p[2] + 0.26 * (spine[i - 1]![2] + spine[i + 1]![2])];
    });
    const radii = path.map(
      (_, i) => 1.56 + 0.17 * Math.sin(i * 1.21 + index) + 0.31 * Math.cos((i * Math.PI) / 16),
    );
    path.unshift([x, -d + 2.53, h + 0.37]);
    path.push([x, d - 2.53, h + 0.37]);
    radii.unshift(1.88);
    radii.push(1.89);
    s.tube(path, radii, bone, 12);
    const relief = (i: number, shear: number): V => {
      const p = path[i]!,
        a = path[i - 1] ?? p,
        b = path[i + 1] ?? p;
      const dv = b[1] - a[1],
        dh = b[2] - a[2],
        z = Math.hypot(dv, dh);
      const w = shear + 0.041 * Math.sin(i * 0.93 + index);
      const r = radii[i]!;
      const f = (Math.sqrt(1 - w * w) * r) / z;
      return [p[0] + r * w, p[1] - dh * f, p[2] + dv * f];
    };
    for (const w of [-0.67, 0.04, 0.61]) {
      s.tube(
        path.map((_, i) => relief(i, w)),
        radii.map((r, i) => r * (0.109 + 0.023 * Math.sin(i * 3.41))),
        w < 0 ? root : crest,
        5,
      );
    }
    // Broad calcium plates straddle the grain on the windward shoulder.
    // Follow the actual hoop normal so the deposits break the skyline.
    const chalk = (i: number, w: number, run: number, thickness: number, lean: number) => {
      const p = relief(i, lean);
      const a = path[i - 1]!,
        b = path[i + 1]!;
      const dv = b[1] - a[1],
        dz = b[2] - a[2],
        n = Math.hypot(dv, dz);
      const out: V = [0, -dz / n, dv / n];
      const edge: V = [0, (run * dv) / n, (run * dz) / n];
      const centre = offset(p, out, -0.52);
      crust(s, centre, [w, 0.23 * lean, -0.47 * lean], edge, [
        0.17 * lean,
        out[1] * thickness,
        out[2] * thickness,
      ]);
      const high = offset(centre, out, 0.51 * thickness);
      barnacle(s, offset(high, [0.69, 0, 0]), 0.97, [0.29, out[1], out[2] + 0.17]);
      barnacle(s, offset(high, [-0.58, 0, 0.21]), 0.69, [-0.47, out[1], out[2] + 0.19]);
    };
    chalk(index % 2 === 0 ? 26 : 27, 2.79, 3.37, 1.81, 0.24);
    chalk(index === 1 ? 29 : 30, 3.09, 0.99, 1.27, -0.37);
    const bud = relief(index % 2 === 0 ? 27 : 28, index === 1 ? 0.61 : -0.61);
    crust(
      s,
      offset(bud, [index === 1 ? 0.61 : -0.54, 0, -0.52]),
      [2.17, 0.16, 0.22],
      [0.12, 1.62, -0.78],
      [0, 0.6, 1.41],
    );
    const out = index === 1 ? 1 : -1;
    barnacle(s, offset(bud, [out * 0.58, 0.57, 0.31]), 0.93, [0.25 * out, 0.46, 0.76]);
    barnacle(s, offset(bud, [out * 1.34, 0.25, 0.16]), 0.59, [out, 0.37, 0.82]);
    tooth(s, offset(bud, [out * 1.22, 0.23, 0]), 0.57, 2.34 + 1.46 * Math.sin(index * 2.18), 0.26);
    if (index !== 2) chalk(5 + index, 2.23, 2.91, 1.47, -0.21);
    if (index === 2 || index === 1) chalk(22 + index, 2.35, 2.16, 1.32, -0.14);

    // A thicker crust grips the front of the eave. Long tongues are
    // confined to the outer eight units, clear of the through openings.
    const guard: V = [x, d - 1.39, h + 2.81];
    crust(s, guard, [4.27, 0.09, 0.44], [0, 0.03, 1.97], [0, 1.24, 0]);
    crust(s, offset(guard, [-1.84, -0.16, 0.29]), [2.46, 0.04, 0.66], [0, 0, 1.26], [0, 1.47, 0]);
    for (const [j, dx] of [-2.24, -1.04, 0.23, 1.22, 2.31].entries()) {
      const p: V = [x + dx, d - 1.13, h + 2.39 + 0.39 * Math.cos(j * 3 + index)];
      const drop = 3.83 + (index === 1 || index === 2 ? 4.19 : 1.84) * Math.abs(Math.sin(j * 4.42 + index));
      tooth(s, p, 0.74 + 0.21 * Math.sin(j * 2.76), drop, 0.41 * Math.sin(index * 5.74 + j * 1.34));
    }
    // Salt accretes around the worn ends where fingers of the original
    // rib remain visible below the frame.
    for (const side of [-1, 1]) {
      for (const j of [-1, 0, 1]) {
        const t = 0.61 * Math.cos(j + index * 4.36 + side);
        const p: V = [x + j * 1.42, side * (d - 1.49), h + 3.41 + t];
        barnacle(s, p, 0.93 + 0.21 * t, [0.37 * j, side, 0.38]);
        const drop = h + 0.37 + 0.41 * (1 + t);
        s.tube(
          [p, offset(p, [0.26, 0.51 * side, -0.89]), [p[0] + 0.34, side * (d - 0.69), drop]],
          [0.61, 0.37, 0.057],
          j === 0 ? crest : bone,
          6,
        );
      }
    }
    for (const i of [2, 4, 8, 20, 27, 30, 32]) {
      const p = relief(i, 0.29);
      const q = i < 16 ? -1 : 1;
      barnacle(s, offset(p, [0, -0.37 * q, -0.34]), 0.79, [0.46, 0.68 * q, 1]);
      if (i % 4 === 0) barnacle(s, offset(p, [-0.86, -0.24 * q, -0.37]), 0.57, [-0.74, 0.67 * q, 0.68]);
    }
  }
}

export function roof(s: SiteTool, r: Room) {
  vault(s, r);
  planking(s, r);
  endArches(s, r);
  membrane(s, r);
  hoops(s, r);
}
