import { Euler, MathUtils, Quaternion, Vector3 } from 'three';
import { liftTravel, spearLift } from './short-spear-follow';
import { continuation } from './hammer-stroke';
import { strokePressure } from './grip/pressure';
import { drivingHigh, level, type SpearKey } from './short-spear-strokes';
import { strokeSequence } from './stroke-sequence';

// This take passes through vertical twice. Use ZXY (direction on screen,
// depth, shaft roll) throughout, so drawing under the hand needs neither
// an azimuth flip nor a regrip. The pole guides the elbow, not the wrist.
type Pose = SpearKey extends readonly [number, ...infer K] ? K : never;
const guard: Pose = [1.044, -.475, -2.23, 88.6331, -39.587, -55.8593, 24, .383, -.9244, .1117, 40.5868];
const settle: Pose = [1.1, -.5, -2.176, 86.913, -38.9593, -56.9422, 24, .437, -.88, .135, 40];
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

// The palm and elbow sweep right, up and back on one arc. Transfer to
// the accelerating straight section 40 ms before the chest contact.
const wind = continuation(12, 198, rest, (dt, out) => straight(198 + dt, false, out), [
  [76, 1.291, -.245, -2.045, 97.1714, -41.2333, -59.6446, 24, .5932, -.866, .1926, 52.7177],
  [151, 1.568, .014, -1.89, 105.7833, -43.7549, -57.0378, 25, .759, -.8487, .3207, 68.493],
  [181, 1.556, -.015, -1.978, 112.8071, -44.5629, -50.6983, 26, .7336, -1.0024, .1982, 72.0812],
] satisfies SpearKey[]);
function lower(hit: boolean) {
  return continuation(12, level.interval - 396, (dt, out) => straight(396 + dt, hit, out), rest, [
    [95, 1.15, -.55, -1.736, 103.2669, -35.881, -60.132, 23, .5768, -.9946, .245, 57.1417],
    [200, ...settle],
  ]);
}
const lowerHit = lower(true), lowerMiss = lower(false);
const opening = {
  ...level,
  poseAt(ms: number, hit: boolean, out: Float64Array) {
    if (ms < 198) return wind(ms, out);
    if (ms >= 396) return (hit ? lowerHit : lowerMiss)(ms - 396, out);
    straight(ms, hit, out);
    if (hit) {
      const t = ms - level.contact;
      const press = MathUtils.smoothstep(t, 0, 38) - MathUtils.smoothstep(t, 48, 87);
      out[8]! -= .03 * press;
      out[10]! -= .078 * press;
    }
    return out;
  },
  brace: [
    [0, ...lamp], [126, -1.014, -.05, -2.023, .023, -.64, -.766, -.112],
    [241, -1.231, -.322, -1.809, -.048, -.718, -.94, .084],
    [324, -1.347, -.511, -1.718, -.128, -.936, -.996, .183],
    [462, -1.184, -.364, -1.846, -.067, -.78, -.876, .113],
    [576, -1.074, -.119, -1.96, -.046, -.676, -.748, .057], [level.interval, ...lamp],
  ],
  fingers: strokePressure(level, [
    [0, ...ready], [144, .45, .9, -9, 2, .86], [213, .88, .99, -11, 4, .94],
    [238, 1, 1, -12, 5, .97], [312, .82, .94, -13, 7, 1], [423, .48, .81, -9, 3, .82],
    [level.interval, ...ready],
  ], [[334, .83, .98], [423, .48, .81], [level.interval, .61, .76]]),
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
  [566, -.4343, -2.28, -1.4702, -26.3609, -61.5478, 24.3366, 24.4841, .8221, -1.0982, -.16, 2.7003],
  [596, -.5311, -2.5246, -1.3561, -34.3291, -74.3473, 17.0904, 25.0544, .9083, -1.1639, -.3105, -11.5582],
  [619, -.5901, -2.4017, -1.4794, -34.9715, -68.6176, 16.1055, 24.8246, .8145, -1.1068, -.1923, -5.9891],
  [645, -.635, -2.0637, -1.6941, -25.5686, -54.5831, 19.7601, 25.108, .6758, -.9957, -.038, 2.4179],
];
const strike: Pose = [-.39124208, -1.14423518, -2.745496, -20.21734534, -46.76510322, 19.18407264, 26, .75, -.692, -.47, 16.5];
const axis = new Vector3(0, 1, 0).applyEuler(new Euler(strike[4] * rad, 0, strike[3] * rad, 'ZXY'));
const direction: Pose = [axis.x, axis.y, axis.z, 0, 0, 0, 0, .09, .254, -.46, 10];
const liftStart = 348, liftAt = 720, chargeAt = 669, liftHold = spearLift.draw, liftBrake = spearLift.missStop;
const speed = .0304, push = .0086;
function ascending(t: number, hit: boolean, out: Float64Array) {
  const a = t < 0 ? (speed - push) / (liftAt - chargeAt) : -speed / liftBrake;
  const d = hit && t >= 0 ? liftTravel(t, false) : t * (speed + .5 * t * a);
  for (let i = 0; i < strike.length; i++) out[i + 1] = strike[i]! + d * direction[i]!;
  if (t > 0) {
    const press = hit ? .068 : .033;
    out[10]! -= press * MathUtils.smoothstep(t, 12, spearLift.shoulderStop);
  }
  return out;
}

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
const liftEnd = 1270;
const clear: Pose = [-.498, -1.433, -2.418, -20.2173, -46.7651, 19.1841, 26, .677, -.811, -.292, 13];
function release(hit: boolean) {
  const cut = liftAt + (hit ? liftHold : liftBrake);
  const keys: SpearKey[] = [
    hit ? [cut + 24, -.39124208, -1.14423518, -2.745496, -20.2173, -46.7651, 19.1841, 26, .742, -.693, -.532, 16.8]
      : [cut + 25, -.346, -1.021, -2.884, -20.2173, -46.7651, 19.1841, 26, .765, -.637, -.592, 18.4],
    [812, ...clear], ...climb.slice(0, 3),
    [971, .3963, -.7115, -2.1088, 59.5205, -16.1638, -27.15, 23.908, .3842, -.8214, .5634, 36.856],
    [1023, .8503, -.4956, -1.9921, 89.368, -27.5084, -48.8752, 24.056, .3533, -.9654, .4117, 47.841],
    [1086, 1.1455, -.3915, -1.8791, 99.6676, -36.2514, -56.9952, 24.229, .418, -.9885, .2383, 54.4974],
    [1196, ...settle],
  ];
  return continuation(12, liftEnd - cut, (dt, out) => {
    ascending(cut - liftAt, hit, out);
    if (!hit) out[10]! -= .033 * (MathUtils.smoothstep(cut - liftAt + dt, 12, spearLift.shoulderStop)
      - MathUtils.smoothstep(cut - liftAt, 12, spearLift.shoulderStop));
  }, rest, local(keys, cut));
}
const returnHit = release(true), returnMiss = release(false);
const liftTime = { contact: liftAt - liftStart, hold: liftHold, interval: liftEnd - liftStart, brake: liftBrake };
const lift = {
  ...liftTime,
  poseAt(ms: number, hit: boolean, out: Float64Array) {
    const t = ms - liftTime.contact;
    if (ms < chargeAt - liftStart) return scoop(ms, out);
    const cut = hit ? liftHold : liftBrake;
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
  ], [[462, .8, .96], [558, .49, .86], [782, .43, .75], [liftTime.interval, .61, .76]]),
};

const highStart = 820, highAt = 1240;
const highTime = { contact: highAt - highStart, hold: drivingHigh.hold, interval: highAt - highStart + 562 };
const overhead = continuation(12, highTime.contact - 34, (_, out) => out.set(clear, 1),
  (dt, out) => lunge(drivingHigh.contact - 34 + dt, false, out), local(climb, highStart));
function recover(hit: boolean) {
  return continuation(12, 262, (dt, out) => lunge(drivingHigh.contact + 300 + dt, hit, out), rest, [
    [109, 1.062, -.521, -1.785, 102.339, -32.273, -59.173, 21.78, .5384, -.9071, .195, 55.4712],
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
function dropIntoLift(hit: boolean, cut: number) {
  return turn(7, hit, 8, cut, liftStart, 181, local(turnOver.slice(0, 4), cut),
    [[395 - cut, -1.445, -.479, -1.637, -.13, -.873, -.978, .181],
      [456 - cut, -1.485, -.371, -1.572, -.076, -.702, -.937, .147]],
    [[451 - cut, .48, .86, -11, 3, .9]]);
}
function sweepUp(hit: boolean, cut: number) {
  return turn(8, hit, 6, cut - liftStart, highStart - liftStart, 234, local([[812, ...clear], ...climb.slice(0, 5)], cut),
    [[845 - cut, -1.444, -.411, -1.768, -.139, -.951, -.877, .146],
      [927 - cut, -1.502, -.495, -1.734, -.124, -.852, -.91, .141]],
    [[942 - cut, .48, .88, -10, 3, .86]]);
}
const drop = dropIntoLift(true, 326), dropPast = dropIntoLift(false, 313);
const raise = sweepUp(true, 788), raisePast = sweepUp(false, 781);
function restart(hit: boolean) {
  return turn(6, hit, 7, highTime.contact + 261, highTime.contact + 420, 95, [
    [108, 1.28, .235, -1.72, 108.21, -40.12, -62.73, 23.67, .6, -.719, .27, 69],
    [180, 1.103, -.349, -1.944, 94.62, -37.12, -57.33, 24, .481, -.892, .223, 49],
  ], [[116, -1.079, -.143, -1.948, .014, -.669, -.778, .053]], []);
}
const reload = restart(true), reloadPast = restart(false);
export function turnCombo(hits: boolean[], loop: boolean) {
  const third = hits.length === 3;
  return join(hits, hits[0] ? drop : dropPast, third ? hits[1] ? raise : raisePast : undefined,
    third && loop ? hits[2] ? reload : reloadPast : undefined);
}
