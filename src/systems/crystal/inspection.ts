import * as T from 'three';
import { arc, curve, ease } from '../motion/phrasing';
import type { ViewArm } from './gear-hand';
import type { HandLamp } from './hand-lamp';

export interface Inspection {
  ms: number;
  weight: number;
  alternate: boolean;
}
const duration = 3880;
const waits = [11600, 34200, 27300, 41700, 30900];

/** Presentation time only. Neither waiting nor inspecting consumes a
 * gameplay roll or an input. A fresh scene never resumes mid flourish. */
type Foley = (key: 'glove' | 'bail', pan: number, rate: number, volume: number) => void;
export function inspectionClock(play?: Foley) {
  let quiet = 0, count = 0, previous = -1, yaw = 0, pitch = 0;
  let interrupted = -1, start = -1;
  const sample: Inspection = { ms: 0, weight: 0, alternate: false };
  function update(now: number, facing: number, look: number, safe: boolean, attack = false) {
    const dt = previous < 0 ? 0 : Math.min(100, Math.max(0, now - previous));
    const turning = Math.abs(Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw))) + Math.abs(look - pitch);
    if (now < previous) {
      quiet = count = 0;
      start = interrupted = -1;
    }
    const last = previous;
    previous = now;
    yaw = facing;
    pitch = look;
    const resting = safe && !attack && turning < .0025;
    if (start < 0) {
      quiet = resting ? quiet + dt : 0;
      const wait = waits[count === 0 ? 0 : 1 + (count - 1) % (waits.length - 1)]!;
      if (quiet < wait) return;
      quiet = 0;
      start = now;
      sample.alternate = count++ % 2 === 1;
    }
    if (!resting && interrupted < 0) interrupted = now;
    const fade = interrupted < 0 ? 1 : 1 - ease(now - interrupted, 0, attack ? 70 : 158);
    if (!fade || now - start >= duration) {
      interrupted = start = -1;
      return;
    }
    sample.ms = now - start;
    sample.weight = fade;
    if (play && interrupted < 0) {
      // Play once on crossing each gesture, never while a threat or
      // player input is interrupting it. A stalled frame skips stale cues.
      const crossed = (ms: number) => last < start + ms && sample.ms >= ms && sample.ms - ms < 155;
      if (crossed(204)) play('glove', .29, sample.alternate ? .96 : .88, .43);
      if (crossed(705)) play('bail', -.42, sample.alternate ? 1.06 : .97, .32);
      if (crossed(1680)) play('glove', .13, sample.alternate ? 1.08 : 1.19, .32);
      if (crossed(3220)) play('bail', -.33, sample.alternate ? .86 : .91, .22);
    }
    return sample;
  }
  return { update };
}

// Move the wrist into the light, lift the elbow and roll the forearm.
// Preserve the elbow plane, wrist angle, digit pose and rigid grasp. The
// prop and palm receive exactly the same transform about the wrist.
function carry(arm: ViewArm, side: 'R' | 'L', prop: T.Object3D) {
  const elbow = arm.rig.getObjectByName(side + '_Upper')!;
  const shoulder = new T.Vector3(0, arm.rig.userData.upper_mm / 1000, 0);
  const s = new T.Vector3(), e = new T.Vector3(), w = new T.Vector3();
  const aim = new T.Vector3(), pole = new T.Vector3(), axis = new T.Vector3();
  const fore = new T.Vector3(), direction = new T.Vector3();
  const turn = new T.Quaternion(), rotate = new T.Quaternion();
  const pair = [arm.anchor, prop];
  return (amount: number, x: number, y: number, z: number, out: number, lift: number, roll: number) => {
    elbow.getWorldPosition(e);
    s.copy(shoulder).applyMatrix4(elbow.matrixWorld);
    arm.palm.getWorldPosition(w);
    const hi = e.distanceTo(s), lo = w.distanceTo(e);
    fore.subVectors(w, e).normalize();
    aim.set(x, y, z).lerp(w, 1 - amount);
    axis.subVectors(aim, s);
    const d = T.MathUtils.clamp(axis.length(), Math.abs(hi - lo) + .04, hi + lo - .01);
    axis.normalize();
    aim.copy(s).addScaledVector(axis, d);
    const along = (d * d + hi * hi - lo * lo) / (2 * d);
    pole.set(out, lift, 0).multiplyScalar(amount).add(e).sub(s).projectOnPlane(axis).normalize();
    e.copy(s).addScaledVector(axis, along).addScaledVector(pole, Math.sqrt(Math.max(0, hi * hi - along * along)));
    direction.subVectors(aim, e).normalize();
    turn.setFromUnitVectors(fore, direction);
    turn.premultiply(rotate.setFromAxisAngle(direction, amount * roll * Math.PI / 180));
    for (const node of pair) {
      node.position.sub(w).applyQuaternion(turn).add(aim);
      node.quaternion.premultiply(turn);
    }
    arm.bendTo(s, e, aim);
  };
}

// Milliseconds, approach, residual rotation, travel from one face of
// the implement to the other, and a little vertical settling.
const study = [
  [0, 0, 0, 0, 0], [260, .072, -3, .01, -.034],
  [773, .961, 1.7, .02, .023], [1020, 1, -.9, .03, -.008],
  [1510, .991, .8, .058, .008], [1890, .945, 1.5, .56, .024],
  [2170, 1, -1.4, .969, .006], [2450, .992, .1, 1, -.01],
  [2820, .982, .8, .914, .009], [3220, .713, 2, .32, .028],
  [3600, .082, -1, .04, -.031], [3880, 0, 0, 0, 0],
];

// Wrist position in near-camera space, elbow pole offsets and forearm
// twist (degrees). Each pair keeps the working end in the light at the
// two closest passes. Alternating the order reveals the reverse side.
type Pose = [number, number, number, number, number, number];
const poses: Record<string, [Pose, Pose]> = {
  crowbar: [[0.866, -0.671, -1.414, 0.11, 0.273, -22], [0.872, -0.687, -1.292, -0.173, -0.081, -53.3]],
  baseball_bat: [[0.93, -0.758, -1.471, 0.172, 0.2, -22.3], [0.945, -0.721, -1.337, -0.132, -0.093, -55.7]],
  cane: [[0.955, -0.76, -1.497, 0.169, 0.197, -24.3], [0.949, -0.718, -1.365, -0.143, -0.095, -57.2]],
  telescopic_baton: [[0.869, -0.714, -1.435, 0.221, 0.062, -22.0], [0.898, -0.694, -1.302, -0.186, 0.018, -54.7]],
  short_spear: [[0.984, -0.589, -1.548, 0.234, 0.236, 48.018], [0.985, -0.541, -1.4, 0.162, 0.077, 18.85]],
  long_spear: [[1.026, -0.576, -1.69, 0.218, 0.126, 39.884], [0.937, -0.502, -1.57, 0.094, 0.056, 16.8]],
  trident: [[0.979, -0.562, -1.584, 0.201, 0.189, 44.991], [0.931, -0.513, -1.426, 0.106, 0.036, 15.264]],
  boar_spear: [[0.988, -0.564, -1.595, 0.216, 0.244, 45.449], [0.939, -0.512, -1.44, 0.119, 0.064, 15.113]],
  hook_spear: [[0.978, -0.554, -1.582, 0.252, 0.185, 45.95], [0.949, -0.512, -1.444, 0.137, 0.105, 17.287]],
  iron_hammer: [[0.717, -0.437, -1.261, 0.149, 0.353, -28.4], [0.693, -0.537, -1.203, -0.158, -0.091, -63.1]],
  claw_hammer: [[0.711, -0.447, -1.26, 0.192, 0.254, -29.0], [0.694, -0.538, -1.204, -0.195, -0.083, -63.4]],
  mallet: [[0.796, -0.562, -1.319, 0.209, 0.094, -34.3], [0.787, -0.606, -1.226, -0.251, 0.12, -67.5]],
  pick_hammer: [[0.742, -0.549, -1.304, -0.144, -0.058, -33.9], [0.759, -0.569, -1.186, -0.576, 0.012, -67.1]],
  short_knife: [[0.771, -0.386, -1.297, -0.101, 0.124, 2.9], [0.854, -0.448, -1.204, -0.277, -0.302, -38.6]],
  dagger: [[0.909, -0.582, -1.406, -0.006, 0.032, 6.6], [1.071, -0.613, -1.277, -0.184, -0.354, -39.5]],
  machete: [[0.932, -0.614, -1.485, 0.023, 0.124, 10.7], [1.136, -0.629, -1.416, -0.054, -0.124, -27.2]],
  sabre: [[1.042, -0.584, -1.534, -0.074, 0.253, 3.3], [1.205, -0.707, -1.361, -0.256, -0.243, -41.1]],
  boning_knife: [[0.798, -0.495, -1.342, 0.008, 0.006, 7.0], [0.938, -0.493, -1.264, -0.064, -0.174, -27.9]],
};

export function inspectionRig(right: ViewArm, left: ViewArm, weapon: T.Group, lamp: HandLamp) {
  const grip = carry(right, 'R', weapon), bail = carry(left, 'L', lamp.root);
  const motion = new Float64Array(5);
  function sample(id?: string, take?: Inspection) {
    if (!take || !id) return;
    const pair = poses[id];
    if (!pair) return;
    const [first, second] = pair;
    const { ms, alternate, weight } = take;
    const [, approach, roll, scan, rock] = curve(study, ms, motion);
    const amount = weight * approach!;
    const swing = alternate ? -roll! * .75 : roll!;
    const offset = alternate ? 1 - scan! : scan!;
    const light = weight * arc(ms, 32, 656, 2970, 3840);
    const blend = (i: number) => T.MathUtils.lerp(first[i]!, second[i]!, offset);
    if (amount > 0) grip(amount, blend(0), blend(1) + rock!, blend(2), blend(3), blend(4), blend(5) + swing);
    if (light > 0) bail(light, -1.298 - .103 * offset, -.116 + .055 * offset, -1.44, -.12, .02, -6);
    lamp.cage.rotation.x += light * (.07 + .11 * Math.sin(ms * .004 - .65));
    lamp.illuminate(light);
  }
  return sample;
}
