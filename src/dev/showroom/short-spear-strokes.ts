import { continuation, spline } from './hammer-stroke';
import { driveTravel, pointTravel, shoulderTravel, spearDrive, spearFollow } from './short-spear-follow';

// Coordinates in the near scene, angles in degrees. The fist and the
// blade turn together about the shaft. Pole is measured out from down.
type Pose = readonly [
  x: number, y: number, z: number, yaw: number, pitch: number, roll: number, palm: number,
  shoulderX: number, shoulderY: number, shoulderZ: number, pole: number,
];
export type SpearKey = readonly [ms: number, ...Pose];

// Keep the thumb side of the fist close to the elbow bend plane.
// Carry the elbow out with the hand as the shoulder comes forward.
const guard: Pose = [1.19, -.51, -2.14, 51.4, 5.84, 216, 24, .518, -.86, .12, 37.2];
const settleGuard: Pose = [1.197, -.49, -2.165, 50.9, 6.2, 216, 24, .519, -.85, .1, 37];
const clearChest: Pose = [1.222, -.385, -2.123, 48.814, -13.651, 203, 25, .627, -1.1231, .1104, 65.7531];
const clearBuckle: Pose = [1.228, -.804, -2.128, 49.0594, -13.1082, 201, 25, .6306, -1.4139, .0691, 64.5692];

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
  [1.0816547, -0.2729855, -2.6114005, 42, -17.9, 204, 26, 0.656, -1.11, -0.083, 68.6],
  [-.082, -.059, -.327, -4], [
    [0, ...guard],
    [68, 1.129, -.448, -1.772, 53.7334, -11.0943, 201, 23, .5952, -.9547, .2821, 58.3099],
    [143, 1.092, -.482, -1.53, 54.8449, -15.152, 197, 23, .5969, -1.0448, .3575, 65.633],
    [176, 1.403, -.245, -1.815, 47.2674, -17.2276, 201, 25, .6943, -1.0556, .2756, 70.3645],
  ], 40, .0075, .0295, 22, [
    [320, 1.2, -.216, -2.48, 42, -17.9, 204, 26, .67, -1.117, -.012, 69],
    [382, ...clearChest],
    [496, 1.15, -.55, -1.736, 53.3799, -10.7159, 202, 23, .5768, -.9946, .245, 57.1417],
    [598, ...settleGuard],
  ], [
    [306, .995, -.33, -2.693, 43.4536, -19.0421, 205, 25.8, .6213, -1.1575, -.1284, 68.708],
    [398, 1.239, -.524, -2.036, 49.0197, -14.2488, 202, 24, .631, -1.1034, .1645, 63.9659],
    [505, 1.155, -.567, -1.715, 54.0996, -10.235, 202, 23, .5897, -.9937, .2688, 56.5784],
    [602, ...settleGuard],
  ]);

export const low = thrust(176, 40, 598,
  [1.0081329, -0.7311971, -2.6471849, 44.6, -17.7, 204, 26, 0.67, -1.554, -0.1, 67.6],
  [-.084, -.049, -.319, -4], [
    [0, ...clearChest],
    [62, 1.145, -.74, -1.735, 53.3719, -12.6223, 199, 24, .6196, -1.3342, .2911, 62.9165],
    [98, 1.15, -.865, -1.572, 55.8267, -13.3458, 197, 23, .6345, -1.4538, .3179, 64.0758],
    [122, 1.346, -.708, -1.844, 49.4441, -15.6432, 201, 25, .6758, -1.4968, .2259, 68.157],
  ], 36, .0075, .028, 23, [
    [249, 1.132, -.675, -2.522, 44.6, -17.7, 204, 26, .69, -1.535, -.036, 68],
    [314, ...clearBuckle],
    [406, 1.165, -.65, -1.756, 53.335, -10.3021, 201, 23, .5921, -1.1441, .2366, 57.9121],
    [529, ...settleGuard],
  ], [
    [247, .936, -.8, -2.751, 45.575, -19.0796, 205, 25.8, .6422, -1.5898, -.1661, 68.3553],
    [328, 1.238, -.921, -2.089, 48.7734, -13.4436, 201, 25, .6312, -1.4548, .1235, 63.7978],
    [417, 1.171, -.638, -1.746, 53.235, -10.6469, 201, 23, .6067, -1.1476, .236, 58.1175],
    [537, ...settleGuard],
  ]);

export const plantedHigh = thrust(354, spearFollow.draw, 916,
  [0.826218, 0.727817, -2.62018, 33.302, -19.40664, 188, 26, .49, -.586, -.315, 79],
  [-.1, -.09, -.314, 1], [
    [0, ...clearBuckle],
    [82, 1.169, -.501, -1.628, 53.7033, -13.1746, 195, 23, .6379, -1.0199, .2223, 61.4302],
    [164, 1.161, .333, -1.581, 46.0336, -15.9292, 185, 23, .6802, -.624, .302, 71.1251],
    [236, 1.128, .721, -1.512, 43.3773, -16.114, 178, 23, .6627, -.4726, .2159, 73.582],
    [282, 1.205, .84, -1.743, 40.1216, -15.045, 185, 25, .626, -.4525, .1209, 74.6362],
  ], 36, .0075, .038, 25, [
    [475, .979, .822, -2.388, 33.302, -19.40664, 188, 26, .4541, -.5224, -.2928, 77.7027],
    [551, 1.159, .785, -2.013, 40.009, -17.8956, 187, 25, .5388, -.4988, -.098, 75.2882],
    [654, 1.305, .352, -1.64, 45.2293, -15.1835, 190, 23, .6243, -.6016, .1782, 72.8996],
    [791, 1.065, -.546, -1.839, 56.8664, -8.3988, 206, 22, .5321, -.9115, .1809, 52.7309],
    [861, ...settleGuard],
  ], [
    [438, .631, .537, -2.903, 34, -20, 189, 25.8, .3964, -.6606, -.5077, 79.5514],
    [534, 1.039, .602, -2.247, 35, -19, 188, 25, .4883, -.5822, -.1566, 77.8744],
    [663, 1.324, .275, -1.608, 45.4874, -16.1498, 190, 23, .6367, -.6326, .1858, 72.4795],
    [797, 1.064, -.56, -1.834, 57.7712, -8.6446, 206, 22, .5621, -.9218, .1777, 52.7344],
    [861, ...settleGuard],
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
    [58, 1.081, .695, -1.4992, 43.3219, -16.5869, 174.32, 23.34, .6911, -.5004, .2275, 75.4986],
    [92, 1.1657, .8221, -1.6488, 40.3379, -14.5392, 180.63, 24.25, .6471, -.4652, .1737, 75.0847],
    [121, 1.2107, .9274, -1.8471, 39.0732, -14.7674, 185.23, 24.75, .5924, -.4404, .0216, 73.7552],
    [141, 1.2046, .9606, -1.9984, 38.4886, -17.0332, 187.35, 25.48, .5568, -.4333, -.0907, 74.606],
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
    [34, .56, .506, -3.049, 33.5, -19.8, 188, 26, .367, -.6774, -.6687, 80.6686],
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
  [0, 0, 0, 0, 0], [40, -.208, -.17, -.449, -1],
  [92, -.401, -.36, -.846, 0], [spearDrive.shoulderStop, -.443, -.421, -1.01, .5],
], entry);
const freeBody = spline([
  [0, 0, 0, 0, 0], [23, -.18, -.152, -.46, -1.5],
  [64, -.377, -.347, -.881, -1.5], [110, -.471, -.455, -1.054, -.5],
  [139, -.489, -.49, -1.094, -.7],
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
  [63, .837, .717, -2.585, 33.302, -19.40664, 188, 26, .218, -.806, -.693, 77.5],
  [103, 1.206, .738, -2.015, 40.6175, -17.563, 187, 25, .5561, -.5919, -.1687, 75.0977],
]);
const pullBack = withdrawal(false, [
  [42, .364, .366, -3.341, 33.6, -20, 189, 26, .105, -1.04, -1.138, 77],
  [102, .985, .635, -2.299, 35, -19, 188, 25, .3926, -.7065, -.41, 78.3135],
  [149, 1.29, .534, -1.765, 43.1324, -16.1704, 188, 24, .6187, -.608, .0593, 75.1148],
]);
function drivePose(ms: number, hit: boolean, out: Float64Array) {
  const t = ms - contact;
  if (t <= 0 || t >= recoverAt) return high.poseAt(ms, hit, out);
  return (hit ? pullOut : pullBack)(t, out);
}
export const drivingHigh = { ...high, hold: spearDrive.draw, brake: spearDrive.missStop, poseAt: drivePose };
