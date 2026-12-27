import * as T from 'three';
import type { ViewArm } from '@/systems/crystal/gear-hand';
import { digits, mm } from './contact';

// One pose is expressed in a frame whose Y follows the handle. Millimetres
// are measured before the first-person camera scale. Rotations are degrees.
// [palm inclination, roll around shaft, seat, lateral, depth, bank,
//  index/middle/ring/little x 3 phalanges, 4 spreads, thumb opposition,
//  thumb swing, thumb bend x 3, metacarpal arch, index inclination].
// Cached axes are relative to the glove's
// closed pose. The mirrored left rig uses the same sign for curling a digit.
export type GripPose = readonly number[];
export const channels = 29;
const rad = Math.PI / 180;

export function gripBones(arm: ViewArm, side: 'R' | 'L') {
  const sign = side === 'R' ? 1 : -1;
  const neutral = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -sign * Math.PI / 2);
  const q = new T.Quaternion(), rotation = new T.Euler(0, 0, 0, 'YXZ');
  const saved = new T.Quaternion();
  const parent = new T.Quaternion(), axes = new T.Quaternion();
  // Flex is the artist's glove animation. Keep an immutable copy of the
  // reference and restore the mixer's actual output before the next sample.
  arm.flex(1);
  arm.anchor.getWorldQuaternion(saved).invert();
  const bones = digits.flatMap(digit => [1, 2, 3].map(n => {
    const bone = arm.rig.getObjectByName(side + '_' + digit + n)!;
    bone.parent!.getWorldQuaternion(parent);
    axes.copy(neutral).multiply(saved).multiply(parent);
    return {
      bone, undo: axes.clone().invert(), rest: axes.clone().multiply(bone.quaternion),
      original: bone.quaternion.clone(), base: bone.position.clone(),
    };
  }));
  let active = false;
  function restore() {
    if (!active) return;
    for (const joint of bones) {
      joint.bone.quaternion.copy(joint.original);
      joint.bone.position.copy(joint.base);
    }
    active = false;
  }
  const seat = new T.Vector3(), alignment = new T.Quaternion();
  function mount(values: GripPose | Float64Array) {
    q.setFromAxisAngle(up, values[1]! * rad);
    seat.set(sign * values[3]!, 0, values[4]!).multiplyScalar(mm).applyQuaternion(q);
    seat.y = values[2]! * mm;
    rotation.set(values[0]! * rad, values[1]! * rad, sign * values[5]! * rad);
    alignment.setFromEuler(rotation).multiply(neutral);
  }
  // Inverse of the same fitted grip. A wrist-led cut can position the
  // weapon (or a contact probe) without changing the glove or its bones.
  function carry(frame: T.Object3D, values: Float64Array, wrist: T.Vector3, palm: T.Quaternion) {
    mount(values);
    frame.quaternion.copy(palm).multiply(alignment.invert());
    frame.position.copy(arm.rig.position).applyQuaternion(palm).negate().add(wrist)
      .sub(seat.applyQuaternion(frame.quaternion));
  }
  function apply(frame: T.Object3D, values: GripPose | Float64Array) {
    const anchor = arm.anchor;
    mount(values);
    anchor.position.copy(seat).applyQuaternion(frame.quaternion).add(frame.position);
    anchor.quaternion.copy(frame.quaternion).multiply(alignment);
    for (let i = 0; i < bones.length; i++) {
      const { bone, undo, rest, original, base } = bones[i]!;
      if (!active) original.copy(bone.quaternion);
      const thumb = i >= 12, root = i % 3 === 0;
      const curl = thumb ? values[24 + i - 12]! : values[6 + i]!;
      const spread = !root ? 0 : thumb ? values[22]! : values[18 + i / 3]!;
      // The exported palm has no separate metacarpals. Sweep the two
      // mobile knuckles on arcs about the wrist, keeping each ray's length
      // and the entire phalange chain intact. The index can fan separately.
      if (i === 6 || i === 9) {
        const arch = -values[27]! * rad * (i === 6 ? .38 : 1);
        bone.position.copy(base).applyAxisAngle(across, arch);
      }
      const tilt = i === 12 ? values[23]! : i === 0 ? values[28]! : 0;
      rotation.set(tilt * rad, sign * curl * rad, sign * spread * rad);
      bone.quaternion.copy(undo).multiply(q.setFromEuler(rotation)).multiply(rest).normalize();
    }
    active = true;
  }
  const up = new T.Vector3(0, 1, 0);
  const across = new T.Vector3(1, 0, 0);
  return { apply, carry, restore, bones };
}
