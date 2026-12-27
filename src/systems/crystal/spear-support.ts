import * as T from 'three';
import { handScale, type ViewArm } from './gear-hand';

const rad = Math.PI / 180;

// A straight wrist alone doesn't constrain pronation. Build the arm back
// from the fitted hand, then pivot that entire chain about the aimed point.
// The upper arm stays in the bend plane defined by the thumb side of the
// hand and the requested forearm turn.
export function spearSupport(arm: ViewArm) {
  const upper = arm.rig.userData.upper_mm * handScale / 1000;
  const lower = arm.rig.userData.elbow_mm * handScale / 1000;
  const shoulder = new T.Vector3(), elbow = new T.Vector3(), wrist = new T.Vector3();
  const fore = new T.Vector3(), crease = new T.Vector3(), shaft = new T.Vector3();
  const reach = new T.Vector3(), ray = new T.Vector3(), across = new T.Vector3();
  const rotation = new T.Quaternion(), roll = new T.Quaternion();
  const result = { shoulder, elbow, wrist, rotation };

  return function support(bar: T.Object3D, target: T.Vector3, nominalShoulder: T.Vector3,
    deviation: number, turn: number, minAngle = 30, maxAngle = 110) {
    const { anchor } = arm;
    wrist.copy(arm.rig.position).applyQuaternion(anchor.quaternion).add(anchor.position);
    // In the right glove's rest frame -Z runs along the palm, -X from
    // the little finger towards the index. Undo wrist bend before twist.
    const tilt = deviation * rad;
    fore.set(-Math.sin(tilt), 0, -Math.cos(tilt)).applyQuaternion(anchor.quaternion);
    crease.set(-Math.cos(tilt), 0, Math.sin(tilt)).applyQuaternion(anchor.quaternion)
      .applyAxisAngle(fore, turn * rad);
    elbow.copy(wrist).addScaledVector(fore, -lower);

    // Solve |elbow - target + upper * (-fore cos a + crease sin a)|
    // for the original shoulder distance. At full reach keep a reserve
    // of elbow bend and let the shoulder follow instead of locking out.
    ray.subVectors(target, nominalShoulder);
    reach.subVectors(elbow, target);
    const x = -reach.dot(fore), y = reach.dot(crease);
    const d = (ray.lengthSq() - reach.lengthSq() - upper * upper) / (2 * upper);
    const bend = Math.atan2(y, x) + Math.acos(T.MathUtils.clamp(d / Math.hypot(x, y), -1, 1));
    const angle = T.MathUtils.clamp(bend, minAngle * rad, maxAngle * rad);
    shoulder.copy(elbow).addScaledVector(fore, -upper * Math.cos(angle))
      .addScaledVector(crease, upper * Math.sin(angle));

    // Align the reconstructed shoulder with the old shoulder-to-tip ray.
    // Use the remaining rotation to keep the shaft in its authored plane.
    ray.normalize();
    rotation.setFromUnitVectors(reach.subVectors(target, shoulder).normalize(), ray);
    shaft.set(0, 1, 0).applyQuaternion(bar.quaternion);
    across.copy(shaft).projectOnPlane(ray).normalize();
    shaft.applyQuaternion(rotation).projectOnPlane(ray).normalize();
    const twist = Math.atan2(reach.crossVectors(shaft, across).dot(ray), shaft.dot(across));
    rotation.premultiply(roll.setFromAxisAngle(ray, twist));
    for (const p of [shoulder, elbow, wrist, anchor.position, bar.position]) {
      p.sub(target).applyQuaternion(rotation).add(target);
    }
    bar.quaternion.premultiply(rotation);
    anchor.quaternion.premultiply(rotation);
    return result;
  };
}
