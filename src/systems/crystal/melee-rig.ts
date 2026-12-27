import * as T from 'three';
import { bladeTake } from '@/dev/showroom/blade-take';
import { clubTake } from '@/dev/showroom/crowbar-take';
import { gripController } from '@/dev/showroom/grip/controller';
import { hammerCombo } from '@/dev/showroom/hammer-combo';
import { hammerDrafts, hammerTake } from '@/dev/showroom/hammer-take';
import { thrustLead, thrusts } from '../motion/thrust';
import { spearSleeve, spearTake } from '@/dev/showroom/short-spear';
import { catalog, category } from '../arsenal/catalog';
import { styles, type Beat, type StrokePlan } from '../arsenal/melee';
import { strikeClocks } from '@/generated/strike-clocks';
import { arc } from '../motion/phrasing';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import type { Hands } from './equipment';
import type { HandLamp } from './hand-lamp';

type Attack = RiftPresentationView['player']['attack'];
const slots = [7, 8, 6] as const;

// The attack clock changes inside the connecting arc. The previous
// contact is sufficient to reproduce that arc after a cold load, even
// across the third-to-first seam. Nothing samples a future contact.
function links(make: (hits: boolean[], loop: boolean) => ReturnType<typeof hammerCombo>) {
  const cache = new Map<number, ReturnType<typeof hammerCombo>>();
  return (c: StrokePlan, ms: number) => {
    const i = c.index;
    if (c.from === 'rest' && c.to === 'rest') return;
    const loop = i === 0 ? c.from !== 'rest' && c.to === 'rest' : i === 2 && c.to !== 'rest';
    const count = loop || i === 2 || (i === 1 && c.to !== 'rest') ? 3 : 2;
    const mask = (c.from === 'hit' ? 1 << ((i + 2) % 3) : 0) | (c.to === 'hit' ? 1 << i : 0);
    const key = mask + 8 * count + (loop ? 32 : 0);
    let track = cache.get(key);
    if (!track) {
      const hits = Array.from({ length: count }, (_, k) => !!(mask & (1 << k)));
      cache.set(key, track = make(hits, loop));
    }
    return track.sample(track.strikes[i]!.start + ms).transition;
  };
}

/** Equip the same fitted hand, lamp and motion curves as the practice rig.
 * The field owns time, hit results and speed. No playback clock or target here. */
export function meleeRig(hands: Hands, id: string, bar: T.Group, lamp: HandLamp) {
  const family = category(catalog[id]!);
  const shoulders = [hands.leftArm, hands.rightArm].map((arm, i) => {
    const end = new T.Object3D();
    end.position.y = arm.rig.userData.upper_mm / 1000;
    arm.rig.getObjectByName(i ? 'R_Upper' : 'L_Upper')!.add(end);
    return end;
  });
  const bail = lamp.root;
  const grip = gripController(hands, id, shoulders, bar, bail);
  const hammer = family === '锤' ? hammerTake(hands, bar, bail, id) : undefined;
  const take = family === '矛' ? spearTake(grip, bar, bail, id, 'turn')
    : family === '棍' ? clubTake(grip, bar, bail, id, 'impact')
    : family === '刀' ? bladeTake(grip, bar, bail, id) : undefined;
  const transition = links(take?.combo ?? hammerCombo);
  const sleeve = family === '矛' || family === '刀' ? spearSleeve(hands.rightArm.sleeve) : undefined;
  const left = hands.leftArm.anchor, right = hands.rightArm.anchor;
  const bob = new T.Vector3();
  // Cancelling a queued strike can happen far into its connecting arc.
  // Blend the local bone transforms so the wrist, elbow and grip travel
  // together. Only allocate the temporary pose on an actual interruption.
  function unwindPose() {
    const nodes = [right, left, bar, bail, lamp.cage];
    for (const hand of [hands.rightArm, hands.leftArm]) {
      hand.rig.traverse(n => { if (n instanceof T.Bone) nodes.push(n); });
    }
    return nodes.map(node => ({ node, pos: new T.Vector3(), q: new T.Quaternion() }));
  }
  let unwind: ReturnType<typeof unwindPose> | undefined;
  function restore() {
    grip.restore();
    hammer?.restore();
    sleeve?.show(false);
  }
  function sample(version: typeof slots[number], ms: number, hit: boolean,
    turn?: ReturnType<typeof transition>, t = 0) {
    // The club and hammer are keyed relative to the relaxed bail. Start
    // with a clean basis, not last frame's residual swing or walking offset.
    left.position.set(-1.047, -.027, -2.009);
    left.rotation.set(.755, -.048, -.055 - .026 * Math.sin(.67), 'YXZ');
    lamp.move(left, t, 0, 0, 0, 0, 0, 0, 0, 0);
    lamp.cage.rotation.x = -.699 - .031 * Math.sin(.5);
    bar.visible = true;
    if (take) take.sample(version, ms, hit, turn);
    else {
      hammer!.sample(hammerDrafts[version], ms, hit, false, turn);
      grip.sample(true, ms, hit, 0, 0, version === 8, version, turn);
    }
  }
  // A round practice pad is hit off-centre. In the field the player's
  // sight line is the reference. Fit each material contact vertex once,
  // using a single shoulder rotation for the entire hand, grip and prop.
  // Apply it equally to hits and misses. No late snapping or auto-aim.
  const times = strikeClocks[styles[id]!.id];
  const pivot = new T.Vector3(), forward = new T.Vector3(), aim = new T.Quaternion();
  const corrections = slots.map((version, i) => {
    restore();
    sample(version, times[i]!.contact, true);
    const mark = take ? take.points[version] : version === 8 ? hammer!.back : hammer!.front;
    const offset = mark.position().sub(shoulders[1]!.getWorldPosition(pivot));
    const depth = Math.sqrt(Math.max(.01, offset.lengthSq() - pivot.x ** 2 - pivot.y ** 2));
    forward.set(-pivot.x, -pivot.y, -depth);
    const z = pivot.z - depth;
    return { centre: pivot.clone(), z, rotation: new T.Quaternion().setFromUnitVectors(offset.normalize(), forward.normalize()) };
  });
  // The practice pad has a different radius at the chest, chin and
  // crown. In the field all three blows meet a single plane. Split the
  // difference between the extremes to minimise the shoulder adjustment.
  const depths = corrections.map(c => c.z);
  const contactZ = (Math.min(...depths) + Math.max(...depths)) / 2;
  restore();

  function align(i: Beat, ms: number, hit: boolean) {
    const clock = times[i], spear = family === '矛';
    const hold = hit ? clock.hold : spear ? thrusts[i].missStop : 0;
    const lead = spear ? (i === 2 ? 44 : thrustLead) : 23;
    const w = arc(ms - clock.contact, -.72 * clock.contact, -lead, hold + 18, hold + 191);
    if (!w) return;
    const { centre, rotation, z } = corrections[i]!;
    // A moving shoulder pivot would bend a straight thrust while the
    // weapon is under load. Rotate the whole arm about its contact pivot.
    if (spear) pivot.copy(centre);
    else shoulders[1]!.getWorldPosition(pivot);
    aim.identity().slerp(rotation, w);
    for (const node of [right, bar]) {
      node.position.sub(pivot).applyQuaternion(aim).add(pivot);
      node.position.z += (contactZ - z) * w;
      node.quaternion.premultiply(aim);
    }
  }
  const shoulderAxis = new T.Vector3(-1, -.13, -.04).normalize();
  function pose(p: Attack, t: number, step: number, walk: number, recoil: number, lower = 0) {
    const c = p.plan?.combo;
    const i = c?.index ?? 0, version = slots[i];
    const ms = c ? p.elapsedMs * c.rate : 0;
    const hit = !!c && !!p.landed;
    const turn = c && (c.to !== 'rest' || p.elapsedMs < p.windupMs) ? transition(c, ms) : undefined;
    sleeve?.show(family === '刀' || i === 2);
    let carry = 0;
    if (c?.cancelledAt !== undefined) {
      const start = c.cancelledAt * c.rate;
      const span = Math.min(150, times[i].interval - start);
      carry = 1 - T.MathUtils.smootherstep(ms - start, 0, span);
      if (carry) {
        // Ease the interrupted motion to a stop without entering the next
        // windup. Sampling from the timestamp also works after a reload.
        const link = hit ? 'hit' : 'miss';
        const coastTime = Math.min(22, .94 * (times[i][link].end - start));
        const coast = ms <= start || coastTime <= 0 ? Math.min(ms, start)
          : start - coastTime * Math.expm1((start - ms) / coastTime);
        sample(version, coast, hit, transition({ ...c, to: link }, coast), t);
        unwind ??= unwindPose();
        for (const { node, pos, q } of unwind) {
          pos.copy(node.position);
          q.copy(node.quaternion);
        }
      }
    }
    sample(version, ms, hit, turn, t);
    if (carry && unwind) for (const { node, pos, q } of unwind) {
      node.position.lerp(pos, carry);
      node.quaternion.slerp(q, carry);
    }
    if (c && c.from !== 'rest') {
      const prev = i === 0 ? 2 : i === 1 ? 0 : 1;
      align(prev, times[prev][c.from].end + ms, c.from === 'hit');
    }
    if (c) align(i, ms, hit);
    const enter = c?.from === 'rest' ? T.MathUtils.smootherstep(ms, 0, 97) : 1;
    const exit = c?.to === 'rest' ? T.MathUtils.smootherstep((p.plan!.interval - p.elapsedMs) * c.rate, 0, 166) : 1;
    const active = c ? enter * T.MathUtils.lerp(exit, 1, carry) : 0;
    const still = 1 - active;
    // Keep heel and breath displacement out of the striking point.
    bob.set(.06 * walk * Math.sin(step), .041 * walk * Math.sin(2 * step) + .017 * Math.sin(t * 1.6),
      .065 * walk * Math.sin(step - .52) + .17 * recoil).multiplyScalar(still);
    right.position.add(bob);
    bar.position.add(bob);
    if (lower > 0) {
      // Keep the grip closed until the weapon has cleared the bottom
      // of the lens. A tool or a search can then use the open-hand rig.
      shoulders[1]!.getWorldPosition(pivot);
      aim.setFromAxisAngle(shoulderAxis, 1.12 * lower);
      for (const node of [right, bar]) {
        node.position.sub(pivot).applyQuaternion(aim).add(pivot);
        node.quaternion.premultiply(aim);
      }
    }
    bob.x *= .65;
    bob.y += .024 * still * Math.sin(t * 1.6 - .88);
    bob.z = -.67 * bob.z + .12 * recoil;
    left.position.add(bob);
    bail.position.add(bob);
    lamp.cage.rotation.x += still * (.031 * Math.sin(2 * t) + .137 * walk * Math.cos(step - 1.68));
    const body = hands.bodyMotion;
    body.hand.copy(bar.position);
    body.active = active;
    body.counter = T.MathUtils.clamp((bar.position.x - .7) * .65, -1, 1) * active;
    body.reach = 0;
    body.roll = .396 + body.counter * .47;
    body.carrying = true;
  }
  function dispose() {
    restore();
    sleeve?.dispose();
    for (const end of shoulders) end.removeFromParent();
  }
  return { id, pose, restore, dispose };
}
