// Iron hammer, from the first bloom to the open lattice. The strike planes and the shaft axis stay
// in the workshop frame from the original motion calibration.
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { arc, cos, lerp, pi, rand, sides, sin, tau } from '../sculpt.mjs';
import { bell, clamp, dye, grain, profile, smooth } from '../arsenal/craft.mjs';
import { hoop, straight, tube } from '../arsenal/forge.mjs';
import { blockProfile } from './hammers.mjs';

const mid = 0.874,
  face = 0.42281,
  halfHeight = 0.208,
  cheek = 0.188;
const radius = 0.025;
const pearlX = -0.276,
  pearlY = 0.976;

// Concentrate stations at the arrises and the small nacre outcrop. The
// coordinates on adjacent faces must agree, even at the three-way corners.
function stations(half, step, extra = []) {
  const knots = [0, 0.005, 0.012, 0.019, radius, 0.032, 0.044, 0.059].map((d) => half - d);
  const list = [...knots.map((d) => -d), ...extra, ...knots].sort((a, b) => a - b);
  const result = [list[0]];
  for (const pos of list.slice(1)) {
    const start = result.at(-1);
    const n = Math.ceil((pos - start) / step);
    for (let i = 1; i <= n; i++) result.push(lerp(start, pos, i / n));
  }
  return result;
}

// A tilted, pinched bead, with a thinner iridescent tail following the
// upper left sun ray. Its dark root and edge are in the very same cheek.
function bloom(x, y) {
  const u = x - pearlX,
    v = y - pearlY + 0.369 * u;
  const width = 0.0145 - 0.0045 * sin(55 * u) + 0.0012 * sin(295 * u);
  const root = Math.hypot(u / 0.034, (v + 0.002 * sin(120 * u)) / width);
  const bud = Math.hypot((u + 0.013) / 0.012, (v - 0.003) / 0.012);
  const spur = Math.hypot((u - 0.029) / 0.024, (v - 0.001) / 0.006);
  const field = Math.min(root, bud, spur);
  const body = smooth(1.02, 0.14, field);
  const height = 0.016 * body + 0.01 * bell(bud) + 0.003 * bell(spur) - 0.003 * bell((field - 1.1) / 0.25);
  const pigment = new Color(0x102326)
    .lerp(new Color(0x299084), smooth(1.18, 0.6, field))
    .lerp(new Color(0x8cdcd4), body)
    .lerp(new Color(0xfff3cd), clamp(0.97 * bell(bud) + 0.65 * bell((field - 0.74) / 0.105)));
  return { height, pigment, mask: smooth(1.8, 0.98, field) };
}

// Remap each cheek between the original elevations of the raised or
// separated ribs. Leave the contact planes and the anchor seat untouched.
// When a fissure closes, the adjacent banks share the same row again.
function splitCheeks(grade, stock, [xs, ys]) {
  const last = ys.length - 1;
  const cuts = grade === 4 ? [Math.round(last / 3), Math.round((2 * last) / 3)] : [Math.round(last / 2)];
  const seams = [0, ...cuts, last];
  const sections = xs.map((x) => {
    const [lo, hi, depth, ...breaks] = profile(stock.rows, x);
    const ranges = [-1];
    for (let j = 0; j < breaks.length; j += 2) {
      const centre = breaks[j],
        width = breaks[j + 1];
      ranges.push(centre - width, centre + width);
    }
    ranges.push(1);
    return { lo, hi, depth, ranges, centre: breaks[0], age: stock.flow(x) };
  });
  function open(i, j) {
    const k = cuts.indexOf(j);
    return k >= 0 && sections[i].ranges[2 * k + 2] - sections[i].ranges[2 * k + 1] > 0.0001;
  }
  const brine = new Color(0x254641),
    nacre = new Color(0x75b5aa),
    salt = new Color(0xd3c19a);
  function bend([i, j], p, c, upper) {
    const { lo, hi, depth, ranges, centre, age } = sections[i];
    if (!age) return 0;
    const k = cuts.filter((row) => j > row || (j === row && upper)).length;
    const a = ys[seams[k]],
      b = ys[seams[k + 1]];
    const t = (ys[j] - a) / (b - a);
    const q = lerp(ranges[2 * k], ranges[2 * k + 1], t);
    p[1] += age * (lerp(lo, hi, 0.5 * (q + 1)) - mid - ys[j]);
    const edge = Math.min(t, 1 - t);
    const wave = sin(20 * xs[i] + 3.7 * k + Math.sign(p[2]) * 0.37);
    const lip = bell((edge - 0.146) / 0.073);
    const seam = bell(edge / 0.107);
    const line = bell((t - 0.66 - 0.059 * wave) / 0.069);
    const swell = sin(pi * t) * (0.84 + 0.37 * wave);
    const exposure =
      age * (grade === 2 ? bell((q - centre) / 0.39) : 1) * smooth(0, 0.042, halfHeight - Math.abs(ys[j]));
    p[2] +=
      Math.sign(p[2]) *
      exposure *
      (depth - cheek + 0.053 * (0.64 * swell + 0.83 * lip - 0.36 * line - 0.32 * seam));
    const pigment = clamp(exposure * (0.63 + 0.42 * swell + 0.22 * line + 0.4 * seam));
    c.lerp(brine, pigment * clamp(0.35 + 0.67 * seam + 0.68 * line + 0.11 * wave));
    c.lerp(nacre, pigment * (0.51 * line + 0.34 * seam));
    c.lerp(salt, pigment * lip * (0.6 + 0.29 * wave));
    return pigment;
  }
  return { cuts, open, bend };
}

function forgeBlock(o, grade) {
  const half = [face, halfHeight, cheek];
  const stock = grade > 1 && blockProfile(grade);
  const axes = [
    stock
      ? stations(
          face,
          0.014,
          stock.rows.map(([x]) => x).filter((x) => Math.abs(x) < 0.36),
        )
      : stations(
          face,
          0.017,
          arc(22, (t) => pearlX + lerp(-0.051, 0.06, t)),
        ),
    stock
      ? stations(halfHeight, grade === 4 ? 0.0125 : 0.0113)
      : stations(
          halfHeight,
          0.014,
          arc(19, (t) => pearlY - mid + lerp(-0.037, 0.039, t)),
        ),
    stations(cheek, 0.017),
  ];
  const split = stock && splitCheeks(grade, stock, axes);
  const indices = [],
    positions = [],
    colours = [],
    masks = [],
    id = new Map();
  const dark = new Color(0x212027),
    scale = new Color(0x5a5050),
    bright = new Color(0xc9c3b6);
  // A single indexed surface. Work-hardened ends are sweeps of the same
  // chamfer as the top and belly. There is no interface under a strike face.
  function vertex(order, i, j, k, above = false) {
    const index = [];
    index[order[0]] = i;
    index[order[1]] = j;
    index[order[2]] = k;
    const upper = above && split && split.open(index[0], index[1]);
    const key = index.join('/') + (upper ? '+' : '');
    if (id.has(key)) return id.get(key);
    const p = index.map((v, a) => axes[a][v]);
    const [x, y, z] = p;
    const inset = p.map((v, a) => half[a] - Math.abs(v));
    const edge = [...inset].sort((a, b) => a - b)[1];
    const normal = p.map((v, a) => Math.sign(v) * Math.max(0, radius - inset[a]));
    const len = Math.hypot(...normal);
    const noise = grain(x, y, z);
    const pits =
      sin(x * 107 + y * 138 + z * 53) * sin(y * 96 - z * 95 - x * 32) +
      0.25 * sin(251 * x + 203 * z + 211 * y);
    const patina = clamp(0.1 + 0.67 * noise + 0.11 * pits + 0.13 * rand(37 * x + 58 * y - 32 * z));
    const rim = smooth(0.057, 0.018, edge);
    const wear = smooth(0.044, 0.006, edge + 0.015 * pits) * smooth(0.24, 0.69, patina);
    const peen = smooth(0.78, 1.2, Math.abs(pits)) * rim;
    const end = smooth(face - 0.026, face, Math.abs(x));
    const crown = end * ((0.0014 * (y * y + z * z)) / 0.064 + 0.00065 * (1 - patina));
    // The lattice needs more of the available triangles for the inner
    // walls. Keep the narrow marks on the end bevel correspondingly shallow.
    const cut = (grade === 4 ? 0.0014 : stock ? 0.0016 : 0.0035) * peen + 0.0014 * rim * (1 - patina) + crown;
    // Keep both contact points on the front centre and opposite lower rim.
    const guard = x < 0 ? Math.hypot(y, z) : Math.hypot(y + 0.199, z + 0.1502124);
    const guardMask = grade === 4 ? smooth(0.075, 0.136, guard) : smooth(0.047, 0.099, guard);
    const loss = cut * (stock && x < 0 ? guardMask : smooth(0.012, 0.052, guard));
    const arris = bell((edge - 0.024 - 0.006 * pits) / 0.006);
    const c = dark
      .clone()
      .lerp(scale, patina * patina)
      .lerp(bright, clamp(0.53 * wear + 0.34 * peen + 0.43 * arris * patina));
    for (let a = 0; a < 3; a++) p[a] += normal[a] * ((radius - loss) / len - 1);
    // The narrow end elevation has four flat clipped corners. The lower
    // shoulder still carries the off-centre backhand contact.
    const bevel = Math.max(0, Math.abs(p[1]) + Math.abs(p[2]) - (halfHeight + cheek - 0.041));
    p[1] -= Math.sign(y) * bevel * 0.45;
    p[2] -= Math.sign(z) * bevel * 0.45;
    p[1] += mid;
    let mask = 0;
    if (split) mask = split.bend(index, p, c, upper);
    else if (z === cheek && Math.abs(x - pearlX) < 0.09 && Math.abs(p[1] - pearlY) < 0.057) {
      const bead = bloom(x, p[1]);
      p[2] += bead.height;
      c.lerp(bead.pigment, bead.mask);
      mask = bead.mask;
    }
    id.set(key, colours.length);
    positions.push(...p);
    masks.push(mask);
    return colours.push(c.getHex()) - 1;
  }
  for (const order of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ]) {
    const [u, v, w] = order.map((a) => axes[a].length - 1);
    for (const k of [0, w]) {
      const at = (i, j, above) => vertex(order, i, j, k, above);
      for (let j = 0; j < v; j++)
        for (let i = 0; i < u; i++) {
          const a = at(i, j, order[2] === 2),
            b = at(i + 1, j, order[2] === 2),
            c = at(i, j + 1),
            d = at(i + 1, j + 1);
          if (k) indices.push(a, b, c, c, b, d);
          else indices.push(a, c, b, c, d, b);
        }
    }
  }
  if (split) {
    // Fold the very edges of the front and back into the cut. The inner
    // banks carry a dark oxide layer, closing the full depth of the head.
    const last = axes[2].length - 1;
    const wall = (i, j, upper) => {
      const front = vertex([0, 1, 2], i, j, last, upper);
      const back = vertex([0, 1, 2], i, j, 0, upper);
      const inside = (k) => {
        const key = 'inside/' + k;
        if (!id.has(key)) {
          id.set(key, colours.length);
          positions.push(positions[3 * k], positions[3 * k + 1], positions[3 * k + 2] * 0.82);
          masks.push(1);
          colours.push(0x25443f);
        }
        return id.get(key);
      };
      return [front, inside(front), inside(back), back];
    };
    for (const j of split.cuts)
      for (let i = 1; i < axes[0].length; i++) {
        if (!split.open(i - 1, j) && !split.open(i, j)) continue;
        for (const upper of [false, true]) {
          const from = wall(i - 1, j, upper),
            to = wall(i, j, upper);
          for (let k = 1; k < from.length; k++) {
            const a = from[k - 1],
              b = to[k - 1],
              c = from[k],
              d = to[k];
            if (upper) indices.push(a, c, b, c, d, b);
            else indices.push(a, b, c, c, b, d);
          }
        }
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.userData.dyeMask = (_x, _y, _z, i) => masks[i];
  o.add(g, (_x, _y, _z, i) => colours[i], 'cast');
  o.carving = {
    frame: o.matrix.clone(),
    materials: ['cast'],
    ...(stock ? stock.check : { boxes: [[-0.31, 0.95, 0.201, -0.242, 1.003, 0.224]] }),
  };
}

// The shaft narrows to a tenon inside the lower lip of the ferrule. The
// peeled grain is a displacement and stain on continuous rings of birch.
function birch(o) {
  const shape = [
    [-0.397, 0],
    [-0.395, 0.062],
    [-0.383, 0.081],
    [-0.358, 0.093],
    [-0.318, 0.092],
    [-0.29, 0.086],
    [-0.279, 0.076],
    [-0.131, 0.074],
    [0.19, 0.071],
    [0.257, 0.074],
    [0.35, 0.08],
    [0.476, 0.09],
    [0.512, 0.093],
    [0.52, 0.089],
    [0.537, 0.086],
    [0.74, 0.085],
    [1.064, 0.081],
    [1.097, 0.064],
  ];
  const scars = Array.from({ length: 37 }, (_, i) => [
    tau * rand(i * 19),
    0.279 + 0.225 * rand(i * 311),
    0.19 + 0.68 * rand(i * 71),
    0.0018 + 0.003 * rand(i * 119),
  ]);
  const levels = [
    ...shape.slice(0, 10),
    ...arc(95, (t) => {
      const y = 0.263 + 0.244 * t;
      return [y, ...profile(shape, y)];
    }),
    ...shape.slice(12),
  ];
  const colour = [],
    bark = new Color(0xdfb884),
    peel = new Color(0xffe5b4),
    crack = new Color(0x542e1c);
  o.lathe(
    levels,
    (_x, _y, _z, i) => colour[i],
    'wood',
    72,
    1,
    ([x, y, z], a) => {
      const field = grain(x, y * 0.54, z);
      let line = 0,
        lip = 0;
      for (const [angle, level, width, height] of scars) {
        if (Math.abs(level - y) > 0.025) continue;
        const delta = a - angle;
        const u = Math.atan2(sin(delta), cos(delta)) / width;
        const v = (y - level - 0.004 * u - 0.0016 * sin(9 * delta + 47 * level)) / height;
        const taper = smooth(1.04, 0.37, Math.abs(u));
        line = Math.max(line, taper * bell(v));
        lip = Math.max(lip, taper * bell((v + 1.35) / 0.82));
      }
      const foot = smooth(-0.279, -0.309, y);
      const worn =
        smooth(0.464, 0.524, y) + smooth(0.299, 0.252, y) * (1 - foot) + foot * smooth(-0.344, -0.294, y);
      const c = bark
        .clone()
        .lerp(peel, 0.71 * field)
        .multiplyScalar(0.74 + 0.32 * field)
        .lerp(crack, clamp(0.56 * worn + 0.94 * line))
        .lerp(peel, 0.58 * lip);
      colour.push(c.getHex());
      const k = 1 - 0.021 * line + 0.009 * lip - 0.022 * (0.5 + 0.5 * cos(6 * a)) ** 2;
      return [x * k, y, z * k];
    },
  );
}

const strap = dye(0x542019, 0xa55532, 0.44);
const brass = dye(0x986236, 0x517163, 0.31);
const steel = dye(0x474248, 0x866c55, 0.44);
const cord = dye(0x2e1914, 0x784125, 0.31);

function wrap(o) {
  // A single overlapped strip, with the stitch ends tucked through both
  // layers. Leave the hand contact radius and the extent of the grip fixed.
  tube(o, -0.282, 0.255, 0.079, 0x2d1614, 'rawhide');
  const turns = 8,
    pitch = 0.077;
  const cross = [
    [-0.068, 0.077],
    [0.012, 0.083],
    [0.085, 0.087],
    [0.16, 0.0875],
    [0.49, 0.086],
    [0.842, 0.084],
    [1.012, 0.082],
    [1.056, 0.076],
  ];
  const wind = (t, j) => {
    const [v, r] = cross[j],
      a = t * tau;
    const height = -0.282 + pitch * (t + v);
    const end = smooth(0.222, 0.256, height) + smooth(-0.252, -0.283, height);
    const y =
      height < -0.252
        ? -0.252 + 0.019 * Math.tanh((height + 0.252) / 0.019)
        : height > 0.222
          ? 0.222 + 0.02 * Math.tanh((height - 0.222) / 0.02)
          : height;
    const k = r + 0.0013 * sin(13 * t + 0.6 * v) - 0.016 * end;
    return [sin(a) * k, y, cos(a) * k];
  };
  o.patch(26 * turns, cross.length - 1, (u, _v, _i, j) => wind(u * turns - 1, j), strap, 'rawhide');
  for (const sign of sides) {
    const y = sign === 1 ? 0.234 : -0.262;
    const rows = [
      [-0.025, 0.076],
      [-0.021, 0.084],
      [-0.016, 0.089],
      [-0.012, 0.0895],
      [0.012, 0.088],
      [0.019, 0.086],
      [0.022, 0.074],
    ];
    o.lathe(
      rows.map(([a, r]) => [y + a, r]),
      strap,
      'rawhide',
      32,
    );
    hoop(o, y + 0.013 * sign, sign === 1 ? 0.087 : 0.089, 0.002, 0xb69261, 'linen', 32);
  }
  for (let j = 0; j < 8; j++)
    for (const s of sides) {
      const y = -0.249 + j * 0.059;
      const lace = arc(7, (t) => {
        const a = 0.39 + s * (0.223 - 0.446 * t),
          r = 0.077 + 0.014 * sin(pi * t) ** 0.4 + s * 0.0023 * sin(pi * t);
        return [sin(a) * r, y + t * 0.044, cos(a) * r];
      });
      o.line(lace, 0.0039, 0xe6cf9f, 'twine', 8, 6);
    }
  // Both ends come back into the same lashing. Keep the return leg clear
  // of the grip when seen broadside, as in the rear elevation.
  const points = arc(38, (t) => [
    0.072 +
      0.068 * t +
      0.335 * 0.477 * sin(t * pi) ** 2 +
      0.053 * sin(t * tau) -
      0.078 * smooth(0.92, 1, t) -
      0.034 * smooth(0.05, 0, t),
    0.245 - 0.489 * sin(t * pi) ** 1.57,
    0.041 * cos(t * pi) + 0.024 * smooth(0.12, 0.21, Math.abs(t - 0.5)) - 0.016 * smooth(0.05, 0, t),
  ]);
  const segments = 166,
    strands = 12;
  const lays = [];
  const rope = o.line(points, 0.012, (_x, _y, _z, i) => lays[i], 'rawhide', segments, strands);
  const { position, normal } = rope.attributes;
  // Twist the cross-section of the rope itself. Both the light and the
  // dark sides of each strand remain continuous into the knot.
  for (let j = 0; j <= segments; j++)
    for (let i = 0; i <= strands; i++) {
      const k = j * (strands + 1) + i;
      const twist = cos(tau * ((3 * i) / strands - (29 * j) / segments));
      const depth = 0.0015 * twist;
      position.setXYZ(
        k,
        position.getX(k) + depth * normal.getX(k),
        position.getY(k) + depth * normal.getY(k),
        position.getZ(k) + depth * normal.getZ(k),
      );
      lays[k] = new Color(0x211414).lerp(new Color(0x623829), (0.5 + 0.5 * twist) ** 2).getHex();
    }
  rope.computeVertexNormals();
  for (let j = 0; j < 3; j++) {
    o.ring([0.097, 0.221 + j * 0.016, 0.029], 0.036, 0.011, cord, 'rawhide', [1.47, 0.41, -0.27], 22);
  }
}

function ferrule(o) {
  const rows = [
    [0.519, 0.084],
    [0.519, 0.1],
    [0.524, 0.109],
    [0.532, 0.112],
    [0.543, 0.112],
    [0.55, 0.107],
    [0.557, 0.105],
    [0.64, 0.108],
    [0.65, 0.114],
    [0.656, 0.117],
    [0.665, 0.118],
    [0.674, 0.115],
    [0.674, 0.084],
  ];
  o.lathe(rows, steel, 'steel', 40);
  hoop(o, 0.533, 0.111, 0.004, 0xcbb798, 'keen');
  hoop(o, 0.655, 0.117, 0.004, 0xbea68a, 'keen');
  for (const s of sides) {
    o.scope([s * 0.139, 0.61, 0], [0, 0, (-s * pi) / 2], 1, () => {
      // Forge the two cheek lugs with a raised lip around a recessed
      // low iron bolt. Their shoulders disappear under the hammer belly.
      o.lathe(
        [
          [-0.068, 0.109],
          [-0.052, 0.12],
          [-0.033, 0.127],
          [-0.026, 0.126],
          [-0.022, 0.121],
          [-0.017, 0.123],
          [0.014, 0.123],
          [0.023, 0.119],
          [0.031, 0.109],
          [0.036, 0.106],
          [0.039, 0.102],
          [0.04, 0.089],
          [0.04, 0.07],
          [0.032, 0.065],
          [0.031, 0.036],
        ],
        (x, y, z, i) => {
          const row = Math.floor(i / 29);
          return row === 3 || row === 9 || row === 12 ? 0xd1a15a : brass(x, y, z);
        },
        'bronzed',
        28,
        0.78,
      );
      tube(o, 0.016, 0.043, 0.054, steel, 'steel', 0.055, 10);
      tube(o, 0.043, 0.049, 0.048, 0x5b5047, 'steel', 0.044, 10);
    });
  }
  tube(o, 1.069, 1.109, 0.114, steel, 'steel', 0.097, 18);
  hoop(o, 1.105, 0.097, 0.0035, 0xb79459, 'bronzed');
  o.disc([0, 1.11, 0], 0.079, 0.018, 0x9e7246, 'wood', straight, 16);
}

// A single raised bronze silhouette cut out around the eye. A bevel on its
// whole contour ties the two flukes into the crown and the crown into the stem.
function anchor(o, grade) {
  const eyeY = 0.102,
    ring = 0.034;
  const left = [
    [-0.012, 0.075],
    [-0.012, 0.022],
    [-0.015, -0.063],
    [-0.018, -0.079],
    [-0.028, -0.084],
    [-0.049, -0.078],
    [-0.069, -0.067],
    [-0.081, -0.054],
    [-0.091, -0.035],
    [-0.071, -0.04],
    [-0.096, 0.005],
    [-0.126, -0.061],
    [-0.106, -0.05],
    [-0.096, -0.073],
    [-0.082, -0.09],
    [-0.058, -0.106],
    [-0.03, -0.119],
    [-0.013, -0.127],
    [0, -0.141],
  ];
  const eye = arc(24, (t) => [
    ring * sin(lerp(0.43, tau - 0.43, t)),
    eyeY - ring * cos(lerp(0.43, tau - 0.43, t)),
  ]);
  const hole = arc(20, (t) => [0.02 * sin(t * tau), eyeY + 0.02 * cos(t * tau)]).slice(0, -1);
  const contour = [
    ...eye,
    ...left,
    ...left
      .slice(0, -1)
      .reverse()
      .map(([x, y]) => [-x, y]),
  ];
  const gilt = (_x, _y, z) => new Color(0x70411d).lerp(new Color(0xe5b361), smooth(0.187, 0.207, z)).getHex();
  o.scope([0, mid, 0], straight, 1, () => {
    o.poly(contour, 0.023, gilt, 'bronzed', 0.195, 0.0034, [hole]);
    o.box([0, 0.049, 0.201], [0.157, 0.016, 0.015], 0xdfae61, 'keen', 0.005);
    for (const s of sides) o.pin([0.076 * s, 0.049, 0.205], 0.014, 0xefc174);
    // Each taper has a triangular section that bites into the parent iron.
    // One long ray runs into the salt bulge, then disappears inside it.
    const rays = [
      [0.105, -0.147, 0.72],
      [0.172, -0.143, 0.62],
      [0.221, -0.15, 0.58],
      [0.264, -0.134, 0.51],
      [0.326, -0.105, 0.44],
      [0.246, -0.05, 0.56],
      [0.323, -0.014, 0.37],
      [0.226, 0.016, 0.45],
      [0.33, 0.053, 0.25],
      [0.205, 0.054, 0.36],
      [0.272, 0.102, 0.28],
      [0.194, 0.109, 0.38],
      [0.175, 0.141, 0.38],
      [0.117, 0.137, 0.48],
      [0.076, 0.15, 0.48],
    ];
    for (const s of sides)
      for (const [j, [r, y, from]] of rays.entries()) {
        const torn = grade === 4 || (s < 0 && (grade === 3 || (grade === 2 && y > 0)));
        const tip = torn ? [s * Math.min(r, 0.111), y * 0.96] : [s * r, y];
        const start = [tip[0] * from, tip[1] * from];
        const length = Math.hypot(tip[0] - start[0], tip[1] - start[1]);
        const w = 0.0079 * (j % 2 ? 0.8 : 1);
        const dx = ((tip[1] - start[1]) * w) / length,
          dy = ((start[0] - tip[0]) * w) / length;
        const g = new BufferGeometry();
        const points = [
          [start[0] - dx, start[1] - dy, 0.183],
          [start[0] + dx, start[1] + dy, 0.183],
          [start[0], start[1], 0.197],
          [...tip, 0.192],
          [...tip, 0.183],
        ];
        g.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
        g.setIndex([0, 1, 2, 0, 4, 1, 0, 2, 3, 0, 3, 4, 1, 3, 2, 1, 4, 3]);
        g.computeVertexNormals();
        o.add(g, j % 2 ? 0xb88a52 : 0xe1ae62, 'bronzed');
      }
  });
}

export function anchorHammer(o, grade = 1) {
  birch(o);
  wrap(o);
  ferrule(o);
  forgeBlock(o, grade);
  anchor(o, grade);
}
