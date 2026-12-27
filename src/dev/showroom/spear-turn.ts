import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { thrustLead } from '@/systems/motion/thrust';
import { liftTravel, punchTravel, spearLift, spearPunch } from './short-spear-follow';
import { continuation } from './hammer-stroke';
import { strokePressure } from './grip/pressure';
import { drivingHigh, level, type SpearKey } from './short-spear-strokes';
import { strokeSequence } from './stroke-sequence';

// This take passes through vertical twice. Use ZXY (direction on screen,
// depth, shaft roll) throughout, so drawing under the hand needs neither
// an azimuth flip nor a regrip. The pole guides the elbow, not the wrist.
type Pose = SpearKey extends readonly [number, ...infer K] ? K : never;
const guard: Pose = [1.744, -1.24, -1.79, 50, -53.3, -61.8, 25, .748, -.786, .01, -.8];
const settle: Pose = [1.73, -1.28, -1.815, 48.9, -53.8, -62, 25, .753, -.797, .012, -1.6];
const rad = Math.PI / 180;
const q = new Quaternion(), twist = new Quaternion(), angles = new Euler(), up = new Vector3(0, 1, 0);

// Reuse the axial drive, contact and withdrawal of the previous take.
// Change the parametrisation, preserving the full rotation and blade.
function axial(original: typeof level) {
  return (ms: number, hit: boolean, out: Float64Array) => {
    original.poseAt(ms, hit, out);
    q.setFromEuler(angles.set((out[5]! - 90) * rad, out[4]! * rad, 0, 'YXZ'));
    q.multiply(twist.setFromAxisAngle(up, out[6]! * rad));
    angles.setFromQuaternion(q, 'ZXY');
    out[4] = angles.z / rad;
    out[5] = angles.x / rad;
    out[6] = angles.y / rad;
    return out;
  };
}
const straight = axial(level), lunge = axial(drivingHigh);
const rest = (_: number, out: Float64Array) => out.set(guard, 1);
const ready = [.61, .76, -10, 4, .65];
const lamp = [-1.08, -.126, -1.953, -.05, -.717, -.758, .074];

// Once the point has found its line, translate the fist and spear together.
// The elbow opens on the way in. On contact the torso comes through behind
// the fist, absorbs the last few centimetres and *then* starts extraction.
// No-hit travel integrates a two-stage deceleration from the full entry speed.
type Body = [x: number, y: number, z: number, pole: number];
function drive(line: readonly number[], incoming: Body, carry: Body, travel: typeof punchTravel,
  follow: typeof spearPunch | typeof spearLift, initial: number, terminal: number) {
  const axis = new Vector3(0, 1, 0).applyEuler(new Euler(line[4]! * rad, 0, line[3]! * rad, 'ZXY'));
  const brake = follow.missStop;
  return (t: number, hit: boolean, out: Float64Array) => {
    const release = hit ? follow.draw : brake;
    const u = Math.max(0, 1 - t / brake);
    // Integrate a quadratic rise in speed. Establish the line while
    // gathering the elbow, then put the fastest part at contact.
    const distance = t < 0 ? initial * t + (terminal - initial) * thrustLead * ((1 + t / thrustLead) ** 3 - 1) / 3
      : hit ? travel(t, false) : terminal * brake * (.55 * (1 - u ** 6) / 6 + .45 * (1 - u * u) / 2);
    const draw = MathUtils.smoothstep(t - release, 0, hit ? 105 : 118);
    // A free arm can still carry its shoulder through the first few
    // milliseconds of extraction. The elbow folds before the body recedes.
    const retreat = hit ? draw : MathUtils.smoothstep(t - release, 9, 118);
    const slide = MathUtils.lerp(distance, -.55, draw);
    out.set(line, 1);
    out[1]! += axis.x * slide;
    out[2]! += axis.y * slide;
    out[3]! += axis.z * slide;
    for (let i = 0; i < 4; i++) {
      const step = (t < 0 ? incoming : carry)[i]! * distance;
      out[i + 8]! += MathUtils.lerp(step, -.55 * incoming[i]!, retreat);
    }
    const stop = hit ? follow.shoulderStop : brake + 21;
    out[10]! -= .065 * MathUtils.smoothstep(t, stop - 34, stop) * (1 - retreat);
    return out;
  };
}

const first = { contact: 302, hold: spearPunch.draw, interval: 840, brake: spearPunch.missStop };
const chest = Array.from(straight(level.contact, false, new Float64Array(12))).slice(1);
const thrust = drive(chest, [-.133, -.153, -.3514, -5.71], [-.398, -.289, -.675, -10.9],
  punchTravel, spearPunch, .0106, .0386);

// Rest against the flank, elbow down. Gather back, out and up in one
// spiral. Let the hand travel behind the right edge rather than twisting
// the shaft across the frame to show its counterweight.
const wind = continuation(12, first.contact - thrustLead, rest, (dt, out) => thrust(dt - thrustLead, false, out), [
  [75, 1.896, -.8824, -1.622, 71.3892, -53.8974, -57.7672, 25, .731, -.771, .1926, 29.8441],
  [134, 2.035, -.1789, -1.3678, 98.4649, -54.5046, -58.4577, 25, .7709, -.724, .3515, 60.8622],
  [186, 2.073, .318, -1.251, 117.1, -51.3, -54.26, 25, .845, -.701, .426, 84.23],
  [210, 2.034, .255, -1.432, 117.32, -47.34, -50.67, 25.6, .852, -.812, .421, 81.9],
] satisfies SpearKey[]);

// Preserve the axial extraction before a solo recovery or a connecting turn.
const exit = (hit: boolean, stroke: typeof first | typeof liftTime) =>
  stroke.contact + (hit ? stroke.hold + 61 : stroke.brake + 69);
function lower(hit: boolean) {
  const start = exit(hit, first);
  return continuation(12, first.interval - start, (dt, out) => thrust(start - first.contact + dt, hit, out), rest, [
    [71, 1.3981, -.3232, -2.0365, 107.326, -39.5209, -53.7006, 25, .6525, -1.0764, .144, 62.7317],
    [163, 1.5956, -.9937, -1.7498, 77.8127, -42.9716, -51.3322, 25, .5721, -.8353, .1739, 27.1893],
    [261, ...settle],
  ] satisfies SpearKey[]);
}
const lowerHit = lower(true), lowerMiss = lower(false);
const opening = {
  ...first,
  poseAt(ms: number, hit: boolean, out: Float64Array) {
    const t = ms - first.contact, cut = exit(hit, first);
    if (t < -thrustLead) return wind(ms, out);
    return ms <= cut ? thrust(t, hit, out) : (hit ? lowerHit : lowerMiss)(ms - cut, out);
  },
  brace: [
    [0, ...lamp], [172, -1.014, -.05, -2.023, .023, -.64, -.766, -.112],
    [302, -1.231, -.322, -1.809, -.048, -.718, -.94, .084],
    [399, -1.347, -.511, -1.718, -.128, -.936, -.996, .183],
    [585, -1.184, -.364, -1.846, -.067, -.78, -.876, .113],
    [739, -1.074, -.119, -1.96, -.046, -.676, -.748, .057], [first.interval, ...lamp],
  ],
  fingers: strokePressure(first, [
    [0, ...ready], [179, .45, .9, -9, 2, .86], [271, .88, .99, -11, 4, .94],
    [first.contact, 1, 1, -12, 5, .97], [405, .82, .94, -13, 7, 1], [546, .48, .81, -9, 3, .82],
    [first.interval, ...ready],
  ], [[482, .83, .98], [546, .48, .81], [first.interval, .61, .76]]),
};

// First-person reference: as the fist descends, the point turns UP.
// Plant on the underside of the crown with the butt below and to the
// left of the fist. Keep the elbow on the player's right throughout.
const turnOver: SpearKey[] = [
  [358, 1.1831, -.2941, -2.3362, 105.4745, -39.1029, -48.8541, 25.211, .6342, -1.1411, .1167, 63.2916],
  [399, 1.0257, -.5195, -2.1658, 85.0626, -26.5669, -45.4644, 24.3928, .5368, -1.0213, .2693, 48.2775],
  [440, .7362, -.8652, -2.0306, 57.5182, -16.1313, -29.4798, 23.5799, .4688, -.8942, .3942, 36.4529],
  [486, .2589, -1.2656, -1.79, 19.0508, -17.8486, 5.8769, 23.835, .5086, -.7668, .3164, 36.9672],
  [529, -.1572, -1.7783, -1.5564, -12.2515, -36.8463, 28.0196, 24.4466, .6145, -.9836, .0632, 27.261],
  [559, -.421, -2.239, -1.451, -25.43, -60.49, 25.17, 24.48, .803, -1.082, -.154, 3.56],
  [586, -.549, -2.506, -1.365, -33.46, -72.83, 17.09, 25.05, .901, -1.161, -.295, -11.17],
  [608, -.643, -2.401, -1.504, -33.84, -66.48, 16.21, 24.82, .774, -1.136, -.136, -5.68],
  [632, -.714, -2.099, -1.7, -24.56, -52.53, 19.55, 25.39, .63, -1.114, .043, 2.8],
];
const strike: Pose = [-.39124208, -1.14423518, -2.745496, -20.21734534, -46.76510322, 19.18407264, 26, .75, -.692, -.47, 16.5];
const ascending = drive(strike, [.1155, .334, -.4307, 8.65], [.28, .387, -.648, 2],
  liftTravel, spearLift, .008, .0392);
const liftStart = 348, liftAt = 720, chargeAt = liftAt - thrustLead;
const liftTime = { contact: liftAt - liftStart, hold: spearLift.draw, interval: 1054, brake: spearLift.missStop };

function local(keys: SpearKey[], base: number): SpearKey[] {
  return keys.map(([time, ...values]) => [time - base, ...values]);
}
const scoop = continuation(12, chargeAt - liftStart,
  (_, out) => out.set(turnOver[0]!.slice(1), 1),
  (dt, out) => ascending(chargeAt - liftAt + dt, false, out), local(turnOver.slice(1), liftStart));

// Pull the point clear along its line. The returning fist is already
// moving out and up when the blade rolls back over the forearm.
const climb: SpearKey[] = [
  [837, -.4919, -1.4337, -2.2469, -14.2262, -37.5686, 20.2814, 24.4001, .636, -.8652, -.1251, 17.632],
  [880, -.344, -1.3249, -2.2057, 4.2465, -28.5067, 12.0149, 24.4816, .6039, -.801, .1329, 21.5871],
  [924, -.0417, -1.013, -2.1446, 30.5179, -21.8141, -4.298, 23.7384, .5161, -.7123, .46, 34.0498],
  [968, .3507, -.5251, -2.0489, 57.4128, -19.9326, -28.0778, 24.0294, .4101, -.773, .631, 38.0824],
  [1010, .7314, -.0094, -1.9341, 81.1037, -27.5492, -46.5154, 23.7443, .5107, -.8771, .6083, 52.2204],
  [1054, 1.0583, .4421, -1.8283, 98.8201, -36.5947, -59.0359, 24.4354, .587, -.671, .4308, 63.876],
  [1101, 1.2596, .8212, -1.7638, 110.6282, -44.5316, -63.2371, 24.2451, .6788, -.483, .3295, 71.3716],
  [1150, 1.303, .969, -1.778, 114.1947, -47.4531, -69.258, 24, .659, -.3389, .2181, 74.7448],
  [1177, 1.26, 1, -1.861, 116.2084, -48.793, -64.9108, 25, .6115, -.3726, .0659, 76.0957],
];
const clear: Pose = [-.498, -1.433, -2.418, -20.2173, -46.7651, 19.1841, 26, .677, -.811, -.292, 13];
function release(hit: boolean) {
  const start = exit(hit, liftTime);
  return continuation(12, liftTime.interval - start,
    (dt, out) => ascending(start - liftTime.contact + dt, hit, out), rest, [
      [34, ...clear], ...local(climb.slice(0, 3), 778),
      [193, .3963, -.7115, -2.1088, 59.5205, -16.1638, -27.15, 23.908, .3842, -.8214, .5634, 36.856],
      [245, .8503, -.4956, -1.9921, 89.368, -27.5084, -48.8752, 24.056, .3533, -.9654, .4117, 47.841],
      [323, 1.3211, -.9214, -1.8726, 74.6898, -37.8259, -54.9489, 25, .4754, -.9191, .1778, 23.3043],
      [413, ...settle],
    ] satisfies SpearKey[]);
}
const returnHit = release(true), returnMiss = release(false);
const lift = {
  ...liftTime,
  poseAt(ms: number, hit: boolean, out: Float64Array) {
    const t = ms - liftTime.contact;
    if (ms < chargeAt - liftStart) return scoop(ms, out);
    const cut = exit(hit, liftTime) - liftTime.contact;
    return t <= cut ? ascending(t, hit, out) : (hit ? returnHit : returnMiss)(t - cut, out);
  },
  brace: [
    [0, -1.374, -.489, -1.697, -.142, -.924, -.989, .17],
    [104, -1.486, -.381, -1.57, -.08, -.713, -.941, .151],
    [235, -1.414, -.181, -1.837, .018, -.514, -.848, -.012],
    [343, -1.219, -.019, -2.039, .035, -.632, -.746, -.153],
    [424, -1.354, -.241, -1.849, -.105, -.918, -.806, .116],
    [553, -1.493, -.498, -1.741, -.131, -.871, -.916, .151],
    [683, -1.313, -.311, -1.825, -.037, -.68, -.853, .097],
    [822, -1.07, -.11, -1.969, -.045, -.717, -.75, .059], [liftTime.interval, ...lamp],
  ],
  fingers: strokePressure(liftTime, [
    [0, .75, .93, -13, 6, 1], [111, .43, .81, -11, 3, .88], [256, .57, .96, -8, 2, .89],
    [354, .91, 1, -9, 3, .95], [liftTime.contact, 1, 1, -10, 4, .99], [425, .82, .98, -13, 7, 1],
    [558, .49, .86, -11, 3, .89], [782, .43, .75, -9, 1, .7], [liftTime.interval, ...ready],
  ], [[564, .8, .96], [655, .49, .86], [834, .43, .75], [liftTime.interval, .61, .76]]),
};

const highStart = 820, highAt = 1240;
const highTime = { contact: highAt - highStart, hold: drivingHigh.hold, interval: highAt - highStart + 562 };
const overhead = continuation(12, highTime.contact - 34, (_, out) => out.set(clear, 1),
  (dt, out) => lunge(drivingHigh.contact - 34 + dt, false, out), local(climb, highStart));
function recover(hit: boolean) {
  return continuation(12, 262, (dt, out) => lunge(drivingHigh.contact + 300 + dt, hit, out), rest, [
    [109, 1.3211, -.9214, -1.8726, 74.6898, -37.8259, -54.9489, 25, .4754, -.9191, .1778, 23.3043],
    [190, ...settle],
  ]);
}
const pull = recover(true), free = recover(false);
const high = {
  ...highTime, brake: drivingHigh.brake,
  poseAt(ms: number, hit: boolean, out: Float64Array) {
    const t = ms - highTime.contact;
    if (t < -34) return overhead(ms, out);
    if (t < 300) return lunge(drivingHigh.contact + t, hit, out);
    return (hit ? pull : free)(t - 300, out);
  },
  brace: [
    [0, -1.393, -.321, -1.798, -.142, -.91, -.854, .13],
    [111, -1.501, -.491, -1.737, -.121, -.84, -.907, .136],
    [219, -1.291, -.331, -1.856, -.038, -.685, -.809, .089],
    [295, -1.053, -.05, -2.049, .048, -.542, -.696, -.12],
    [374, -1.102, -.096, -1.924, .039, -.627, -.803, -.092],
    [423, -1.261, -.321, -1.769, -.061, -.747, -.959, .09],
    [502, -1.32, -.548, -2.158, -.231, -1.079, -1.093, -.109],
    [567, -1.258, -.47, -2.198, -.17, -.98, -.94, -.218],
    [639, -1.182, -.326, -1.89, -.103, -.742, -.829, .041],
    [727, -1.066, -.158, -1.984, .051, -.562, -.751, -.006],
    [875, -1.091, -.164, -1.93, -.081, -.79, -.786, .092], [highTime.interval, ...lamp],
  ],
  fingers: strokePressure(highTime, [
    [0, .76, .91, -12, 5, .91], [134, .45, .89, -9, 2, .82], [275, .53, .96, -8, 1, .89],
    [370, .91, 1, -11, 3, .95], [420, 1, 1, -13, 6, .99], [507, .91, 1, -14, 8, 1],
    [644, .61, .89, -12, 6, .86], [789, .46, .74, -9, 2, .71], [highTime.interval, ...ready],
  ], [[622, .88, .99], [676, .61, .89], [789, .46, .74], [highTime.interval, .61, .76]]),
};

export const turnStrokes = { 7: opening, 8: lift, 6: high };
const { turn, join } = strokeSequence<SpearKey>(turnStrokes,
  (v, t, hit, out) => turnStrokes[v].poseAt(t, hit, out),
  (v, t, hit, out) => turnStrokes[v].fingers(t, hit, out), 12);
function dropIntoLift(hit: boolean) {
  const cut = exit(hit, first), base = liftStart - 46;
  return turn(7, hit, 8, cut, cut + liftStart - base, 181, local(turnOver.slice(0, 4), base),
    [[395 - base, -1.445, -.479, -1.637, -.13, -.873, -.978, .181],
      [456 - base, -1.485, -.371, -1.572, -.076, -.702, -.937, .147]],
    [[451 - base, .48, .86, -11, 3, .9]]);
}
function sweepUp(hit: boolean) {
  const cut = exit(hit, liftTime), base = highStart - 42;
  return turn(8, hit, 6, cut, cut + highStart - base, 234, local([[812, ...clear], ...climb.slice(0, 5)], base),
    [[845 - base, -1.444, -.411, -1.768, -.139, -.951, -.877, .146],
      [927 - base, -1.502, -.495, -1.734, -.124, -.852, -.91, .141]],
    [[942 - base, .48, .88, -10, 3, .86]]);
}
const drop = dropIntoLift(true), dropPast = dropIntoLift(false);
const raise = sweepUp(true), raisePast = sweepUp(false);
function restart(hit: boolean) {
  return turn(6, hit, 7, highTime.contact + 261, highTime.contact + 420, 95, [
    [108, 1.28, .235, -1.72, 108.21, -40.12, -62.73, 23.67, .6, -.719, .27, 69],
    [180, 1.621, -.758, -1.712, 84.14, -43.82, -54.24, 25, .637, -.834, .197, 38],
  ], [[116, -1.079, -.143, -1.948, .014, -.669, -.778, .053]], []);
}
const reload = restart(true), reloadPast = restart(false);
export function turnCombo(hits: boolean[], loop: boolean) {
  const third = hits.length === 3;
  return join(hits, hits[0] ? drop : dropPast, third ? hits[1] ? raise : raisePast : undefined,
    third && loop ? hits[2] ? reload : reloadPast : undefined);
}
