import { groveFieldOfView, contactSlope, type CrystalImpact } from '../crystal/contact-effects';
import { CRYSTAL_SWINGS, type StrokeId } from '@/generated/crystal-swings';
import { STROKE_TAIL_MS, type CrystalStroke } from '../weapon-swing';
import { attackIntervalMs, validAttackInterval, type AttackSpeedModifiers } from './attack-speed';

export function startStroke(
  previous?: Readonly<CrystalStroke>,
  modifiers?: AttackSpeedModifiers,
): CrystalStroke {
  const intervalMs = attackIntervalMs(modifiers);
  if (!previous || previous.tailMs >= STROKE_TAIL_MS)
    return { id: 'forehand', intervalMs, joinMs: 0, tailMs: 0 };
  return {
    id: CRYSTAL_SWINGS[previous.id].next,
    intervalMs,
    from: previous.id,
    fromIntervalMs: previous.intervalMs,
    joinMs: previous.tailMs,
    tailMs: 0,
  };
}

function isId(value: unknown): value is StrokeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CRYSTAL_SWINGS, value);
}

export function validStroke(value: unknown): value is CrystalStroke {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { id, from, intervalMs, fromIntervalMs, joinMs, tailMs } = value as CrystalStroke;
  if (intervalMs !== undefined && !validAttackInterval(intervalMs)) return false;
  if (fromIntervalMs !== undefined && (!from || !validAttackInterval(fromIntervalMs))) return false;
  const inTail = (n: number) => Number.isFinite(n) && n >= 0 && n < STROKE_TAIL_MS;
  if (!isId(id) || !inTail(joinMs) || !inTail(tailMs)) return false;
  return from === undefined
    ? id === 'forehand' && joinMs === 0
    : isId(from) && CRYSTAL_SWINGS[from].next === id;
}

// Invert the sampled projection, including the end points. The model is
// accelerated through contact, so neither direction has a linear time law.
function crossing(track: readonly number[], value: number) {
  let lo = 0,
    hi = track.length - 1;
  const increasing = track[hi]! > track[0]!;
  if (increasing ? value < track[0]! || value > track[hi]! : value > track[0]! || value < track[hi]!)
    return null;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (track[mid]! < value === increasing) lo = mid;
    else hi = mid;
  }
  return (lo + (value - track[lo]!) / (track[hi]! - track[lo]!)) / (track.length - 1);
}

/** The level uses ground-plane targets. A descending stroke passes the
 * reticle once, in a central lane, instead of sweeping the whole sector.
 * Reach, the outer arc, visibility and the target budget still belong to combat. */
export function strokeContactProgress(id: StrokeId, relativeRadians: number) {
  const profile = CRYSTAL_SWINGS[id];
  const angle = relativeRadians * (180 / Math.PI);
  if (profile.halfWidthDeg > 0) {
    if (Math.abs(angle) > profile.halfWidthDeg) return null;
    return crossing(profile.height, 0);
  }
  return crossing(profile.degrees, angle);
}

/** Sample the same part of the projected path as the accepted hit. Forward
 * pressure keeps the recoil legible even where the screen motion is vertical. */
export function strokeImpact(
  contact: { id: StrokeId; progress: number },
  dx: number,
  dy: number,
  pitch: number,
): CrystalImpact {
  const track = CRYSTAL_SWINGS[contact.id];
  const t = contact.progress * (track.degrees.length - 1);
  const i = Math.min(Math.floor(t), track.degrees.length - 2);
  const sample = (values: readonly number[]) => values[i]! + (values[i + 1]! - values[i]!) * (t - i);
  const yaw = (sample(track.degrees) * Math.PI) / 180;
  const distance = Math.hypot(dx, dy);
  const slope = contactSlope(pitch, sample(track.height), yaw);
  const lo = Math.max(0, i - 2),
    hi = Math.min(track.degrees.length - 1, i + 3);
  const horizontal = ((track.degrees[hi]! - track.degrees[lo]!) * Math.PI) / 180;
  const vertical = (track.height[hi]! - track.height[lo]!) * Math.tan((groveFieldOfView * Math.PI) / 360);
  const speed = Math.hypot(horizontal, vertical) || 1;
  const lift = vertical / speed;
  const side = track.halfWidthDeg ? 0 : (0.85 * horizontal) / speed;
  const forward = Math.sqrt(1 - side * side);
  return {
    x: (dx * forward - dy * side) / (distance || 1),
    y: (dy * forward + dx * side) / (distance || 1),
    lift,
    slope,
    distance,
  };
}
