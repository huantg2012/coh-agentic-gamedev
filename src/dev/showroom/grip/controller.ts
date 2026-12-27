import * as T from 'three';
import type { Hands } from '@/systems/crystal/equipment';
import type { ViewArm } from '@/systems/crystal/gear-hand';
import { spearSupport } from '@/systems/crystal/spear-support';
import { motions } from '@/systems/arsenal/motion';
import { arc } from '@/systems/motion/phrasing';
import type { SingleHammer } from '../hammer-take';
import { hammerHeads } from '../hammer-heads';
import { spearHeads } from '../spear-heads';
import type { StrokeTransition } from '../hammer-stroke';
import { gripBones } from './pose';
import { gripPhrases } from './phrases';
import { handleSurface, handSurface, mm } from './contact';

export type Hand = 'R' | 'L';
const back = new T.Vector3(0, 0, -1);

// Work relative to the animated shoulder, not the close camera. Rotate
// the IK problem so the shoulder–wrist line is along Z. This avoids a
// singular pole projection when that line is parallel to the screen.
function gripArm(arm: ViewArm, side: Hand, shoulder: T.Object3D, frame: T.Object3D, object: T.Object3D, id: string) {
  const reference = new T.Vector3(side === 'R' ? .823 : -.823, -.758, .074);
  const reach = (arm.rig.userData.upper_mm + arm.rig.userData.elbow_mm) * mm;
  const elbow = shoulder.parent!;
  const rig = gripBones(arm, side);
  const s = new T.Vector3(), e = new T.Vector3(), w = new T.Vector3();
  const axis = new T.Vector3(), pole = new T.Vector3(), align = new T.Quaternion();
  const saved = new T.Vector3(), orientation = new T.Quaternion();
  const fore = new T.Vector3(), palm = new T.Vector3(), shaft = new T.Vector3();
  const direction = new T.Vector3(hammerHeads[id]?.grip?.slope ?? 0, 1, 0).normalize();
  function readArm() {
    shoulder.getWorldPosition(s);
    elbow.getWorldPosition(e);
    arm.palm.getWorldPosition(w);
    fore.subVectors(w, e).normalize();
    palm.set(0, 1, 0).transformDirection(arm.palm.matrixWorld);
    shaft.copy(direction);
    if (side === 'R') shaft.applyQuaternion(object.quaternion);
    shaft.applyQuaternion(frame.quaternion);
  }
  function solve(values: Float64Array, allowReach = false, wrist?: T.Vector3) {
    const anchor = arm.anchor;
    rig.apply(frame, values);
    if (wrist) {
      // A forearm-led stroke has already placed the wrist. Carry the
      // whole fitted grasp to it, including the grip's off-axis offset.
      axis.copy(arm.rig.position).applyQuaternion(anchor.quaternion).add(anchor.position);
      axis.subVectors(wrist, axis);
      frame.position.add(axis);
      anchor.position.add(axis);
    }
    saved.copy(anchor.position);
    orientation.copy(anchor.quaternion);
    axis.copy(arm.rig.position).applyQuaternion(orientation).add(saved).sub(s);
    if (allowReach) {
      // Ease the shoulder forward over the last few cm instead of snapping
      // to a straight elbow at the two-bone solver's reach limit.
      const reserve = 24 * mm;
      const d = axis.length() - reach + reserve;
      if (d > 0) {
        const travel = d < reserve ? .5 * d * d / reserve : d - .5 * reserve;
        axis.normalize();
        s.addScaledVector(axis, travel);
        e.addScaledVector(axis, travel);
      }
    }
    align.setFromUnitVectors(axis.normalize(), back);
    pole.subVectors(e, s).applyQuaternion(align).add(reference);
    anchor.position.sub(s).applyQuaternion(align).add(reference);
    anchor.quaternion.premultiply(align);
    arm.solve(pole.x, pole.y, 0);
    anchor.quaternion.copy(orientation);
    anchor.position.copy(saved);
  }
  function angles() {
    readArm();
    return [T.MathUtils.radToDeg(fore.angleTo(palm)), T.MathUtils.radToDeg(palm.angleTo(shaft))];
  }
  const index = arm.rig.getObjectByName(side + '_index1')!;
  const little = arm.rig.getObjectByName(side + '_little1')!;
  const neutral = new T.Vector3(), across = new T.Vector3(), base = new T.Vector3();
  const unbend = new T.Quaternion();
  // A straight wrist can still leave the palm facing backwards. Remove
  // wrist bend and compare the thumb side with the elbow flexion plane.
  // A fully extended arm has no well-defined reference plane.
  function forearmTurn() {
    readArm();
    neutral.subVectors(s, e).projectOnPlane(fore);
    if (neutral.lengthSq() < 1e-8) return undefined;
    index.getWorldPosition(across).sub(little.getWorldPosition(base));
    across.applyQuaternion(unbend.setFromUnitVectors(palm, fore)).projectOnPlane(fore);
    return T.MathUtils.radToDeg(neutral.angleTo(across));
  }
  let skin: ReturnType<typeof handSurface> | undefined;
  const surfaces = new Map<boolean, ReturnType<typeof handleSurface>>();
  function contacts(preview: boolean) {
    skin ??= handSurface(arm);
    const key = side === 'R' && preview;
    if (!surfaces.has(key)) surfaces.set(key, handleSurface(object, frame, id, key));
    return skin.read(frame, surfaces.get(key)!, true);
  }
  return {
    frame, arm, angles, forearmTurn, contacts, readArm, solve, fit: rig.apply, restore: rig.restore,
    s, e, w, fore, palm, shaft, carry: rig.carry,
  };
}

export function gripController(hands: Hands, id: string, shoulders: T.Object3D[], bar: T.Object3D, lantern: T.Object3D) {
  const motion = motions[id]!, track = motion.track;
  const tangent = new T.Object3D();
  const bailAngle = lantern.getObjectByName('Lantern')!.userData.hold_angle - Math.PI / 2;
  const R = gripArm(hands.rightArm, 'R', shoulders[1]!, bar, bar.children[0]!, id);
  const L = gripArm(hands.leftArm, 'L', shoulders[0]!, tangent, lantern.getObjectByName('Grip')!, 'lantern');
  const supportSpear = spearHeads[id] ? spearSupport(R.arm) : undefined;
  const phrase = gripPhrases(id, track);
  const target = new T.Vector3(), shoulder = new T.Vector3(), elbow = new T.Vector3();
  const desired = new T.Vector3(), goal = new T.Vector3(), swing = new T.Quaternion();
  const guide = new T.Vector3();

  // Several field poses aim the shaft almost along the forearm while the
  // palm points down. Fingers alone cannot resolve that bend. Keep the
  // strike marker fixed, swivel the prop about it and solve back to the
  // shoulder. For a launcher, keep the original point on the sight line.
  function support(reverse: boolean, phase: number, release: number) {
    const launcher = track === 'cast' || track === 'rail';
    if (launcher) {
      const distance = target.set(0, 0, -6.76).distanceTo(bar.position);
      target.copy(R.shaft).multiplyScalar(distance);
    } else {
      const sign = track === 'chain' && reverse ? -1 : 1;
      target.set(sign * motion.edge_x / 1000, motion.edge_y / 1000, 0).applyQuaternion(bar.quaternion);
    }
    if (supportSpear) {
      // Fit the fingers from the intended stroke, not from an already
      // corrected field arm. The two rigs share the same aim point.
      const extend = arc(phase, .42, 1, 1.23, 1.77);
      phrase.action(phase, 50 + 26 * extend, release);
      R.fit(bar, phrase.right);
      shoulder.set(.823, -.758, .074);
      const arm = supportSpear(bar, target.add(bar.position), shoulder, 8 + 8 * extend, 20 + 40 * extend);
      R.arm.bendTo(arm.shoulder, arm.elbow, arm.wrist);
      return;
    }
    phrase.action(phase, T.MathUtils.radToDeg(Math.asin(T.MathUtils.clamp(R.fore.dot(R.shaft), -1, 1))), release);
    shoulder.copy(R.s);
    elbow.copy(R.e);
    const upper = R.e.distanceTo(R.s), lower = R.e.distanceTo(R.w);
    // Transport the authored bend direction, not a point millimetres from
    // the arm axis. Such a pole can cross the new wrist line in one frame.
    const axis = goal.subVectors(R.w, shoulder).normalize();
    guide.subVectors(R.e, shoulder).projectOnPlane(axis).normalize();
    const polearm = track === 'thrust' && motion.edge_y > 1500;
    if (launcher || polearm) {
      // Bring the elbow outside the line of sight as the grip turns over.
      // Rotate the complete prop and hand about the aiming ray together.
      const extended = arc(phase, .42, .96, 1.17, 1.79);
      const turn = (launcher ? 1.87 : 1.68) * extended;
      swing.setFromAxisAngle(goal.copy(target).normalize(), turn);
      bar.quaternion.premultiply(swing);
      goal.set(.58, -.11, -.91).setLength(upper).add(shoulder);
      elbow.lerp(goal, extended);
      guide.lerp(desired.set(1, -.36, 0).normalize(), extended);
    }
    target.add(bar.position);
    R.e.copy(guide).add(shoulder);
    R.solve(phrase.right, true);
    for (let i = 0; i < 3; i++) {
      R.readArm();
      const weight = T.MathUtils.smootherstep(R.fore.angleTo(R.palm), .33, 1.03);
      desired.copy(R.palm).lerp(R.fore, 1 - .65 * weight).setLength(-lower).add(R.w);
      // Match the current elbow while retaining the authored stroke.
      goal.subVectors(desired, shoulder).setLength(upper).add(shoulder)
        .lerp(elbow, .6).lerp(R.e, launcher || polearm ? .38 : .65);
      R.e.copy(guide).add(shoulder);
      R.s.copy(shoulder);
      swing.setFromUnitVectors(desired.sub(target).normalize(), goal.sub(target).normalize());
      bar.position.sub(target).applyQuaternion(swing).add(target);
      bar.quaternion.premultiply(swing);
      R.solve(phrase.right, true);
    }
  }
  function restore() {
    R.restore();
    L.restore();
  }
  function alignBail() {
    tangent.position.copy(lantern.position);
    tangent.quaternion.copy(lantern.quaternion);
    tangent.rotateZ(bailAngle);
  }
  // Both strokes supply shoulder and elbow guides. A swing places the
  // wrist, a thrust places the shaft and lets the fitted grip locate it.
  function grasp(tilt: number, roll: number, pressure: Float64Array, wrist?: T.Vector3) {
    alignBail();
    phrase.grasp(tilt, roll, pressure);
    R.solve(phrase.right, false, wrist);
    L.solve(phrase.left);
  }
  function sample(dynamic: boolean, ms: number, hit: boolean, phase: number, release: number, reverse: boolean, version: SingleHammer, transition?: StrokeTransition) {
    alignBail();
    if (!dynamic) return;
    R.readArm();
    L.readArm();
    if (version >= 6 || id === 'claw_hammer') {
      const poleDrop = phrase.hammer(ms, hit, version, transition);
      R.e.y -= poleDrop * mm;
      R.solve(phrase.right);
    } else {
      support(reverse, phase, release);
    }
    L.solve(phrase.left);
  }
  return { R, L, restore, sample, grasp };
}
