import { MathUtils, type Vector3 } from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import { drivenHammer } from './hammer-drive';

// Degrees, physical millimetres and source time in milliseconds. The
// first ten channels have the same ordering as hammer-drive's compose.
export type StrokeKey = readonly [
  ms: number, lift: number, sweep: number, fold: number, cross: number,
  cock: number, twist: number, bank: number, chest: number, riseMm: number, leanMm: number,
  palmPitch: number, palmRoll: number, poleDropMm: number, faceRoll: number,
];

// Interpolate relative rotations with continuous velocity and acceleration.
// The solo takes start and finish at rest. In a combination both end
// tangents instead come from the adjacent performances.
export const stroke = (keys: StrokeKey[]) => spline(keys);

type Row = readonly number[] | Float64Array;
export function spline(keys: readonly Row[], entry?: Row, exit?: Row) {
  const slopes = keys.map(key => new Float64Array(key.length));
  if (entry) slopes[0]!.set(entry);
  if (exit) slopes[slopes.length - 1]!.set(exit);
  const factor = new Float64Array(keys.length);
  for (let i = 1; i < keys.length - 1; i++) {
    const a = keys[i - 1]!, b = keys[i]!, c = keys[i + 1]!;
    const left = b[0]! - a[0]!, right = c[0]! - b[0]!;
    const divisor = 2 * (left + right) - right * factor[i - 1]!;
    factor[i] = left / divisor;
    for (let j = 1; j < b.length; j++) {
      const before = (b[j]! - a[j]!) / left, after = (c[j]! - b[j]!) / right;
      slopes[i]![j] = (3 * (right * before + left * after) - right * slopes[i - 1]![j]!) / divisor;
    }
  }
  for (let i = keys.length - 2; i > 0; i--) {
    for (let j = 1; j < keys[i]!.length; j++) slopes[i]![j]! -= factor[i]! * slopes[i + 1]![j]!;
  }
  return (ms: number, out: Float64Array) => {
    let i = 0;
    while (i < keys.length - 2 && ms > keys[i + 1]![0]!) i++;
    const a = keys[i]!, b = keys[i + 1]!;
    const dt = b[0]! - a[0]!, u = Math.min(1, Math.max(0, (ms - a[0]!) / dt));
    const mix = u * u * (3 - 2 * u), h = dt * u * (1 - u);
    for (let j = 1; j < a.length; j++) {
      out[j] = a[j]! + mix * (b[j]! - a[j]!) + h * ((1 - u) * slopes[i]![j]! - u * slopes[i + 1]![j]!);
    }
    return out;
  };
}

export const guard = [-33, -21, 69, 26, -27, 27, 5, 0, 0, 0, 14, -15, 0, 0] as const;

type Sampler = (delta: number, out: Float64Array) => void;

/** Match the authored curves at both boundaries. Read their slopes once
 * in source time, independently of the playback order or attack rate. */
export function continuation(
  size: number, duration: number, from: Sampler, to: Sampler, keys: readonly Row[] = [],
) {
  function endpoint(ms: number, read: Sampler) {
    const value = new Float64Array(size), before = new Float64Array(size), slope = new Float64Array(size);
    read(0, value);
    value[0] = ms;
    const dt = .01;
    read(-dt, before);
    read(dt, slope);
    for (let i = 1; i < size; i++) slope[i] = (slope[i]! - before[i]!) / (2 * dt);
    return { value, slope };
  }
  const a = endpoint(0, from), b = endpoint(duration, to);
  return spline([a.value, ...keys, b.value], a.slope, b.slope);
}

export type StrokeTransition = {
  pose: Float64Array;
  brace: Float64Array;
  pressure: Float64Array;
  lateral: number;
};

export function composeStroke(out: Float64Array, radius: number, left: Vector3) {
  out[9]! *= handScale / 1000;
  out[10]! *= handScale / 1000;
  drivenHammer.compose(out, radius, left);
}

// Both lateral strokes use the same animated shoulder pivot. The left
// shoulder follows the through-swing during the right hand's impact stop.
export function strokeArms(
  poseAt: (ms: number, hit: boolean, out: Float64Array) => Float64Array,
  contact: number, settle: number,
) {
  function compose(ms: number, hit: boolean, out: Float64Array, radius: number, left: Vector3) {
    poseAt(ms, hit, out);
    composeStroke(out, radius, left);
  }

  function arms(ms: number, hit: boolean, out: Float64Array, radius: number, left: Vector3) {
    // Let the far shoulder carry on turning while the right arm plants,
    // then blend it into the shorter recovery without stopping the bail.
    if (hit && ms >= contact && ms < settle) {
      compose(ms, false, out, radius, left);
      const { x, y, z } = left;
      compose(ms, true, out, radius, left);
      const weight = MathUtils.smootherstep(ms, contact, settle);
      left.set(MathUtils.lerp(x, left.x, weight), MathUtils.lerp(y, left.y, weight), MathUtils.lerp(z, left.z, weight));
    } else compose(ms, hit, out, radius, left);
  }
  return arms;
}
