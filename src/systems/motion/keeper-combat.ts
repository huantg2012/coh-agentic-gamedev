import * as T from 'three';
import { reaction, type Response } from '../crystal/cast-motion';
import type { Rig } from './rig';

/** A sampled gesture in the keeper's local frame. The game supplies the
 * actual moving grip, while the workshop can seek to any pose independently. */
export interface KeeperAction {
  gripPose?: { x: number; y: number; z: number; twist: number; roll: number };
  active: number;
  charge: number;
  through: number;
  lean: number;
  step: number;
  lift: number;
  down: number;
  reach?: number;
  weaponPitch?: number;
  release?: number;
  lampLift?: number;
  elbowForward?: number;
  elbowHigh?: number;
  response?: Response;
}

// The two hands use mirrored drawing axes, not identical local GLB axes.
function closeHand(rig: Rig) {
  const flip = new T.Matrix4().makeScale(-1, 1, 1);
  const matrix = new T.Matrix4();
  const right = rig.joint('handR');
  const fingers = ['index', 'middle', 'ring', 'little', 'thumb'].flatMap((digit) =>
    [1, 2, 3].map((i) => {
      const name = digit + '0' + i;
      const l = rig.joint(name + 'L'),
        r = rig.joint(name + 'R');
      const a = l.bone.quaternion.clone().invert(),
        b = r.bone.quaternion.clone();
      const q = new T.Quaternion();
      return (release:number) => {
        q.copy(l.bone.quaternion).multiply(a).premultiply(l.rest).multiply(l.undo);
        matrix.makeRotationFromQuaternion(q).premultiply(flip).multiply(flip);
        rig
          .edit(r)
          .quaternion.setFromRotationMatrix(matrix)
          .premultiply(r.undo)
          .multiply(r.rest)
          .multiply(b)
          .slerp(b, release);
      };
    }),
  );
  const wrist = right.rest.clone().multiply(right.bone.quaternion).invert();
  // The grip from tools/keeper/bake.py, expressed in the right hand's
  // edit space (Blender millimetres -> glTF metres). The head points
  // towards the index finger, the palm goes on along the forearm.
  const palm = new T.Vector3(-72, -103, 30).normalize();
  const normal = new T.Vector3().crossVectors(new T.Vector3(-32, 4, -60), palm).normalize();
  const index = new T.Vector3().crossVectors(normal, palm).normalize();
  const socket = palm
    .clone()
    .multiplyScalar(0.13)
    .addScaledVector(index, 0.004)
    .addScaledVector(normal, -0.034)
    .applyQuaternion(wrist);
  const orientation = new T.Quaternion()
    .setFromRotationMatrix(matrix.makeBasis(palm.negate(), index, normal.negate()))
    .premultiply(wrist);
  return {
    socket,
    orientation,
    close: (release=0) => {
      for (const finger of fingers) finger(release);
    },
  };
}

export function keeperCombat(rig: Rig) {
  const arm = rig.limb('upper_armR', 'forearmR', 'handR');
  const lamp = rig.pendulum('Lantern');
  const guard = rig.limb('upper_armL', 'forearmL', 'handL');
  const legs = ['L', 'R'].map((s) => rig.limb('thigh' + s, 'shin' + s, 'foot' + s));
  const grip = closeHand(rig);
  const wrist = rig.joint('handR');
  const anchor = new T.Quaternion();
  const axis = grip.orientation.clone().invert();
  const forearm = rig.joint('forearmR');
  const direction = new T.Vector3(),
    elbow = new T.Vector3(),
    aim = new T.Vector3();
  const across = new T.Vector3(),
    sideAxis = new T.Vector3();
  const basis = new T.Matrix4();
  const forward = new T.Vector3(0, 0, 1);
  const highPole = new T.Vector3(-0.38, 0.78, -0.4);
  const mount = new T.Quaternion();
  function pose(cue: KeeperAction) {
    const { gripPose, active, charge, through, down, reach = 0 } = cue;
    const { kick, lag, side, catchStep } = reaction(cue.response);
    const pitch = cue.lean + 0.32 * reach - 0.35 * kick + 0.166 * catchStep;
    const twist = (gripPose?.twist ?? 0) - 0.36 * side * lag;
    const weight = 0.12 * reach + 0.092 * active + 0.07 * kick + 0.083 * catchStep + 0.57 * down;
    lamp.pin();
    for (const leg of legs) leg.pin();
    rig.move(
      'pelvis',
      0.056 * charge - 0.064 * through + 0.076 * side * lag + 0.098 * down,
      -weight,
      0.137 * through - 0.059 * charge - 0.109 * kick - 0.13 * down,
    );
    rig.turn('pelvis', 0.16 * pitch, 0.32 * twist, -0.091 * side * lag - 0.19 * down);
    rig.turn('spine', 0.45 * pitch + 0.27 * down, 0.26 * twist, -0.12 * side * kick - 0.17 * down);
    rig.turn('ribs', 0.32 * pitch + 0.23 * down, 0.23 * twist, -0.087 * side * lag - 0.18 * down);
    rig.turn('chest', 0.23 * pitch + 0.34 * down, 0.19 * twist, -0.073 * side * lag);
    rig.turn(
      'head',
      -0.57 * pitch - 0.21 * lag + 0.37 * down,
      -0.72 * twist - 0.31 * side * lag,
      0.128 * side * catchStep,
    );
    for (const [i, leg] of legs.entries()) {
      const s = i ? -1 : 1;
      const step = i ? 0 : cue.step;
      const lift = i ? 0 : cue.lift;
      leg.goal.z += 0.186 * step - 0.214 * s * down;
      leg.goal.y += 0.065 * lift;
      leg.goal.x += s * (0.063 * step + 0.096 * down);
      leg.pole.set(s * (0.219 + 0.57 * down), 0, 1);
      leg.solve(1, true);
      rig.turn('skirtfront' + (i ? 'R' : 'L'), -0.48 * step - 0.82 * down, 0, s * 0.123 * down);
      rig.turn('skirtback' + (i ? 'R' : 'L'), 0.13 * step + 0.85 * down, 0, s * 0.21 * down);
    }
    guard.goal.set(
      0.371 + 0.245 * active + 0.14 * lag,
      1.096 + (cue.lampLift??0) + 0.143 * charge + 0.204 * kick - 0.665 * down,
      0.314 - 0.231 * through + 0.166 * lag + 0.18 * down,
    );
    guard.pole.set(0.97, -0.33, -1.28);
    guard.solve(0.45 + 0.55 * Math.max(active, kick, down));
    lamp.swing(
      0.18 * charge - 0.214 * through + 0.31 * lag - 0.57 * down,
      0.27 * twist,
      0.081 * active - 0.24 * side * kick + 0.44 * down,
    );
    if (gripPose) {
      arm.goal.set(gripPose.x, gripPose.y, gripPose.z);
      const k = cue.elbowForward ?? 0;
      arm.pole.set(-1, -0.49 - 0.26 * k, -0.71 + 1.32 * k);
      if (cue.elbowHigh) arm.pole.lerp(highPole, cue.elbowHigh);
      arm.solve();
      grip.close(cue.release);
      // Allow wrist deviation but keep the knuckles in front of the cuff.
      // Fixing the entire hand to a world-space rotation breaks the wrist
      // whenever the elbow has to cross the chest.
      wrist.position(direction);
      forearm.position(elbow);
      direction.sub(elbow).normalize();
      const roll = gripPose.roll * 0.83;
      // Carry the grip frame along the forearm. Projecting a fixed aim
      // onto a vertical forearm loses the roll axis at the top of a swing.
      aim
        .set(-Math.sin(roll), Math.cos(roll), 0)
        .applyQuaternion(mount.setFromUnitVectors(forward, direction));
      across.crossVectors(aim, direction).normalize();
      const bend = Math.min(0.985, -0.19 + 0.23 * active + 0.39 * through + (cue.weaponPitch ?? 0));
      aim
        .crossVectors(direction, across)
        .multiplyScalar(Math.sqrt(1 - bend * bend))
        .addScaledVector(direction, bend);
      sideAxis.crossVectors(aim, across);
      mount.setFromRotationMatrix(basis.makeBasis(sideAxis, aim, across));
      // The wrist and the prop share a local parent. No independently animated item in world space.
      rig.edit(wrist).quaternion.copy(wrist.parentRotation(anchor).invert()).multiply(mount).multiply(axis);
    } else {
      arm.goal.set(
        -0.329 - 0.189 * lag + 0.23 * reach,
        1.02 + 0.334 * lag - 0.792 * down - 0.19 * reach,
        0.341 + 0.149 * lag + 0.158 * down + 0.383 * reach,
      );
      arm.pole.set(-1, -0.19, -0.36);
      arm.solve(Math.max(lag, down, reach));
    }
  }
  return { pose, socket: grip.socket, orientation: grip.orientation };
}
