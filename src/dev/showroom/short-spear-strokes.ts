import { continuation, spline } from './hammer-stroke';
import { driveTravel, pointTravel, shoulderTravel, spearDrive, spearFollow } from './short-spear-follow';

// Coordinates in the near scene, angles in degrees. The fist and the
// blade turn together about the shaft. Pole is measured out from down.
type Pose = readonly [
  x: number, y: number, z: number, yaw: number, pitch: number, roll: number, palm: number,
  shoulderX: number, shoulderY: number, shoulderZ: number, pole: number,
];
export type SpearKey = readonly [ms: number, ...Pose];

const guard: Pose = [.963, -.49, -1.932, 24, 4, 207, 22, .823, -.79, .074, -12];
const clearChest: Pose = [1.015, -.439, -1.957, 29, -9, 203, 25, .792, -1.056, .117, 0];
const clearBuckle: Pose = [1.053, -.839, -2.002, 32, -7, 201, 25, .805, -1.356, .089, 6];

// Once the point has found its line, drive the entire grip along it.
// The shoulder has already started forward. It follows a fraction of
// this distance while the elbow opens. A miss runs THROUGH the mark
// with the same tangent, then brakes before the arm straightens.
function thrust(
  contact: number, hold: number, interval: number, line: Pose,
  shoulder: readonly [number, number, number, number], windup: SpearKey[],
  drive: number, startSpeed: number, endSpeed: number, brake: number,
  pull: SpearKey[], free: SpearKey[],
) {
  const yaw = line[3] * Math.PI / 180, pitch = line[4] * Math.PI / 180;
  const direction = [
    -Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch),
    0, 0, 0, 0, ...shoulder,
  ];
  function along(distance: number, out: Float64Array) {
    for (let i = 0; i < line.length; i++) out[i + 1] = line[i]! + direction[i]! * distance;
    // Carry the shoulder after the point to avoid snapping the elbow straight.
    if (distance > 0) out[10]! -= .41 * distance ** 2;
    return out;
  }
  function key(ms: number, distance: number) {
    const out = along(distance, new Float64Array(line.length + 1));
    out[0] = ms;
    return out;
  }
  const enter = contact - drive, travel = drive * (startSpeed + endSpeed) / 2;
  const gather = spline([...windup, key(enter, -travel)], undefined, [0, ...direction.map(v => v * startSpeed)]);
  const rest = [interval, ...guard];
  const overrun = key(contact + brake, endSpeed * brake / 2);
  const follow = spline([overrun, ...free, rest]);
  const release = contact + hold;
  const caught = spline([[release, ...line], ...pull, rest]);

  function poseAt(ms: number, hit: boolean, out: Float64Array) {
    if (ms < enter) return gather(ms, out);
    const t = ms - contact;
    if (hit && t >= 0) return caught(ms, out);
    if (t >= brake) return follow(ms, out);
    // Signed integral of velocity on each side of contact (scene units/ms).
    const acceleration = t < 0 ? (endSpeed - startSpeed) / drive : -endSpeed / brake;
    return along(t * (endSpeed + acceleration * t / 2), out);
  }
  return { contact, hold, interval, poseAt, along, direction, brake };
}

// The three lines meet the same stationary dummy at the upper chest,
// the leather centre of its buckle, and just inside the innermost ring.
export const level = thrust(238, 48, 658,
  [.799113, -.473918, -2.35406, 27.655, -10.3237, 204, 26, .76, -1.025, .042, -9],
  [-.067, -.045, -.208, -17], [
    [0, ...guard],
    [68, 1.051, -.441, -1.695, 22, -.5, 201, 23, .872, -.88, .256, 2],
    [143, 1.093, -.443, -1.428, 19, -3, 197, 23, .882, -.954, .371, 11],
    [176, 1.147, -.38, -1.514, 25, -8, 199, 25, .842, -.976, .274, 10],
  ], 40, .0075, .0295, 22, [
    [320, .898, -.443, -2.166, 27.655, -10.324, 204, 26, .766, -1.045, .061, -7],
    [382, ...clearChest],
    [496, 1.115, -.565, -1.687, 28, 1, 202, 23, .861, -.881, .218, 1],
    [598, .955, -.485, -1.961, 24, 4.5, 207, 22, .822, -.775, .065, -11],
  ], [
    [306, .713, -.532, -2.49, 28, -11, 205, 25.8, .739, -1.068, -.064, -12],
    [398, 1.055, -.533, -1.871, 30, -7, 202, 24, .811, -1.019, .151, 1],
    [505, 1.133, -.598, -1.642, 27, 2, 202, 23, .861, -.88, .222, 2],
    [602, .956, -.483, -1.973, 24, 4.5, 207, 22, .821, -.774, .063, -11],
  ]);

export const low = thrust(176, 40, 598,
  [.793156, -.967918, -2.40501, 32.5632, -8.80437, 204, 26, .772, -1.453, -.018, -5],
  [-.06, -.056, -.193, -18], [
    [0, ...clearChest],
    [62, 1.116, -.707, -1.644, 27, -8, 199, 24, .876, -1.278, .321, 5],
    [98, 1.163, -.813, -1.518, 25, -11, 197, 23, .869, -1.38, .338, 10],
    [122, 1.207, -.882, -1.69, 30, -9.6, 201, 25, .843, -1.416, .226, 10],
  ], 36, .0075, .028, 23, [
    [249, .91, -.939, -2.219, 32.56, -8.8, 204, 26, .773, -1.456, -.002, -3],
    [314, ...clearBuckle],
    [406, 1.142, -.626, -1.659, 28, -.6, 201, 23, .856, -1.041, .211, 6],
    [529, .956, -.449, -1.97, 24, 4.5, 207, 22, .82, -.776, .061, -12],
  ], [
    [247, .686, -1.053, -2.55, 33, -10, 205, 25.8, .752, -1.51, -.099, -8],
    [328, 1.07, -.957, -1.935, 33, -6, 201, 25, .812, -1.402, .123, 6],
    [417, 1.152, -.648, -1.643, 29, -.4, 201, 23, .858, -1.054, .215, 7],
    [537, .957, -.442, -1.984, 24, 4.5, 207, 22, .82, -.774, .06, -12],
  ]);

export const plantedHigh = thrust(354, spearFollow.draw, 916,
  [.826218, .727817, -2.62018, 33.302, -19.40664, 188, 26, .676, -.593, -.342, 54],
  [-.1, -.09, -.314, -11], [
    [0, ...clearBuckle],
    [82, 1.169, -.501, -1.628, 30, -5, 195, 23, .888, -.958, .251, 21],
    [164, 1.161, .333, -1.581, 30, -7, 185, 23, .902, -.568, .305, 53],
    [236, 1.128, .721, -1.512, 25, -11, 178, 23, .885, -.435, .223, 55],
    [282, 1.205, .84, -1.743, 30, -14, 185, 25, .845, -.445, .099, 64],
  ], 36, .0075, .038, 25, [
    [475, .979, .822, -2.388, 33.302, -19.40664, 188, 26, .68, -.603, -.302, 54],
    [551, 1.159, .785, -2.013, 34, -18, 187, 25, .743, -.528, -.104, 54],
    [654, 1.305, .352, -1.64, 32, -11, 190, 23, .849, -.575, .164, 37],
    [791, 1.065, -.546, -1.839, 26, 3, 206, 22, .849, -.848, .147, -5],
    [861, .954, -.494, -1.966, 24, 4.5, 207, 22, .823, -.792, .062, -12],
  ], [
    [438, .631, .537, -2.903, 34, -20, 189, 25.8, .616, -.705, -.531, 48],
    [534, 1.039, .602, -2.247, 35, -19, 188, 25, .718, -.577, -.192, 54],
    [663, 1.324, .275, -1.608, 32, -11, 190, 23, .855, -.608, .19, 38],
    [797, 1.064, -.56, -1.834, 26, 3, 206, 22, .852, -.85, .151, -4],
    [861, .954, -.494, -1.966, 24, 4.5, 207, 22, .823, -.792, .062, -12],
  ]);

// Begin moving forward while the fist is still rising. Once aligned,
// integrate a quadratic speed ramp to the original mark. This spreads
// more travel over the lead-in without shaving off the last frame.
const { contact, along, direction } = plantedHigh;
const wind = 164, drive = contact - 34;
const startSpeed = .00925, endSpeed = .03842;
function approach(t: number, out: Float64Array) {
  const u = 1 + t / (contact - drive);
  const distance = t * (startSpeed + (endSpeed - startSpeed) * (1 + u + u * u) / 3);
  return along(distance, out);
}
const lead = continuation(12, drive - wind,
  (dt, out) => plantedHigh.poseAt(wind + dt, false, out),
  (dt, out) => approach(drive + dt - contact, out), [
    [58, 1.1131, .695, -1.4992, 20.94, -6.05, 174.32, 23.34, .8982, -.4458, .2654, 55.23],
    [92, 1.1657, .8221, -1.6488, 24.64, -9.47, 180.63, 24.25, .8558, -.4456, .1644, 59.5],
    [121, 1.2107, .9274, -1.8471, 29.54, -14.58, 185.23, 24.75, .7987, -.4848, .0239, 62.39],
    [141, 1.2046, .9606, -1.9984, 32.38, -18.05, 187.35, 25.48, .7619, -.5159, -.0785, 62.51],
  ]);

// With no obstruction the point keeps its incoming tangent. Integrate a
// fast initial brake and a slower tail, leaving room for the elbow to bend.
const { missStop } = spearFollow;
function freeReach(ms: number, out: Float64Array) {
  const u = 1 - ms / missStop;
  const distance = endSpeed * missStop * (.7 * (1 - u ** 5) / 5 + .3 * (1 - u ** 2) / 2);
  along(distance, out);
  // The shoulder is still rolling down as the point changes direction.
  // Pass this velocity into the withdrawal instead of stopping both.
  const roll = (ms / missStop) ** 4;
  out[8]! -= .009 * roll;
  out[9]! -= .024 * roll;
  out[10]! -= .012 * roll;
  return out;
}
// Rejoin the existing withdrawal before the loop hand-off at 536 ms.
const rejoin = 534;
const free = continuation(12, rejoin - contact - missStop,
  (dt, out) => freeReach(missStop + dt, out), (dt, out) => plantedHigh.poseAt(rejoin + dt, false, out), [
    [34, .56, .506, -3.049, 33.5, -19.8, 188, 26, .596, -.697, -.733, 47],
  ]);
const shoulderScale = Math.hypot(direction[7]!, direction[8]!, direction[9]!);
function followThrough(ms: number, hit: boolean, out: Float64Array) {
  const t = ms - contact;
  if (ms <= wind || ms >= rejoin) return plantedHigh.poseAt(ms, hit, out);
  if (ms < drive) return lead(ms - wind, out);
  if (t <= 0) return approach(t, out);
  if (!hit) return t < missStop ? freeReach(t, out) : free(t - missStop, out);
  plantedHigh.poseAt(ms, true, out);
  const point = pointTravel(t), shoulder = shoulderTravel(t) / shoulderScale;
  for (let i = 0; i < 3; i++) {
    out[i + 1]! += direction[i]! * point;
    out[i + 8]! += direction[i + 7]! * shoulder;
  }
  return out;
}
export const high = { ...plantedHigh, brake: missStop, poseAt: followThrough };

// Carry the upper body through the mark. The two shoulder paths start
// with the incoming shoulder velocity and brake later than the fist.
const entry = [0, ...direction.slice(7).map(value => value * endSpeed)];
const caughtBody = spline([
  [0, 0, 0, 0, 0], [40, -.165, -.131, -.453, -5],
  [92, -.373, -.304, -.893, -12], [spearDrive.shoulderStop, -.422, -.37, -1.003, -15],
], entry);
const freeBody = spline([
  [0, 0, 0, 0, 0], [23, -.134, -.113, -.461, -5],
  [64, -.331, -.295, -.886, -12], [110, -.456, -.414, -1.053, -15],
  [139, -.476, -.449, -1.066, -16],
], entry);
const body = new Float64Array(5);
function press(t: number, hit: boolean, out: Float64Array) {
  const u = 1 - t / spearDrive.missStop;
  // Integral of the free point's speed. No velocity discontinuity at
  // the missed target, even when the attack rate changes.
  const travel = hit ? driveTravel(t, false) :
    endSpeed * spearDrive.missStop * (.58 * (1 - u ** 6) / 6 + .42 * (1 - u ** 2) / 2);
  along(0, out);
  for (let i = 0; i < 3; i++) out[i + 1]! += direction[i]! * travel;
  (hit ? caughtBody : freeBody)(t, body);
  for (let i = 1; i <= 4; i++) out[i + 7]! += body[i]!;
  return out;
}

// Pull back along the shaft before opening the arm to the outside.
// Join the old guard only once the right elbow is clear of the chest.
const recoverAt = 300;
function withdrawal(hit: boolean, keys: SpearKey[]) {
  const start = hit ? spearDrive.draw : spearDrive.missStop;
  const recover = continuation(12, recoverAt - start,
    (dt, out) => press(start + dt, hit, out),
    (dt, out) => high.poseAt(contact + recoverAt + dt, hit, out), keys);
  return (t: number, out: Float64Array) => t <= start ? press(t, hit, out) : recover(t - start, out);
}
const pullOut = withdrawal(true, [
  [63, .837, .717, -2.585, 33.302, -19.40664, 188, 26, .474, -.878, -.723, 43],
  [103, 1.206, .738, -2.015, 34, -18, 187, 25, .765, -.623, -.174, 53],
]);
const pullBack = withdrawal(false, [
  [42, .364, .366, -3.341, 33.6, -20, 189, 26, .236, -1.017, -1.279, 38],
  [102, .985, .635, -2.299, 35, -19, 188, 25, .639, -.751, -.457, 48],
  [149, 1.29, .534, -1.765, 34, -15, 188, 24, .827, -.582, .049, 51],
]);
function drivePose(ms: number, hit: boolean, out: Float64Array) {
  const t = ms - contact;
  if (t <= 0 || t >= recoverAt) return high.poseAt(ms, hit, out);
  return (hit ? pullOut : pullBack)(t, out);
}
export const drivingHigh = { ...high, hold: spearDrive.draw, brake: spearDrive.missStop, poseAt: drivePose };
