import { curve } from '@/systems/motion/phrasing';
import type { Vector3 } from 'three';
import { heavyHammer } from './hammer-heavy';

// Each key gives time, upper elevation / yaw relative to the chest, forearm
// pitch / yaw relative to the upper arm, grip pitch / yaw relative to the
// forearm, grip bank, chest turn, right shoulder lift and forward lean.
// Interpolate those offsets BEFORE composing the chain so a parent moving
// between keys also carries the entire distal chain with it.
function compose(pose: Float64Array, radius: number, leftShoulder: Vector3) {
  const [, lift, sweep, fold, cross, cock, twist, , chest, rise, lean] = pose;
  const turn = chest! * Math.PI / 180;
  const side = radius * (Math.cos(turn) - 1);
  const forward = radius * Math.sin(turn);
  leftShoulder.set(-side, -rise! * .4, forward - lean!);
  pose[8] = side;
  pose[10] = -forward - lean!;
  pose[2] = chest! + sweep!;
  pose[3] = lift! + fold!;
  pose[4] = pose[2] + cross!;
  pose[5] = pose[3] + cock!;
  pose[6] = pose[4] + twist!;
}

const { interval, contact, hold } = heavyHammer;
const guard = [-33, -21, 69, 26, -27, 27, 5, 0, 0, 0];
const swing = [
  [0, ...guard],
  [45, -36, -16, 75, 29, -29, 25, 9, -4, -.026, -.018],
  [109, -16, -12, 80, 32, -23, 21, 2, -15, .022, -.044],
  [169, 8, -10, 82, 33, -15, 18, -5, -25, .145, -.059],
  // The shoulder starts forward with the head still going back. The elbow
  // crests first, then the grip, then the striking face.
  [217, 27, -15, 81, 38, -7, 15, -7, -27, .23, -.04],
  [253, 36, -27, 74, 42, -3, 14, -8, -17, .222, -.01],
  [282, 37, -40, 66, 44, 1, 14, -8, -1, .18, .042],
  [310, 33, -42, 51, 40, 5, 13, -7, 10, .146, .084],
  [335, 26, -39, 35, 35, 1, 11, -4, 16, .128, .106],
  [358, 19, -37, 16, 31, -3, 10, 0, 20, .116, .121],
  [377, 14, -35, 1, 29, -14, 10, 1, 22, .103, .135],
  [400, 9, -33, -7, 27, -43, 10, 2, 24, .09, .146],
  [432, -1, -27, -14, 26, -45, 10, 9, 27, .054, .158],
  [478, -18, -18, -16, 23, -39, 10, 16, 32, -.031, .118],
  [547, -37, -11, 7, 23, -32, 11, 24, 34, -.116, .018],
  [625, -47, -13, 36, 30, -28, 16, 25, 26, -.138, -.032],
  [726, -54, -19, 63, 38, -19, 21, 16, 11, -.108, -.05],
  [841, -40, -23, 71, 36, -26, 25, 10, -2, -.025, -.02],
  [937, -31, -21, 68, 26, -25, 25, 5, -1, .014, .004],
  [interval, ...guard],
];
const impact = [...curve(swing, contact, new Float64Array(11)).slice(1)];
const rebound = [
  [contact, ...impact],
  [contact + hold, ...impact],
  [459, 7, -33, -5, 27, -42, 10, 3, 24, .073, .136],
  [488, -2, -28, -3, 27, -36, 11, 7, 26, .033, .105],
  [536, -16, -22, 5, 24, -32, 13, 13, 28, -.035, .043],
  [615, -32, -18, 28, 27, -28, 16, 18, 21, -.079, -.014],
  [737, -47, -19, 63, 36, -24, 19, 13, 6, -.046, -.029],
  [850, -39, -22, 72, 35, -28, 22, 8, -2, -.01, -.019],
  [946, -31, -21, 68, 26, -25, 25, 4, -1, .012, .002],
  [interval, ...guard],
];
const doubleSwing = [
  ...swing.filter(key => key[0]! <= 625),
  [736, -49, -19, 63, 37, -19, 19, 17, 9, -.101, -.033],
  [880, -40, -20, 71, 35, -24, 24, 10, -1, -.044, -.025],
  [1021, -33, -15, 75, 29, -28, 23, 7, -7, -.008, -.029],
  ...swing.filter(key => key[0]! >= 109).map(([t, ...channels]) => [interval + t!, ...channels]),
];
export const drivenHammer = { ...heavyHammer, swing, rebound, doubleSwing, compose };

// V4 keeps the V3 shoulder, upper arm and contact pose. Author the two
// relative pitch rates together so wrist rotation builds while the forearm
// is still opening. Columns: ms, fold (deg, deg/ms), cock (deg, deg/ms).
// The end tangents match the free swing on either side of this interval.
const releaseKeys = [
  [282, 66, -.36419, 1, .14035],
  [310, 51.59, -.658, 5.44, 0],
  [335, 35.49, -.757, 2.69, -.176],
  [358, 17.37, -.813, -3.15, -.424],
  [377, 3.73, -.603, -16.71, -1.045],
  [contact, impact[2]!, -.453, impact[4]!, -1.444],
  [400, -7.78, -.358, -46.32, -.936],
  [411, -10.89, -.217, -48.87, .233],
  [432, -14, -.07254, -45, 0],
] as const;

function release(ms: number, pose: Float64Array) {
  if (ms < releaseKeys[0][0] || ms > releaseKeys[releaseKeys.length - 1]![0]) return;
  let i = 0;
  while (ms > releaseKeys[i + 1]![0]) i++;
  const a = releaseKeys[i]!, b = releaseKeys[i + 1]!;
  const dt = b[0] - a[0], u = (ms - a[0]) / dt;
  const mix = u * u * (3 - 2 * u), h = dt * u * (1 - u);
  for (const j of [1, 3] as const) {
    pose[j + 2] = a[j] + (b[j] - a[j]) * mix + h * ((1 - u) * a[j + 1]! - u * b[j + 1]!);
  }
}

export const releasedHammer = { ...drivenHammer, release };

// V6 keeps the V4 face centre and normal. Roll the hammer about that
// normal while the shaft settles diagonally into the hand. Lower the
// elbow's IK pole over the downswing, before the wrist releases.
// ms, face roll (deg), extra palm pitch / roll (deg), pole drop (mm).
const pressed = [16, 17, -26, 94];
const followThrough = [
  [242, 0, 0, 0, 0],
  [290, 1, 1, -3, 18],
  [325, 3, 4, -8, 46],
  [352, 5, 9, -15, 63],
  [377, 10, 14, -22, 86],
  [contact, ...pressed],
  [406, 20, 17, -26, 95],
  [441, 14, 11, -20, 64],
  [491, 3, 3, -5, 23],
  [560, 0, 0, 0, 0],
];
const unseat = [
  [contact, ...pressed],
  [contact + hold, ...pressed],
  [465, 15, 15, -23, 88],
  [503, 9, 8, -10, 44],
  [560, 1, 1, -1, 7],
  [607, 0, 0, 0, 0],
];

export function hammerRoll(ms: number, hit: boolean, out: Float64Array) {
  return curve(hit && ms >= contact ? unseat : followThrough, ms, out);
}

export const rolledHammer = { ...releasedHammer, roll: hammerRoll };
