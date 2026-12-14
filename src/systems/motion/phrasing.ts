import { MathUtils } from 'three';

export const ease = (t: number, a: number, b: number) => MathUtils.smoothstep(t, a, b);
export const arc = (t: number, a: number, b: number, c: number, d: number) => ease(t, a, b) - ease(t, c, d);

/** A row is time followed by the channels of one pose. Nonuniform, monotone
 * Hermite tangents keep a planted joint still between identical keys. Explicit
 * keys, rather than spline overshoot, describe the recoil after contact. */
export function curve(keys: readonly (readonly number[])[], t: number, out: Float64Array) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1]![0]!) i++;
  const a = keys[i]!,
    b = keys[i + 1]!,
    prev = keys[i - 1],
    next = keys[i + 2];
  const dt = b[0]! - a[0]!,
    u = MathUtils.clamp((t - a[0]!) / dt, 0, 1);
  const mix = u * u * (3 - 2 * u),
    h = dt * u * (1 - u);
  for (let j = 1; j < a.length; j++) {
    const slope = (b[j]! - a[j]!) / dt;
    const before = prev ? (a[j]! - prev[j]!) / (a[0]! - prev[0]!) : 0;
    const after = next ? (next[j]! - b[j]!) / (next[0]! - b[0]!) : 0;
    const from = before * slope > 0 ? (2 * slope * before) / (slope + before) : 0;
    const to = after * slope > 0 ? (2 * slope * after) / (slope + after) : 0;
    out[j] = MathUtils.lerp(a[j]!, b[j]!, mix) + h * ((1 - u) * from - u * to);
  }
  return out;
}

/** Keep direction in the actor's own frame. Camera right is local -X for
 * a character looking along +Z. A source with no bearing pushes straight back. */
export function lateral(direction: Readonly<{ x: number; y: number }> | undefined, facing: number) {
  return direction ? direction.x * Math.sin(facing) - direction.y * Math.cos(facing) : 0;
}
