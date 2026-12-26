import * as T from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import type { Hands } from '@/systems/crystal/equipment';
import { arc, curve } from '@/systems/motion/phrasing';
import { heavyHammer } from './hammer-heavy';
import { drivenHammer, releasedHammer, rolledHammer } from './hammer-drive';
import { forehandHammer } from './hammer-forehand';
import { backhandHammer } from './hammer-backhand';
import { hammerHeads } from './hammer-heads';
import { composeStroke, type StrokeTransition } from './hammer-stroke';

// An isolated first-person performance. Times are in ms. The angular channels
// describe the upper arm and forearm in camera space (elevation / inward yaw),
// then the fist (pitch / yaw / bank). Last three values move the shoulder.
// Local -Z is forward. Positive pitch draws the head back toward the player.
const hammerTiming = { interval: 690, contact: 267, hold: 28 };
const { interval } = hammerTiming;

const guard = [-33, -21, 36, 5, 9, 32, 5, 0, 0, 0];
const contact = [hammerTiming.contact, 4, -16.4, 8, 22.5, -35, 33, 2, -.042, .2, -.36];
// Keep the free swing's tangent right up to impact, even on a hit.
const swing = [
  [0, ...guard],
  [40, -36, -24, 36, 7, 7, 32, 3, .02, -.018, .01],
  [90, -41, -18, 45, 12, 20, 30, 0, .055, .035, .035],
  [132, -40, -13, 52, 17, 35, 26, -4, .049, .08, .04],
  [162, -34, -12, 51, 18, 37, 24, -7, .05, .114, -.009],
  [205, -26, -18, 42, 23, 28, 24, -7, .04, .14, -.093],
  [242, -10, -27, 19, 30, -5, 29, -1.7, .004, .178, -.218],
  [258, -.6, -22.6, 10.2, 26.2, -23.6, 32.8, 1.5, -.023, .195, -.298],
  contact,
  [278, 8, -8.3, 2.3, 18.2, -45, 32.3, 2.3, -.068, .202, -.432],
  [300, 4.5, -1.5, -5, 20, -53.5, 36, 6, -.121, .18, -.512],
  [345, -17, 2, -10, 30, -59, 40, 12, -.168, .075, -.46],
  [389, -33, 2, -5, 30, -51, 42, 14, -.134, .026, -.305],
  [461, -48, -7, 10, 22, -26, 41, 10, -.025, -.022, -.13],
  [552, -43, -21, 29, 9, -2, 36, 7, .04, -.038, .038],
  [634, -32, -22, 37, 5, 10, 32, 5, .01, .005, .008],
  [interval, ...guard],
];
const rebound = [
  contact,
  [hammerTiming.contact + hammerTiming.hold, ...contact.slice(1)],
  [310, 3, -17, 9, 23, -32, 33, 2, -.04, .202, -.328],
  [350, -6, -19, 20, 26, -17, 34, 1, -.04, .174, -.204],
  [382, -15, -19, 28, 25, -12, 34, 0, -.01, .135, -.116],
  [438, -27, -21, 32, 21, -9, 34, 3, .02, .068, -.06],
  [506, -36, -23, 34, 12, -4, 35, 7, .035, .008, -.01],
  [580, -35, -22, 35, 6, 6, 34, 6, .017, -.008, .02],
  [635, -32.5, -21, 36.5, 4.6, 9.5, 31.5, 4.8, 0, 0, .005],
  [interval, ...guard],
];

// Translation of the lantern grip, swing of the hanging cage, finger closure.
// The bail retreats before the strike. The mass below it changes direction later.
const brace = [
  [0, 0, 0, 0, 0, .954],
  [80, -.034, -.066, .025, -.018, .975],
  [185, -.181, -.18, .108, -.071, .994],
  [hammerTiming.contact, -.245, -.227, .15, .013, 1],
  [336, -.267, -.218, .145, .094, 1],
  [487, -.094, -.092, .046, -.045, .972],
  [610, .005, .008, -.01, .01, .952],
  [interval, 0, 0, 0, 0, .954],
];

// After a miss the elbow pulls the hand back low. Carry that lift directly
// into the next windup, keeping the lantern tucked until the second strike.
function nextStroke(keys: number[][], from: number) {
  return keys.filter(key => key[0]! >= from).map(key => [interval + key[0]!, ...key.slice(1)]);
}
const doubleSwing = [
  ...swing.filter(key => key[0]! <= 461),
  [554, -45, -18, 23, 10, -8, 39, 9, .02, -.045, .01],
  [675, -40, -22, 34, 6, 4, 33, 6, .039, -.018, .015],
  [766, -42, -19, 43, 11, 19, 30, 0, .055, .03, .034],
  ...nextStroke(swing, 132),
];
const doubleBrace = [
  ...brace.filter(key => key[0]! <= 336),
  [505, -.183, -.15, .11, -.055, .978],
  [663, -.087, -.085, .056, .022, .96],
  [766, -.109, -.107, .063, -.026, .975],
  ...nextStroke(brace, 185),
];

export const hammerDrafts = {
  1: { ...hammerTiming, swing, rebound, brace, doubleSwing, doubleBrace },
  2: heavyHammer,
  3: drivenHammer,
  4: releasedHammer,
  // V5 shares the entire V4 weapon take. The two hands are solved after
  // the prop and lamp are placed, in the workshop's grip controller.
  5: releasedHammer,
  6: rolledHammer,
  7: forehandHammer,
  8: backhandHammer,
};
type HammerClip = (typeof hammerDrafts)[keyof typeof hammerDrafts];
export type SingleHammer = 0 | keyof typeof hammerDrafts;
export type HammerVersion = SingleHammer | 9 | 10;

export function hammerTake(hands: Hands, bar: T.Object3D, lamp: T.Object3D, id: string) {
  const head = hammerHeads[id]!;
  const arm = hands.rightArm;
  const handle = bar.children[0]!;
  const original = handle.position.clone();
  const rest = handle.quaternion.clone();
  const cage = lamp.getObjectByName('Cage')!;
  const elbow = new T.Vector3(), wrist = new T.Vector3(), axis = new T.Vector3();
  const leftShoulder = new T.Vector3();
  const upperLength = handScale * arm.rig.userData.upper_mm / 1000;
  const lowerLength = handScale * arm.rig.userData.elbow_mm / 1000;
  const palm = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2);
  const angles = new T.Euler(0, 0, 0, 'YZX');
  const pose = new Float64Array(15), left = new Float64Array(8), roll = new Float64Array(5);
  const lateral = new T.Vector3(0, 0, 1);
  const rad = Math.PI / 180;
  const shoulderRadius = .823;
  // Index the striking end (-X in the archive) forward. Centre the curved
  // pick grip and align its tangent with the same +Y palm axis.
  const mount = new T.Quaternion().setFromEuler(new T.Euler(-Math.atan(head.grip?.slope ?? 0), -Math.PI / 2, 0));
  const offset = original.clone();
  if (head.grip) offset.x -= head.grip.offsetMm * handScale / 1000;
  offset.applyQuaternion(mount);
  offset.y += head.lift;
  function bind({ label, detail, point }: typeof head.front) {
    const local = new T.Vector3(...point);
    const mounted = local.clone().multiply(handle.scale).applyQuaternion(mount).add(offset);
    return { label, detail, mounted, position: () => handle.localToWorld(local.clone()) };
  }
  const front = bind(head.front), back = bind(head.back);
  const stance = head.stance && {
    guard: new T.Vector3(...head.stance.guard),
    overhead: new T.Vector3(...head.stance.overhead),
  };

  function restore() {
    handle.position.copy(original);
    handle.quaternion.copy(rest);
  }

  /** Only archived takes use the legacy miss-then-hit flag. */
  function sample(clip: HammerClip, ms: number, hit: boolean, paired: boolean, transition?: StrokeTransition) {
    const time = paired && hit ? clip.interval + ms : ms;
    leftShoulder.set(0, 0, 0);
    let faceRoll: number | undefined;
    if (transition || 'arms' in clip) {
      if (transition) {
        pose.set(transition.pose);
        composeStroke(pose, shoulderRadius, leftShoulder);
        left.set(transition.brace);
      } else if ('arms' in clip) {
        clip.arms(ms, hit, pose, shoulderRadius, leftShoulder);
        curve(clip.brace, ms, left);
      }
      faceRoll = pose[14]!;
      lamp.rotateOnWorldAxis(lateral, left[6]! * rad);
      // The bail pitches in the hand. Compensate at the hinge so the
      // suspended cage keeps its own fore/aft swing.
      lamp.rotateX(left[7]! * rad);
      cage.rotation.x -= left[7]! * rad;
    } else {
      if (hit && ms >= clip.contact) curve(clip.rebound, ms, pose);
      else {
        curve(paired ? clip.doubleSwing : clip.swing, time, pose);
        if ('release' in clip) clip.release(ms, pose);
      }
      if ('compose' in clip) clip.compose(pose, shoulderRadius, leftShoulder);
      if ('roll' in clip) faceRoll = clip.roll(ms, hit, roll)[1]!;
      curve(paired ? clip.doubleBrace : clip.brace, time, left);
    }
    const [, up, turn, lower, reach, pitch, yaw, bank, dx, dy, dz] = pose;
    handle.position.copy(offset);
    handle.quaternion.copy(mount);
    const shoulder = axis.set(shoulderRadius, -.758, .074);
    elbow.set(0, 0, -upperLength).applyEuler(angles.set(up! * rad, turn! * rad, 0)).add(shoulder);
    wrist.set(0, 0, -lowerLength).applyEuler(angles.set(lower! * rad, reach! * rad, 0)).add(elbow);
    bar.quaternion.setFromEuler(angles.set(pitch! * rad, yaw! * rad, bank! * rad));
    arm.anchor.quaternion.copy(bar.quaternion).multiply(palm);
    arm.anchor.position.copy(arm.rig.position).applyQuaternion(arm.anchor.quaternion).negate().add(wrist);
    // ViewArm takes a pole in the z = -.85 plane. Slide the authored elbow
    // parallel to the shoulder-wrist axis so the solver reproduces its bend.
    axis.sub(wrist);
    elbow.addScaledVector(axis, (-.85 - elbow.z) / axis.z);
    arm.flex(left[5]!);
    arm.solve(elbow.x, elbow.y, 0);
    arm.anchor.position.add(axis.set(dx!, dy!, dz!));
    if (stance) {
      // The long spike would pass low and left of the short hammer's
      // target. Open the guard, then draw the shoulder back as the pick
      // comes over the top. Both stances meet outside the combo splices.
      const overhead = clip === rolledHammer && !transition ? arc(ms, 160, 285, 455, 560) : 0;
      arm.anchor.position.addScaledVector(axis.lerpVectors(stance.guard, stance.overhead, overhead), handScale / 1000);
    }
    // Carry the whole arm across to meet the same pad with a different
    // hammer back. Stay inside the common drive, clear of both splices,
    // with the offset constant throughout impact and its hold.
    if (clip === backhandHammer && !transition && head.backhandMm) {
      arm.anchor.position.x += head.backhandMm * handScale / 1000 * arc(ms, 134, 180, 216, 252);
    }
    bar.position.copy(arm.anchor.position);
    if (faceRoll !== undefined) {
      // Pivot at the striking face, not the grip. The palm and elbow are
      // solved against this new handle transform in the grip controller.
      axis.copy(front.mounted).applyQuaternion(bar.quaternion).add(bar.position);
      bar.rotateZ(faceRoll * rad);
      bar.position.copy(front.mounted).applyQuaternion(bar.quaternion).negate().add(axis);
    }

    axis.set(left[1]!, left[2]!, left[3]!);
    hands.leftArm.anchor.position.add(axis);
    lamp.position.add(axis);
    cage.rotation.x += left[4]!;
    // Solve relative to the moving left shoulder while keeping the lamp
    // and its gripping hand at the same authored position.
    hands.leftArm.anchor.position.sub(leftShoulder);
    hands.leftArm.solve(-1.8 + left[1]!, -1.11 + left[2]!, 0);
    hands.leftArm.anchor.position.add(leftShoulder);
  }
  return { front, back, sample, restore };
}
