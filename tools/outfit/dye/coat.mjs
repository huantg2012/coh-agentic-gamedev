// Workshop coordinates in millimetres, measured from the belt. +X is the
// keeper's left side. Locations passed to the weight callbacks are in metres.
import { CatmullRomCurve3, Triangle, Vector3 } from 'three';
import { cos, sin, pi, tau, sample, lerp } from '../sculpt.mjs';
import { rib, spine, pit } from './fold.mjs';

const zero = [0, 0, 0];
const ease = x => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
const angle = a => Math.atan2(sin(a), cos(a));

export default function sculpt(o, id, d) {
  o.scope([0, 1, 0], zero, .001, () => {
    const mantle = o.parts.findIndex(({ g }) => g.userData.tailored?.u === 84);
    if (mantle !== -1) fitLining(o, mantle);
    else fitShortCoat(o);
    if (id === 'coat_pilot') pockets(o, d);
    if (id === 'coat_sail') quilting(o, d, mantle);
    if (id === 'coat_diver') corselet(o, d);
    if (id === 'coat_pearl') nacre(o, d, mantle);
    if (id === 'coat_shoulder') lames(o, d);
    if (id === 'coat_frame') reservoir(o, d);
  }, 'torso');
}

// Bind fittings to the trunk even when their flared edge is closer to a
// raised sleeve. The unmodified lining retains the keeper's authored weights.
function trunk(x, y) {
  if (y < 1.105) {
    const s = ease((y - .998) / .107);
    return { pelvis: 1 - s, spine: s };
  }
  if (y < 1.232) {
    const s = ease((y - 1.105) / .127);
    return { spine: 1 - s, ribs: s };
  }
  const s = ease((y - 1.232) / .119);
  return { ribs: 1 - s, chest: s };
}

// A continuous bias through the clavicle keeps the pleats from tearing off
// when an upper arm rotates forwards. The inner edge rests on the chest.
function shoulder(x, y) {
  const side = x < 0 ? 'R' : 'L';
  const w = ease((Math.abs(x) - .114) / .26);
  const arm = w * (.885 - .292 * ease((y - 1.33) / .18));
  const clavicle = Math.min(1 - arm, w * (.11 + .27 * ease((y - 1.318) / .182)) + .65 * w * (1 - w));
  return { chest: 1 - arm - clavicle, ['clavicle.' + side]: clavicle, ['upper_arm.' + side]: arm };
}

function bend(o, parts, edit) {
  const from = o.matrix.clone().invert(), point = new Vector3();
  for (const { g } of parts) {
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(from);
      edit(point, i, g);
      point.applyMatrix4(o.matrix);
      pos.setXYZ(i, point.x, point.y, point.z);
    }
    g.computeVertexNormals();
    g.boundingBox = null;
  }
}

function fitLining(o, mantle) {
  for (const p of o.parts.slice(0, mantle)) {
    const { u, v } = p.g.userData.tailored ?? {};
    if (u === 30 && v === 4 && String(p.joint).startsWith('forearm.')) {
      // Turn the original sleeve's two open ends under. The cuff has the
      // same five rings and the same rigid forearm joint in the close view.
      const pos = p.g.attributes.position;
      for (const j of [0, 4]) {
        const middle = new Vector3();
        for (let i = 0; i < u; i++) middle.add(new Vector3().fromBufferAttribute(pos, j * (u + 1) + i));
        middle.divideScalar(u);
        for (let i = 0; i <= u; i++) {
          const index = j * (u + 1) + i;
          const q = new Vector3().fromBufferAttribute(pos, index).lerp(middle, j ? .23 : .27);
          pos.setXYZ(index, q.x, q.y, q.z);
        }
      }
      p.g.computeVertexNormals();
    }
    if (u === 10 && v === 4) {
      // The skirt guards have two tuck points under the top row of rivets.
      bend(o, [p], (point, i) => {
        if (i === 23 || i === 31) { point.x *= .958; point.z *= .946; }
      });
    }
  }
  const waist = o.parts.findIndex(p => p.g.type === 'RoundedBoxGeometry' && p.joint === 'pelvis');
  if (waist >= 0) bend(o, o.parts.slice(waist + 4, waist + 6), p => { p.x -= 3.6; p.z += 1.5; });
  const belt = o.parts.findIndex(p => p.g.userData.tailored?.u === 48 && p.joint === 'pelvis');
  if (belt < 0 || o.parts[belt + 28].g.type !== 'TorusGeometry') throw Error('腰带扣件已改版');
  const expand = p => { p.x *= 1.035; p.z = 18 + (p.z - 18) * 1.051; };
  bend(o, [o.parts[belt]], (p, i) => {
    if (i >= 49 && i < 147) expand(p);
  });
  bend(o, o.parts.slice(belt + 1, belt + 29), expand);
  // Drape the hip chain over the pleats. It follows the moving front panel
  // towards the middle of its loop, then returns to two fixed belt anchors.
  const sway = (x, y) => {
    const w = ease((.992 - y) / .194);
    return { pelvis: 1 - w, 'skirt.front.R': w };
  };
  const start = waist < 0 ? belt + 29 : waist + 7;
  const chain = t => {
    const k = .045 + .175 * sin(pi * t) + .012 * t;
    return new Vector3((-140 - 86 * t) * k + 14 * t ** 5, 56 * t ** 6, (157 - 94 * t + 16 * sin(pi * t)) * k);
  };
  for (let j = 0; j < 15; j++) {
    const link = o.parts[start + j], move = chain(j / 14);
    bend(o, [link], p => p.add(move));
    link.joint = sway;
  }
  const shaft = o.parts[start + 15], { path, tubularSegments, radialSegments } = shaft.g.parameters;
  bend(o, [shaft], (p, i) => {
    const v = path.getPointAt(Math.floor(i / (radialSegments + 1)) / tubularSegments);
    p.add(chain((-140 - v.x * 1000) / 86));
  });
  shaft.joint = sway;
  const cord = o.parts[start + 16];
  bend(o, [cord], p => {
    p.x -= 5;
    p.z += 8 + 13 * ease((-p.y - 8) / 122);
  });
  cord.joint = sway;
  const pendant = o.parts.slice(start + 17, start + (waist < 0 ? 27 : 28));
  bend(o, pendant, p => { p.x -= 5; p.z += 21; });
  for (const p of pendant) p.joint = sway(0, .87);
}

// Roll the leather flap itself into the upper lip, and let the buckle slide
// down its tongue. The well has a dark floor and a continuous return inside.
function pocket(o, parts, d, k) {
  const [box, lid, seam, tongue, buckle, bar, stud] = parts;
  const open = d === 4 || (d === 3 && (k === 1 || k === 2));
  bend(o, [box], p => { p.z -= p.z < 28 ? 6 : open ? 8 : 0; });
  if (!open) {
    bend(o, [buckle, bar], p => { p.z -= 3.5; });
    if (k !== 2) return;
    pit(o, [-13, -5, 61], [-.07, -.43, .89], 17, .86);
    if (d === 1) {
      rib(o, [[-48, -5, 57], [-29, -7, 60], [-10, -3, 65], [17, -8, 59], [32, -7, 57]],
        [.5, 10, 16, 8, .4], { roll: -.74 });
      return;
    }
    bend(o, [seam], p => { p.z += 14 * (1 - (p.x / 50) ** 2); });
    rib(o, [[-49, -14, 45], [-47, 3, 60], [-26, 15, 86], [2, 18, 107],
      [32, 12, 89], [54, -7, 58], [47, -22, 40]],
      [.5, 11, 18, 22, 18, 11, .6], { up: [0, .48, .87], roll: 1.04, steps: 27 });
    spine(o, [[-49, 12, 56], [-31, 24, 73], [-9, 24, 86], [17, 17, 85], [46, -9, 63]],
      [.5, 8, 10, 9, .6], { up: [0, .55, .82] });
    return;
  }
  const lift = [38, 49, 54, 41][k] + (d === 4 ? 9 : 0);
  bend(o, [lid, seam, stud], p => {
    const f = 1 - (p.x / 55) ** 2, hinge = (53 - p.y) / 63, front = p.z - 53;
    p.z = 43 + hinge * (31 + .45 * lift * f) + .49 * front;
    p.y = 49 - 34 * hinge + 21 * hinge * f + .73 * front;
  });
  bend(o, [tongue, buckle, bar], p => {
    p.y = -39 + (p.y + 12) * .47;
    p.z = 41 + .87 * (p.z - 54);
  });
  bend(o, [buckle, bar], p => { p.z -= 3; });
  const profile = [
    [1, 0, 0x45291d], [1.1, .22, 0x75513a], [1.18, .51, 0x6f795d],
    [1.16, .68, 0x254339], [1.13, .86, 0x9c865b], [1.08, .99, 0xedc88b],
    [1, 1, 0x765337], [.95, .88, 0x16312b], [.83, .77, 0x3d786d],
    [.78, .57, 0x24473d], [.81, .25, 0x102121], [.74, .04, 0x151816],
    [.45, .038, 0x1a1914], [.17, .02, 0x231913], [0, .01, 0x1b1612],
  ];
  o.patch(32, profile.length - 1, (u, v, i, j) => {
    const a = tau * u, [r, f] = profile[j], x = r * cos(a), y = r * sin(a);
    const flare = lift * (1 + .28 * y + .06 * sin(5 * a + k));
    return [x * 45, 27 * y - 9 * x * x + 2 * sin(a * 3) + k - 1,
      47 + f * flare - 5 * x * x];
  }, (x, y, z, i) => profile[Math.floor(i / 33)][2], o.shellMaterial, false, true);
  rib(o, [[-47, -24, 43], [-57, 4, 67], [-39, 24, 48 + lift], [-6, 37, 48 + lift * 1.26],
    [25, 34, 49 + lift * 1.17], [48, 12, 45 + lift * .85], [54, -12, 61], [43, -31, 39]],
    [.4, 13, 15, 16, 15, 13, 10, .4], { up: [0, .5, .87], roll: .94, steps: 33 });
  rib(o, [[-51, 3, 55], [-43, 28, 64], [-24, 42, 82], [4, 43, 90], [28, 48, 70],
    [49, 38, 54], [51, 22, 32]], [.4, 9, 13, 14, 15, 9, .6], { up: [0, .73, .68], roll: -.83 });
  spine(o, [[-51, -14, 47], [-36, -33, 57 + lift * .33], [-6, -32, 43 + lift * .84],
    [27, -33, 41 + lift * .73], [46, -21, 62], [48, -8, 47]],
    [.3, 8, 12, 9, 8, .3], { up: [0, -.62, .79], roll: -.76 });
}

function pockets(o, d) {
  const start = o.parts.findIndex(p => p.g.userData.tailored?.v === 38);
  const first = o.parts.length - 28;
  if (start < 0 || o.parts[first].g.type !== 'RoundedBoxGeometry') throw Error('胸带及皮匣已改版');
  for (const p of o.parts.slice(start, first)) p.joint = trunk;
  const path = [[-154, 30, 168], [-86, 139, 193], [44, 252, 273], [147, 394, 227],
    [194, 471, 127], [190, 485, -28], [159, 389, -133]];
  for (let k = 0; k < 4; k++) {
    const anchor = sample(path, .105 + k * .129);
    const parts = o.parts.slice(first + k * 7, first + k * 7 + 7);
    // Each case is rigid. Only the strap bends between its attachment points.
    const lock = trunk(0, 1 + anchor[1] * .001);
    for (const p of parts) p.joint = lock;
    o.scope(anchor, [-.14, lerp(-.31, .41, k / 3), -.69], 1, () => pocket(o, parts, d, k), lock);
  }
  if (d < 4) return;
  o.joint = trunk;
  rib(o, [[123, 407, 252], [140, 438, 254], [150, 469, 220], [164, 491, 158],
    [175, 504, 83], [184, 494, 6], [187, 465, -66]],
    [1, 14, 18, 21, 20, 14, 1], { up: t => [.52, .5 + .5 * t, .8 - t], roll: .9 });
  rib(o, [[211, 401, 244], [222, 426, 214], [219, 462, 159], [211, 478, 87],
    [212, 469, -5]], [1, 13, 19, 16, 1], { up: [.8, .58, .23], roll: -.84 });
  spine(o, [[-170, 62, 211], [-148, 63, 245], [-103, 59, 258], [-75, 79, 233], [-64, 89, 199]],
    [.5, 10, 14, 12, .5], { up: [-.4, -.3, .83] });
}

// Sample the existing panel rather than fitting a second, nearly coincident
// cloak. Angle follows the warp. v runs from the bound hem to the collar.
function panel(o, g) {
  const { u, v } = g.userData.tailored, from = o.matrix.clone().invert();
  const grid = Array.from({ length: g.attributes.position.count },
    (_, i) => new Vector3().fromBufferAttribute(g.attributes.position, i).applyMatrix4(from));
  return (a, level, radius = 0, lift = 0) => {
    const x = ((a / tau) % 1 + 1) % 1 * u, y = Math.min(1, Math.max(0, level)) * v;
    const i = Math.floor(x), j = Math.min(v - 1, Math.floor(y)), k = j * (u + 1) + i;
    const p = grid[k].clone().lerp(grid[k + 1], x - i);
    p.lerp(grid[k + u + 1].clone().lerp(grid[k + u + 2], x - i), y - j);
    return [p.x + radius * sin(a), p.y + lift, p.z + radius * cos(a)];
  };
}

// The same diamond is cut through the under-mantle, the padded top cloth
// and both families of welt cords. All apertures are in the cloak itself.
function unquilt(o, m, cuts) {
  const through = (a, v) => cuts.some(([centre, level, w, h]) =>
    Math.abs(angle(a - centre) / w) + Math.abs((v - level) / h) < 1);
  const cut = (g, at) => {
    const { array } = g.index, kept = [];
    for (let i = 0; i < array.length; i += 3) {
      const a = array[i], b = array[i + 1], c = array[i + 2];
      if (!through(...at(a, b, c))) kept.push(a, b, c);
    }
    if (!kept.length) throw Error('裁开的绗线没有留出缝脚');
    g.setIndex(kept);
  };
  for (const i of [0, 3]) {
    const g = o.parts[m + i].g, { u, v } = g.userData.tailored;
    const x = k => k % (u + 1), y = k => Math.floor(k / (u + 1));
    cut(g, (a, b, c) => {
      const t = (y(a) + y(b) + y(c)) / (v * 3);
      return [tau * (x(a) + x(b) + x(c)) / (u * 3), i ? .24 + .759 * t : t];
    });
  }
  for (let i = 0; i < 52; i++) {
    const { g } = o.parts[m + 4 + i], { radialSegments, tubularSegments } = g.parameters;
    const length = k => Math.floor(k / (radialSegments + 1)) / tubularSegments;
    cut(g, (a, b, c) => {
      const t = (length(a) + length(b) + length(c)) / 3;
      return [i % 26 * tau / 26 + (i < 26 ? -.91 : .91) * t, .231 + .75 * t];
    });
  }
}

function diamond(o, point, [centre, level, w, h, rise]) {
  const shape = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]];
  const profile = [
    [1.23, 7, 0x4d3426], [1.18, 25, 0x95734b], [1.07, 24, 0x3a3029],
    [.99, 32, 0x396860], [.94, rise, 0x709c83], [.88, rise + 4, 0xd8b77f],
    [.81, rise + 7, 0xffe0b0], [.76, rise, 0x593f2b], [.72, rise * .69, 0x153935],
    [.7, 8, 0x203d3b], [.78, -7, 0x113532], [.98, -9, 0x1c241f],
    [1.16, -4, 0x3c2b22], [1.23, 7, 0x4d3426],
  ];
  o.patch(32, profile.length - 1, (u, v, i, j) => {
    const [x, y] = sample(shape, u), [r, z] = profile[j];
    const scallop = 1 + .083 * (1 - cos(4 * tau * u));
    const t = r * scallop, lift = z * (1 + .13 * sin(tau * u * 3) + .044 * sin(tau * u * 9));
    return point(centre + x * t * w, level + y * t * h, lift, lift * .39);
  }, (x, y, z, i) => profile[Math.floor(i / 33)][2], o.shellMaterial, false, true);
}

function quilting(o, d, m) {
  if (o.parts[m + 3]?.g.userData.tailored?.u !== 162) throw Error('绗缝披肩的裁片已变');
  const point = panel(o, o.parts[m].g);
  for (const p of o.parts.slice(m, m + 105)) p.joint = shoulder;
  o.joint = shoulder;
  // Seat the two back buttons astride the leather binding.
  bend(o, [o.parts[m + 81], o.parts[m + 83]], p => { p.z += 6; });
  const normal = (t, p) => [p.x / 347, .52, p.z / 211];
  if (d <= 2) {
    pit(o, point(-.876, .57, 18), [-.7, .42, .68], 21, .87);
    rib(o, [[-.69, .51, 12], [-.78, .59, 22], [-.88, .62, 29], [-.96, .55, 21], [-1.07, .48, 12]]
      .map(args => point(...args)), [1, 13, 19, 12, .6], { up: normal, roll: .89 });
  }
  if (d === 1) return;
  const full = d === 4;
  const cuts = [];
  if (d >= 3) {
    for (const s of full ? [-1, 1] : [-1]) {
      cuts.push([s * .807, .567, .39, .306, 58], [s * 1.586, .577, .319, .248, 44]);
      if (full) cuts.push([s * 2.343, .54, .357, .294, 52]);
    }
    if (full) cuts.push([pi, .66, .317, .217, 45]);
    unquilt(o, m, cuts);
    for (const cut of cuts) diamond(o, point, cut);
    if (full) {
      // Route the shoulder buckle inside the left aperture, along its welt.
      const start = o.parts.findIndex(p => p.g.userData.tailored?.v === 38);
      if (start < 0) throw Error('绗缝外套的斜带已变');
      const straps = o.parts.slice(start, start + 73);
      bend(o, straps, p => {
        const f = ease((p.y - 174) / 151) * ease((483 - p.y) / 64) * ease((p.z + 8) / 149);
        p.x -= 46 * f;
        p.z += 17 * f;
      });
      for (const p of straps) p.joint = (x, y) => y > 1.31 ? shoulder(x, y) : trunk(x, y);
    }
  }
  for (const s of full ? [-1, 1] : [-1]) {
    const run = (path, widths, roll, fine = false) => {
      const pts = path.map(([a, ...params]) => point(s * a, ...params));
      (fine ? spine : rib)(o, pts, widths, { up: normal, roll: s * roll, steps: pts.length * 4 });
    };
    if (d === 2) {
      run([[.32, .48, 11], [.53, .43, 37], [.7, .53, 63, 9], [.872, .69, 68, 16],
        [1.08, .49, 60, 13], [1.27, .353, 42], [1.47, .32, 11]],
        [.4, 17, 26, 28, 25, 15, .6], -.86);
      run([[.55, .39, 14], [.69, .4, 46], [.84, .49, 55], [.92, .559, 46], [1.13, .4, 12]],
        [.4, 14, 20, 17, .5], .83, true);
      run([[.86, .68, 15], [1.09, .54, 41], [1.29, .62, 46, 8],
        [1.48, .72, 37], [1.64, .55, 17]], [.4, 12, 18, 14, .3], -.85);
      return;
    }
    // Two zig-zag hems open apart over the upper arm. Each return rests
    // on a welt, keeping the underarm clear throughout the lantern lift.
    run([[.055, .69, 9], [.22, .55, 47, 9], [.39, .51, 71, 14],
      [.59, .705, 82, 13], [.84, .88, 71, 32], [1.048, .722, 77, 16],
      [1.21, .56, 90], [1.4, .386, 81], [1.56, .32, 55], [1.59, .38, 19]],
      [.6, 17, 26, 29, 28, 31, 32, 27, 14, .6], .91);
    run([[.18, .41, 14], [.4, .485, 62], [.609, .34, 69, 7], [.825, .232, 86, -5],
      [1.01, .313, 91, 4], [1.17, .511, 80], [1.29, .629, 86, 11],
      [1.527, .807, 71, 29], [1.76, .757, 38, 19], [1.843, .58, 10]],
      [.6, 19, 31, 28, 29, 26, 32, 26, 15, .5], -.98);
    run([[.36, .095, 3], [.51, .204, 30], [.664, .232, 52], [.835, .134, 69, -15],
      [1.097, .19, 73], [1.316, .25, 66], [1.42, .21, 76, -28],
      [1.604, .106, 72, -28], [1.76, .19, 24], [1.79, .3, 11]],
      [.4, 14, 22, 21, 18, 28, 23, 12, 11, .4], 1.13);
    run([[.47, .88, 7], [.688, .89, 33, 22], [.852, .904, 72, 37],
      [1.087, .848, 50, 36], [1.297, .782, 37, 31], [1.516, .77, 13]],
      [1, 14, 17, 18, 16, .6], -.77, true);
    if (!full) continue;
    run([[1.332, .883, 9], [1.61, .866, 64, 21], [1.835, .641, 77, 13],
      [1.997, .477, 86], [2.216, .333, 85], [2.378, .241, 72, -9],
      [2.58, .35, 68], [2.738, .52, 61], [2.96, .64, 24], [pi, .721, 7]],
      [.4, 23, 28, 29, 31, 27, 28, 24, 19, .7], .78);
    run([[1.455, .26, 19], [1.756, .278, 71], [1.945, .477, 89],
      [2.106, .7, 78, 17], [2.34, .876, 68, 34], [2.566, .749, 69, 16],
      [2.763, .512, 76], [2.958, .441, 48], [pi, .41, 22]],
      [.7, 19, 32, 30, 28, 31, 28, 18, .6], -.87);
    run([[2.061, .09, 7], [2.27, .204, 42], [2.408, .153, 65, -8],
      [2.637, .255, 53], [2.796, .434, 65], [2.959, .367, 52],
      [pi, .279, 19]], [.4, 18, 23, 27, 24, 19, .3], 1.17);
    run([[2.61, .96, 2], [2.759, .725, 39, 24], [2.866, .662, 65], [3, .781, 62, 9],
      [pi, .888, 47, 8]], [.5, 14, 18, 15, 10], -.79, true);
  }
}

function plateZ(x, y) {
  const v = (y - 61) / 346;
  return 202 + 89 * sin(v * 2.43) - 71 * (x / (222 + 57 * v)) ** 2;
}

function vent(o, [cx, cy, w, h, depth, tilt]) {
  // A convex upper lip casts a shadow into the opening. The bottom folds
  // back into the underside of the leather bib, clear of the tunic behind it.
  const section = [
    [1.17, -.04, 0x3e271b], [1.21, .12, 0x8d6135], [1.18, .27, 0x5c422c],
    [1.1, .49, 0x254440], [1.09, .68, 0x4d7965], [1.13, .77, 0xb89c6a],
    [1.06, .92, 0x644328], [1.01, 1, 0xffd289], [.96, .95, 0xbf895a],
    [.91, .8, 0x224043], [.85, .69, 0x49917e], [.8, .45, 0x24544e],
    [.81, .21, 0x193e3a], [.77, .05, 0x152c2a], [.69, -.14, 0x142523],
    [.61, -.37, 0x112420], [.52, -.55, 0x10201e], [.56, -.67, 0x141d1b],
    [.67, -.58, 0x1a1c1c], [.84, -.27, 0x251e19],
    [1.08, -.18, 0x2f2923], [1.17, -.04, 0x3e271b],
  ];
  o.patch(40, section.length - 1, (u, v, i, j) => {
    const [r, f] = section[j], a = tau * u;
    const t = r * (1 + .025 * cos(5 * a + cy) + .013 * sin(11 * a + v));
    const dx = t * cos(a), dy = t * sin(a), x = cx + w * dx;
    const y = cy + h * dy * (1 - .18 * dx * dx) + tilt * dx + 8 * (1 - dx * dx);
    return [x, y, plateZ(x, y) + depth * f * (1 + .21 * dy - .12 * dx * dx + .039 * sin(a * 9))];
  }, (x, y, z, i) => section[Math.floor(i / 41)][2], o.shellMaterial, false, true);
}

function corselet(o, d) {
  const bib = o.parts.findIndex(p => p.g.userData.tailored?.u === 12 && p.g.userData.tailored.v === 18);
  if (bib < 0 || o.parts.length - bib !== 26) throw Error('胸板横扣已改版');
  for (const p of o.parts.slice(bib)) p.joint = trunk;
  o.joint = trunk;
  // Support the suspended bib from the collar and hook its bottom corners
  // over the belt. The three openings can flex above this pair of catches.
  for (const s of [-1, 1]) {
    const mirror = pts => pts.map(([x, ...yz]) => [s * x, ...yz]);
    o.line(mirror([[126, 382, 240], [123, 403, 249], [115, 423, 231],
      [102, 442, 191], [83, 459, 132], [76, 451, 96]]),
      [8, 12, 13, 13, 12, 9], 0x613d26, o.shellMaterial, 16, 9);
    o.line(mirror([[94, 91, 211], [93, 69, 192], [91, 53, 185], [91, 43, 173]]),
      [8, 11, 12, 7], 0x84633c, o.shellMaterial, 8, 8);
  }
  const face = { up: [-.18, .37, .9] };
  if (d <= 2) {
    pit(o, [-31, 239, 296], [-.11, .33, .97], 20, 1.31);
    rib(o, [[-89, 239, 276], [-61, 243, 291], [-31, 243, 300], [3, 236, 296], [32, 240, 289]],
      [.6, 11, 16, 11, .5], { ...face, roll: -.86 });
    if (d === 1) return;
    bend(o, [o.parts[bib + 14]], p => {
      const t = ease(1 - Math.abs(p.x + 41) / 84);
      p.y += 18 * t;
      p.z += 32 * t;
    });
    rib(o, [[61, 240, 287], [25, 247, 303], [-17, 264, 337], [-63, 258, 353],
      [-111, 233, 336], [-151, 211, 297], [-163, 199, 263], [-138, 198, 247]],
      [.6, 11, 19, 24, 21, 18, 9, .4], { ...face, roll: .91, steps: 32 });
    spine(o, [[-4, 292, 292], [-43, 286, 317], [-75, 262, 333], [-115, 236, 325], [-153, 205, 280]],
      [.4, 12, 15, 13, .5], { ...face, roll: -.93 });
    return;
  }
  const full = d === 4;
  const cuts = full
    ? [[1, 112, 61, 26, 52, 2], [-5, 213, 108, 48, 72, -6], [3, 328, 87, 43, 68, 7]]
    : [[-23, 229, 87, 46, 66, -8]];
  const leather = o.parts[bib].g, index = leather.index.array, kept = [];
  const pos = leather.attributes.position, point = i => new Vector3().fromBufferAttribute(pos, i);
  for (let j = 0; j < index.length; j += 3) {
    const a = index[j], b = index[j + 1], c = index[j + 2];
    const q = point(a).add(point(b)).add(point(c)).multiplyScalar(1000 / 3);
    const remove = cuts.some(([cx, cy, w, h, z, tilt]) => {
      const dx = (q.x - cx) / w, dy = (q.y - 1000 - cy - tilt * dx - 8 * (1 - dx * dx)) / h;
      return dx * dx + dy * dy < .98;
    });
    if (!remove) kept.push(a, b, c);
  }
  leather.setIndex(kept);
  if (full) {
    bend(o, [o.parts[bib + 2], o.parts[bib + 3]], p => { p.x *= 1.16; });
  }
  // Six neighbouring steel buckles are diverted around the cut edge. Their
  // end pins still sit in the original pair of vertical bronze stays.
  const levels = full ? [79, 162, 163, 276, 276, 395, 407] : [90, 139, 174, 172, 296, 337, 386];
  for (let i = 0; i < 7; i++) {
    const y = 61 + 346 * (.083 + i * .143), span = 111 + 28.5 * (.083 + i * .143);
    const mid = full ? 0 : -26;
    bend(o, [o.parts[bib + 5 + 3 * i]], p => {
      const t = 1 - ease((Math.abs(p.x - mid) / (span * .83 + Math.sign(mid - p.x) * mid) - .56) / .44);
      const old = plateZ(p.x, p.y);
      p.y += (levels[i] - y) * t;
      p.z += plateZ(p.x, p.y) - old + 5 * t;
    });
  }
  for (const cut of cuts) vent(o, cut);
  if (!full) {
    rib(o, [[99, 241, 274], [70, 265, 318], [33, 283, 346], [-21, 295, 371],
      [-81, 288, 366], [-139, 262, 337], [-184, 234, 298], [-200, 201, 245], [-165, 184, 212]],
      [.6, 18, 23, 24, 29, 26, 22, 15, 1], { ...face, roll: .85, steps: 39 });
    rib(o, [[88, 248, 273], [81, 214, 308], [49, 193, 322], [2, 179, 327],
      [-56, 175, 310], [-103, 186, 283], [-132, 216, 266], [-117, 240, 264]],
      [.5, 14, 21, 23, 24, 19, 15, .6], { up: [-.07, -.44, .91], roll: -1.13, steps: 32 });
    rib(o, [[-27, 368, 271], [-57, 332, 304], [-91, 301, 347], [-128, 278, 340],
      [-168, 274, 305], [-192, 291, 249], [-203, 288, 199]],
      [.5, 16, 20, 24, 24, 16, .4], { up: [-.65, .31, .78], roll: -.86 });
    spine(o, [[-3, 159, 252], [-57, 163, 278], [-95, 179, 285], [-137, 215, 275], [-169, 241, 288]],
      [.6, 12, 16, 13, .6], { ...face, roll: .82 });
    return;
  }
  // Three load-bearing waves. The upper pair turn into the roots of the
  // existing overlapping pauldrons without binding the arm to the chest.
  rib(o, [[-204, 277, 216], [-173, 324, 285], [-123, 336, 324], [-80, 373, 344],
    [-25, 390, 358], [32, 397, 352], [88, 378, 336], [129, 335, 315],
    [172, 319, 274], [196, 342, 211]],
    [.8, 16, 29, 26, 24, 24, 26, 29, 19, .8], { up: [0, .51, .86], roll: .94, steps: 44 });
  rib(o, [[-236, 186, 183], [-189, 188, 281], [-145, 220, 332], [-102, 259, 354],
    [-43, 278, 380], [8, 280, 386], [66, 259, 368], [124, 221, 345],
    [156, 204, 298], [182, 241, 248], [198, 290, 201]],
    [.4, 19, 29, 30, 25, 28, 30, 31, 26, 19, 1], { up: [0, .33, .94], roll: -1.1, steps: 46 });
  rib(o, [[-129, 123, 221], [-109, 136, 270], [-71, 154, 301], [-17, 166, 323],
    [31, 153, 310], [84, 127, 291], [125, 130, 258], [139, 161, 226], [126, 189, 211]],
    [1, 16, 22, 25, 23, 24, 21, 14, .6], { up: [0, -.39, .94], roll: 1.19, steps: 40 });
  for (const s of [-1, 1]) {
    const side = pts => pts.map(([x, y, z]) => [s * x, y, z]);
    const up = [.63 * s, .28, .76];
    rib(o, side([[49, 395, 269], [88, 419, 279], [113, 397, 315], [144, 368, 307],
      [181, 355, 288], [212, 375, 249], [225, 397, 177], [204, 408, 124]]),
      [.4, 13, 23, 27, 25, 21, 14, .3], { up: [.13 * s, .09, .98], roll: .84 * s, steps: 34 });
    rib(o, side([[51, 277, 346], [95, 279, 361], [140, 294, 332], [176, 289, 301],
      [207, 258, 265], [226, 219, 218], [213, 201, 192]]),
      [1, 16, 25, 31, 25, 14, .5], { up, roll: -1.1 * s });
    spine(o, side([[55, 397, 305], [65, 430, 267], [77, 436, 233],
      [109, 418, 212], [147, 400, 186]]), [.5, 12, 16, 14, 1], { up, roll: .85 * s });
    spine(o, side([[67, 121, 266], [89, 132, 277], [117, 154, 274], [139, 187, 285],
      [175, 221, 294]]), [.4, 13, 16, 13, .5], { up, roll: -1.09 * s });
  }
  rib(o, [[-110, 123, 205], [-89, 96, 233], [-51, 86, 252], [-5, 84, 265],
    [47, 86, 253], [88, 100, 237], [113, 117, 213]],
    [.5, 10, 14, 16, 14, 11, .6], { up: [0, -.41, .91], roll: .96 });
}

// A fluted valve spans two curved shell lips. Both surfaces are modelled.
// Taper the flutes at the hinge instead of stretching a texture across it.
function valve(o, front, back, normal, twist) {
  const curve = path => new CatmullRomCurve3(path.map(p => new Vector3(...p)));
  const a = curve(front), b = curve(back);
  const tones = [0x4f3728, 0x866949, 0xe0bd89, 0x414637, 0x21443d, 0x326d65, 0x476f64,
    0x2f584e, 0x22413d, 0x284941, 0x2f5d53, 0x926e47, 0x554533,
    0x382d25, 0x193430, 0x122624, 0x142d2d, 0x27433a, 0x4f3728];
  o.patch(18, 32, (s, t, i) => {
    const x = i > 12 ? 1 - (i - 12) / 6 : i / 12;
    const f = sin(t * pi), flute = sin(9 * pi * t + 1.3 * x + twist);
    const h = (i <= 12 ? 4 + 4 * flute : -3.5) * sin(x * pi);
    const p = a.getPointAt(t).lerp(b.getPointAt(t), x);
    const n = new Vector3(...normal).normalize();
    return p.addScaledVector(n, h + 15 * sin(x * pi) * f).toArray();
  }, (x, y, z, i) => tones[i % 19], o.shellMaterial, false, true);
  rib(o, front, [.6, 17, 25, 26, 24, 16, .5], { up: normal, roll: twist, steps: 31 });
  rib(o, back, [.4, 13, 17, 19, 13, .6], { up: normal, roll: -.74 * twist, steps: 29 });
}

function nacre(o, d, m) {
  const collar = o.parts.findIndex(p => p.g.userData.tailored?.u === 42 && p.joint === 'chest');
  if (collar - m !== 202) throw Error('叠鳞的数量已变');
  for (const p of o.parts.slice(m, collar)) p.joint = shoulder;
  // Refit the existing pendant pin and the single bead on its drop wire.
  o.joint = { pelvis: .17, 'skirt.front.R': .83 };
  o.line([[-143, -120, 239], [-143, -129, 248], [-143, -132, 261], [-143, -139, 265]],
    [5, 4, 5, 3], 0x9c7743, o.shellMaterial, 7, 7);
  o.line([[-145, -191, 275], [-145, -204, 270], [-145, -211, 249], [-145, -224, 227]],
    [4, 4, 4, 5], 0x947447, o.shellMaterial, 8, 7);
  o.joint = 'chest';
  for (const s of [-1, 1]) o.line([[s * 48, 407, 237], [s * 49, 432, 227],
    [s * 46, 457, 210], [s * 45, 473, 156], [s * 38, 474, 135]],
    [6, 6, 7, 6, 4], 0x8a6944, o.shellMaterial, 11, 8);
  o.joint = shoulder;
  if (d === 1) {
    rib(o, [[-46, 355, 231], [-64, 357, 249], [-87, 366, 256], [-105, 375, 244], [-122, 387, 214]],
      [.6, 13, 21, 14, .6], { up: [-.32, .31, .88], roll: -.69 });
    pit(o, [-87, 365, 254], [-.29, .37, .89], 21, 1.14);
    return;
  }
  // Bend each scale and its beading together, retaining the fixed hinge.
  const peel = (slot, lift, rise) => {
    const i = m + slot, row = o.parts[i];
    if (row.g.userData.tailored?.u !== 14) throw Error('未找到贝鳞 ' + slot);
    let end = i + 1;
    while (end < collar && !o.parts[end].g.userData.tailored) end++;
    row.g.computeBoundingBox();
    const hi = 1000 * row.g.boundingBox.max.y - 1000, height = 1000 * (row.g.boundingBox.max.y - row.g.boundingBox.min.y);
    bend(o, o.parts.slice(i, end), p => {
      const f = ease((hi - p.y) / height);
      p.z += Math.sign(p.z) * f * lift;
      p.x += f * p.x * .11;
      p.y += f * rise;
    });
  };
  peel(199, d === 2 ? 31 : 58, d === 2 ? 7 : 31);
  peel(197, d === 2 ? 18 : 33, 12);
  const right = [-.38, .28, .89];
  valve(o,
    [[-32, 388, 224], [-75, 340, 275], [-123, 343, 307], [-181, 368, 301],
      [-243, 366, 255], [-290, 328, 205], [-304, 285, 178], [-285, 274, 154]],
    [[-33, 400, 220], [-98, 381, 271], [-163, 408, 277], [-221, 411, 231],
      [-269, 384, 187], [-286, 327, 165], [-285, 274, 154]], right, -.93);
  rib(o, [[-38, 352, 234], [-77, 326, 265], [-135, 307, 289], [-183, 285, 278],
    [-224, 251, 258], [-244, 224, 221], [-228, 223, 204]],
    [.5, 17, 24, 25, 22, 14, .3], { up: right, roll: .92, steps: 31 });
  spine(o, [[-137, 379, 286], [-169, 401, 289], [-217, 400, 264], [-250, 379, 232], [-282, 330, 191]],
    [1, 13, 13, 9, .5], { up: right, roll: .74 });
  if (d === 2) return;
  peel(183, 44, 15);
  peel(185, 27, 8);
  // One tall crest clears the jaw. Its first opening runs behind the neck,
  // so the loop is visible over the shoulder in the turning animation.
  valve(o,
    [[-25, 397, 219], [-65, 363, 283], [-93, 391, 316], [-109, 444, 291],
      [-142, 501, 247], [-191, 539, 178], [-222, 532, 123], [-205, 498, 99]],
    [[-31, 413, 216], [-49, 409, 256], [-65, 450, 267], [-85, 511, 236],
      [-144, 551, 183], [-188, 548, 132], [-205, 498, 99]], right, .94);
  rib(o, [[-161, 411, 172], [-232, 445, 169], [-285, 456, 157], [-318, 417, 119],
    [-338, 374, 80], [-334, 336, 24], [-300, 314, -28]],
    [.6, 18, 23, 27, 26, 18, .6], { up: [-.89, .34, .39], roll: 1.23 });
  const rear = [-.42, .28, -.91];
  rib(o, [[-44, 381, -167], [-104, 416, -232], [-156, 469, -227], [-209, 482, -201],
    [-272, 455, -169], [-311, 401, -133], [-320, 341, -108], [-295, 303, -77]],
    [.5, 19, 27, 24, 31, 26, 17, .5], { up: rear, roll: -.86, steps: 36 });
  rib(o, [[-38, 383, -176], [-100, 403, -225], [-153, 363, -246], [-207, 331, -236],
    [-271, 329, -187], [-302, 351, -134], [-304, 378, -109], [-291, 396, -68]],
    [.5, 19, 27, 29, 24, 20, 13, .4], { up: rear, roll: .9, steps: 34 });
  spine(o, [[-33, 461, -126], [-70, 462, -181], [-116, 486, -207], [-175, 493, -212],
    [-238, 487, -190], [-278, 435, -168]], [1, 12, 16, 15, 12, .4], { up: rear, roll: -.92 });
  if (d < 4) return;
  peel(115, 43, 33);
  peel(162, 36, 24);
  peel(164, 23, 14);
  peel(181, 32, 27);
  peel(178, 39, 21);
  const left = [.42, .34, .83];
  valve(o,
    [[36, 405, 206], [77, 381, 278], [119, 368, 289], [179, 340, 278],
      [239, 332, 255], [273, 288, 219], [278, 246, 168]],
    [[48, 433, 202], [103, 429, 249], [137, 401, 257], [192, 397, 221],
      [246, 368, 205], [267, 311, 162], [278, 246, 168]], left, 1.03);
  rib(o, [[37, 407, 214], [81, 432, 255], [119, 501, 243], [162, 533, 194],
    [215, 524, 139], [251, 490, 141], [263, 441, 175], [242, 390, 195], [202, 363, 192]],
    [.4, 15, 25, 28, 29, 28, 24, 19, .6], { up: left, roll: -1.07, steps: 40 });
  rib(o, [[-183, 253, 232], [-164, 291, 299], [-110, 314, 320], [-12, 329, 334],
    [62, 313, 324], [137, 261, 292], [168, 198, 247], [166, 163, 217]],
    [1, 18, 28, 29, 31, 28, 19, .4], { up: [0, .42, .89], roll: -.96, steps: 34 });
  rib(o, [[-118, 75, 165], [-135, 135, 218], [-139, 214, 274], [-110, 274, 316],
    [-46, 311, 332], [29, 327, 319], [104, 314, 300], [157, 286, 264], [209, 238, 201]],
    [.3, 13, 24, 28, 29, 31, 27, 21, .4], { up: [0, .14, 1], roll: 1.17, steps: 38 });
  const nape = [.38, .28, -.91];
  valve(o,
    [[-201, 299, -171], [-154, 331, -235], [-86, 363, -241], [-13, 372, -267],
      [85, 358, -254], [145, 320, -234], [186, 272, -211], [203, 228, -171]],
    [[-171, 352, -172], [-99, 387, -224], [-27, 408, -239], [56, 419, -233],
      [132, 391, -243], [181, 338, -221], [203, 228, -171]], nape, -.96);
  rib(o, [[36, 393, -177], [79, 423, -232], [116, 478, -247], [169, 515, -220],
    [239, 523, -159], [282, 489, -128], [291, 434, -141], [280, 374, -128], [243, 307, -111]],
    [.6, 15, 23, 28, 29, 24, 25, 17, .5], { up: nape, roll: -.93, steps: 40 });
  rib(o, [[101, 452, -129], [142, 413, -175], [201, 388, -204], [266, 368, -188],
    [306, 326, -141], [328, 302, -82], [314, 308, -46]],
    [1, 17, 22, 23, 21, 11, .5], { up: nape, roll: .81 });
  rib(o, [[-175, 174, -124], [-142, 234, -214], [-84, 291, -247], [15, 323, -253],
    [102, 297, -243], [149, 252, -229], [179, 187, -185], [163, 147, -121]],
    [.6, 19, 21, 27, 25, 24, 15, .6], { up: [0, .43, -.86], roll: 1.18, steps: 36 });
}

// Stitches were laid out on the smooth pattern before triangulation. Seat
// both ends of each of them in their own cut panel, including the stitched
// armholes. The spatial index exists only during the offline study.
function stitchBed(panels) {
  const cells = new Map(), query = new Vector3();
  const cell = x => Math.floor(32 * x), key = (i, j, k) => (i * 128 + j) * 128 + k;
  for (const g of panels) {
    const { array } = g.index, pos = g.attributes.position;
    const points = Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i));
    for (let i = 0; i < array.length; i += 3) {
      const a = points[array[i]], b = points[array[i + 1]], c = points[array[i + 2]];
      const tri = new Triangle(a, b, c);
      const lo = a.clone().min(b).min(c).addScalar(-.014), hi = a.clone().max(b).max(c).addScalar(.014);
      for (let x = cell(lo.x); x <= cell(hi.x); x++) for (let y = cell(lo.y); y <= cell(hi.y); y++) {
        for (let z = cell(lo.z); z <= cell(hi.z); z++) {
          const address = key(x, y, z);
          if (!cells.has(address)) cells.set(address, []);
          cells.get(address).push(tri);
        }
      }
    }
  }
  return g => {
    const p = g.attributes.position;
    for (const start of [0, 5]) {
      const centre = new Vector3();
      for (let k = 0; k < 4; k++) centre.add(new Vector3().fromBufferAttribute(p, start + k));
      centre.divideScalar(4);
      const near = new Vector3(), candidates = cells.get(key(cell(centre.x), cell(centre.y), cell(centre.z)));
      let best = Infinity;
      for (const tri of candidates || []) {
        tri.closestPointToPoint(centre, query);
        const dist = centre.distanceToSquared(query);
        if (dist < best) { best = dist; near.copy(query); }
      }
      if (!Number.isFinite(best) || best < .0005 ** 2) continue;
      const delta = near.sub(centre).multiplyScalar(1 - .0005 / Math.sqrt(best));
      for (let k = start; k < start + 5; k++) {
        const target = new Vector3().fromBufferAttribute(p, k).add(delta);
        p.setXYZ(k, target.x, target.y, target.z);
      }
    }
    g.computeVertexNormals();
    g.boundingBox = null;
  };
}

function fitShortCoat(o) {
  let bed;
  for (let i = 0; i < o.parts.length; i++) {
    const p = o.parts[i], { g } = p;
    const { u, v } = g.userData.tailored ?? {};
    if (p.joint === 'torso') p.joint = trunk;
    if (u === 16 && v === 3) {
      // Storm coat's four overlapping chest tabs.
      bend(o, o.parts.slice(i, i + 10), q => { q.x *= .984; q.z -= 2.8; });
      bend(o, o.parts.slice(i + 7, i + 9), q => { q.z -= 2.3; });
      const from = o.matrix.clone().invert();
      o.scope(zero, zero, 1, () => {
        for (const k of [0, 16]) {
          const q = new Vector3().fromBufferAttribute(g.attributes.position, k + 17);
          const mid = q.lerp(new Vector3().fromBufferAttribute(g.attributes.position, k + 34), .5).applyMatrix4(from);
          o.line([[mid.x * .92, mid.y, mid.z - 23], mid.toArray()], 4, 0x7c5431, o.shellMaterial, 2, 7);
        }
      }, trunk);
    }
    if (u === 46 && v === 3) {
      // Fold the tips of both crossed shoulder straps through the seam.
      bend(o, [p], (q, j) => {
        if (j % 47 === 0 || j % 47 === 46) { q.x *= .86; q.z *= .86; }
      });
    }
    if (u === 48 && v === 5) {
      const s = p.joint === 'upper_arm.R' ? -1 : 1;
      o.scope([189 * s, 400, 0], [0, 0, .661 * s], 1, () => {
        bend(o, [p], (q, j) => {
          if (Math.floor(j / 49) === 2) { q.x *= .95; q.z *= .95; }
        });
      });
    }
    if (u === 73 && v === 5) {
      // Belt and harness buckles sit astride the two rows of stitching.
      bend(o, [p], (q, j) => {
        if (j < 74 || j >= 370) { q.x *= .931; q.z = (q.z - 18) * .93 + 18; }
      });
      bend(o, o.parts.slice(i + 161, i + 163), q => { q.z -= 5.1; });
    }
    if (u === 40 && v === 7) {
      // Draw the free ends into the waist belt. The same bias continues
      // through the upper buckles, without borrowing weights from the arms.
      bend(o, o.parts.slice(i, i + 109), q => {
        const f = ease((481 - q.y) / 91) * ease(q.z / 162);
        const cinch = f * (.067 + .055 * ease((155 - q.y) / 103));
        q.x *= 1 - cinch;
        q.z = 19 + (q.z - 19) * (1 - cinch);
      });
    }
    if (u && v) {
      // A sleeveless side consists of two panels that share one hem.
      if (u === 37 && v === 58 && o.parts[i + 37]?.g.userData.tailored?.u === 37) {
        bed = stitchBed([g, o.parts[i + 37].g]);
      } else if (u !== 37 || v !== 58) bed = null;
    }
    if (p.m === 'linen' && g.type === 'TubeGeometry' && g.attributes.position.count === 10) {
      if (!bed) {
        const panel = o.parts.slice(0, i).findLast(row => row.g.userData.tailored);
        bed = stitchBed([panel.g]);
      }
      bed(g);
    }
  }
  // Ease out the left hip over the keeper's swinging pouch. Carry the
  // stitched edge and harness with it, releasing the yoke above the belt.
  const hip = o.parts.filter(p => p.joint === trunk);
  const vest = o.parts[0].g.userData.tailored.u === 37;
  const pocket = a => ease((a - .31) / .72) * ease((1.75 - a) / .48);
  bend(o, hip, p => {
    const a = Math.atan2(p.x, p.z - 20);
    const w = pocket(a) * ease((181 - p.y) / 92);
    const lift = w * (57 - 24 * ease((4 - p.y) / 111));
    p.x += lift * sin(a);
    p.z += lift * cos(a);
    if (vest) p.y -= 37 * w * ease((-p.y - 2) / 60);
  });
  const drape = (x, y, z) => {
    if (y >= 1.083) return trunk(x, y);
    const w = pocket(Math.atan2(x, z - .02)) * ease((1.083 - y) / .094);
    const { pelvis, spine } = trunk(x, y);
    return { pelvis: pelvis * (1 - w), spine: spine * (1 - w), Satchel: w };
  };
  for (const p of hip) p.joint = drape;
}

function lames(o, d) {
  for (const s of [-1, 1]) {
    const arm = 'upper_arm.' + (s < 0 ? 'R' : 'L');
    const first = o.parts.findIndex(p => p.g.userData.tailored?.u === 41 && p.joint === arm);
    if (first < 0 || o.parts[first + 32]?.g.userData.tailored?.u !== 41) throw Error('三片叠甲已改版');
    o.scope([189 * s, 400, 0], [0, 0, .661 * s], 1, () => {
      // Each original metal plate has its own curved seat, rolled edges
      // and three rivets. Move those components as one, locked to the arm.
      for (let i = 0; i < 3; i++) {
        const start = first + 16 * i, plate = o.parts[start].g;
        const unfold = s < 0 && (d === 4 || (d >= 2 && i === 1));
        if (unfold) {
          const lift = d === 2 ? 23 : d === 3 ? 71 : [81, 105, 84][i];
          bend(o, o.parts.slice(start, start + 16), p => {
            const a = Math.max(0, Math.min(pi, Math.atan2(-p.x, p.z)));
            const h = 29 - 74 * i + 13.94 * cos(a) + 18 * Math.abs(cos(a)) ** 8;
            const curl = Math.max(0, sin(a)) ** .69;
            const bias = curl * (.88 + .28 * cos(a));
            p.x -= lift * bias;
            p.z += lift * bias * (.39 + .31 * cos(a));
            p.y = h + (p.y - h) * (1 - (d === 2 ? .23 : .79) * curl)
              + (d === 4 ? [46, 0, -36][i] : 13) * curl + lift * .28 * sin(2 * a);
          });
        }
        const mark = panel(o, plate);
        for (const t of [.052, .948]) {
          const [x, y, z] = mark(tau * t, .818);
          o.line([[x * .33, y - 5, z * .42], [x * .67, y + 1, z * .68], [x, y, z]],
            [8, 10, 7], 0x684528, o.shellMaterial, 5, 8);
        }
        if (s > 0 || (!unfold && !(i === 1 && d === 1))) continue;
        const along = (u, v, extra = 0, up = 0, ahead = 0) => {
          const [x, y, z] = mark(tau * u, v);
          return [x - extra * sin(u * pi), y + up, z + extra * cos(u * pi) + ahead];
        };
        const normal = (t, p) => [p.x / 186, .17, p.z / 159];
        if (d === 1) {
          pit(o, along(.151, .74, 5), [-.51, .01, .88], 21, .87);
          rib(o, [[.032, .715, 1], [.095, .858, 10], [.161, .81, 9],
            [.216, .685, 7], [.26, .604, 0]].map(args => along(...args)),
            [.4, 14, 18, 12, .4], { up: normal, roll: -.86 });
          continue;
        }
        const trace = (path, widths, roll, fine = false) =>
          (fine ? spine : rib)(o, path.map(args => along(...args)), widths,
            { up: normal, roll, steps: Math.max(19, path.length * 4) });
        if (d === 2) {
          trace([[.012, .811, -1], [.117, .766, 12, 1, 14], [.218, .77, 22, 3, 14],
            [.32, .91, 27, -9], [.425, .98, 34, -25], [.49, .97, 28, -44], [.537, .9, 6, -47]],
            [.5, 13, 19, 23, 21, 11, .4], .92);
          trace([[.026, .66, -1], [.179, .59, 9, 7, 7], [.285, .54, 12],
            [.402, .73, 21, -16], [.51, .91, 17, -39]], [.4, 11, 16, 15, .4], -.86, true);
          continue;
        }
        // The three primary lips have different forward offsets so that a
        // crescent of air stays visible between them in profile.
        const drift = [9, 22, 15][i];
        trace([[.011, .72, -3], [.082, .71, 13, 3, drift], [.189, .78, 27, 2, drift],
          [.296, .77, 31, -8, drift], [.398, .81, 29, -21, 17],
          [.474, .76, 36, -51, 11], [.537, .69, 29, -79, 5], [.599, .72, 9, -85, -4],
          [.64, .82, 3, -68, -7]], [.4, 14, 19, 24, 25, 19, 13, 7, .5], 1.07);
        trace([[.024, .67, -2], [.095, .44, 11, 8, 7], [.187, .21, 16, 5, drift],
          [.302, .056, 23, 5, 12], [.448, .081, 23, 9, 5], [.574, .057, 22, 11],
          [.735, .169, 17, 9], [.855, .387, 14], [.963, .638, -3]],
          [.4, 12, 16, 17, 18, 20, 17, 12, .4], -.87);
        trace([[.412, .52, 4], [.503, .67, 17, -13], [.597, .8, 28, -21],
          [.72, .91, 23, -14], [.827, .89, 14, -5], [.968, .746, -.2]],
          [.3, 13, 19, 18, 14, .6], -.95);
        trace([[.146, .49, 9], [.243, .47, 26, 1, 11], [.35, .51, 37, -3, 11],
          [.434, .58, 37, -26, 10], [.49, .67, 31, -45, 8]],
          [.5, 11, 14, 11, .5], .96, true);
      }
    }, arm);
  }
}

function reservoir(o, d) {
  const frame = o.parts.findIndex(p => p.g.userData.tailored?.u === 37 && p.g.userData.tailored.v === 8) - 1;
  if (frame < 0 || o.parts.length - frame !== 27) throw Error('背架横梁和储罐已改版');
  o.joint = 'chest';
  for (const i of [7, 12, 18, 23]) {
    bend(o, o.parts.slice(frame + i, frame + i + 3), p => { p.z += 3.4; });
  }
  // A low three-spoke handwheel around the existing hose connection. Keep
  // the centre open for the air line on the dressed character.
  o.scope([0, 448, -215], zero, 1, () => {
    o.ring([0, 0, 0], 12, 5, 0x9a683b, o.shellMaterial, [pi / 2, 0, 0], 20);
    o.ring([0, 10, 0], 27, 4.5, 0xc98e46, o.shellMaterial, [pi / 2, 0, 0], 25);
    for (let i = 0; i < 3; i++) {
      const a = i * tau / 3;
      o.line([[12 * sin(a), -6, 12 * cos(a)], [16 * sin(a), 5, 16 * cos(a)],
        [27 * sin(a), 10, 27 * cos(a)]], 4, 0xb47c3d, o.shellMaterial, 6, 7);
    }
  });
  const full = d === 4, left = { up: [.47, .06, -.88] };
  // Move the actual side tube outwards between its two fixed rivets.
  // The armscye, tank, valve and both shoulder straps remain in place.
  if (d >= 2) {
    bend(o, [o.parts[frame]], p => {
      if (p.x <= 0 && !full) return;
      const t = (p.y - 132) / 178, s = Math.sign(p.x);
      const bow = (t > 0 && t < 1 ? sin(pi * t) ** 2 : 0) * ease((Math.abs(p.x) - 102) / 55);
      p.x += s * bow * (d === 2 ? 11 : s < 0 ? 46 : 68);
      p.z -= bow * (d === 2 ? 26 : s < 0 ? 93 : 75);
    });
  }
  if (full) {
    for (const off of [5, 16]) {
      bend(o, [o.parts[frame + off]], p => {
        const x = p.x / 174, centre = Math.max(0, 1 - x * x);
        p.y += centre * (off === 16 ? -23 * cos(pi * x) : -48 * sin(pi * x));
        p.z -= 12 * centre;
      });
    }
  }
  if (d <= 2) {
    rib(o, [[125, 316, -317], [146, 316, -328], [161, 309, -335],
      [177, 296, -330], [183, 279, -308]],
      [.6, 11, 14, 12, .5], { ...left, roll: .71 });
    pit(o, [164, 311, -332], [.31, .05, -.95], 15, 1.07);
  }
  if (d === 1) return;
  if (d === 2) {
    rib(o, [[151, 395, -225], [191, 356, -268], [185, 310, -318],
      [198, 263, -350], [226, 225, -338], [227, 185, -302], [192, 155, -261], [174, 134, -241]],
      [.4, 11, 16, 22, 24, 22, 14, .6], { ...left, roll: 1.25, steps: 35 });
    rib(o, [[161, 310, -320], [166, 278, -328], [182, 237, -342],
      [209, 200, -332], [202, 166, -316], [176, 133, -308]],
      [.5, 13, 17, 19, 14, .4], { ...left, roll: -.9 });
    spine(o, [[192, 304, -319], [209, 280, -329], [236, 249, -315],
      [234, 214, -295], [203, 190, -249]], [.4, 10, 13, 12, .6], { ...left, roll: .78 });
    return;
  }
  // The first aperture runs from the upper left ferrule to the waist
  // anchor. A narrow inner branch bends back to the tank side of the tube.
  rib(o, [[150, 404, -222], [194, 359, -251], [206, 305, -303],
    [242, 274, -356], [279, 229, -360], [279, 178, -342], [240, 134, -315],
    [197, 110, -283], [163, 104, -239]],
    [.4, 15, 22, 26, 28, 25, 22, 18, 1], { ...left, roll: 1.06, steps: 40 });
  rib(o, [[144, 311, -316], [171, 294, -340], [175, 254, -353],
    [158, 215, -361], [149, 178, -350], [168, 137, -326], [186, 112, -272], [162, 88, -223]],
    [.6, 17, 24, 25, 24, 20, 16, .5], { ...left, roll: -.91, steps: 33 });
  rib(o, [[92, 308, -311], [140, 291, -341], [191, 309, -345], [232, 301, -357],
    [261, 272, -367], [288, 230, -365], [272, 195, -321], [250, 191, -284]],
    [.5, 15, 22, 23, 22, 19, 11, .6], { ...left, roll: .94, steps: 32 });
  spine(o, [[166, 145, -299], [202, 155, -326], [237, 188, -346],
    [263, 209, -361], [277, 253, -351], [250, 275, -347]],
    [.6, 12, 14, 13, 10, .6], { ...left, roll: -.83 });
  rib(o, [[184, 148, -207], [200, 146, -245], [243, 166, -282], [267, 209, -309],
    [251, 264, -278], [217, 293, -263], [172, 314, -206]],
    [.5, 17, 23, 22, 27, 17, .5], { up: [.85, 0, -.49], roll: 1.07 });
  if (!full) {
    rib(o, [[141, 411, -222], [175, 401, -244], [210, 372, -239], [232, 339, -243],
      [231, 304, -298], [201, 289, -326], [160, 307, -316]],
      [.5, 10, 18, 17, 21, 17, .4], { up: [.87, .15, -.51], roll: -.86 });
    return;
  }
  const back = { up: [0, .1, -1] };
  const right = { up: [-.57, .06, -.86] };
  // A swept upper rail cradles the valve on either side. The lower rail
  // passes in the opposite direction around the foot of the same tank.
  rib(o, [[-194, 297, -244], [-165, 329, -315], [-97, 326, -348],
    [-36, 293, -367], [16, 285, -373], [78, 307, -355],
    [122, 320, -339], [163, 315, -334], [190, 298, -303]],
    [.7, 18, 25, 23, 21, 26, 25, 17, .6], { ...back, roll: 1.05, steps: 42 });
  rib(o, [[-193, 122, -259], [-155, 146, -317], [-99, 179, -348],
    [-39, 165, -362], [12, 125, -363], [61, 94, -357], [128, 89, -337],
    [177, 125, -316], [195, 144, -265]],
    [.6, 17, 25, 24, 22, 24, 29, 18, .7], { ...back, roll: -1.23, steps: 41 });
  rib(o, [[-140, 28, -225], [-144, 57, -289], [-129, 103, -328], [-95, 148, -351],
    [-38, 163, -359], [29, 149, -352], [91, 172, -346], [142, 224, -338], [160, 275, -313]],
    [.6, 16, 23, 21, 23, 22, 27, 20, .7], { ...back, roll: .92, steps: 40 });
  rib(o, [[-151, 135, -319], [-169, 180, -339], [-151, 222, -359], [-104, 251, -365],
    [-46, 268, -353], [21, 285, -357], [66, 293, -341]],
    [.4, 18, 26, 23, 22, 14, .7], { ...back, roll: -.76 });
  rib(o, [[-116, 314, -308], [-150, 281, -335], [-198, 256, -364],
    [-234, 221, -354], [-259, 177, -334], [-253, 134, -298], [-219, 107, -266],
    [-172, 117, -221]], [.4, 18, 24, 24, 26, 24, 14, .6], { ...right, roll: -.94, steps: 37 });
  rib(o, [[-165, 117, -254], [-205, 148, -321], [-226, 212, -336], [-247, 265, -351],
    [-240, 315, -326], [-219, 335, -277], [-178, 306, -209]],
    [.4, 18, 25, 27, 25, 15, .6], { ...right, roll: 1.14 });
  for (const s of [-1, 1]) {
    const side = path => path.map(([x, y, z]) => [s * x, y, z]);
    const up = [.52 * s, .31, -.79];
    rib(o, side([[37, 418, -224], [78, 431, -272], [133, 417, -308],
      [181, 390, -331], [217, 359, -331], [242, 316, -317],
      [251, 274, -297], [219, 258, -255]]),
      [.5, 13, 23, 26, 27, 21, 15, .4], { up, roll: 1.17 * s, steps: 36 });
    rib(o, side([[47, 423, -227], [90, 415, -279], [123, 391, -319],
      [126, 350, -336], [103, 325, -347], [69, 304, -343], [24, 293, -313]]),
      [.6, 13, 19, 23, 19, 15, .4], { up, roll: -.87 * s });
    rib(o, side([[188, 137, -223], [207, 102, -281], [209, 69, -314], [184, 42, -326],
      [143, 34, -319], [105, 41, -280], [71, 25, -227]]),
      [.5, 14, 23, 25, 19, 14, .5], { up: [s * .65, -.32, -.64], roll: .96 * s });
    spine(o, side([[152, 402, -228], [182, 418, -249], [207, 398, -281],
      [229, 374, -307], [242, 322, -326]]), [.5, 13, 15, 13, .5], { up, roll: .84 * s });
  }
}
