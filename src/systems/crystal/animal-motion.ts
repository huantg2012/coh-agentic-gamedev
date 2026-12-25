import * as T from 'three';
import type { RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { contactPositions } from './leg-batches';
import { locomotion } from './locomotion';
import { arc, ease } from '../motion/phrasing';
import { beat, reaction, type Performance } from './cast-motion';

// Each GLB joint carries a rigid section of shell. Solve the two links in
// body space and counter-rotate the paw so only the airborne toes curl.
function bindLeg(leg: T.Object3D, shin: T.Object3D, foot: T.Object3D, hound: boolean) {
  const upper = shin.position.length();
  const lower = foot.position.length();
  const restUpper = shin.position.clone().normalize();
  const restLower = foot.position.clone().normalize();
  const toe = leg.position.clone().add(shin.position).add(foot.position);
  // The burrowing forepaws extend below their authored joint plane. Find
  // each pad in the rest pose once, before the knee starts compensating.
  if (hound) {
    const origin = foot.getWorldPosition(new T.Vector3());
    const sole = new T.Box3().setFromObject(foot, true);
    if (!sole.isEmpty()) toe.y = origin.y - sole.min.y + 0.012;
  }
  const tucked = hound
    ? new T.Vector3(toe.x, toe.y + 6.9, toe.z + (toe.z > 0 ? 6.8 : -2.23))
    : new T.Vector3(toe.x * 0.36, toe.y + 4.43, toe.z * 0.34);
  // The authored knee is the pole. Hocks bend opposite to front knees.
  const axis = toe.clone().sub(leg.position).normalize();
  const pole = restUpper.clone().addScaledVector(axis, -axis.dot(restUpper)).normalize();
  const target = new T.Vector3(),
    knee = new T.Vector3();
  const lowerRotation = new T.Quaternion(),
    flex = new T.Quaternion();
  const bend = new T.Vector3(1, 0, 0);
  return (inverseBody: T.Quaternion, x: number, y: number, z: number, curl: number, folded: number) => {
    target
      .set(toe.x + x, toe.y + y, toe.z + z)
      .applyQuaternion(inverseBody)
      .lerp(tucked, folded)
      .sub(leg.position);
    const distance = T.MathUtils.clamp(target.length(), Math.abs(upper - lower) + 0.02, upper + lower - 0.02);
    axis.copy(target).normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const away = Math.sqrt(Math.max(0, upper * upper - along * along));
    knee.copy(pole).addScaledVector(axis, -axis.dot(pole)).setLength(away).addScaledVector(axis, along);
    target.copy(axis).multiplyScalar(distance).sub(knee).normalize();
    leg.quaternion.setFromUnitVectors(restUpper, knee.normalize());
    lowerRotation.setFromUnitVectors(restLower, target);
    shin.quaternion.copy(leg.quaternion).invert().multiply(lowerRotation);
    foot.quaternion
      .copy(lowerRotation)
      .invert()
      .multiply(flex.identity().slerp(inverseBody, 1 - folded))
      .multiply(flex.setFromAxisAngle(bend, curl));
  };
}

const { cos, sin, PI } = Math;

export function animalMotion(root: T.Object3D, hound: boolean, load: number) {
  const joint = (name: string) => root.getObjectByName(root.name + name)!;
  const mask = joint('Mask'),
    jaw = joint('Jaw'),
    crest = joint('Crest');
  const tail = joint('Tail'),
    tip = joint('Tip'),
    bloom = joint('Bloom');
  const trail: number = tail?.userData.trail ?? 0;
  // Shorter forelegs leave less room to crouch or let a long tail trail.
  const clearance = hound ? Math.min(1, joint('Leg0').position.y / 15.66) : 1;
  const droop = trail * clearance * 0.22;
  const ears = hound ? [joint('EarL'), joint('EarR')] : [];
  const spinner = hound ? undefined : joint('Spinner');
  const fangs = hound ? [] : [joint('FangL'), joint('FangR')];
  const pincers = hound ? [] : [joint('PincerL'), joint('PincerR')];
  const legs = Array.from({ length: hound ? 4 : 8 }, (_, i) =>
    bindLeg(joint('Leg' + i), joint('Shin' + i), joint('Foot' + i), hound),
  );
  // Once the paws give way the contact is the shoulder, jaw or abdomen,
  // depending on the direction of the fall. Evaluate only the rigid shell
  // during that short interval. Ignore parent transforms in the turntable.
  const local = new T.Matrix4();
  function settle() {
    let y = Infinity;
    root.traverse((part) => {
      const p = contactPositions(part);
      if (!p) return;
      local.identity();
      for (let o: T.Object3D | null = part; o && o !== root.parent; o = o.parent) {
        o.updateMatrix();
        local.premultiply(o.matrix);
      }
      const a = local.elements;
      for (let i = 0; i < p.count; i++)
        y = Math.min(y, a[1]! * p.getX(i) + a[5]! * p.getY(i) + a[9]! * p.getZ(i) + a[13]!);
    });
    if (Number.isFinite(y)) root.position.y += 0.012 - y;
  }
  const inverse = new T.Quaternion(),
    pitchRoll = new T.Euler(0, 0, 0, 'YXZ');
  const offset = new T.Vector3(),
    pivot = hound ? 14.35 : 12.1;
  const stride = hound ? 4.39 : 3.61;
  const steps = hound ? locomotion(4 * stride, 1.32, 1.87) : locomotion(4 * stride, 1.45, 2.06);

  return function pose(
    enemy: RiftPresentationEnemy,
    time: number,
    walkSeconds: number | undefined,
    motion: Performance,
  ) {
    const dormant = enemy.activity.phase !== 'active';
    const bound = enemy.restraint?.snared || enemy.motionSuppressed;
    const { kick, lag, catchStep, side, fall, flash, lift } = reaction(motion.response);
    const t = beat(enemy.attack);
    const figure = motion.take;
    const bias = figure === 1 ? -1 : figure === 2 ? 1 : 0;
    const wind = arc(t, -0.97, -0.36, -0.27, -0.014);
    const strike = arc(t, -0.31, 0, 0.072, 0.53);
    const press = arc(t, -0.88, -0.42, -0.35, -0.03);
    const follow = arc(t, -0.08, 0.21, 0.32, 0.88);
    const stunned = kick - 0.4 * catchStep;
    const lose = ease(fall, 0.072, hound ? 0.31 : 0.36);
    const hitGround = ease(fall, 0.173, hound ? 0.487 : 0.516);
    const twitch = arc(fall, 0.46, 0.515, 0.52, 0.641);
    const life = 1 - ease(fall, 0.012, 0.237);
    const hold = 1 - lose;
    const sprint = hound && !bound && !dormant ? (enemy.pounce ?? 0) : 0;
    const crouch = arc(sprint, 0, 0.77, 1, 1.22) * hold;
    const boundForward = arc(sprint, 1, 1.23, 1.59, 2) * hold;
    const land = arc(sprint, 1.81, 2.06, 2.19, 3) * hold;
    // The second attack keeps one side planted. The third coils and
    // releases across the body. All three meet the same contact clock.
    const low = hound && figure === 1 ? arc(t, -0.82, -0.44, -0.06, 0.38) * hold : 0;
    const leap = hound && figure === 2 ? arc(t, -0.43, -0.18, -0.12, 0.195) * hold : 0;
    const tear =
      hound && figure === 2
        ? hold * (arc(t, -0.14, 0.112, 0.151, 0.32) - arc(t, 0.21, 0.394, 0.408, 0.72))
        : 0;
    const coil = !hound && figure === 2 ? arc(t, -0.94, -0.47, -0.36, 0.048) * hold : 0;
    const hook = !hound && figure === 2 ? arc(t, -0.32, 0.051, 0.225, 0.67) * hold : 0;
    const skewer = !hound && figure === 1 ? arc(t, -0.441, -0.025, 0.075, 0.452) * hold : 0;
    const {
      phase: step,
      weight,
      scale,
      run,
      forward: vz,
      lateral: vx,
      heading: yaw,
      turn: bank,
      rest,
    } = steps(enemy, time, walkSeconds);
    const { x, y: z } = enemy.position;
    const gait = weight * (1 - ease(t, -1, -0.59) + ease(t, 0.65, 1)) * hold;
    const canter = hound ? run * gait : 0;
    const angle = step * PI * 2;
    const sway = sin(angle) * gait;
    const sink = cos(angle * 2 - 0.57) * gait;
    const breath = sin(time * (dormant ? 1.2 : 2.41) + 0.17 * cos(time)) * hold;
    const idle = (1 - gait) * (1 - arc(t, -1, -0.78, 0.63, 0.99)) * hold;
    const sniff = idle * Math.max(0, sin(time * 1.08 + 0.23)) ** 4;
    // Turn about the ribcage. A rotation about the origin would swing the
    // entire animal like a pendulum and drag every foot across the ground.
    const drive =
      (hound ? 5.96 : 6.87) * strike +
      2.2 * follow -
      (hound ? 2.53 : 3.08) * press +
      2.57 * leap -
      1.11 * tear -
      2.21 * coil -
      1.27 * hook +
      1.33 * skewer;
    const heave = hound
      ? (0.07 + 0.118 * bias) * press +
        (0.051 - 0.068 * bias) * strike +
        0.082 * follow +
        0.11 * low -
        0.142 * leap
      : -0.209 * press + 0.069 * strike + 0.036 * follow + 0.225 * coil - 0.094 * skewer;
    const pitch =
      0.131 * crouch -
      0.052 * boundForward +
      0.079 * land +
      0.035 * breath +
      0.05 * sink +
      0.23 * canter * cos(angle - 0.4) +
      0.095 * sniff +
      heave * hold -
      0.16 * stunned -
      0.124 * lift +
      (hound ? 0.353 : 0.188) * lose -
      (hound ? 0.27 : 0.16) * hitGround -
      0.048 * twitch;
    const roll =
      -0.141 * bank * hold +
      (bound ? 0.14 : 0) +
      0.087 * sway +
      bias * (0.177 * wind - 0.16 * strike - 0.129 * follow) * hold -
      0.22 * side * lag -
      Math.sign(side) * (hound ? 1.26 : 0.22) * hitGround;
    const turn =
      0.051 * sway +
      0.036 * breath +
      bias * (0.31 * press - 0.167 * strike - 0.32 * follow) * hold -
      0.23 * side * stunned +
      0.23 * side * lose +
      0.149 * coil -
      0.184 * hook -
      0.118 * tear;
    const dip = hound
      ? 3.91 * press + 1.32 * strike + 1.93 * follow
      : 2.83 * press + 1.1 * strike + 2.04 * follow;
    const bob =
      -2.98 * crouch +
      1.64 * boundForward -
      1.53 * land +
      0.36 * breath -
      0.82 * sniff -
      0.55 * (gait + sink) -
      0.61 * load * gait -
      dip * hold * clearance -
      1.55 * rest * hold -
      0.76 * kick +
      0.847 * lift -
      1.09 * catchStep +
      2.05 * leap -
      0.51 * low -
      1.48 * coil -
      (hound ? 4.15 : 3.54) * lose -
      (hound ? 6.12 : 4.56) * hitGround +
      0.65 * twitch;
    const shift =
      0.76 * sway +
      bias * (2.19 * press - 1.52 * strike - 1.9 * follow) * hold +
      2.29 * side * kick +
      (hound ? 3.41 : 1.48) * Math.sign(side) * hitGround;
    const lunge = -1.76 * crouch + 1.1 * boundForward + drive * hold - 2.33 * stunned - 1.03 * lose;
    inverse.setFromEuler(pitchRoll.set(pitch, turn, roll));
    offset.set(0, -pivot, 0).applyQuaternion(inverse);
    offset.x += shift;
    offset.y += pivot + bob;
    offset.z += lunge;
    root.position.set(
      x + cos(yaw) * offset.x + sin(yaw) * offset.z,
      offset.y,
      z - sin(yaw) * offset.x + cos(yaw) * offset.z,
    );
    root.rotation.set(0, yaw, 0);
    root.quaternion.multiply(inverse);
    inverse.invert();

    for (let i = 0; i < legs.length; i++) {
      const s = i % 2 ? 1 : -1,
        row = i >> 1;
      const front = row === 0;
      // Diagonal trot into a paired bound. Eight legs pass the load down
      // each side in a wave, retaining an alternating four-point support.
      const diagonal = row % 2 === i % 2 ? 0.5 : 0;
      // At full tilt the two forepaws arrive in quick succession,
      // followed half a period later by the two hind paws.
      const delay = hound ? canter * (front ? (s > 0 ? 0.41 : 0) : s > 0 ? -0.42 : 0) : (row - 1.5) * 0.041;
      const u = (step + diagonal + delay + 1) % 1;
      const split = hound ? 0.518 - 0.106 * canter : 0.565;
      const swing = ease(u, split, 1);
      const reach = (split * 0.5 - u + swing) * stride * 4 * scale * gait;
      const lift = u <= split ? 0 : sin((PI * (u - split)) / (1 - split)) ** 2 * gait;
      const sideLead = bias * s;
      const lead = front ? (bias === 0 ? 1 : sideLead === 1 ? 1.19 : 0.162) : 0;
      const footTime = t + sideLead * 0.095;
      const open = arc(footTime, -0.76, -0.38, -0.28, 0.152) * lead * hold * (1 - 0.81 * low);
      const stretch = arc(footTime, -0.37, 0.026, 0.254, 0.814) * hold;
      const leading = front && sideLead > 0;
      const sweep = leading ? 4.35 * coil - 14.12 * hook - 5.87 * skewer : 0;
      const advance = front
        ? (hound ? 6.86 : 7.73) * stretch +
          1.38 * open +
          (leading ? 5.64 * skewer + 3.83 * hook - 6.36 * coil : bias ? -3.49 * stretch : 0)
        : (row === 1 && !hound ? 2.8 : 1.54) * stretch;
      const replanted = front ? arc(footTime, 0.28, 0.47, 0.5, 0.79) * hold : 0;
      const stumble = side * s > 0 ? 0.87 * lag : 0;
      const retract = ease(fall, 0.161 + i * 0.018, 0.51 + i * 0.031);
      const fold = hound ? (front ? 2.58 : 1.48) * retract : (10.4 + 1.8 * sin(i * 1.6)) * retract;
      const fallLift = hound
        ? (1.7 - 1.5 * s * Math.sign(side)) * retract
        : retract * (4.7 + 1.26 * sin(i * 4.3));
      const unweight =
        (hound ? 3.35 + 1.56 * canter : 4.72 + 1.24 * run) * lift +
        (hound ? 4.05 : 10.51) * open +
        (front ? 3.51 * leap : 0) +
        (leading ? 3.61 * hook + 4.82 * skewer : 0) +
        (front ? 1.79 : 0.71) * replanted +
        stumble +
        fallLift;
      const tuckZ = hound ? (front ? 3.2 : -3.71) * retract : (row - 1.5) * 4.58 * retract;
      legs[i]!(
        inverse,
        reach * vx +
          s * (0.93 * lift + (hound ? 1.65 : 2.19) * open - fold + sweep) +
          0.69 * side * stumble -
          offset.x,
        unweight - offset.y + (hound ? 0 : 0.014),
        reach * vz + advance + tuckZ - offset.z,
        0.43 * lift + (hound ? 0.64 : 0.98) * open + 0.17 * replanted + (hound ? 0.45 : 1.13) * retract,
        ease(fall, 0.103 + i * 0.007, 0.425 + i * 0.023),
      );
    }
    const glance = 0.37 * bank * hold + 0.18 * sin(time * 1.28 + 0.46 * sin(time * 0.6)) * idle;
    mask.rotation.set(
      0.04 * breath -
        0.12 * sink -
        0.13 * canter * cos(angle - 0.34) +
        (0.32 * sniff + (hound ? -0.37 : -0.15) * press + 0.18 * strike - 0.17 * follow) * hold -
        0.47 * kick +
        0.21 * catchStep +
        (hound ? -0.09 : 0.11) * hitGround +
        0.156 * low +
        0.081 * tear,
      glance -
        0.72 * turn +
        bias * (0.13 * wind - 0.23 * follow) * hold -
        0.25 * side * lag -
        0.34 * tear -
        0.21 * low,
      0.076 * breath +
        0.33 * bias * (wind - strike) * hold -
        0.18 * side * kick +
        0.18 * side * hitGround +
        0.226 * tear,
    );
    if (hound) {
      // Lower jaw opens ahead of the neck, closes on contact, releases once.
      jaw.rotation.x =
        -0.018 +
        0.058 * breath +
        0.14 * gait +
        0.056 * sniff +
        ((figure === 1 ? 0.59 : 0.83) * arc(t, -0.82, -0.23, -0.13, 0.025) +
          (figure === 2 ? 0.061 : 0.21) * follow) *
          hold +
        0.35 * lag +
        0.26 * hitGround;
      for (const [i, ear] of ears.entries()) {
        const flick = Math.max(0, sin(time * 3.22 + i * 1.74)) ** 12;
        ear.rotation.set(
          -0.61 * wind - 0.27 * gait - 0.39 * idle * flick - 0.55 * lag - 0.62 * lose,
          (i ? 1 : -1) * (0.18 * breath + 0.39 * sniff),
          (i ? -1 : 1) * (0.36 * wind + 0.31 * idle * flick + 0.36 * lose),
        );
      }
      tail.rotation.set(
        0.085 * breath +
          0.48 * wind +
          0.058 * strike +
          0.113 * sink +
          0.26 * lag -
          0.1 * lose +
          (0.111 + 0.21 * gait - 0.81 * pitch + 0.066 * follow - droop * (1 - 0.66 * wind)) * hold,
        (trail ? 0.18 : 0.41) * sin(time * 2.14 + angle) * hold +
          0.45 * bias * strike +
          0.51 * side * lag -
          0.43 * side * hitGround,
        -0.19 * sway,
      );
      tip.rotation.set(
        0.14 * breath + 0.17 * sway + 0.28 * follow - 0.14 * twitch,
        (trail ? 0.17 : 0.38) * sin(time * 2.14 + angle - 1.14) * hold +
          0.57 * bias * follow +
          side * (0.56 * catchStep - 0.56 * twitch),
        0.09 * breath + 0.44 * side * lose,
      );
      crest.rotation.x = 0.07 * breath + 0.089 * sink - 0.21 * wind + 0.16 * follow + 0.19 * kick;
    } else {
      // Tuck the spinneret upwards as the forebody rears. Otherwise its
      // nacre rim clips the ground at the bottom of the breathing cycle.
      spinner!.rotation.set(
        0.12 * breath - 0.205 * wind + 0.2 * lag + 0.27 * hitGround,
        0.33 * sin(time * 1.67) * hold - 0.23 * sway + 0.24 * bias * follow,
        0.17 * sink + 0.23 * side * lag,
      );
      bloom.rotation.set(
        0.074 * breath + (0.048 * wind + 0.22 * strike) * hold - 0.045 * load - 0.12 * lag - 0.16 * hitGround,
        0.095 * sway - 0.23 * bias * wind,
        0.12 * sin(time * 1.42) * hold + 0.22 * side * lag - 0.22 * side * hitGround,
      );
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1;
        const close = arc(t + 0.032 * s * bias, -0.203, 0.034, 0.067, 0.45);
        const finger = pincers[i];
        if (finger) {
          // A chela is longer than a fang. Raise the wrist against the
          // forward pitch of the head and snap the movable finger at contact.
          const poise = 0.04 * sin(time * 3.17 + 2.61 * i);
          const spread = (0.1 + 0.18 * wind + 0.031 * breath) * hold;
          finger.rotation.x = -spread * (1 - close) + 0.062 * close + 0.13 * lose;
          fangs[i]!.rotation.set(
            -0.26 - 0.91 * (pitch + mask.rotation.x) + poise - 0.46 * wind + 0.074 * close + 0.4 * lose,
            s * (0.23 + poise + 0.33 * wind - 0.21 * close + 0.27 * lag),
            s * (0.16 * lag - 0.24 * wind + 0.29 * close),
          );
          continue;
        }
        fangs[i]!.rotation.set(
          0.17 * breath - 0.63 * wind + 0.44 * close - 0.22 * lag + 0.53 * lose,
          s * (0.135 + 0.108 * sin(time * 2.19 + i) * hold + 0.54 * wind - 0.29 * close - 0.23 * hitGround),
          s * 0.26 * lag,
        );
      }
    }
    if (fall > 0) settle();
    return { crouch, wind: wind * hold, strike: strike * hold, breath, dormant, bound, flash, life };
  };
}
