/** Baseball bat, last stage. In the original elevations the white star sits
 * on a surviving cheek. The large mortise exits behind it on the right.
 * Coordinates are those of the hand-held pattern, before the grip offset. */
import assert from 'node:assert/strict';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { cos, sin, tau, pi, lerp, rand } from '../sculpt.mjs';
import { clamp, smooth, bell, profile } from '../arsenal/craft.mjs';
// Six advancing splits, from the right of the star around to its left.
// Their angles turn independently. Adjacent banks become one edge again
// wherever a split closes. Y, radius, X drift, angles from the portrait (+Z).
const sections = [
  [0.27, 0.076, 0, -0.13, 0.96, 1.9, 3.1, 4.3, 5.24],
  [0.308, 0.084, 0, -0.11, 1.04, 2.1, 3.16, 4.35, 5.26],
  [0.46, 0.11, -0.003, 0.16, 1.23, 2.26, 3.4, 4.5, 5.61],
  [0.62, 0.134, -0.014, 0.03, 1.21, 2.47, 3.61, 4.61, 5.275],
  [0.77, 0.159, -0.016, 0.408, 1.37, 2.75, 3.57, 4.61, 5.12],
  [0.91, 0.182, -0.007, 0.674, 1.553, 2.548, 3.366, 4.419, 5.238],
  [1.046, 0.201, 0.006, 0.963, 1.71, 2.484, 3.574, 4.514, 5.205],
  [1.14, 0.208, 0.011, 0.612, 1.697, 2.588, 3.748, 4.639, 5.39],
  [1.227, 0.221, 0.012, 0.419, 1.565, 2.752, 3.82, 4.792, 5.565],
  [1.31, 0.215, 0.011, 0.61, 1.652, 2.595, 3.645, 4.79, 5.8],
  [1.404, 0.2, 0.009, 1.06, 1.86, 2.62, 3.45, 4.67, 6.26],
  [1.488, 0.183, 0.005, 1.38, 2.15, 3.02, 4.07, 5.12, 6.53],
  [1.54, 0.155, 0.001, 1.69, 2.38, 3.3, 4.38, 5.43, 6.92],
  [1.573, 0.101, 0, 1.9, 2.66, 3.51, 4.53, 5.57, 7.08],
  [1.593, 0.054, 0, 2, 2.72, 3.61, 4.655, 5.665, 7.18],
  [1.601, 0, 0, 2.01, 2.75, 3.62, 4.68, 5.72, 7.2],
];
// Bottom, top and half angle of each tear. Openings on the reverse
// deliberately overlap the front ones rather than meeting down the axis.
const windows = [
  [
    [0.654, 1.051, 0.369],
    [1.193, 1.37, 0.289],
  ],
  [
    [0.711, 0.965, 0.287],
    [1.178, 1.355, 0.35],
  ],
  [
    [0.676, 1.012, 0.367],
    [1.127, 1.36, 0.319],
    [1.458, 1.544, 0.27],
  ],
  [[1.167, 1.412, 0.373]],
  [
    [0.629, 0.985, 0.349],
    [1.12, 1.337, 0.287],
  ],
  [
    [1.215, 1.4, 0.252],
    [1.476, 1.549, 0.39],
  ],
];
function section(y, grade) {
  const [radius, drift, ...angles] = profile(sections, y);
  const widths = windows.map((holes, i) => {
    for (const [a, b, w] of holes) {
      if (y <= a || y >= b || (grade === 3 && (a > 1 || (i !== 0 && i !== 2)))) continue;
      const t = (y - a) / (b - a);
      return w * sin(pi * t) ** 0.735 * (0.94 + 0.19 * t);
    }
    return 0;
  });
  return { y, radius, drift, angles, widths, grade };
}
function span({ angles, widths }, i) {
  const j = (i + 1) % 6,
    a = angles[i] + widths[i],
    b = angles[j] - widths[j] + (j === 0 ? tau : 0);
  assert(b - a > 0.115, 'Overlapping wood at split ' + i + ' ' + a + ' ' + b);
  return [a, b];
}
// The three contact patches on the back still use the exact turned profile,
// including the original quarter samples of the upper painted stripe.
function shoulder(y, a) {
  const sector = Math.max(smooth(0.48, 0.87, cos(a - 2.385)), smooth(0.44, 0.85, cos(a - 4.287)));
  return smooth(1.12, 1.321, y) * smooth(1.56, 1.408, y) * sector;
}
const amber = new Color(0xad632d),
  sap = new Color(0xf0be77),
  tar = new Color(0x2a1d17);
const shell = new Color(0x142320),
  pearl = new Color(0x44746b);
function crossSection(row, i, s) {
  const { y, widths, radius, drift } = row;
  const [a, b] = span(row, i);
  const twist = (0.046 * sin(18 * y + 3 * i) + 0.018 * sin(27 * y + i)) * sin(pi * s * 2);
  const t = lerp(a, b, s + twist * (1 - 0.76 * smooth(0.82, 0.96, y)));
  const side = s < 0.5 ? i : (i + 1) % 6;
  const edge = Math.min(s, 1 - s);
  const mouth = smooth(0, 0.29, widths[side]);
  const flow = sin(13 * y + 3 * i);
  const foot = smooth(0.29, 0.513, y) * smooth(1.6, 1.522, y);
  const shield = i === 5 ? smooth(0.82, 0.978, y) * smooth(1.205, 1.104, y) * smooth(0.018, 0.214, edge) : 0;
  const activity =
    foot * (1 - shield) * (row.grade === 3 ? 0.22 + 0.61 * smooth(0.32, 0.91, y) * smooth(1.53, 1.03, y) : 1);
  const bevel = bell(edge / 0.073);
  const channel = bell((s - 0.25 - 0.023 * flow) / 0.067);
  const line = bell((s - 0.755 + 0.039 * flow) / 0.047);
  const roll = sin(pi * s) * (0.013 + 0.012 * sin(i * 7 + 14 * y));
  const depth =
    activity *
    (roll * 0.67 -
      0.024 * bevel -
      0.013 * channel -
      0.011 * line +
      0.006 * bell((edge - 0.12) / 0.06) +
      0.004 * sin(17 * s + flow));
  return { t, depth, mouth, bevel, channel, line, activity, shield, radius, drift };
}
export function splitAsh(o, stock, grade) {
  function vertex(row, i, s, wall = 0, offset = 0) {
    const { y } = row;
    const { t, depth, mouth, bevel, channel, line, activity, shield, radius, drift } = crossSection(row, i, s);
    const back = shoulder(y, t);
    const wet = activity * clamp((0.91 + 0.17 * mouth) * bevel + 0.925 * channel + 0.98 * line);
    const exposure = smooth(0.31, 0.6, y) * smooth(1.594, 1.43, y);
    const thickness = 0.055 + 0.008 * sin(3 * t + 9 * y);
    const inner = Math.max(0.008, radius - thickness);
    const r0 =
      grade === 3
        ? lerp(stock(0, y)[2], radius, 0.26 + 0.63 * smooth(0.44, 0.88, y) * smooth(1.38, 1.1, y))
        : radius;
    const rim = lerp(r0 + depth, Math.min(inner, r0 - 0.018), wall);
    const at = [drift + rim * sin(t), y, rim * cos(t)];
    const original = stock(t, y);
    // Thickness tapers to a rounded lip. The inner wall stays recessed
    // even where the rear surface is constrained by a strike.
    const r = back;
    const inset = back * (0.002 + wall * thickness + Math.max(0, -depth * 0.65) * (1 - wall));
    const x = lerp(at[0], original[0], r) + (offset - inset) * sin(t);
    const z = lerp(at[2], original[2], r) + (offset - inset) * cos(t);
    const grain = sin(24 * s + 5 * i + sin(10 * y + i)) * 0.087 + 0.04 * sin(11 * y + 7 * s);
    const heart = 0.31 + 0.29 * cos(i * 4 - 2 * s) + grain + 0.17 * shield;
    const col = amber
      .clone()
      .lerp(sap, clamp(heart))
      .lerp(tar, clamp(0.08 + wet * 0.93 + wall * 0.88));
    const fold = bell((s - 0.62 - 0.084 * sin(y * 12 + i)) / 0.085);
    const age =
      activity *
      clamp(0.395 + mouth * 0.29 + 0.23 * cos(3 * i + 4 * y) + 0.247 * sin(s * 11 - y * 9 + i * 8) + 0.31 * fold);
    const mineral = clamp(0.87 * smooth(0.28, 0.84, wet) + age * 1.23);
    const glint = clamp(0.32 + 0.23 * cos(14 * y + i * 3) + 0.15 * sin(s * 32)) * (0.32 + 0.68 * mouth);
    const ridge = bell((Math.min(s, 1 - s) - 0.115) / 0.058) * activity;
    col.multiplyScalar(1 - 0.52 * age);
    col.lerp(tar, clamp(0.89 * age + 0.84 * wet));
    col.lerp(shell.clone().lerp(pearl, glint), clamp(mineral + wall * 0.91) * exposure);
    col.lerp(sap, (1 - wall) * ridge * clamp(0.32 + 0.247 * sin(17 * y + i + s)) * 0.77);
    col.multiplyScalar(
      (0.84 + rand(379 * i + Math.floor(s * 31) + Math.floor(y * 25)) * 0.195) * (1 - 0.47 * fold * activity),
    );
    // Both bands travel with the surviving fibres; a torn end can only
    // colour the wood that actually reaches it.
    const warp = smooth(1.08, 1.219, y) * smooth(1.548, 1.421, y) * (1 - 0.95 * back);
    const lift = warp * (0.025 * sin(2 * t - 1.53 + 1.93 * y) - 0.013 * cos(t * 4 - 6 * y) + 0.002 * sin(17 * t));
    return { p: [x, y + lift, z], c: col.getHex() };
  }
  // A single connected mesh folds from the outer grain over the cut
  // edges to the lining. The two skins share vertices along the lips.
  const points = [],
    tex = [],
    tints = [],
    faces = [],
    paint = [],
    fixed = new Set();
  const heights = new Set(sections.map((r) => r[0]));
  for (const holes of windows)
    for (const [a, b] of holes) {
      heights.add(a);
      heights.add(b);
    }
  for (const y of [1.211, 1.276, 1.381, 1.398, 1.4345, 1.45]) heights.add(y);
  const keys = [...heights].sort((a, b) => a - b);
  const rows = [],
    rings = [];
  for (let k = 1; k < keys.length; k++) {
    const lo = keys[k - 1],
      hi = keys[k],
      steps = Math.ceil((hi - lo) / 0.026);
    for (let j = 0; j < steps; j++) rows.push(section(lerp(lo, hi, j / steps), grade));
  }
  const quad = (target, a, b, c, d) => {
    if (a !== b && a !== c && b !== c) target.push(a, b, c);
    if (c !== b && b !== d && c !== d) target.push(c, b, d);
  };
  const strip = (a, b, invert = false, colour) => {
    for (let j = 1; j < a.length; j++) {
      const target = colour?.(j) ? paint : faces;
      if (invert) quad(target, a[j], a[j - 1], b[j], b[j - 1]);
      else quad(target, a[j - 1], a[j], b[j - 1], b[j]);
    }
  };
  const outer = [
    0, 0.05, 0.105, 0.15, 0.192, 0.229, 0.26, 0.314, 0.443, 0.519, 0.609, 0.697, 0.767, 0.816, 0.858, 0.903, 0.946,
    1,
  ];
  const inner = [0, 0.23, 0.51, 0.78, 1];
  function put(p, c, u, y) {
    points.push(...p);
    tex.push(u, y);
    return tints.push(c) - 1;
  }
  let previous;
  for (const row of rows) {
    const { y } = row;
    const welded = new Map();
    const planks = windows.map((_, i) => {
      const bank = (s, wall) => {
        const join = s === 0 ? i : s === 1 ? (i + 1) % 6 : -1;
        const seam = join >= 0 && !row.widths[join];
        const key = join + 6 * wall;
        if (seam && welded.has(key)) return welded.get(key);
        const { p, c } = vertex(row, i, s, wall);
        // Sample the original upper band at the three calibrated contacts.
        let sample;
        if (!wall && i === 1 && y === 1.398) {
          if (s === 0.609) sample = [14, 0.25];
          if (s === 0.858) sample = [15, 0.25];
        }
        if (!wall && i === 3 && y === 1.4345 && s === 0.697) sample = [27, 0.75];
        if (sample) {
          const a = (tau * sample[0]) / 38;
          p.splice(0, 3, ...stock(a, 1.381 + 0.069 * sample[1] + 0.002 * cos(17 * a), 0.002));
        }
        const n = put(p, c, 0, y);
        if (sample || (i === 5 && y > 0.898 && y < 1.165 && s > 0.08 && s < 0.91)) fixed.add(n);
        if (seam) welded.set(key, n);
        return n;
      };
      return [outer.map((s) => bank(s, 0)), inner.map((s) => bank(s, 1))];
    });
    rings.push({ planks, row });
    if (previous)
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        strip(previous[i][0], planks[i][0], false, (k) => {
          if (grade === 3) return (y > 1.211 && y <= 1.276 && (i !== 0 || k > 4)) || (y > 1.381 && y <= 1.45);
          const torn = (k <= 3 || k >= 15) && rand(i + k + 8 * y) > 0.33;
          const worn = k < (i === 5 ? 6 : 3) || k > (i === 4 ? 12 : 16);
          if (y > 1.211 && y <= 1.276) return k > 1 && k < 16 && i !== 1 && !torn;
          if (y > 1.381 && y <= 1.45)
            return (i === 1 && k > 5) || (i === 3 && k > 2 && k < 15) || (i !== 1 && i !== 3 && !worn && !torn);
          return false;
        });
        strip(previous[i][1], planks[i][1], true);
        if (previous[i][0].at(-1) !== previous[j][0][0] || planks[i][0].at(-1) !== planks[j][0][0]) {
          for (const [k, e, flip] of [
            [i, -1, false],
            [j, 0, true],
          ]) {
            const rim = (ring) => ring[k].map((layer) => layer.at(e));
            strip(rim(previous), rim(planks), flip);
          }
        }
      }
    for (const top of [false, true]) {
      if (top ? row !== rows.at(-1) : previous) continue;
      for (const k of [0, 1]) {
        const n = put([0, top ? (k ? 1.56 : 1.601) : k ? 0.294 : 0.266, 0], 0xa97947, 0.5, y);
        for (const plank of planks)
          for (let j = 1; j < plank[k].length; j++) {
            const a = plank[k][j - 1],
              b = plank[k][j];
            if (top !== Boolean(k)) faces.push(a, b, n);
            else faces.push(b, a, n);
          }
      }
    }
    previous = planks;
  }
  // Use the same positions and normals for paint and wood. No decal
  // cylinders or raised ribbons can bridge a hole or cast a separate shadow.
  // Even out the transition into a split. A sharp change of angular
  // width across a narrow slice must not crease a whole row of grain.
  const neighbors = tints.map(() => new Set());
  for (const ix of [faces, paint])
    for (let k = 0; k < ix.length; k += 3)
      for (let i = 0; i < 3; i++) {
        const a = ix[k + i],
          b = ix[k + ((i + 1) % 3)];
        neighbors[a].add(b);
        neighbors[b].add(a);
      }
  for (let pass = 0; pass < 4; pass++) {
    const before = points.slice();
    for (let a = 0; a < neighbors.length; a++) {
      if (fixed.has(a)) continue;
      const { size } = neighbors[a];
      for (let c = 0; c < 3; c++) {
        const k = a * 3 + c;
        let sum = 0;
        for (const b of neighbors[a]) sum += before[b * 3 + c];
        points[k] = lerp(before[k], sum / size, c === 1 ? 0.24 : 0.32);
      }
    }
  }
  // Measure the two half-circumferences on the finished shape. Equal
  // texture density on broad cheeks and narrow slivers, without stretching
  // the timber across a cut. Both paths share the same coordinates at
  // their endpoints, so a crease cannot pull a stripe across the next rib.
  const distance = (a, b) => Math.hypot(points[3 * a] - points[3 * b], points[3 * a + 2] - points[3 * b + 2]);
  for (const {
    planks,
    row: { y, widths },
  } of rings) {
    for (const wall of [0, 1]) {
      const paths = [
        [4, 5, 0],
        [3, 2, 1],
      ].map((half, k) => {
        const ids = half.flatMap((i) => (k ? [...planks[i][wall]].reverse() : planks[i][wall]));
        let width = 0;
        const path = ids.map((id, n) => [id, (width += n ? distance(id, ids[n - 1]) : 0)]);
        return { width, path };
      });
      const span = (paths[0].width + paths[1].width) * 0.5;
      for (const { path, width } of paths)
        for (const [id, d] of path) {
          const f = d / width;
          tex[2 * id] = (f - 0.5) * span * 1.405 + 0.029 * sin(5 * y + f * 2) + 0.003 * sin(17 * f + 10 * y);
          tex[2 * id + 1] = points[3 * id + 1] * 1.12 + 0.008 * sin(pi * f);
        }
    }
    // The lining turns into the reveal. Give the thickness its own width
    // even when both vertices of the edge have the same height and angle.
    for (let i = 0; i < 6; i++)
      for (const j of [0, -1]) {
        if (!widths[(i + Number(j !== 0)) % 6]) continue;
        const a = planks[i][0].at(j),
          b = planks[i][1].at(j);
        const front = i === 4 || i === 5 || i === 0;
        tex[2 * b] = tex[2 * a] + (front === (j === 0) ? -1 : 1) * distance(a, b) * 1.38;
      }
  }
  const body = new BufferGeometry();
  body.setAttribute('position', new Float32BufferAttribute(points, 3));
  body.setIndex(faces.concat(paint));
  body.computeVertexNormals();
  const normals = body.attributes.normal.array;
  for (const [facesForMaterial, material] of [
    [faces, 'wood'],
    [paint, 'lacquer'],
  ]) {
    const g = new BufferGeometry(),
      local = new Map();
    g.setIndex(
      facesForMaterial.map((index) => {
        if (!local.has(index)) local.set(index, local.size);
        return local.get(index);
      }),
    );
    const ids = [...local.keys()];
    for (const [attr, data, size] of [
      ['position', points, 3],
      ['normal', normals, 3],
      ['uv', tex, 2],
    ]) {
      const values = ids.flatMap((i) => Array.from(data.slice(i * size, (i + 1) * size)));
      g.setAttribute(attr, new Float32BufferAttribute(values, size));
    }
    g.userData.grainUV = true;
    const tint = ids.map((k) =>
      material === 'wood'
        ? tints[k]
        : new Color(0x982715)
            .lerp(sap, 0.29 * rand(k) ** 8)
            .multiplyScalar(0.61 + 0.38 * rand(k * 33))
            .getHex(),
    );
    o.add(g, (_x, _y, _z, k) => tint[k], material);
  }

  // A check cuts a line through the reduced wood and paint, between two
  // solid shoulders. Coordinates refer to the elevations, not a vertex ID.
  o.carving = {
    frame: o.matrix.clone(),
    materials: ['wood', 'lacquer'],
    lockBorder: true,
    openings:
      grade === 3
        ? [['z', 0.84, -0.05, 0.035, 0.06, 0.122]]
        : [
            // Axis, height, left bank, clear interval, right bank.
            ['z', 0.84, -0.04, 0.024, 0.06, 0.12],
            ['z', 1.26, -0.144, -0.103, -0.091, -0.036],
            ['z', 1.26, -0.036, 0.057, 0.09, 0.139],
            ['z', 1.51, -0.05, 0.016, 0.026, 0.087],
            ['x', 0.84, -0.083, -0.015, 0.01, 0.074],
          ],
  };
  return (x, y, raise) => {
    const row = section(1.035 + y * 1.11, grade);
    const [a, b] = span(row, 5);
    const s = (tau - 0.18 + x / 0.202 - a) / (b - a);
    return vertex(row, 5, s, 0, raise + 0.001).p;
  };
}
