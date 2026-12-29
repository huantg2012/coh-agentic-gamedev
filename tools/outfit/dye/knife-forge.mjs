/** Forge a closed blade around branching full-depth slits. There is no base
 * plate below the folds. The bright edges, stamped faces and inner returns
 * all use the same transverse sections in the cutting fixture. */
import assert from 'node:assert/strict';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { arc, lerp, sin, cos, pi, sides } from '../sculpt.mjs';
import { profile, bell, smooth, clamp } from '../arsenal/craft.mjs';

const ink = new Color(0x192b2e),
  salt = new Color(0xe6d2ac),
  deep = new Color(0x104341),
  pearl = new Color(0x82cbc0),
  brass = new Color(0xdeae65);

function pigment(value, x, y, z) {
  return new Color(typeof value === 'function' ? value(x, y, z) : value);
}

export function forge(o, grade, rows, stock, plate) {
  const boning = o.id === 'boning_knife',
    paired = o.id === 'dagger',
    solar = o.id === 'machete';
  const short = o.id === 'short_knife';
  const cuts = grade === 4 ? plate.lace : plate.seam;
  const [x0, y0, rx, ry, lift] = plate.pearl;
  const [lo, hi, roll] = plate.lip;
  const yBase = rows[0][0],
    yTip = rows.at(-1)[0];
  const heel = [
    [0.219, -0.069, 0.073, 0.012, 0.024],
    [0.236, -0.098, 0.097, 0.012, 0.025],
    [0.247, -0.107, 0.096, 0.012, 0.026],
    [0.341, -0.085, 0.089, 0.012, 0.026],
    rows[0],
  ];
  const levels = new Set(arc(stock.samples, (t) => lerp(yBase, yTip, t)));
  const add = (y) => {
    if (![...levels].some((t) => Math.abs(t - y) < 0.00001)) levels.add(y);
  };
  if (boning) {
    for (const [y] of heel) add(y);
    for (const t of arc(18, (t) => t * pi)) add(0.341 + 0.059 * cos(t));
  }
  if (grade === 1) {
    for (const t of arc(14, (u) => 2.6 * u - 1.3)) add(y0 + t * ry);
  } else {
    for (let i = 1; i < cuts.length; i++) {
      const a = cuts[i - 1][0],
        b = cuts[i][0];
      const n = Math.ceil((b - a) / (short || boning ? 0.018 : 0.023));
      for (const t of arc(n, (t) => lerp(a, b, t))) add(t);
    }
  }

  function section(y) {
    let [left, right, ridge, h] = profile(y < yBase ? heel : rows, y);
    for (const [centre, width, depth] of stock.chips ?? []) {
      const chip = depth * Math.max(0, 1 - Math.abs(y - centre) / width);
      if (depth > 0) left += chip;
      else right += chip;
    }
    // Preserve the exact coordinates used by the original forge and the
    // calibrated bevel. Only the blunt cheek and the upper forks move.
    left = lerp(ridge, left, 1);
    right = lerp(ridge, right, 1);
    const [drift, ...tracks] = profile(cuts, y);
    const end = grade === 4 ? cuts.at(-1)[0] : hi;
    const strength = grade === 1 ? 0 : smooth(lo - 0.025, lo + 0.107, y) * smooth(end, end - 0.144, y);
    const shift = drift * (grade === 1 ? 0 : grade === 2 ? 0.39 : 1);
    right += shift;
    if (paired && grade === 4) left -= shift * 0.58 * smooth(0.48, 0.562, y);
    const seams = [];
    const span = right - left;
    if (boning) {
      // Original tang aperture, at the same centre as the mother stock.
      const t = (y - 0.341) / 0.059;
      const radius = Math.abs(t) < 1 - 1e-7 ? 0.031 * Math.sqrt(1 - t * t) : 0;
      const x = lerp(0.006, lerp(left, right, 0.255), smooth(0.405, 0.488, y));
      seams.push({ x, radius, heel: true });
    }
    for (let j = 0; j < tracks.length; j += 2) {
      // A torn end rolls back into a rounded throat. The eclipse
      // keeps its sharper wedge and the fishbone folds have full cheeks.
      const ratio = tracks[j + 1];
      const radius =
        grade < 3 ? 0 : span * ratio * (1 + (solar ? 0.12 : boning ? 0.94 : 0.66) * smooth(0.135, 0, ratio));
      const x =
        grade === 1
          ? clamp(x0, lerp(left, right, boning ? 0.4 : 0.23), lerp(left, right, 0.944))
          : lerp(left, right, tracks[j]);
      seams.push({ x, radius });
    }
    const widths = [];
    let start = left;
    for (const seam of seams) {
      const end = seam.x - seam.radius;
      assert(end > start, o.id + ' 交叉的刀脊 ' + [y, start, end]);
      widths.push([start, end]);
      start = seam.x + seam.radius;
    }
    assert(start < right, o.id + ' 刀背消失 ' + y);
    widths.push([start, right]);
    return { left, right, ridge, h, y, seams, widths, strength };
  }

  function point(row, i, t, side) {
    const { left, right, ridge, h, y, seams, widths, strength } = row;
    const [a, b] = widths[i],
      x = t === 1 ? b : lerp(a, b, t);
    const atEdge = x === left || x === right;
    const angle = clamp(x < ridge ? (ridge - x) / (ridge - left || 1) : (x - ridge) / (right - ridge || 1));
    const blunt = stock.back && x >= ridge;
    const thin = stock.fuller === false ? 0.041 : 0.039;
    const bevel = 1 - stock.bevel;
    const heel = boning && y < yBase ? smooth(yBase, 0.395, y) : 0;
    const high = blunt
      ? angle < 0.894
        ? 1 - (0.202 * angle) / 0.894
        : lerp(0.798, 0.676, (angle - 0.894) / 0.106)
      : angle > bevel
        ? lerp(0.48, thin, (angle - bevel) / stock.bevel)
        : stock.fuller === false
          ? lerp(1, 0.46, angle / bevel)
          : profile(
              [
                [0, 1.033],
                [0.106, 1],
                [0.193, 0.812],
                [0.292, stock.hollow],
                [bevel, 0.48],
              ],
              angle,
            )[0];
    let z = h * lerp(high, 1, heel);
    let tint = pigment(angle > bevel && !blunt ? stock.edge : stock.field, x, y, z);
    if (angle < 0.13 && stock.fuller !== false) tint.lerp(pigment(stock.ridge, x, y, z), smooth(0.13, 0.04, angle));
    if (boning && y < 0.434) tint.lerp(new Color(0x918b80), heel * 0.83);
    if (atEdge && !heel) z = h * (x === right && stock.back ? 0.676 : thin);
    const flow = sin(14 * y + side * 1.17 + i * 0.3);
    for (const [j, s] of seams.entries()) {
      if (j !== i && j !== i - 1) continue;
      const sense = j === i ? -1 : 1;
      const dist = Math.abs(x - s.x) - s.radius;
      if (s.heel) {
        const k = smooth(0.083, 0.055, Math.abs(y - 0.341)) * bell(dist / 0.007);
        tint.lerp(salt, k * 0.78);
        z += 0.003 * k;
        continue;
      }
      if (grade === 1 || !strength || atEdge) continue;
      const width = Math.min(0.085, (b - a) * (i === 0 || i === widths.length - 1 ? 0.89 : 0.53));
      const u = dist / width;
      const raised = grade === 2 ? (side * sense === 1 ? 1 : 0.34) : 0.8 + 0.2 * sense * side * flow;
      const crest = 0.34 + 0.092 * flow + 0.053 * sin(29 * y + 2 * j);
      const vein = bell((u - crest) / 0.138);
      const strand = bell((u - 0.71 + 0.063 * flow) / 0.094);
      const lip = bell(u / 0.188);
      const undercut = bell((u - 0.17) / 0.125);
      const flare = grade === 2 ? 1 : 0.63 + 0.37 * smooth(0.002, 0.024, s.radius);
      const mass = strength * flare * smooth(0.001, 0.036, width) * Math.min(1, h / 0.017);
      const relief = 0.78 * vein + 0.32 * strand + 0.26 * bell((u - 0.52) / 0.46) - 0.146 * undercut;
      z += roll * mass * raised * relief;
      z *= 1 - 0.23 * lip * mass;
      const age = mass * smooth(1.57, 0.63, u);
      tint.lerp(ink, 0.93 * age);
      tint.lerp(deep, age * clamp(0.86 * undercut + 0.94 * lip));
      tint.lerp(pearl, age * clamp(0.41 * lip + 0.43 * undercut) * (0.78 + 0.2 * flow));
      tint.lerp(solar ? brass : salt, age * (0.84 * vein + 0.48 * strand) * (0.83 + 0.17 * cos(27 * y + side + j)));
    }
    if (grade === 1 && side === 1) {
      const v = (y - y0) / ry;
      const r = Math.hypot((x - x0) / rx + 0.22 * v, v);
      const milk = bell((r - 0.77) / 0.215),
        seed = bell(r / 0.66);
      z += lift * (0.83 * seed + 0.49 * milk);
      tint
        .lerp(ink, smooth(1.39, 0.96, r))
        .lerp(salt, milk)
        .lerp(pearl, clamp(1.5 * seed));
    }
    return { x, y, z: side * z, c: tint.getHex() };
  }

  const points = [],
    tints = [],
    uv = [],
    steel = [],
    keen = [];
  const put = ({ x, y, z, c }, u, v) => {
    points.push(x, y, z);
    uv.push(u, v);
    return tints.push(c) - 1;
  };
  const quad = (faces, l, r, p, q, reverse) => {
    if (reverse) faces.push(l, p, r, r, p, q);
    else faces.push(l, r, p, r, q, p);
  };
  const bridge = (a, b, reverse, faces) => {
    for (let j = 1; j < a.length; j++) quad(faces, a[j - 1], a[j], b[j - 1], b[j], reverse);
  };
  const stations = [...levels].sort((a, b) => a - b).map(section);
  const samples = [0, 0.063, 0.117, 0.188, 0.269, 0.368, 0.5, 0.632, 0.731, 0.812, 0.883, 0.937, 1];
  const grid = stations.map((row) => {
    const { seams, widths, y } = row;
    return sides.map((side) => {
      const ids = [];
      let prev,
        u = row.left;
      for (let i = 0; i < widths.length; i++) {
        const band = [];
        for (const t of samples) {
          if (i && !t && !seams[i - 1].radius) {
            band.push(ids.at(-1).at(-1));
            continue;
          }
          const p = point(row, i, t, side);
          // At a gap, cross only its projection. No texture spans the air.
          if (prev) u += !t ? p.x - prev.x : Math.hypot(p.x - prev.x, p.z - prev.z);
          band.push(put(p, u, y));
          prev = p;
        }
        ids.push(band);
      }
      return ids;
    });
  });

  for (let k = 1; k < stations.length; k++)
    for (let s = 0; s < 2; s++) {
      for (const [i, band] of grid[k][s].entries()) {
        const prior = grid[k - 1][s][i];
        for (let j = 1; j < band.length; j++) {
          const sharp = (!i && j === 1) || (!stock.back && i === grid[k][s].length - 1 && j === band.length - 1);
          quad(sharp ? keen : steel, prior[j - 1], prior[j], band[j - 1], band[j], !s);
        }
      }
    }
  // Each return has its own chart. The U direction follows the real depth
  // from face to face, while V measures travel along the wandering lip.
  for (const i of stations[0].widths.keys())
    for (const side of sides) {
      let last,
        length = 0,
        previous;
      const j = side < 0 ? i - 1 : i;
      for (const [k, row] of stations.entries()) {
        const seam = row.seams[j];
        const active = !seam || seam.radius > 0;
        if (!active && !previous?.active && !stations[k + 1]?.seams[j]?.radius) {
          previous = undefined;
          last = undefined;
          continue;
        }
        const [a, b] = grid[k].map((face) => face[i].at(side < 0 ? 0 : -1));
        const x = points[3 * a],
          y = row.y,
          back = points[3 * a + 2],
          front = points[3 * b + 2];
        if (previous) length += Math.hypot(x - previous.x, y - previous.y);
        const lining = seam && (!seam.heel || grade > 1);
        const c = lining
          ? deep
              .clone()
              .lerp(pearl, 0.26 + 0.2 * sin(22 * y + i))
              .getHex()
          : 0xa79983;
        const line = [back, front].map((z) => put({ x, y, z, c }, z, length));
        if (!seam && (k === 0 || k === stations.length - 1 || (boning && y === yBase && side < 0)))
          line.splice(1, 0, put({ x, y, z: 0, c }, 0, length));
        if (last && (active || previous.active)) {
          const dst = seam ? steel : keen;
          if (last.length === 2 && line.length === 2) bridge(last, line, side > 0, dst);
          else {
            // Split the wall where an edge midpoint is a calibrated contact.
            const [a, b, c] = last.length === 3 ? last : line;
            const [d, e] = last.length === 3 ? line : last;
            if (side > 0 === (last.length === 3)) dst.push(a, d, b, b, d, e, b, e, c);
            else dst.push(a, b, d, b, e, d, b, c, e);
          }
        }
        last = line;
        previous = { x, y, active };
      }
    }
  for (const k of [0, stations.length - 1]) {
    const cap = grid[k].map((face) =>
      face.map((band) =>
        band.map((id) => {
          const [x, y, z] = points.slice(3 * id, 3 * id + 3);
          return put({ x, y, z, c: tints[id] }, x, z);
        }),
      ),
    );
    for (const [i, path] of cap[0].entries()) {
      const mid = path.map((id) => {
        const [x, y] = points.slice(3 * id, 3 * id + 2);
        return put({ x, y, z: 0, c: tints[id] }, x, 0);
      });
      if (paired && k && i === 0) {
        // The very tip is calibrated on the inner end of its bevel.
        points[3 * mid[1]] = lerp(rows.at(-1)[3], rows.at(-1)[1], 1 - stock.bevel);
      }
      bridge(path, mid, !!k, steel);
      bridge(mid, cap[1][i], !!k, steel);
    }
  }

  // Preserve the material order and exact stock vertex coordinates. Each
  // material can simplify internally without opening the forged perimeter.
  const materials = stock.fuller === false || boning ? ['steel', 'keen'] : ['keen', 'steel'];
  for (const name of materials) {
    const indices = name === 'steel' ? steel : keen;
    const g = new BufferGeometry(),
      local = new Map();
    g.setIndex(
      indices.map((id) => {
        if (!local.has(id)) local.set(id, local.size);
        return local.get(id);
      }),
    );
    const ids = [...local.keys()];
    for (const [attribute, data, n] of [
      ['position', points, 3],
      ['uv', uv, 2],
    ]) {
      g.setAttribute(
        attribute,
        new Float32BufferAttribute(
          ids.flatMap((i) => data.slice(n * i, n * i + n)),
          n,
        ),
      );
    }
    g.userData.grainUV = true;
    o.add(g, (_x, _y, _z, k) => tints[ids[k]], name);
  }
  return materials;
}
