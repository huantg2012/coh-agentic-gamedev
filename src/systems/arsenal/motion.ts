import { actions } from '@/generated/arsenal-data';
import { arc, curve, ease } from '../motion/phrasing';
import type { WeaponAttackPose } from '../weapon-swing';
import { byId } from './catalog';

export const motions = byId(actions);
export const profile = (pose: WeaponAttackPose, id?: string | null) => motions[pose.plan?.base ?? id ?? ''];
type Profile = (typeof actions)[number];
const clips = new Map<string, number[][]>();
const neutral = [0, 0.7409, -0.562, -2.0135, 0.3962, 0.0631, -0.0494, 1.2409, -1.4196, 0, 0, 0, 0];

/** Shared grip, pole, roll, pitch, yaw, lamp retreat, counterweight, swing and clearance.
 * Time 1 is exactly the simulation's contact. Poses past it cannot cause another hit. */
function keys(d: Profile, reverse: boolean, landed: boolean, wide: boolean) {
  const key = d.id + Number(reverse) + Number(landed) + Number(wide);
  const known = clips.get(key);
  if (known) return known;
  const dir = reverse ? -1 : 1,
    side = (d.arc / 100) * (wide ? 1.16 : 1),
    lift = d.lift / 100,
    elbow = d.elbow / 100,
    reach = d.reach / 100,
    turn = d.turn / 100,
    recoil = d.recoil / 100,
    follow = d.follow / 100,
    tuck = d.tuck / 100;
  const fan = ['sweep', 'chain', 'hook', 'rise'].includes(d.track),
    drop = d.track === 'drop',
    chain = d.track === 'chain',
    hook = d.track === 'hook';
  const cast = d.track === 'cast',
    rail = d.track === 'rail';
  const make = (
    t: number,
    x: number,
    y: number,
    z: number,
    roll: number,
    pitch: number,
    yaw: number,
    force: number,
    counter: number,
    lag: number,
  ) => {
    const elbowX = 1.15 + 0.33 * elbow + (x - 0.72) * 0.53 - 0.29 * force;
    const elbowY = -1.43 + (y + 0.59) * 0.53 + 0.14 * force;
    return [t, x, y, z, roll, pitch, yaw, elbowX, elbowY, force, counter, lag, tuck * force];
  };
  const back = landed ? 0.082 * recoil : 0,
    extension = landed ? 0.31 : 0.79;
  // The workshop supplies per-grip calibration in thousandths of a unit
  // (milliradians for rotation). The track determines the motion and timing.
  const start = [...neutral];
  start[2] = -0.567 - (0.008 * (d.arc - 80)) / 10;
  start[4] = d.carry_roll / 1000 + (d.roll_turn / 1000) * turn;
  start[5] = d.carry_pitch / 1000;
  const frames = [start];
  if (fan) {
    const crossing = dir * side,
      offset = 0.668 + crossing * (d.wind_side / 1000);
    const top = -0.5 + lift * (reverse ? -0.49 : 0.64);
    const head = hook ? 0.62 : chain ? 0.35 : 0.53;
    frames.push(
      make(
        0.25,
        0.69 + crossing * 0.28,
        -0.6 + lift * 0.18,
        -1.92,
        0.22 - crossing * 0.23,
        0,
        turn * -0.19,
        0.26,
        0.147 * dir,
        -0.062 * dir,
      ),
      make(
        0.61,
        offset,
        top - d.wind_drop / 1000,
        chain ? -2.133 : hook ? -1.925 : -1.789,
        (d.wind_roll / 1000) * crossing + 0.21,
        d.wind_pitch / 1000,
        -0.19 * dir,
        0.89,
        0.365 * crossing,
        -0.157 * dir,
      ),
      make(
        0.82,
        0.58 + crossing * 0.456,
        (top - 0.883) * 0.5,
        -2.015 - 0.32 * reach,
        head - 0.497 * crossing,
        0.08,
        -0.032,
        1,
        0.106 * dir,
        -0.061 * dir,
      ),
      make(
        1,
        0.275 + dir * 0.079,
        -0.824 - lift * 0.14,
        -2.104 - 0.327 * reach,
        chain ? 0.146 + dir * 0.162 : hook ? 0.251 + dir * 0.138 : 0.419 + dir * 0.21,
        chain ? 0.41 : 0.139,
        turn * 0.17,
        1,
        -0.187 * crossing,
        0.129 * dir,
      ),
      make(
        1.115,
        0.3 - extension * crossing * 0.399 + back * dir,
        -0.842 - lift * 0.33 + back,
        -2.244 + back + (hook ? 0.124 : 0),
        0.487 + 0.57 * crossing,
        0.201,
        turn * 0.38,
        1,
        -0.329 * crossing,
        0.231 * dir,
      ),
      make(
        1.31,
        0.49 - extension * crossing * 0.771 * follow,
        -0.79 - lift * 0.43 * dir,
        -1.952 + (hook ? 0.17 : 0),
        (chain ? 0.211 : 0.436) + crossing * (chain ? 0.724 : 0.727),
        0.06,
        turn * 0.59,
        0.875,
        -0.414 * crossing,
        0.043 * dir,
      ),
      make(
        1.597,
        0.556 - 0.227 * crossing,
        -0.91 - lift * 0.27,
        -1.768,
        0.398 + 0.415 * crossing,
        0.24,
        -0.12 * turn,
        0.643,
        -0.088 * dir,
        -0.135 * dir,
      ),
      make(1.863, 0.748, -0.68, -1.924, 0.392 + 0.046 * crossing, 0.121, 0, 0.121, 0.041 * dir, 0.032 * dir),
    );
  } else if (drop) {
    frames.push(
      make(0.317, 0.802, -0.38 + lift * 0.17, -1.904, -0.14, -0.19, 0.08, 0.315, 0.171, -0.094),
      make(
        0.634,
        0.644 + side * (d.wind_side / 1000),
        -0.413 + lift * 0.415 - d.wind_drop / 1000,
        -2.012,
        d.wind_roll / 1000,
        d.wind_pitch / 1000,
        -0.298,
        0.883,
        0.22,
        -0.117,
      ),
      make(0.833, 0.506 + side * 0.253, 0.022, -2.036, 0.045, 0.29, -0.76, 1, 0.101, 0.03),
      make(1, 0.33, -0.639, -2.302 - (reach - 0.87) * 0.3, 0.19, 0.92, -1.28 + 0.11 * turn, 1, -0.141, 0.177),
      make(
        1.094,
        0.288,
        -0.672 - extension * 0.434 * follow + back,
        -2.392 + back,
        0.225,
        0.97 + 0.2 * extension,
        -1.213,
        1,
        -0.202,
        0.251,
      ),
      make(1.32, 0.418, -0.802 - extension * 0.36, -2.16, 0.244, 0.67, -0.71 + 0.249 * turn, 0.926, -0.22, 0.061),
      make(1.635, 0.906, -0.872, -1.864, 0.387, 0.294, -0.033, 0.41, 0.007, -0.139),
    );
  } else {
    const h = -0.536 + lift * 0.59,
      raise = cast ? 0.275 : rail ? -0.06 : -0.202;
    frames.push(
      make(
        0.34,
        0.863 + side * 0.158,
        -0.552 + raise * 0.53,
        -1.791,
        0.236,
        0.429,
        turn * 0.12,
        0.449,
        0.167,
        -0.081,
      ),
      make(
        0.706,
        0.72 + side * (d.wind_side / 1000),
        -0.513 + raise + lift * 0.219 - d.wind_drop / 1000,
        -1.63,
        d.wind_roll / 1000,
        d.wind_pitch / 1000,
        -turn * 0.324,
        0.913,
        0.319,
        -0.153,
      ),
      make(0.886, 0.483, -0.598 + lift * 0.34, -1.872 - 0.39 * reach, 0.195, 1.057, -0.095, 0.998, 0.067, -0.046),
      make(
        1,
        rail ? 0.589 : cast ? 0.505 : 0.349,
        h - (rail || cast ? 0.157 : 0),
        -1.895 - 0.515 * reach,
        0.167,
        rail ? 1.459 : cast ? 1.491 : 1.112,
        turn * 0.226,
        1,
        -0.115,
        0.173,
      ),
      make(
        1.123,
        rail ? 0.63 : cast ? 0.421 : 0.284,
        h + back + (rail ? 0.058 : cast ? -0.111 : 0),
        -1.933 - 0.503 * reach + back + (rail ? 0.28 : 0),
        0.19,
        rail ? 1.265 : cast ? 1.558 : 1.181,
        turn * 0.32,
        1,
        -0.219,
        0.211,
      ),
      make(
        1.32,
        0.329 + 0.103 * turn,
        h - 0.166,
        -1.83 - 0.351 * reach * extension,
        0.342 + turn * 0.412,
        cast || rail ? 1.353 : 1.035,
        0.172 + turn * 0.285,
        0.827,
        -0.309,
        0.054,
      ),
      make(
        1.596,
        0.745 + turn * 0.121,
        -0.686 - 0.157 * follow,
        -1.643,
        0.581 + turn * 0.266,
        0.767,
        turn * 0.391,
        0.568,
        -0.027,
        -0.139,
      ),
      make(1.821, 0.867, -0.557, -1.816, 0.396, 0.385, 0.045, 0.157, 0.073, 0.009),
    );
  }
  frames.push([2, ...start.slice(1)]);
  clips.set(key, frames);
  return frames;
}
export function sampleGearPose(p: WeaponAttackPose, ms: number, out: Float64Array, id?: string | null) {
  const d = profile(p, id);
  if (!d) return false;
  const plan = p.plan,
    contact = plan?.contact ?? 1,
    total = plan?.interval ?? 2;
  const hold = p.landed ? Math.min(d.hold, (total - contact) * 0.16) : 0;
  const progress =
    p.phase === 'idle' || !plan
      ? 0
      : ms < contact
        ? ms / contact
        : 1 + Math.max(0, ms - contact - hold) / (total - contact - hold);
  const reverse = plan?.mode === 'fan' && !!p.sequence && p.sequence % 2 === 0;
  curve(keys(d, reverse, !!p.landed, plan?.effects.shape?.id === 'spread'), progress, out);
  return true;
}
export function deployment(p: WeaponAttackPose) {
  if (p.plan?.mode !== 'shot') return 0;
  const { interval, contact } = p.plan;
  const tail = interval - contact;
  return arc(p.elapsedMs, contact * 0.823, contact, contact + tail * 0.154, contact + tail * 0.721);
}
export function impact(p: WeaponAttackPose) {
  const d = profile(p);
  if (!d || !p.plan || !p.landed) return 0;
  const t = p.elapsedMs - p.plan.contact;
  return (
    (d.recoil / 100) *
    (arc(t, -1, 11, 17, 69) - 0.38 * arc(t, 36, 79, 88, 146)) *
    (1 - ease(p.elapsedMs, 0.77 * p.plan.interval, p.plan.interval))
  );
}
