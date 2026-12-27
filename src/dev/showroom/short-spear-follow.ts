import { MathUtils, type Vector3 } from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import { spearDrive, spearLift, spearPunch } from '@/systems/motion/thrust';

export { spearDrive, spearLift, spearPunch };

// Source milliseconds measured from first contact, before attack speed.
// The hand, the target and the workshop markers all use this clock.
export const spearFollow = {
  separate: 18, pointStop: 28, shoulderStop: 61, draw: 78, missStop: 60, recoilPeak: 218,
} as const;

type Mark = { point: Vector3; axis: Vector3 };
export type SpearContact = Mark & { drive: boolean; punch?: Mark; lift?: Mark };

// Solve both sides of the same collision. The leather and the point
// leave contact at equal velocity, then the heavier target coasts past
// the braking point. This is visual travel, never extra combat range.
function press({ separate, pointStop, recoilPeak }: typeof spearPunch | typeof spearLift | typeof spearDrive,
  metresPerSecond: number) {
  const speed = metresPerSecond * handScale / 1000;
  return (ms: number, target: boolean) => {
    const t = Math.min(ms, target ? recoilPeak : separate);
    const shared = speed * t * (1 - .5 * t / recoilPeak);
    if (target || ms <= separate) return shared;
    const coast = Math.min(ms, pointStop) - separate;
    return shared + speed * (1 - separate / recoilPeak) * coast * (1 - .5 * coast / (pointStop - separate));
  };
}

export const punchTravel = press(spearPunch, 4.3);
export const liftTravel = press(spearLift, 4.5);
export const driveTravel = press(spearDrive, 4.6);

const { separate, pointStop, shoulderStop, draw, recoilPeak } = spearFollow;
const amplitude = .33 * handScale;
const omega = Math.PI / (2 * recoilPeak);
export function targetTravel(ms: number) {
  return amplitude * Math.sin(omega * ms);
}

// The point leaves the moving leather with its current velocity. Brake
// during the next 10 ms, then blend out the extra reach on the way back.
const separationSpeed = amplitude * omega * Math.cos(omega * separate);
export function pointTravel(ms: number) {
  if (ms <= separate) return targetTravel(ms);
  const brake = pointStop - separate, t = Math.min(ms - separate, brake);
  const d = targetTravel(separate) + separationSpeed * t * (1 - .5 * t / brake);
  return d * (1 - MathUtils.smootherstep(ms, draw, 165));
}

export function shoulderTravel(ms: number) {
  const t = Math.min(1, ms / shoulderStop);
  return .068 * handScale * (1 - (1 - t) ** 2.3) * (1 - MathUtils.smootherstep(ms, draw + 5, 177));
}
