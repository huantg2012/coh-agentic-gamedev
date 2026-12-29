// Mask dimensions are in millimetres. The old patterns centre at the bridge
// of the nose. Newer hoods use the same head joint and the same front axis.
import { Vector3 } from 'three';
import { cos, sin, tau, pi } from '../sculpt.mjs';
import { pit, rib, spine } from './fold.mjs';

export default function sculpt(o, id, d) {
  const fold = {
    mask_bilge: dust, mask_watch: flip, mask_quay: canisters, mask_tide: gills,
    mask_ear: earmuff, mask_range: telescope, mask_filter: filter,
  }[id];
  const leather = [earmuff, telescope, filter].includes(fold);
  o.scope([0, leather ? 1.66 : 1.64, 0], [0, 0, 0], .001, () => {
    if (leather) seatTrim(o, fold === telescope);
    fold(o, d);
    // Anchor the two old buckle tongues to the webbing behind them.
    if (!leather) for (const s of [-1, 1]) {
      o.line([[143 * s, 24, 53], [154 * s, 24, 55], [158 * s, 24, 55]],
        [6, 5, 2], 0x99734a, o.shellMaterial, 4, 8);
    }
  }, 'head');
}

// The two rows of thread follow the *cut* of the leather. Locate the ends
// of every stitch on its actual triangle so the thread sinks into the hide.
function seatTrim(o, range) {
  const panel = o.parts[0].g, { u, v } = panel.userData.tailored;
  const vertex = (x, y) => new Vector3().fromBufferAttribute(panel.attributes.position, y * (u + 1) + x);
  const stitch = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
    const p = a + b <= 1 ? vertex(i, j).multiplyScalar(1 - a - b)
      .addScaledVector(vertex(i + 1, j), a).addScaledVector(vertex(i, j + 1), b)
      : vertex(i + 1, j + 1).multiplyScalar(a + b - 1)
        .addScaledVector(vertex(i + 1, j), 1 - b).addScaledVector(vertex(i, j + 1), 1 - a);
    return p.addScaledVector(new Vector3(sin(2 * x / u - 1), 0, cos(2 * x / u - 1)), .00044);
  };
  for (const top of [0, 1]) for (let i = 0; i < 33; i++) {
    const { g, m } = o.parts[2 + i + top * 34], a = g.attributes.position;
    if (m !== 'linen' || a.count !== 10) throw Error('罩边针脚的排布已变');
    for (const end of [0, 1]) {
      const centre = new Vector3(), start = 5 * end;
      for (let k = 0; k < 4; k++) centre.add(new Vector3().fromBufferAttribute(a, start + k));
      const move = stitch((i + (end ? .75 : .15)) * u / 33, (top ? .95 : .05) * v)
        .addScaledVector(centre, -.25);
      for (let k = 0; k < 5; k++) {
        const p = new Vector3().fromBufferAttribute(a, start + k).add(move);
        a.setXYZ(start + k, p.x, p.y, p.z);
      }
    }
    g.computeVertexNormals();
    g.boundingBox = null;
  }
  // Seat the four rear buckles on the angled straps. The keeper's loose
  // end remains proud of the webbing, with both ends of the frame caught.
  const angle = 1 + (pi - 1) * (range ? .62 : .88);
  for (let i = 0; i < 4; i++) {
    const k = 106 + i * 41 + (i > 1 ? 1 : 0);
    if (o.parts[k].m !== 'metal' || o.parts[k + 1].m !== 'metal') throw Error('后扣的位置已变');
    turn(o, o.parts.slice(k, k + 2), p => {
      p.x -= 4.5 * Math.sign(p.x) * sin(angle);
      p.z -= 4.5 * cos(angle);
    });
  }
}

// As the cartridge opens, turn the inner lining back to the skin of the
// mask. The last ring is the return under the lip, never a painted hole.
function duct(o, root, span, rise, lift, curl, ribs = 7) {
  const profile = [
    [0, .98, 0x30241d], [.24, 1, 0x3b3631], [.55, 1.08, 0x5b5141],
    [.71, 1.04, 0x292826], [.84, 1.08, 0x765f44], [.92, 1.1, 0xcbb185],
    [1, 1.02, 0xf2d9a9], [.98, .94, 0x574736], [.89, .88, 0x173d39],
    [.84, .84, 0x386c64], [.7, .8, 0x518e84], [.47, .73, 0x28524b],
    [.23, .67, 0x183d39], [.08, .64, 0x102221], [0, .61, 0x111b1a], [0, .98, 0x30241d],
  ];
  const segments = 32, elongated = rise[1] > 40;
  const x = new Vector3(...span), y = new Vector3(...rise), z = new Vector3(...lift);
  o.patch(segments, profile.length - 1, (u, v, i, j) => {
    const [t, size] = profile[j], a = tau * u, p = a + t * curl;
    const ripple = .08 * cos(3 * p + curl) + .035 * sin(ribs * a - 1.4 * t) + .046 * sin(a - .75);
    const r = size * (1 + ripple * (elongated ? .39 : 1));
    return new Vector3(...root).addScaledVector(x, r * cos(p))
      .addScaledVector(y, r * sin(p)).addScaledVector(z, t * (1 + .108 * cos(p + 1) + .048 * sin(ribs * a))).toArray();
  }, (a, b, c, i) => profile[Math.floor(i / (segments + 1))][2], o.shellMaterial, false, true);
}

function dust(o, d) {
  const cheek = { up: [-.63, .19, .81] };
  rib(o, [[13, -35, 216], [1, -34, 219], [-11, -34, 217], [-24, -41, 210]],
    [.3, 9, 10, .25], { up: [0, .73, .68] });
  pit(o, [-8, -32, 222], [-.33, .74, .82], 8.5, .9);
  if (d === 1) return;
  if (d === 2) rib(o, [[25, -46, 228], [12, -36, 230], [-7, -31, 226], [-28, -34, 211],
    [-49, -36, 184], [-71, -30, 158], [-92, -15, 133]],
    [.2, 7, 8, 11, 10, 6, .3], { up: t => [-t, .63, 1 - .41 * t], roll: .86 });
  if (d === 2) spine(o, [[5, -38, 236], [-18, -39, 235], [-35, -47, 217], [-48, -49, 186],
    [-68, -39, 157]], [.6, 5, 7, 8, .35], { ...cheek, roll: -.83 });
  if (d < 3) return;
  // A hollow channel between the bound cheek seam and the cartridge lip.
  duct(o, [-62, -60, 154], [30, -6, 25], [1, 27, 2], [-25, 3, 42], .33);
  rib(o, [[6, -36, 225], [-29, -35, 216], [-58, -30, 222], [-91, -25, 203],
    [-110, -24, 177], [-111, -9, 147], [-103, 5, 102]],
    [1, 8, 14, 12, 11, 8, .3], { up: [-.64, .42, .81], roll: -.9, steps: 29 });
  rib(o, [[0, -117, 214], [-28, -104, 223], [-45, -92, 217], [-70, -84, 207],
    [-95, -73, 182], [-116, -44, 155], [-112, -23, 129], [-93, -15, 125]],
    [.5, 9, 10, 11, 13, 11, 9, .4], { ...cheek, roll: 1.09, steps: 32 });
  spine(o, [[-31, -94, 228], [-51, -103, 207], [-76, -88, 184], [-98, -62, 164],
    [-116, -34, 148]], [.3, 6, 8, 8, 1], cheek);
  if (d < 4) return;
  duct(o, [62, -60, 157], [28, 6, -29], [-3, 22, 4], [27, 3, 43], -.56);
  duct(o, [1, -32, 182], [17, 0, 2], [4, 15, -12], [7, 9, 46], -.28);
  for (const s of [-1, 1]) {
    const path = pts => pts.map(([x, y, z]) => [x * s, y, z]);
    const up = [.6 * s, .08, .87];
    rib(o, path([[0, 12, 160], [7, -2, 192], [25, -17, 213], [34, -40, 239],
      [42, -66, 248], [36, -95, 237], [9, -119, 216]]),
      [.3, 9, 10, 12, 10, 9, .4], { up, roll: .74 * s, steps: 26 });
    rib(o, path([[24, -104, 233], [47, -96, 224], [75, -88, 219], [114, -67, 187],
      [129, -38, 149], [119, -16, 123], [102, -7, 103]]),
      [.3, 9, 12, 13, 15, 9, 1], { up, roll: -.95 * s });
  }
  rib(o, [[17, -37, 231], [41, -45, 239], [56, -31, 227], [97, -25, 209],
    [119, -19, 176], [128, -11, 144], [113, -2, 115]],
    [.4, 9, 12, 13, 14, 10, .5], { up: [.67, .44, .85], roll: .85, steps: 29 });
}

function flip(o, d) {
  // Brass pivot, under the hinged round lens. No ridge crosses the long
  // viewing slot. The loops are carried by the hinge and the leather strap.
  const hinge = { up: [.58, .15, .9] };
  // Carry the two-slot grille on a pair of cheek braces. The three tiny
  // copper rings on each diagonal are threaded onto the same rod.
  for (const s of [-1, 1]) {
    o.line([[27 * s, -78, 168], [39 * s, -73, 203], [39 * s, -71, 221]],
      [7, 8, 6], 0x463223, o.shellMaterial, 6, 8);
    o.line([[40 * s, -69, 219], [56 * s, -54, 201], [66 * s, -46, 192], [75 * s, -37, 182],
      [89 * s, -27, 139], [95 * s, -18, 112]], [4, 5, 5, 5, 5, 3], 0x725037, o.shellMaterial, 15, 8);
    o.line([[74 * s, -40, 183], [78 * s, -49, 174], [77 * s, -49, 155]],
      [2, 5, 4], 0x663e22, o.shellMaterial, 5, 8);
    o.line([[41 * s, -75, 227], [43 * s, -75, 241]], 2.7, 0x826136, o.shellMaterial, 2, 7);
  }
  rib(o, [[117, 58, 164], [130, 65, 165], [141, 76, 160], [134, 85, 152]],
    [.3, 9, 10, .4], hinge);
  pit(o, [138, 74, 166], [.6, .22, .77], 8.5, .85);
  if (d === 1) return;
  rib(o, [[23, 74, 199], [49, 79, 191], [77, 65, 189], [111, 62, 182],
    [141, 74, 158], [151, 95, 116], [151, 99, 68], [142, 71, 6]],
    [.4, 6, 7, 10, 12, 9, 6, .4], { up: t => [t, .63, 1 - t], roll: .83, steps: 32 });
  if (d === 2) spine(o, [[129, 49, 148], [143, 67, 145], [162, 66, 107], [166, 53, 70], [153, 27, 55]],
    [2, 8, 8, 5, 1], { up: [1, .27, .21], roll: -.65 });
  if (d < 3) return;
  rib(o, [[-23, 84, 188], [19, 86, 204], [42, 108, 193], [56, 149, 183],
    [91, 165, 156], [133, 144, 147], [148, 111, 151], [132, 78, 155]],
    [.5, 8, 11, 13, 16, 14, 10, 2], { ...hinge, roll: -.95, depth: 1.25, steps: 36 });
  rib(o, [[125, 13, 137], [150, 14, 150], [192, 27, 142], [224, 61, 112],
    [218, 96, 95], [186, 113, 86], [160, 94, 65], [144, 70, 32]],
    [.3, 8, 12, 14, 15, 13, 11, 2], { up: [.78, .17, .8], roll: .88, steps: 33 });
  rib(o, [[101, 88, 174], [126, 103, 173], [157, 109, 155], [193, 112, 129],
    [222, 95, 98], [225, 60, 78], [191, 29, 63], [158, 29, 57]], [1, 9, 12, 14, 12, 8, 1],
    { up: [.77, .1, .87], roll: -.66 });
  if (d < 4) return;
  rib(o, [[-63, 74, 174], [-25, 88, 192], [5, 113, 194], [31, 160, 187],
    [66, 211, 151], [105, 219, 105], [145, 185, 78], [162, 127, 82], [157, 95, 121]],
    [.4, 9, 13, 13, 15, 18, 16, 12, 2], { ...hinge, roll: .98, steps: 38 });
  rib(o, [[62, 109, 175], [76, 134, 182], [116, 144, 193], [143, 114, 181],
    [137, 84, 174], [122, 65, 167]], [.4, 10, 11, 12, 8, .5], { up: [.32, .14, 1], roll: -.81 });
  rib(o, [[110, 143, 145], [139, 171, 132], [182, 189, 113], [221, 174, 97],
    [238, 143, 83], [224, 107, 91], [200, 102, 115], [167, 111, 146]],
    [2, 12, 17, 16, 15, 14, 10, 1], { up: [.87, .15, .61], roll: 1.26, steps: 33 });
  rib(o, [[136, 13, 128], [162, -4, 124], [204, 17, 109], [232, 47, 85],
    [212, 85, 26], [190, 93, -26], [162, 65, -58], [137, 22, -76]],
    [.5, 9, 13, 15, 16, 13, 10, .6], { up: [1, .17, .14], roll: -1.21, steps: 34 });
  spine(o, [[226, 105, 87], [200, 147, 39], [170, 158, -21], [139, 108, -78], [122, 59, -90]],
    [2, 13, 12, 8, .4], { up: [1, .45, -.3], roll: .65 });
}

// Bend the actual metalwork before sculpting its replacement. This only
// operates on the pieces selected from the undyed pattern, in their own frame.
function turn(o, pieces, transform) {
  const from = o.matrix.clone().invert(), p = new Vector3();
  for (const { g } of pieces) {
    const attr = g.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      p.fromBufferAttribute(attr, i).applyMatrix4(from);
      transform(p);
      p.applyMatrix4(o.matrix);
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    g.computeVertexNormals();
    g.boundingBox = null;
  }
}

function canisters(o, d) {
  // Reuse the original right filter's two rotations, so the three vane
  // centres stay on the radial grille even when viewed from below.
  o.scope([-82, -52.6, 141.4], [0, -.63, 0], 1, () => {
    o.scope([0, 0, 0], [.18, 0, 0], 1, () => rotor(o, d));
  });
  if (d !== 4) return;
  rib(o, [[-160, -100, 162], [-137, -128, 186], [-91, -128, 226], [-60, -110, 224],
    [-28, -103, 214], [0, -102, 208]], [.4, 11, 16, 12, 8, .6], { up: [-.3, -.35, 1], roll: .87 });
  spine(o, [[-107, -125, 219], [-79, -133, 231], [-49, -127, 222], [-17, -112, 207]],
    [1, 9, 8, .3], { up: [-.42, -.21, 1] });
}

function rotor(o, d) {
  // The grille starts at the soot backing, immediately behind seven red
  // vertical slats, a bronze wheel, four crossbars and the axle cap.
  if (d > 1) {
    const backing = o.parts.findIndex(p => p.m === 'soot');
    if (backing < 0 || o.parts[backing + 14]?.m !== 'gild') throw Error('右滤罐的格栅结构已变');
    const wheel = o.parts.slice(backing + 1, backing + 15);
    turn(o, wheel, p => {
      const r = Math.hypot(p.x, p.y), a = Math.atan2(p.y, p.x);
      const bend = Math.max(0, -cos(a - .54)) * Math.min(1, r / 25);
      const k = d === 4 ? 1 : d === 3 ? bend : .3 * bend;
      p.x = r * cos(a + .78 * k) * (1 - .21 * k);
      p.y = r * sin(a + .78 * k) * (1 - .21 * k);
      p.z += (d >= 3 ? -13 : 9) * k;
    });
  }
  if (d === 1) {
    rib(o, [[-2, 2, 59], [-10, -6, 61], [-19, -10, 60], [-26, -14, 57]],
      [.4, 6, 8, .3]);
    pit(o, [-16, -8, 63], [0, 0, 1], 7, .88);
    return;
  }
  if (d === 2) rib(o, [[4, 2, 59], [-12, 0, 69], [-30, -8, 79], [-46, -26, 78],
    [-44, -44, 67], [-29, -43, 48]], [.4, 6, 11, 10, 8, .4], { roll: .95 });
  if (d === 2) spine(o, [[-14, -10, 61], [-27, -19, 73], [-37, -38, 79], [-29, -48, 74]],
    [.3, 7, 6, .2], { roll: -.9 });
  if (d < 3) return;
  duct(o, [-24, -17, 46], [29, 4, 1], [-4, 27, 3], [-7, -6, 39], .68);
  rib(o, [[13, 0, 56], [-13, 12, 69], [-41, 8, 80], [-59, -14, 82],
    [-57, -43, 78], [-35, -58, 61], [-5, -46, 45]],
    [.2, 9, 11, 14, 12, 10, 1], { roll: -1, steps: 29 });
  rib(o, [[5, 2, 58], [0, -15, 72], [-4, -39, 87], [-17, -53, 79],
    [-31, -50, 68], [-39, -38, 48]], [.4, 9, 12, 13, 9, .8], { roll: .92 });
  if (d < 4) return;
  duct(o, [-24, 23, 48], [24, 0, 2], [5, 23, -2], [-11, 13, 41], .77, 8);
  duct(o, [23, 5, 47], [20, 4, 0], [-6, 29, 3], [9, 4, 43], .62, 6);
  rib(o, [[-4, -2, 50], [-10, 22, 82], [-24, 49, 96], [-51, 59, 90],
    [-69, 29, 76], [-67, 2, 54], [-48, -25, 24]],
    [1, 10, 14, 15, 16, 11, 2], { roll: 1.05, steps: 29 });
  rib(o, [[-51, 3, 47], [-61, 27, 65], [-26, 65, 72], [3, 64, 70],
    [11, 41, 89], [9, 12, 90], [2, -6, 65]],
    [1, 11, 16, 15, 14, 12, .8], { roll: -1.12, steps: 28 });
  rib(o, [[14, 41, 42], [39, 40, 69], [55, 14, 89], [55, -12, 94],
    [29, -36, 87], [-2, -42, 82], [-21, -57, 72]],
    [1, 10, 14, 14, 16, 12, .8], { roll: .84, steps: 29 });
  rib(o, [[-9, -38, 84], [3, -57, 96], [22, -65, 92], [46, -54, 80],
    [51, -27, 55], [43, -7, 24]], [2, 12, 15, 11, 9, .3], { roll: -1.25 });
}

function gills(o, d) {
  // Each brass bar still ends at the pointed chin. Bow the bars apart from
  // the central chevron, first on the left and finally across both cheeks.
  const bars = o.parts.filter(({ g, m }) => {
    if (m !== 'gild' || g.attributes.position.count !== 49) return false;
    g.computeBoundingBox();
    return g.boundingBox.min.z > .21 && g.boundingBox.min.y < 1.53;
  });
  if (bars.length !== 7) throw Error('鳃面罩铜格数量不符');
  if (d >= 3) {
    // Fold the old V-shaped side rails under the centre bar. The original
    // ridges would otherwise still bridge the airway after it opened.
    const frame = o.parts.filter(({ g, m }) => {
      if (m !== 'metal') return false;
      g.computeBoundingBox();
      return g.boundingBox.max.z > .22 && g.boundingBox.min.y < 1.51;
    });
    if (frame.length !== 3) throw Error('面罩的铜质护边结构已变');
    turn(o, frame, p => {
      if (p.x < 0 && d === 3) return;
      const wave = sin(pi * Math.max(0, Math.min(1, (-p.y - 4) / 138)));
      p.x *= 1 - .68 * wave;
      p.z -= 4 * wave;
    });
  }
  if (d > 1) bars.forEach((bar, i) => {
    if (i === 3 || (d < 4 && i < 3) || (d === 2 && i !== 6)) return;
    const k = Math.abs(i - 3);
    turn(o, [bar], p => {
      const t = Math.min(1, Math.max(0, (-p.y - 18 - k * 7) / (108 - k * 7)));
      const bend = sin(pi * t);
      p.x += Math.sign(i - 3) * bend * (d === 2 ? 15 : k === 3 ? 49 : -3);
      p.z += bend * (4 - k) * (d === 4 ? 7 : 4);
    });
  });
  // A short saddle rivets the chevron and fluted cheek whorls to the snout.
  o.line([[0, -9, 156], [0, -14, 185], [0, -14, 218]], [8, 7, 7], 0x6d4a2c, o.shellMaterial, 5, 9);
  for (const s of [-1, 1]) o.line([[65 * s, -31, 140], [61 * s, -33, 161], [59 * s, -31, 190]],
    [5, 4, 3], 0x906138, o.shellMaterial, 4, 8);
  pit(o, [4, -11, 225], [.11, .3, 1], 10, .87);
  rib(o, [[-12, -26, 223], [-1, -13, 229], [9, -9, 224], [22, -20, 217]],
    [.5, 10, 9, .4], { roll: -.66 });
  if (d === 1) return;
  if (d === 2) rib(o, [[1, -12, 216], [19, -28, 228], [42, -48, 237], [48, -72, 244],
    [35, -94, 242], [15, -121, 229], [3, -139, 224]],
    [1, 7, 9, 11, 9, 6, .5], { up: [.49, -.04, .91], roll: -.83, steps: 29 });
  if (d < 3) return;
  duct(o, [39, -69, 191], [28, 2, -6], [3, 47, -3], [6, -1, 58], -.12);
  rib(o, [[5, 1, 203], [19, -14, 222], [43, -25, 233], [71, -45, 237],
    [81, -68, 224], [64, -96, 219], [30, -115, 222], [1, -142, 225]],
    [.3, 9, 11, 16, 14, 11, 9, 1], { up: [.61, .01, .84], roll: .93, steps: 33 });
  rib(o, [[5, -15, 219], [9, -41, 239], [18, -67, 255], [19, -95, 247], [13, -119, 232], [0, -141, 223]],
    [.4, 7, 9, 11, 8, .4], { roll: .88 });
  if (d < 4) return;
  duct(o, [-39, -69, 192], [26, -2, 7], [-3, 46, -6], [-5, 0, 58], .14);
  for (const s of [-1, 1]) {
    const path = pts => pts.map(([x, y, z]) => [x * s, y, z]);
    const up = [.64 * s, -.12, .85];
    duct(o, [66 * s, -37, 156], [27, 12 * s, -18 * s], [-5 * s, 20, 3], [19 * s, -21, 42], s * .89, 6);
    rib(o, path([[10, -9, 215], [49, -16, 218], [85, -22, 209], [115, -31, 183],
      [122, -52, 151], [111, -69, 139], [84, -74, 161]]),
      [1, 8, 14, 15, 15, 9, .5], { up, roll: .99 * s, steps: 30 });
    rib(o, path([[117, -48, 160], [102, -72, 176], [76, -85, 196], [61, -96, 221],
      [36, -123, 234], [10, -143, 228], [0, -144, 221]]),
      [.6, 11, 16, 13, 12, 8, .6], { up, roll: -1.05 * s });
    spine(o, path([[96, -42, 143], [101, -28, 158], [106, -12, 175], [74, -9, 202], [37, -19, 213]]),
      [.4, 7, 9, 8, .4], { up, roll: .88 * s });
  }
  rib(o, [[-3, 0, 205], [-27, -19, 224], [-68, -39, 234], [-80, -67, 241],
    [-65, -92, 234], [-27, -120, 229], [-1, -141, 224]],
    [.2, 10, 13, 14, 12, 9, .4], { up: [-.51, .01, .86], roll: -.83, steps: 32 });
  rib(o, [[-7, -20, 218], [-11, -46, 245], [-15, -75, 261], [-20, -95, 257],
    [-13, -118, 236], [-2, -138, 225]], [.3, 8, 10, 9, 9, 1], { roll: -.89 });
}

// Remove the leather at the left cheek and roll its 32 exposed edges back
// under the arc. The long axis slopes upwards towards the copper ear disc.
function cheekVent(o) {
  const leather = o.parts[0].g, { u, v } = leather.userData.tailored;
  if (u !== 46 || v !== 26) throw Error('面颊裁片已变');
  const kept = [], index = leather.index.array, inverse = o.matrix.clone().invert();
  for (let i = 0; i < index.length; i += 6) {
    const x = (i / 6) % u, y = Math.floor(i / (6 * u));
    if (x < 34 || x >= 42 || y < 3 || y >= 11) kept.push(...index.slice(i, i + 6));
  }
  leather.setIndex(kept);
  const rim = [];
  for (const [x, y, dx, dy] of [[34, 3, 1, 0], [42, 3, 0, 1], [42, 11, -1, 0], [34, 11, 0, -1]]) {
    for (let i = 0; i < 8; i++) {
      rim.push(new Vector3().fromBufferAttribute(leather.attributes.position,
        x + i * dx + (u + 1) * (y + i * dy)).applyMatrix4(inverse));
    }
  }
  const profile = [
    [0, 0, 1, 0x362e20], [.47, 3, 1.03, 0x5a4132], [1, 8, 1.1, 0xcdb080],
    [1, 13, 1.03, 0x234641], [1, 23, 1.12, 0x498075], [1, 33, 1.16, 0x966f48],
    [1, 39, 1.09, 0xf3cd9e], [1, 36, .96, 0x654f36], [1, 31, .92, 0x173332],
    [1, 22, .88, 0x5e917c], [1, 9, .82, 0x27504c], [1, -3, .85, 0x142923],
    [.62, -6, 1.05, 0x242620], [0, 0, 1, 0x362e20],
  ];
  o.patch(32, profile.length - 1, (s, t, i, j) => {
    const [blend, h, r] = profile[j], a = tau * s - pi * .75;
    const f = r * (1 + .06 * sin(3 * a + t) + .04 * sin(7 * a));
    const lift = h * (.88 + .14 * sin(a - .6) + .033 * sin(9 * a));
    const x = cos(a) * f, y = sin(a) * f;
    return rim[i % 32].clone().lerp(new Vector3(82 + 19 * x + 6 * y + lift,
      -72 + 9 * x + 24 * y - .03 * lift, 138 - 33 * x + .54 * lift), blend).toArray();
  }, (x, y, z, i) => profile[Math.floor(i / 33)][3], o.shellMaterial, false, true);
}

function earmuff(o, d) {
  const left = { up: [1, .13, .31] };
  o.scope([144, -31, 35], [0, 1.345, 0], 1, () => {
    pit(o, [-24, 34, 48], [-.33, .43, .92], 11, .75);
    if (d === 1) {
      rib(o, [[-44, 13, 40], [-35, 26, 46], [-23, 34, 50], [-6, 41, 47], [4, 47, 37]],
        [.4, 9, 11, 9, .4], { roll: .6 });
      return;
    }
    rib(o, [[-61, 0, 20], [-55, 16, 38], [-35, 29, 53], [-15, 37, 63], [14, 39, 63],
      [38, 32, 52], [53, 19, 44], [59, 3, 24]],
      [.3, 9, 14, 16, 17, 14, 8, .3], { up: [0, .49, .89], roll: .97, steps: 33 });
    rib(o, [[-57, 4, 21], [-51, 28, 36], [-33, 47, 43], [-13, 58, 44], [9, 64, 36],
      [37, 52, 30], [51, 28, 17]], [.5, 9, 13, 15, 15, 11, .5], { up: [0, .65, .75], roll: -.87 });
    spine(o, [[-30, 32, 57], [-26, 48, 52], [-35, 56, 39], [-49, 46, 23]],
      [.4, 7, 8, .4], { up: [-.25, .59, .8] });
    if (d < 3) return;
    rib(o, [[-70, 1, 19], [-63, 31, 37], [-39, 61, 48], [-10, 73, 58], [19, 70, 61],
      [48, 56, 58], [61, 35, 48], [62, 23, 26]],
      [.4, 10, 16, 19, 19, 16, 10, .4], { up: [0, .48, .91], roll: -.91, steps: 34 });
    if (d < 4) return;
    rib(o, [[-66, 39, 18], [-47, 66, 37], [-27, 88, 47], [-33, 106, 51], [-48, 116, 54]],
      [.4, 15, 17, 10, .25], { up: [0, .26, .96], roll: .97 });
    rib(o, [[-47, 116, 54], [-25, 109, 64], [8, 99, 73], [45, 96, 76],
      [73, 79, 77], [80, 57, 71], [72, 53, 63]],
      [.3, 12, 18, 19, 14, 8, .35], { up: [0, .27, .96], roll: 1.05, steps: 32 });
    rib(o, [[-48, 36, 47], [-24, 58, 67], [8, 72, 73], [37, 70, 79],
      [62, 59, 87], [77, 38, 82], [76, 21, 69], [66, 19, 52]],
      [.3, 12, 17, 18, 14, 13, 8, .4], { up: [0, .29, .96], roll: -1.19 });
    rib(o, [[12, 39, 54], [45, 22, 65], [65, -1, 65], [63, -27, 59], [46, -52, 51],
      [26, -61, 26]], [1, 12, 13, 17, 13, 1], { up: [.45, 0, .92], roll: .83 });
  });
  if (d < 3) return;
  cheekVent(o);
  rib(o, [[53, -62, 206], [87, -54, 194], [114, -48, 175], [145, -40, 145],
    [167, -25, 114], [181, -1, 94], [179, 25, 72], [164, 31, 57]],
    [.4, 10, 15, 13, 15, 19, 12, .4], { ...left, roll: -.85, steps: 31 });
  rib(o, [[59, -83, 192], [81, -64, 178], [114, -52, 171], [143, -42, 148],
    [162, -27, 103], [172, -35, 83]], [.5, 9, 12, 13, 9, .6], { ...left, roll: .95 });
  rib(o, [[42, -111, 219], [66, -106, 200], [91, -96, 179], [126, -92, 153],
    [151, -83, 113], [161, -62, 90], [155, -22, 73]],
    [.5, 9, 13, 14, 15, 11, .5], { up: [.83, -.28, .55], roll: 1.07 });
  if (d < 4) return;
  rib(o, [[42, -104, 208], [67, -117, 204], [100, -104, 183], [135, -95, 158],
    [164, -92, 114], [184, -105, 86], [186, -121, 97], [173, -122, 106]],
    [.5, 10, 14, 16, 16, 13, 8, .3], { ...left, roll: .77, steps: 34 });
  rib(o, [[29, -127, 221], [52, -144, 222], [90, -155, 205], [121, -155, 171],
    [139, -151, 145], [148, -135, 120], [165, -111, 111], [161, -87, 86], [147, -66, 47]],
    [.3, 9, 13, 17, 11, 14, 17, 12, .4], { up: [.77, -.4, .52], roll: -1.27, steps: 37 });
  spine(o, [[49, -113, 215], [53, -134, 229], [84, -149, 215], [114, -152, 190],
    [137, -148, 146]], [.6, 6, 9, 8, .4], { ...left, roll: .83 });
}

function telescope(o, d) {
  // Work along the optical axis. All three openings are outside the tube,
  // leaving both sight lines, the engraved scales and the lid hinge intact.
  o.scope([-56, 4, 152], [0, -.215, 0], 1, () => {
    const top = { up: [-.6, .8, .1] };
    if (d >= 3) {
      const mount = o.parts.findIndex(p => p.g.type === 'CylinderGeometry' &&
        p.g.parameters.radialSegments === 42 && p.g.parameters.height > .1);
      if (mount < 0 || o.parts[mount + 5]?.m !== 'lens') throw Error('主镜筒或镜片的位置已变');
      // In the third cut, the shell shrinks onto the inner tube. In the
      // fourth cut, concertina that tube against the mount and push the
      // intermediate rings to opposite ends. The spiral cage bears the lens.
      if (d === 3) {
        turn(o, [o.parts[mount], o.parts[mount + 2], o.parts[mount + 3]], p => {
          p.x *= .85;
          p.y *= .85;
        });
      } else {
        turn(o, [o.parts[mount]], p => { p.z = (p.z + 10.5) * .15 - 10.5; });
        turn(o, [o.parts[mount + 2]], p => { p.z -= 26; });
        turn(o, [o.parts[mount + 3]], p => { p.z += 21; });
      }
      o.disc([0, 0, 3], 49, 11, 0x725235, o.shellMaterial, [pi / 2, 0, 0], 41, 46);
      o.disc([0, 0, 99], 45, 12, 0x785331, o.shellMaterial, [pi / 2, 0, 0], 41, 44);
      o.ring([0, 0, 93], 44, 2.5, 0xb68d50, o.shellMaterial);
      o.line([[0, 47, 28], [0, 47, 19], [0, 40, 11], [0, 29, 6]],
        [6, 7, 9, 7], 0x785533, o.shellMaterial, 8, 9);
    }
    pit(o, [-28, 40, 96], [-.57, .71, .37], 10.5, .86);
    if (d === 1) {
      rib(o, [[-41, 18, 99], [-34, 34, 97], [-24, 44, 93], [-10, 48, 88], [1, 44, 84]],
        [.3, 10, 12, 8, .4], { ...top, roll: .75 });
      return;
    }
    if (d === 2) {
      rib(o, [[-40, 16, 101], [-32, 31, 106], [-22, 46, 94], [-23, 54, 73],
        [-33, 49, 48], [-43, 33, 28], [-49, 8, 8]],
        [.3, 8, 12, 13, 12, 9, .3], { ...top, roll: -.78, steps: 31 });
      spine(o, [[-41, 14, 98], [-33, 32, 89], [-32, 45, 71], [-42, 38, 48], [-49, 16, 21]],
        [.3, 7, 8, 8, .3], { ...top, roll: .86 });
      return;
    }
    // Arch outside the hinge. Its return lands on the leather end of the
    // lens housing, beneath the old first graduation.
    const full = d === 4;
    rib(o, [[-37, 24, 96], [-31, 37, 98], [-29, 57, 87], [-39, full ? 85 : 76, 65],
      [-50, full ? 89 : 75, 36], [-52, 58, 13], [-50, 29, -2], [-41, 3, -6]],
      [.4, 10, 14, 16, 17, 16, 11, .5], { ...top, roll: 1.17, steps: 34 });
    rib(o, [[-7, 43, 98], [-21, 47, 99], [-26, 58, 85], [-31, full ? 86 : 80, 63],
      [-43, full ? 94 : 77, 38], [-43, 67, 14], [-24, 43, 5]],
      [.3, 8, 12, 13, 10, 9, .4], { ...top, roll: -1.02, steps: 30 });
    if (!full) {
      rib(o, [[-21, 43, 98], [-36, 36, 82], [-43, 28, 67], [-51, 14, 46],
        [-57, -3, 26], [-52, -18, 8], [-38, -23, -5]],
        [.5, 9, 12, 12, 10, 8, .4], { up: [-1, .21, .12], roll: -.94, steps: 29 });
      return;
    }
    const outer = { up: [-1, -.1, 0] };
    rib(o, [[-19, 39, 101], [-32, 36, 100], [-52, 36, 89], [-75, 33, 61],
      [-85, 12, 33], [-76, -10, 9], [-51, -22, -2], [-31, -27, -11]],
      [.5, 10, 13, 17, 17, 14, 13, 1], { ...outer, roll: .91, steps: 34 });
    spine(o, [[-37, 24, 99], [-49, 30, 91], [-67, 35, 75], [-88, 25, 47],
      [-90, 9, 26], [-70, -18, 7]], [.3, 8, 9, 9, 7, .4], { ...outer, roll: -.86 });
    rib(o, [[-40, 15, 103], [-45, 3, 98], [-62, -4, 88], [-78, -18, 66],
      [-75, -41, 38], [-56, -57, 17], [-31, -49, 3], [-15, -35, 2]],
      [.4, 11, 13, 17, 16, 14, 9, .5], { up: [-.82, -.5, .22], roll: -1.15, steps: 35 });
    rib(o, [[-35, -24, 100], [-28, -39, 94], [-24, -61, 74], [-11, -77, 48],
      [6, -71, 19], [19, -51, 5], [28, -31, 3]],
      [.3, 9, 14, 14, 12, 9, .3], { up: [-.21, -.87, .09], roll: -1.02, steps: 28 });
    rib(o, [[36, -21, 97], [44, -14, 83], [45, 9, 68], [40, 26, 45],
      [28, 37, 26], [10, 44, 7]], [.4, 11, 13, 14, 10, 1], { up: [1, .13, .12], roll: 1.15 });
    // Tie the three roots into one scalloped return under the lens.
    rib(o, [[-41, 37, 9], [-61, 17, 14], [-71, -8, 14], [-68, -33, 24],
      [-55, -54, 29], [-25, -68, 38], [-4, -69, 30], [10, -53, 8]],
      [.4, 8, 9, 10, 12, 11, 7, .3], { up: t => [-1 + t, -t, .43], roll: .83, steps: 32 });
  });
}

function filter(o, d) {
  // The lower cap always remains at station 123. All of the curling vanes
  // grow between that cap and the original collar under the nose.
  o.scope([0, -93, 183], [.739, 0, 0], 1, () => {
    const front = { up: [.1, .97, .25] };
    if (d < 3) {
      pit(o, [16, 50, 68], [.31, .95, .04], 9.5, .74);
      if (d === 1) {
        rib(o, [[16, 46, 46], [17, 51, 60], [15, 54, 73], [10, 49, 90]],
          [.3, 8, 10, .5], { ...front, roll: .61 });
        return;
      }
      rib(o, [[32, 37, 33], [29, 45, 45], [17, 56, 62], [-2, 63, 82],
        [-27, 58, 100], [-43, 39, 112], [-46, 19, 117]],
        [.3, 8, 13, 15, 13, 9, .4], { ...front, roll: .89, steps: 29 });
      spine(o, [[14, 48, 38], [4, 54, 54], [-4, 57, 69], [-23, 54, 90], [-42, 31, 106]],
        [.4, 6, 9, 9, .4], { ...front, roll: -.93 });
      return;
    }
    const full = d === 4;
    const k = o.parts.findIndex(p => p.g.type === 'CylinderGeometry' && p.g.parameters.radialSegments === 38);
    if (k < 1 || o.parts[k + 21]?.g.type !== 'TorusGeometry') throw Error('橙色滤筒的压筋结构已变');
    const from = o.matrix.clone().invert(), shell = o.parts[k].g;
    const index = shell.index.array, kept = [];
    // Retain the two real end plates and a band of the rear can. The brass
    // inner baffle draws back to the inlet, leaving actual open windows.
    for (let i = 0; i < index.length; i += 3) {
      const a = new Vector3().fromBufferAttribute(shell.attributes.position, index[i]).applyMatrix4(from);
      const b = new Vector3().fromBufferAttribute(shell.attributes.position, index[i + 1]).applyMatrix4(from);
      const c = new Vector3().fromBufferAttribute(shell.attributes.position, index[i + 2]).applyMatrix4(from);
      const wall = Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z) > 70;
      const theta = (Math.atan2(a.y + b.y + c.y, a.x + b.x + c.x) + tau) % tau;
      if (wall && (full ? theta < 3.97 || theta > 4.55 : theta > .54 && theta < 2.72)) continue;
      kept.push(index[i], index[i + 1], index[i + 2]);
    }
    shell.setIndex(kept);
    turn(o, [o.parts[k - 1]], p => { p.z = (p.z + 7.5) * .49 - 7.5; });
    o.disc([0, 0, 33], 51, 10, 0x68371d, o.shellMaterial, [pi / 2, 0, 0], 38, 50);
    o.patch(38, 5, (u, v, i, j) => {
      const r = [49, 51, 52, 51, 49, 47][j], z = [112, 113, 116, 121, 123, 119][j];
      return [r * cos(tau * u), r * sin(tau * u), z];
    }, 0x743b1d, o.shellMaterial, false, true);
    // Each radial section follows a different pitch. Bend the existing
    // pressed orange flutes around their corresponding nacre channels.
    const vanes = full
      ? [[-.48, 1.02, 28], [.43, 1.38, 25], [1.52, 1.15, 33], [2.69, .97, 22], [4.1, 1.02, 9]]
      : [[.53, .79, 18], [1.82, .94, 20]];
    const point = (i, t, offset = 0, extra = 0) => {
      const [angle, pitch, rise] = vanes[i], wave = sin(pi * t);
      const a = angle + pitch * t + offset - .12 * wave * cos(4.5 * t + i);
      const r = 50 + rise * wave + extra;
      return [r * cos(a), r * sin(a), 37 + 77 * t];
    };
    const fluteGroups = full
      ? [[17, 18, 19, 0], [1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [15, 16]]
      : [[2, 3, 4, 5], [6, 7, 8]];
    for (let i = 0; i < vanes.length; i++) {
      const group = fluteGroups[i];
      for (let j = 0; j < group.length; j++) {
        const a = tau * group[j] / 20;
        turn(o, [o.parts[k + 1 + group[j]]], p => {
          const t = Math.max(0, Math.min(1, (p.z - 43) / 67));
          p.sub(new Vector3(50 * cos(a), 50 * sin(a), p.z))
            .add(new Vector3(...point(i, t, (j - (group.length - 1) / 2) * .088, -4 * sin(pi * t))));
        });
      }
      const at = (offset, extra) => Array.from({ length: 10 }, (_, j) => point(i, j / 9, offset, extra));
      const up = (t, p) => [p.x, p.y, 0];
      rib(o, at(0, 0), [8, 17, 15, 13, 16, 18, 8], { up, roll: i % 2 ? 1 : -.97, steps: 27 });
      spine(o, at(-.165, 0), [.4, 8, 8, 10, 7, .3], { up, roll: .86, steps: 22 });
    }
    if (!full) return;
    // Two forks return to the braided hose in front of the reservoir,
    // clear of the chest and outside the lid's circular intake holes.
    rib(o, [[29, 34, 111], [57, 34, 92], [81, 22, 73], [104, 2, 55], [112, -18, 31],
      [96, -34, 8], [70, -29, -1]], [.5, 12, 17, 16, 19, 14, .4], { up: [.66, .7, .3], roll: -1.06, steps: 32 });
    rib(o, [[49, 7, 115], [64, 14, 103], [90, 15, 93], [107, 4, 74], [109, -11, 49],
      [82, -25, 19], [56, -15, 6]], [.4, 10, 13, 14, 13, 11, .4], { up: [.88, .31, .43], roll: 1.17 });
    rib(o, [[-27, 45, 116], [-38, 59, 105], [-57, 66, 82], [-64, 55, 58],
      [-61, 40, 36], [-44, 20, 21]], [.3, 9, 15, 16, 11, .4], { up: [-.65, .72, .25], roll: -.92 });
  });
}
