import { type Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import type { Rig } from '../motion/rig';
import type { keeperCombat } from '../motion/keeper-combat';
import { arc } from '../motion/phrasing';
import { studioAction } from '../arsenal/choreography';
import { motions } from '../arsenal/motion';
import type { WeaponAttackPose } from '../weapon-swing';

const { sin, cos } = Math;
const up = new Vector3(0, 1, 0);
const horizontal = new Vector3(1, 0, 0);
const digits = ['index', 'middle', 'ring', 'little', 'thumb'];

// Measured on the scaled third-person handles. The first-person hands have
// different proportions and bind axes. Curl angles are absolute directions
// (degrees) in each finger's flexion plane. The thumb opposes in 3D.
type Triple = [number, number, number];
interface Grip {
  radius: number; // depth normal to the palm in mm
  curl: [Triple, Triple, Triple, Triple]; // index to little finger
  thumb: [Triple, Triple, Triple]; // along, across, back of the palm
}
const bail: Grip = {
  radius: 7,
  curl: [[74, 156, 190], [90, 157, 210], [94, 152, 214], [85, 159, 193]],
  thumb: [[.83, -.04, -.58], [.73, .42, -.55], [.55, .76, -.29]],
};
const slim: Grip = {
  radius: 15,
  curl: [[53, 114, 153], [74, 121, 169], [76, 124, 163], [61, 111, 145]],
  thumb: [[.94, -.04, -.27], [.52, .14, -.78], [-.04, .58, -.50]],
};
const rod: Grip = {
  radius: 17,
  curl: [[56, 106, 151], [73, 118, 166], [75, 122, 159], [58, 105, 139]],
  thumb: [[.89, -.04, -.30], [.49, .14, -.74], [.01, .55, -.49]],
};
const oval: Grip = {
  radius: 16,
  curl: [[50, 106, 151], [68, 116, 163], [70, 118, 158], [56, 104, 140]],
  thumb: [[1.03, .08, -.46], [.47, .24, -.82], [.25, .62, -.40]],
};
const pole: Grip = {
  radius: 18,
  curl: [[48, 103, 151], [66, 113, 161], [68, 115, 156], [52, 99, 133]],
  thumb: [[.75, .06, -.59], [.57, .48, -.74], [.41, .40, -.72]],
};
const haft: Grip = {
  radius: 20,
  curl: [[49, 101, 143], [67, 112, 146], [69, 113, 146], [52, 98, 131]],
  thumb: [[.69, .03, -.59], [.57, .28, -.73], [.54, .56, -.60]],
};
const thick: Grip = {
  radius: 22,
  curl: [[49, 96, 134], [64, 107, 140], [65, 108, 140], [49, 94, 126]],
  thumb: [[.58, -.05, -.8], [.894, .25, -.78], [.904, .74, -.25]],
};
const grips: Record<string, Grip> = {
  long_spear: slim, boar_spear: pole, short_spear: pole, trident: pole, hook_spear: pole,
  crowbar: rod, baseball_bat: rod, cane: haft, telescopic_baton: haft,
  boning_knife: oval, short_knife: oval, machete: oval, dagger: pole, sabre: haft,
  claw_hammer: thick, iron_hammer: haft, mallet: thick, pick_hammer: thick,
};

function handFit(rig: Rig, side: 'L' | 'R') {
  const hand = rig.joint('hand' + side);
  const forearm = rig.joint('forearm' + side);
  const inverseRest = hand.bone.quaternion.clone().invert();
  const twist = new Quaternion();
  const rest = hand.rest.clone().multiply(hand.bone.quaternion);
  const along = up.clone().applyQuaternion(rest);
  const across = rig.joint('little01' + side).bind.clone().sub(rig.joint('index01' + side).bind);
  const back = new Vector3().crossVectors(along, across).normalize();
  across.crossVectors(back, along);
  const basis = new Matrix4().makeBasis(along, across, back);
  const palm = new Quaternion().setFromRotationMatrix(basis).invert().multiply(rest);
  if (side === 'R') back.negate();
  const frame = rest.clone().invert();
  const seat = new Vector3();
  const chains = digits.map((name) =>
    [1, 2, 3].map((i) => {
      const j = rig.joint(name + '0' + i + side);
      const bind = j.rest.clone().multiply(j.bone.quaternion);
      return { j, bind, axis: up.clone().applyQuaternion(bind), pose: new Quaternion() };
    }),
  );
  let previous: Grip | undefined;
  // Recompute on a change of grip only. The socket and all the fingers share
  // one palm frame, even while the player rotates the model or tries a swing.
  function wrap(profile: Grip, release = 0) {
    if (previous !== profile) {
      previous = profile;
      const depth = (20 + profile.radius) / 1000;
      seat.copy(along).multiplyScalar(0.110).addScaledVector(back, -depth)
        .addScaledVector(across, -0.002).applyQuaternion(frame);
      const target = new Vector3(), parent = new Quaternion(), rotation = new Quaternion();
      chains.forEach((chain, finger) => {
        parent.identity();
        chain.forEach(({ j, bind, axis, pose }, i) => {
          if (finger === 4) {
            const [reach, oppose, curl] = profile.thumb[i]!;
            target.copy(along).multiplyScalar(reach).addScaledVector(across, oppose).addScaledVector(back, curl);
          } else {
            const a = MathUtils.degToRad(profile.curl[finger]![i]!);
            target.copy(along).multiplyScalar(cos(a)).addScaledVector(back, -sin(a))
              .addScaledVector(across, 0.023 * (1.5 - finger));
          }
          rotation.setFromUnitVectors(axis, target.normalize());
          pose.copy(j.undo).multiply(parent.invert()).multiply(rotation).multiply(bind);
          parent.copy(rotation);
        });
      });
    }
    // Rotate the sleeve and cuff with pronation. The wrist keeps the same
    // world-space orientation, but no longer bears the entire axial twist.
    twist.copy(hand.bone.quaternion).multiply(inverseRest);
    twist.set(0, twist.y, 0, twist.w).normalize();
    rig.edit(forearm).quaternion.multiply(twist);
    rig.edit(hand).quaternion.premultiply(twist.invert());
    for (const chain of chains)
      for (const { j, pose } of chain) rig.edit(j).quaternion.slerp(pose, 1 - release);
    return seat;
  }
  return { hand, wrap, palm };
}

/** The keeper holds the bail from above. Fingers close on the leather,
 * the iron bow hangs below the palm, and the lamp swings around that grip. */
function lampArm(rig: Rig) {
  const { hand, wrap, palm } = handFit(rig, 'L');
  const arm = rig.limb('upper_armL', 'forearmL', 'handL');
  const elbow = rig.joint('forearmL');
  const lantern = rig.joint('Lantern');
  const rest = lantern.rest.clone().multiply(lantern.bone.quaternion);
  const axis = new Vector3(), forward = new Vector3(), back = new Vector3(), p = new Vector3();
  const basis = new Matrix4(), rotation = new Quaternion(), q = new Quaternion();
  return (time: number, lift: number, force: number, through: number) => {
    const breath = sin(time * 1.68 - .24);
    arm.goal.set(
      .334 + .018 * sin(time * .94) + .142 * force,
      1.215 + .013 * breath + .096 * lift - .083 * through,
      .306 + .014 * cos(time * 1.22) + .04 * lift - .157 * through,
    );
    arm.pole.set(.32 + .39 * force, -.88, -.64);
    arm.solve();
    hand.position(forward).sub(elbow.position(p)).normalize();
    axis.set(forward.z, 0, -forward.x).normalize();
    back.crossVectors(forward, axis);
    rotation.setFromRotationMatrix(basis.makeBasis(forward, axis, back));
    rig.edit(hand).quaternion.copy(hand.parentRotation(q).invert()).multiply(rotation).multiply(palm);
    const bone = rig.edit(lantern);
    bone.position.copy(wrap(bail));
    // Let the bail turn with the hand without rolling the glass over.
    forward.crossVectors(axis, up);
    rotation.setFromRotationMatrix(basis.makeBasis(axis, up, forward));
    rotation.multiply(q.setFromAxisAngle(horizontal, .057 * sin(time * 1.46 - .75) - .22 * through));
    bone.quaternion.copy(lantern.parentRotation(q).invert()).multiply(rotation).multiply(rest);
  };
}

export function fittingPose(rig: Rig, body: ReturnType<typeof keeperCombat>, socket: Group, held: Group) {
  const right = handFit(rig, 'R');
  const raise = lampArm(rig);
  return (time: number, attack?: WeaponAttackPose) => {
    const weapon = held.children[0]?.name;
    const action = attack ? studioAction(attack) : undefined;
    const force = action?.active ?? 0;
    const settle = 1 - force;
    const breath = sin(time * 1.68) * settle;
    const shift = sin(time * .76) * settle;
    const glance = arc(time % 12.6, 2.6, 3.84, 4.62, 6.32) * settle;
    const watch = arc(time % 12.6, 7.4, 8.55, 9.8, 11.86) * settle;
    rig.turn('chest', -.026 * breath, .045 * shift + .08 * glance, .025 * shift);
    rig.turn('neck', .037 * glance, .057 * glance - .024 * watch, 0);
    rig.turn('head', .19 * glance + .013 * breath, .205 * glance - .206 * watch, -.024 * glance);
    if (weapon) {
      const cue = action ?? { active: 0, charge: 0, through: 0, lean: 0, step: 0, lift: 0, down: 0 };
      const long = weapon === 'long_spear';
      const thrust = motions[weapon]?.track === 'thrust' ? cue.through : 0;
      // In a thrust the elbow comes up behind the shaft. Sending the hand
      // directly to shoulder height would leave the wrist doing the entire turn.
      cue.elbowHigh = thrust;
      cue.weaponPitch = Math.min(cue.weaponPitch ?? 0, .64 - .23 * force - .39 * cue.through);
      const grip = cue.gripPose;
      // Keep the long counterweight outside the thigh throughout recovery.
      const handX = long ? Math.min(-.331, grip?.x ?? 0) : grip?.x ?? 0;
      const roll = long ? Math.min(-.163, grip?.roll ?? 0) : grip?.roll ?? 0;
      cue.gripPose = {
        x: MathUtils.lerp((long ? -.336 : -.301) + .011 * shift, MathUtils.lerp(handX, -.34, thrust), force),
        y: MathUtils.lerp((long ? .937 : .989) + .016 * breath + .023 * watch,
          MathUtils.lerp(grip?.y ?? 0, 1.14, thrust), force),
        z: MathUtils.lerp(.303 + .014 * sin(time * 1.32), MathUtils.lerp(grip?.z ?? 0, .62, thrust), force),
        roll: MathUtils.lerp((long ? -.128 : .253) + .056 * shift - .076 * watch, MathUtils.lerp(roll, -.024, thrust), force),
        twist: (grip?.twist ?? 0) * force,
      };
      body.pose(cue);
      socket.position.copy(right.wrap(grips[weapon] ?? rod, cue.release));
    }
    raise(time, glance + (action?.charge ?? 0), force, action?.through ?? 0);
  };
}
