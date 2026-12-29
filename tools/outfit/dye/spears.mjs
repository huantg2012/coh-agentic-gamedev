// The apertures here are cut as the parent faces are laid out. The weapon
// workshop supplies the same knapping samples and forged profiles as the
// undyed pattern, before the handle is mounted on the hand.
import { sin, cos, pi, lerp, sides, rand } from '../sculpt.mjs';
import { bell, smooth, clamp, profile, mix, dye, pearl, salt, edge } from '../arsenal/craft.mjs';
import { edgeGold, hoop, bronze, silver, tempered, alga } from '../arsenal/forge.mjs';
import { cuts, tear, parted, curl, nacre, samples } from './spear-fold.mjs';

function record(o, material, openings, boxes) {
  o.carving = { frame: o.matrix.clone(), materials: [material], openings, boxes, lockBorder: true };
}

export function splitFlint(o, d, boar, stone, color, lo, hi) {
  const rows = cuts(lo, hi, 68);
  // The knapper's original nine vertices across each of the eighteen rows
  // include the actual strike edges. Keep the centre and the first pair of
  // facets untouched, then separate the outer facets along their flake scars.
  function stock(side, x, y) {
    const row = Math.min(17, Math.max(0, ((y - lo) / (hi - lo)) * 17));
    const j = Math.min(16, Math.floor(row)),
      i = Math.min(7, Math.floor(4 + 4 * x));
    const sample = (k) => mix(stone(side, i, k), stone(side, i + 1, k), 4 + 4 * x - i);
    return mix(sample(j), sample(j + 1), row - j);
  }
  const tusks = (s, y) => {
    if (!boar)
      return [
        s < 0 && d >= 2
          ? (d === 2 ? 0.028 : d === 3 ? 0.078 : 0.1) *
            tear(y, 0.776, d === 4 ? 1.455 : 1.337, 0.86) *
            (1 + 0.087 * sin(61 * y))
          : 0,
        0,
      ];
    if (s > 0 ? d < 3 : d < 4) return [0, 0];
    const a = s > 0 ? 0.865 : 0.887,
      b = s > 0 ? 1.337 : 1.247;
    const grow = tear(y, a, b, 0.71),
      fork = tear(y, a + 0.037, b - 0.051, 0.92);
    return [
      (s > 0 ? 0.217 : 0.18) * grow * (1.25 - 1.55 * (y - 0.94)),
      (s > 0 ? 0.118 : 0.084) * fork * (1.4 - 1.51 * (y - 0.94)),
    ];
  };
  function bands(y) {
    const half = (s) => {
      const r = Math.abs(stock(1, s, y)[0]);
      let mid = 0.656,
        w = 0;
      if (!boar && s === -1) {
        mid = 0.67 + 0.055 * sin(24 * y);
        if (d === 3) w = 0.198 * tear(y, 0.947, 1.184);
        if (d === 4) w = 0.201 * tear(y, 0.84, 1.03) + 0.255 * tear(y, 1.106, 1.365, 0.79);
      }
      if (boar && d === 4) {
        mid = 0.564 + 0.038 * cos(23 * y);
        w = (s > 0 ? 0.215 : 0.188) * tear(y, 1.19, 1.503, 0.96);
      }
      const [grow, gap] = tusks(s, y);
      const spans = [
        [0, 0.25, [0, 0.5, 1]],
        [0.25, mid - w, samples],
        [mid + w, 1, samples],
      ];
      if (boar ? (s === 1 ? d >= 3 : d === 4) : s < 0 && d >= 2) {
        const u = grow / r,
          b = gap / r;
        spans.push([1, 1 + (u - b) * 0.13, [0, 0.4, 1]], [1 + (u - b) * 0.13 + b, 1 + u, samples]);
      }
      return spans;
    };
    return [
      ...half(-1)
        .reverse()
        .map(([a, b, s]) => [-b, -a, s]),
      ...half(1),
    ];
  }
  const chip = boar ? 1.015 : 1.087;
  parted(o, {
    rows,
    material: 'coal',
    bands,
    at(y, q, side, i, f, spans) {
      const s = Math.sign(q),
        u = Math.abs(q),
        v = clamp(u);
      const p = stock(side, s * v, y);
      // Back the ivory diamond with unbroken stone right up to its
      // setting. The furthest left point remains clear of both cuts.
      if (!boar && side > 0) {
        const w = 0.1 * clamp(1 - Math.abs(p[1] - 0.964) / (p[1] < 0.964 ? 0.206 : 0.279));
        const seat = smooth(-0.017, 0.006, w - Math.abs(p[0])) * smooth(0.719, 0.793, p[1]) * smooth(1.24, 1.208, p[1]);
        p[2] = lerp(p[2], Math.max(p[2], 0.076), seat);
      }
      const orig = color(...p);
      if (v <= 0.25 || (boar ? s < 0 && d < 4 : s >= 0)) return [p, orig];
      const r = Math.abs(stock(side, s, y)[0]);
      const [wing] = tusks(s, y);
      const age =
        d === 1
          ? bell((y - chip) / 0.068)
          : boar
            ? tear(y, 0.855, d === 4 ? 1.668 : 1.312)
            : tear(y, 0.787, d === 4 ? 1.483 : 1.359);
      const split = d === 1 ? 0.81 : boar ? 0.637 + 0.236 * sin(13 * y - 0.4) : 0.726 + 0.127 * cos(18 * y);
      const amount = age * smooth(0.26, 0.44, v);
      const grow = smooth(0.25, 0.86, v) * age;
      const flank = d === 1 ? bell((v - 0.81) / 0.159) : 1;
      const ridge = bell((v - split) / 0.091),
        hollow = bell((v - split - 0.105) / 0.092);
      const [a, b] = spans[i];
      const inside = f < 0.5 ? i > 0 && a > spans[i - 1][1] : i + 1 < spans.length && b < spans[i + 1][0];
      const margin = Math.min(f, 1 - f) * (b - a) * r;
      const lip = curl(margin, y, Math.min(0.057, (b - a) * r * 0.77));
      // On the shoulder the new material folds behind the old edge. On
      // the short stone the edge itself stays sharp all around the leaf.
      const curlBack = clamp(wing / 0.068);
      const arch = u > 1 ? clamp(((u - 1) * r) / wing) : 0;
      const facet = rand(Math.floor(y * 72) + i * 71 + f * 23);
      const peel = (d === 1 ? 0.032 : 0.048) * ridge - 0.013 * hollow + 0.006 * facet;
      if (u > 1) p[0] = s * r * u;
      const rise = u > 1 ? 0.048 * sin(arch * pi) ** 0.63 : smooth(1, 0.86, v) * peel;
      p[2] += side * (grow * (rise + (inside ? lip.lift * 0.75 : 0)) * flank);
      p[2] += curlBack * smooth(0.82, 1, v) * (side < 0 ? -0.048 : 0.004) * smooth(1, 0.46, arch);
      if (side > 0 && v === 1 && u === 1) p[2] = 0;
      // The salt lip and its dark reveal belong to the coal faces. Brighter
      // chips remain where the unbroken crown still shows the dry stone.
      const wet = d === 1 ? 1 : u > 1 ? 0.48 : 0.17 + 0.49 * hollow;
      const rim =
        u > 1 ? 0.87 * bell((f - 0.63) / 0.128) + 0.65 * bell((f - 0.22) / 0.111) : ridge * (d === 1 ? 0.76 : 0.61);
      return [
        p,
        nacre(orig, amount * flank * (u > 1 ? 3 : 1.44), wet + (inside ? lip.wet : 0), rim + (inside ? lip.rim : 0), facet),
      ];
    },
  });
  // Keep the small, bright chips on still intact knapped edges. Each
  // scratch starts on the original vertex and runs down its flake plane.
  for (const side of sides)
    for (const s of sides)
      for (let j = 0; j < 16; j++) {
        const y = lerp(lo, hi, j / 17);
        if (boar ? (s > 0 || d === 4) && y < 1.67 : s < 0 && y < 1.48) continue;
        const a = stone(side, 4 + 4 * s, j),
          b = stone(side, 4 + 3 * s, j);
        o.line([a, b], [0.0005, 0.0018, 0.0002], 0xb7a78e, 'steel', 4, 4);
      }
  const openings = [];
  if (!boar) {
    if (d === 3) openings.push(['z', 1.057, -0.177, -0.139, -0.123, -0.085]);
    if (d === 4) openings.push(['z', 0.942, -0.184, -0.146, -0.119, -0.08], ['z', 1.219, -0.14, -0.105, -0.077, -0.038]);
  } else {
    if (d >= 3) openings.push(['z', 1.088, 0.195, 0.252, 0.306, 0.36]);
    if (d === 4)
      openings.push(
        ['z', 1.072, -0.317, -0.281, -0.255, -0.176],
        ['z', 1.341, 0.03, 0.086, 0.122, 0.16],
        ['z', 1.342, -0.163, -0.12, -0.086, -0.036],
      );
  }
  const boxes =
    d >= 3
      ? []
      : boar
        ? [[0.085, 0.976, d === 1 ? 0.049 : 0.063, 0.172, 1.06, 0.154]]
        : [[-0.192, 1.027, d === 1 ? 0.056 : 0.07, -0.117, 1.17, 0.154]];
  record(o, 'coal', openings, boxes);
}

// A single ragged pennon. Its warp runs out from the rings. The star moves
// in with the remaining cloth as the upper selvage rolls away to the fly.
export function pennon(o, d) {
  const navy = dye(0x172946, 0x56616a, 0.47),
    span = d >= 3 ? 0.624 : 0.695;
  function bands(x) {
    const u = x / span;
    if (d === 4) {
      const lower = 0.24 - 0.014 * sin(11 * u) - 0.102 * smooth(0.563, 0.69, u),
        upper = 0.762 + 0.017 * cos(9 * u) + 0.115 * smooth(0.591, 0.727, u);
      const a = 0.169 * tear(u, 0.275, 0.58, 0.56);
      const b = 0.196 * tear(u, 0.264, 0.673, 0.53);
      // The void between the last two stays low enough for the third rib
      // to meet the rising upper arch without crossing it.
      const c = 0.235 * tear(u, 0.614, 0.908, 0.55);
      const mid = 0.497 + 0.027 * sin(12 * u);
      return [
        [0, lower - a],
        [lower + a, mid - c],
        [mid + c, upper - b],
        [upper + b, 1],
      ];
    }
    const m = 0.558 - 0.029 * sin(11 * u);
    const aperture = d === 3 ? 0.267 * tear(u, 0.56, 0.893, 0.591) : 0;
    return [
      [0, m - aperture],
      [m + aperture, 1],
    ];
  }
  function cloth(x, v, side) {
    const u = x / span;
    const notch = (m, w) => bell((v - m) / w);
    const fringe =
      d >= 3
        ? 0.12 * notch(0.245, 0.061) + 0.076 * notch(0.782, 0.057)
        : 0.205 * notch(0.581, 0.063) + 0.246 * notch(0.273, 0.061) + 0.139 * notch(0.823, 0.073);
    const tail = fringe + 0.021 * sin(43 * v) + 0.01 * cos(89 * v);
    const k = u * (1 - tail * (d >= 3 ? 0.44 * u ** 6 : smooth(0.586, 1, u)));
    const flare = d >= 3 ? (0.115 + 0.035 * (d - 3)) * tear(u, 0.02, 1, 0.86) : 0;
    const lift = tear(u, 0.015, d === 1 ? 0.654 : 1, 0.86) * smooth(0.71, 1, v);
    const wave = 0.031 * sin(9 * k + 0.77 * v) + 0.021 * sin(17 * k - v) * k - 0.068 * sin(4 * k - 0.37 * v) * Math.sqrt(u);
    const dist = Math.min(
      ...bands(x)
        .flat()
        .map((h) => Math.abs(h - v)),
    );
    const selvedge = 1 - v;
    const zone =
      d === 1
        ? bell((u - 0.341) / 0.153) * bell((v - 0.946) / 0.064)
        : d === 2
          ? smooth(0.69, 0.919, v) * tear(u, 0, 1)
          : smooth(d === 4 ? 0.186 : 0.446, d === 4 ? 0.318 : 0.584, u) + smooth(0.725, 0.935, v) * lift;
    const age = clamp(zone * 1.185);
    const fold = d >= 3 ? dist : Math.abs(selvedge - 0.056 - 0.034 * cos(13 * u));
    const lip = curl(fold * 0.43, k, 0.059);
    const loose = age * (0.011 * bell(fold / 0.083) + 0.016 * bell((selvedge - 0.079) / 0.057) + 0.71 * lip.lift);
    const p = [
      0.039 + span * k,
      1.408 +
        0.377 * v -
        0.211 * k ** 1.52 +
        0.026 * sin(6 * k + 1.66 * v) +
        0.024 * sin(19 * k + 3 * v) * k +
        flare * (v - 0.5) +
        (d === 1 ? 0.017 : 0.057) * lift +
        (d >= 3 ? 0.026 * u * u : 0),
      wave + 0.024 * age * sin(11 * u + 7 * v) + side * (0.002 + Math.max(0, loose)),
    ];
    const rim = d === 1 ? 0.715 : lip.rim + 0.86 * bell((selvedge - 0.046) / 0.029);
    return [p, nacre(navy(...p), age, 0.39 + lip.wet, rim, x * 111 + v * 77)];
  }
  parted(o, {
    material: 'linen',
    rows: cuts(0, span, d === 4 ? 59 : 48),
    bands,
    at: (x, v, side) => cloth(x, v, side),
    reverse: true,
  });
  // The locked stitches stop where the old hem unravels. They never span
  // an opening or sit on the reverse face of a rolled selvage.
  for (const v of [0.031, 0.965]) {
    const end = v < 0.5 ? (d === 4 ? 0.27 : 0.985) : d === 1 ? 0.98 : 0.117;
    edge(o, (t) => cloth(span * t * end, v, 1)[0], 0.0038, salt, 'twine', 32);
  }
  for (const side of sides) {
    const centre = [0, 0.367, 0.367, 0.296, 0.163][d],
      r = [0, 0.215, 0.215, 0.203, 0.132][d];
    const ray = (u, v) => {
      const p = cloth(span * (centre + u * r), 0.485 + v * r * 1.72, side)[0];
      p[2] += 0.004 * side;
      return p;
    };
    for (let i = 0; i < 8; i++) {
      const a = (i * pi) / 4,
        k = i % 2 ? 0.64 : 1;
      o.patch(
        2,
        11,
        (u, t) =>
          ray(
            sin(a) * t * k + 0.126 * (2 * u - 1) * (1 - t) * cos(a),
            cos(a) * t * k - 0.126 * (2 * u - 1) * (1 - t) * sin(a),
          ),
        pearl,
        'linen',
        side < 0,
      );
    }
    o.pin(ray(0, 0), d === 4 ? 0.014 : 0.024, edgeGold, 'gild');
  }
  for (const v of [0, 0.38, 0.94]) {
    const y = cloth(0, v, 1)[0][1];
    hoop(o, y, 0.053, 0.009, edgeGold);
    hoop(o, y + 0.019, 0.053, 0.004, bronze);
  }
  const openings =
    d === 3
      ? [['z', 1.476, 0.327, 0.458, 0.53, 0.613]]
      : d === 4
        ? [
            ['z', 1.627, 0.165, 0.26, 0.374, 0.463],
            ['z', 1.409, 0.179, 0.253, 0.321, 0.406],
            ['z', 1.43, 0.398, 0.487, 0.56, 0.633],
          ]
        : [];
  record(o, 'linen', openings, d >= 3 ? [] : [[0.213, 1.687, -0.16, 0.365, 1.853, -0.093]]);
}
// Thick rolled edge on the outside of a tine. The deepest part of the
// trough runs up the old sharpened edge, preserving the two strike samples.
export function wave(o, d, s, tine) {
  function section(y) {
    const [a, b, spine, depth] = profile(tine, y);
    const chip = (m, w) => clamp(1 - Math.abs(m - y) / w);
    const r = b - 0.0065 * chip(1.219, 0.011) - 0.004 * chip(1.234, 0.005);
    const strength = s < 0 ? 1 : 0.7;
    const open = d >= 3 ? tear(y, 1.043, s < 0 ? 1.377 : 1.299, 0.732) : 0;
    const amount = d === 1 ? bell((y - 1.101) / 0.079) : tear(y, 0.897, 1.457);
    const l = a + 0.0045 * chip(1.112, 0.009) - open * 0.094 * strength;
    const lip =
      (d === 1 ? 0.018 : d === 2 ? 0.061 : d === 3 ? 0.115 : 0.153) *
      strength *
      amount *
      (1 + 0.92 * (y - 1.086) + 0.052 * sin(y * 57));
    const mid = lerp(l, r, 0.572);
    const w = (r - l) * open * 0.34 * strength;
    return { l, r, spine, depth, amount, mid, w, lip };
  }
  parted(o, {
    material: 'keen',
    rows: cuts(0.881, 1.556, 48),
    bands(y) {
      const { l, r, mid, w, lip } = section(y);
      return [
        [l, mid - w],
        [mid + w, r],
        [r, r + lip],
      ];
    },
    at(y, x, side, i, f, spans) {
      const { l, r, spine, depth, amount, lip } = section(y);
      const d0 = Math.abs(x - spine) / (x < spine ? spine - l : r - spine);
      const profile = clamp(1 - d0);
      const h = depth * (0.039 + 0.963 * profile ** 0.65);
      const arc = i === 2 ? sin(pi * f) ** 0.72 : 0;
      const salt = curl(i === 2 ? (1 - f) * lip : Math.min(f, 1 - f) * (spans[i][1] - spans[i][0]), y, 0.06);
      const hue = alga(x, y, h);
      const metal = d === 1 ? bell((x - r + 0.026) / 0.051) : 0.76 + 0.37 * f;
      const roll = amount * metal;
      const height =
        i === 2 ? depth * 0.039 + (0.051 + salt.lift) * arc * amount : h + roll * (0.023 + salt.lift) * sin(f * pi);
      const z = side * height + arc * amount * 0.028 * cos(17 * y);
      const rim = i === 2 ? salt.rim + 0.5 * bell((f - 0.22) / 0.092) : 0.63 * salt.rim;
      return [[x, y, z], nacre(d0 > 0.854 ? edgeGold : hue, roll * 1.5, 0.37 + salt.wet, rim, x + 71 * y)];
    },
  });
}

export function crestProof(o, d) {
  const openings = [];
  if (d >= 3) openings.push(['z', 1.192, -0.466, -0.374, -0.282, -0.211]);
  if (d === 4) openings.push(['z', 1.177, 0.238, 0.311, 0.37, 0.463], ['z', 0.758, -0.349, -0.279, -0.151, -0.044]);
  record(o, 'keen', openings, d >= 3 ? [] : [[-0.571, 1.034, -0.127, d === 1 ? -0.47 : -0.5, 1.21, 0.143]]);
  o.carving.materials.push('cast', 'bronzed', 'steel');
}
// Horizontal bill coordinates are rotated a quarter turn at the eye. Its
// underside and distal hook retain the original clearance for withdrawal.
export function beak(o, d, bill) {
  function bands(y) {
    const [a, b] = profile(bill, y);
    const h = d === 1 ? 0.042 * bell((y - 0.114) / 0.067) : tear(y, -0.081, 0.386, 0.93) * [0, 0, 0.078, 0.209, 0.247][d];
    const gap = d >= 3 ? tear(y, 0.043, 0.273, 0.81) * (d === 4 ? 0.143 : 0.112) : 0;
    const fold = b + h * 0.334;
    return [
      [a, fold - gap * 0.45],
      [fold + gap * 0.55, b + h],
    ];
  }
  parted(o, {
    material: 'steel',
    rows: cuts(-0.087, 0.482, 55),
    bands,
    at(y, x, side, i, f, spans) {
      const [a, b, spine, t] = profile(bill, y);
      const outer = spans[1][1],
        lift = outer - b;
      const original = x < spine ? (x - a) / (spine - a) : (b - x) / (b - spine);
      const h = t * (0.048 + 0.94 * clamp(original) ** 0.717);
      const p = i ? (1 - f) * (outer - spans[1][0]) : Math.abs(spans[0][1] - x);
      const lip = curl(p, y, 0.062);
      const age = clamp(lift / 0.047) * smooth(b - 0.123, b, x);
      const height = i
        ? 0.006 + sin(pi * f * 0.88 + 0.14) * clamp(lift / 0.055) * (0.047 + lip.lift)
        : h + age * (0.017 + 0.026 * bell(p / 0.044) + lip.lift);
      const skin = side * height + 0.022 * age * sin(23 * y + f) * sin(pi * f);
      const color = original < 0.29 ? silver : tempered(x, y, t);
      return [[x, y, skin], nacre(color, age, 0.47 + lip.wet, 0.17 + lip.rim, y * 96 + x * 17)];
    },
  });
}
export function cheek(o, d, socket) {
  const openings = [];
  if (d >= 3) openings.push(['z', 1.377, -0.296, -0.216, -0.146, -0.048]);
  if (d === 4) openings.push(['z', 1.062, -0.02, 0.051, 0.109, 0.184]);
  record(o, 'steel', openings, d >= 3 ? [] : [[-0.229, d === 1 ? 1.34 : 1.362, -0.08, -0.16, 1.418, 0.093]]);
  o.carving.materials.push('keen', 'cast');
  if (d === 1) {
    o.lathe(socket, tempered, 'steel');
    return;
  }
  const roll = (y) => tear(y, 0.868, 1.286, 0.832);
  const bands = (y) => {
    const [r] = profile(socket, y);
    const upper = r + roll(y) * (d === 4 ? 0.149 : d === 3 ? 0.082 : 0.047);
    const mid = upper * 0.399 + 0.026 * sin(16 * y);
    const split = d === 4 ? tear(y, 0.95, 1.139, 0.721) * 0.062 : 0;
    return [
      [-r, mid - split],
      [mid + split, upper],
    ];
  };
  parted(o, {
    material: 'steel',
    rows: cuts(0.859, 1.292, 44),
    bands,
    at(y, x, side, i, f, spans) {
      const [r] = profile(socket, y);
      // This last rim point is sampled at exactly the original quarter turn.
      if (y === 1.292 && x === r) return [[x, y, r * cos(pi / 2)], silver];
      const right = spans[1][1];
      const age = roll(y) * smooth(-r, 0.017, x);
      const shell = curl((i ? 1 - f : f) * (spans[i][1] - spans[i][0]), y, 0.073);
      const q = clamp((x + r) / (right + r));
      const bulge = sin(pi * q) ** 0.54 * r * (1 - 0.49 * age);
      const raised = 0.029 * bell((f - 0.61 - 0.17 * sin(y * 22)) / 0.14);
      const h = bulge + age * (shell.lift + raised);
      const z = side * h + 0.048 * age * sin(14 * y + 4 * f) * sin(pi * f);
      return [
        [x, y, z],
        nacre(tempered(x, y, z), age * 1.76, 0.46 + shell.wet, shell.rim + (0.62 * raised) / 0.029, x * 41 + y),
      ];
    },
  });
}
