import { Group, MathUtils } from 'three';
import type { KeeperAction } from '../motion/keeper-combat';
import type { WeaponAttackPose } from '../weapon-swing';
import { actionTiming, type AttackPlan } from './projection';
import { deployment, motions, profile, sampleGearPose } from './motion';

/** A seekable reading of a confirmed attack. No random stream or simulation clock. */
export function poseAt(plan: AttackPlan, time: number, connect = true, sequence = 1): WeaponAttackPose {
  const elapsedMs = MathUtils.clamp(time, 0, plan.interval);
  const timing = actionTiming(plan),
    landed = connect && elapsedMs >= plan.contact;
  return {
    plan,
    sequence,
    elapsedMs,
    ...timing,
    landed,
    facing: 0,
    contactHoldMs: 0,
    contactRemainingMs: 0,
    phase:
      elapsedMs < timing.windupMs ? 'windup' : elapsedMs < timing.windupMs + timing.activeMs ? 'active' : 'recovery',
    ...(landed ? { contactElapsedMs: plan.contact } : {}),
  };
}

export function weaponScale(id?: string | null) {
  return (motions[id ?? '']?.actor_scale ?? 341) / 1000;
}
export function fitKeeperGrip(handle: Group, id?: string | null) {
  handle.scale.set(weaponScale(id) > 0.36 ? 0.28 : 0.237, weaponScale(id), 0.237);
  handle.position.x = 0.08 * handle.scale.x;
  return handle;
}
interface Gesture {
  hand: { x: number; y: number; z: number };
  active: number;
  counter: number;
  roll: number;
  reach: number;
  carrying: boolean;
}
/** Perform the same conversion for the field shadow, studio animation and atlas. */
export function keeperAction(
  attack: WeaponAttackPose,
  gesture: Gesture,
  plant = 1,
  down = 0,
  base?: string | null,
): KeeperAction {
  const { hand, active, counter, roll, reach, carrying } = gesture;
  const action = profile(attack, base);
  const flight = deployment(attack);
  const through = active * Math.max(flight, MathUtils.smoothstep(-hand.z, 1.85, 2.42));
  const drop = action?.track === 'drop';
  const gripPose = carrying
    ? {
        x: -0.29 - (hand.x - 0.74) * 0.56,
        y: 0.96 + (hand.y + 0.56) * 0.43 + active * 0.33 + (drop ? 0.164 * (active - through) - 0.199 * through : 0),
        z: 0.29 + (-hand.z - 2.01) * 0.42 + active * 0.23 + through * 0.09,
        roll: (roll - 0.396) * 1.63,
        twist: -1.36 * counter,
      }
    : undefined;
  return {
    gripPose,
    release: action?.track === 'cast' ? flight * 0.811 : 0,
    weaponPitch:
      flight > 0.001
        ? 0.555 * through + 0.64 * flight
        : drop
          ? 0.53 * through
          : action && ['thrust', 'rail', 'cast'].includes(action.track)
            ? 0.555 * through
            : 0,
    lampLift: (action?.lamp ?? 0) * 0.005 * active,
    active,
    charge: active - through,
    through,
    step: active * plant,
    lift: 4 * active * (1 - active) * plant,
    lean: through * (action?.track === 'drop' || attack.stroke?.id === 'drop' ? 0.332 : 0.131),
    down,
    reach,
  };
}
const v = new Float64Array(13);
export function studioAction(p: WeaponAttackPose) {
  if (!sampleGearPose(p, p.elapsedMs, v)) throw new Error('找不到对应武器的出手动作');
  return keeperAction(p, {
    hand: { x: v[1]!, y: v[2]!, z: v[3]! },
    roll: v[4]!,
    active: v[9]!,
    counter: v[10]!,
    reach: 0,
    carrying: true,
  });
}

/** Presentation is upright in the archive. The side grip and crook are held
 * by their own axis. The same rigid transform is used for actors and close-ups. */
export function alignWeapon(model: Group, id: string) {
  const mount = motions[id]?.mount;
  if (mount === 'crook') {
    model.rotation.x = Math.PI;
    model.position.y = 0.978;
  } else if (mount === 'side') {
    model.rotation.z = Math.PI * 0.5;
    model.position.set(-0.08 + 0.361, 0.395, 0);
  }
  return model;
}
