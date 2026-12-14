import type { RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import { ease } from '../motion/phrasing';

const { hypot, exp, sin, cos, atan2, PI } = Math;
export const studioPace = 35;

/** Each set of legs has a measured travel per cycle. Enlarge the step
 * before increasing its frequency. Keep a continuous phase through changes
 * of pace, turning, backing away and coming to rest against an obstacle. */
export function locomotion(cycle: number, walkScale: number, runScale: number) {
  const state = {
    phase: 0,
    weight: 0,
    run: 0,
    scale: 1,
    lateral: 0,
    forward: 1,
    heading: 0,
    turn: 0,
    rest: 0,
  };
  let x = 0,
    z = 0,
    last = -Infinity;
  return (enemy: RiftPresentationEnemy, time: number, walkingSeconds?: number) => {
    const { position, velocity, attack } = enemy;
    const dt = time - last;
    const seek = walkingSeconds !== undefined;
    const reset = seek || dt < 0 || dt > 0.24;
    if (!reset && dt === 0) return state;
    const dx = position.x - x,
      dz = position.y - z;
    x = position.x;
    z = position.y;
    last = time;
    const distance = hypot(dx, dz);
    const target = PI / 2 - (attack.facingAngle ?? enemy.facing);
    const delta = atan2(sin(target - state.heading), cos(target - state.heading));
    const snap = attack.phase === 'idle' ? 0 : attack.phase === 'windup' ? ease(attack.progress, 0, 0.44) : 1;
    const turn = reset ? 0 : delta * exp(-dt * 17) * (1 - snap);
    state.heading = target - turn;
    const mix = reset ? 1 : 1 - exp(-dt * 16);
    state.turn += (Math.tanh(turn * 3) - state.turn) * mix;
    const dormant = enemy.activity.phase !== 'active';
    state.rest += (+dormant - state.rest) * mix;
    const stopped = dormant || enemy.restraint?.snared || enemy.motionSuppressed;
    const speed = stopped ? 0 : hypot(velocity.x, velocity.y);
    const real = !reset && distance > 1e-5 && distance < Math.max(1, speed * dt * 3);
    const pace = !reset && !real ? 0 : speed;
    const amount = ease(pace, 0, 21);
    state.weight += (amount - state.weight) * mix;
    state.run += (ease(pace, 33, 66) - state.run) * mix;
    const span = 1 + (walkScale - 1) * ease(pace, 9, 35) + (runScale - walkScale) * state.run;
    state.scale += (span - state.scale) * mix;
    if (pace > 0) {
      const vx = real ? dx / distance : velocity.x / speed;
      const vz = real ? dz / distance : velocity.y / speed;
      const c = cos(state.heading),
        s = sin(state.heading);
      state.lateral += (vx * c - vz * s - state.lateral) * mix;
      state.forward += (vx * s + vz * c - state.forward) * mix;
    } else if (reset) {
      state.lateral = 0;
      state.forward = 1;
    }
    // A scrubbed walk is a distance along one chosen stride. Do not change
    // the denominator halfway through its final braking step.
    const length = cycle * (seek ? Math.max(state.scale, walkScale) : state.scale);
    if (seek) state.phase = ((((walkingSeconds * studioPace) / length) % 1) + 1) % 1;
    else if (real && speed > 0) state.phase = (state.phase + distance / length) % 1;
    else if (reset) state.phase = 0;
    return state;
  };
}
export type Stride = ReturnType<ReturnType<typeof locomotion>>;
