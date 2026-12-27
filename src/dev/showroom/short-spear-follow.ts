import { MathUtils, type Vector3 } from 'three';
import { handScale } from '@/systems/crystal/gear-hand';

// Source milliseconds measured from first contact, before attack speed.
// The hand, the target and the workshop markers all use this clock.
export const spearFollow = {
  separate: 18, pointStop: 28, shoulderStop: 61, draw: 78, missStop: 60, recoilPeak: 218,
} as const;

export const spearDrive = {
  separate: 50, pointStop: 102, shoulderStop: 129, draw: 146, missStop: 112, recoilPeak: 160,
} as const;

type Mark = { point: Vector3; axis: Vector3 };
export type SpearContact = Mark & { drive: boolean; lift?: Mark };

// The backhand catches the underside of the head. At separation the
// point and the leather have the same velocity, then brake independently.
export const spearLift = { separate: 21, pointStop: 35, shoulderStop: 40, draw: 44, missStop: 31, recoilPeak: 94 };
export function liftTravel(ms: number, target: boolean) {
  const { separate, pointStop, recoilPeak } = spearLift;
  const t = Math.min(ms, target ? recoilPeak : separate);
  const speed = .00335 * handScale;
  const shared = speed * t * (1 - .5 * t / recoilPeak);
  if (target || ms <= separate) return shared;
  const coast = Math.min(ms, pointStop) - separate;
  return shared + speed * (1 - separate / recoilPeak) * coast * (1 - .5 * coast / (pointStop - separate));
}

// The waist yields on impact. The head keeps moving after the blade
// releases, while the blade brakes more sharply to stop in front of it.
const pushSpeed = .0046 * handScale;
export function driveTravel(ms: number, target: boolean) {
  const { separate, pointStop, recoilPeak } = spearDrive;
  const t = target ? ms : Math.min(ms, separate);
  const shared = pushSpeed * t * (1 - t / (2 * recoilPeak));
  if (target || ms <= separate) return shared;
  const coast = Math.min(ms, pointStop) - separate;
  return shared + pushSpeed * (1 - separate / recoilPeak) * coast * (1 - coast / (2 * (pointStop - separate)));
}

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
