import * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';

type Kind = TitanRules['kind'];
// Seconds, distance along the lock, height, distance across it, yaw, pitch,
// bank in degrees. +Z is the animal's nose. Pitching down is positive.
// The camera never enters this frame of reference.
type Key = readonly [number, number, number, number, number, number, number];
type Track = readonly Key[];

const crossing: Record<Kind, Track> = {
  whale: [
    [0, 243, 81, -151, -28, 4, 8],
    [2.1, 218, 84, -94, -23, 2, 4],
    [4.4, 197, 78, -24, -13, -3, -5],
    [6.2, 188, 87, 47, 3, 1, -13],
    [7.6, 205, 87, 106, 24, -6, -19],
    [9.1, 254, 108, 183, 36, -17, -11],
    [10.8, 339, 143, 277, 45, -11, -4],
  ],
  stag: [
    [0, 247, 71, -91, -52, 6, 6],
    [2.1, 223, 73, -74, -55, 4, 4],
    [4.2, 209, 71, -52, -48, 1, -2],
    [5.9, 201, 76, -18, -35, -1, -6],
    [6.8, 188, 71, 7, -27, 7, -11],
    [7.8, 178, 90, 64, -5, -11, -17],
    [9.2, 192, 103, 154, 19, 3, -10],
    [10.8, 232, 121, 265, 32, -3, -4],
  ],
  kiln: [
    [0, 255, 93, -113, -48, -4, 8],
    [2.6, 230, 84, -66, -59, 4, 2],
    [4.5, 209, 81, -29, -76, 7, -5],
    [6.2, 216, 87, -21, -85, 2, -2],
    [7.1, 229, 84, -27, -78, 8, 3],
    [8.6, 259, 126, -69, -55, -7, 9],
    [10.8, 361, 202, -165, -37, -12, 3],
  ],
};

// Zero is the first ground beat. Negative times follow the saved windup.
// The kiln's last two blows use the saved spacing. Exits run in real seconds.
const hunt: Record<Kind, Track> = {
  whale: [
    [-3.55, 253, 174, -262, -33, 19, 15],
    [-2.1, 176, 109, -153, -28, 13, 6],
    [-1.12, 145, 88, -81, -20, 2, -6],
    [-0.38, 126, 88, -38, -13, 9, -12],
    [0.12, 118, 87, -9, -7, -8, -5],
    [1.05, 121, 91, 52, 12, -2, -16],
    [2.06, 148, 94, 121, 30, -5, -24],
    [3.42, 224, 127, 219, 44, -18, -14],
    [4.88, 340, 163, 316, 54, -10, -4],
  ],
  stag: [
    [-3.1, 315, 142, -140, -55, 14, 10],
    [-1.7, 253, 78, -66, -48, 6, 3],
    [-0.94, 228, 71, -36, -60, 1, -3],
    [-0.36, 219, 77, -27, -72, -3, -5],
    [0.075, 181, 71, -17, -77, 12, 1],
    [0.62, 168, 74, -8, -69, 6, -3],
    [1.45, 155, 78, 22, -32, -1, -13],
    [2.4, 148, 98, 94, 6, -8, -21],
    [3.75, 187, 107, 203, 29, 1, -12],
    [4.88, 235, 127, 313, 36, 2, -4],
  ],
  kiln: [
    [-3, 273, 183, -126, -46, -12, 11],
    [-1.65, 242, 86, -54, -62, 6, 3],
    [-1.05, 232, 79, -34, -72, 8, -4],
    [-0.35, 220, 82, -18, -85, -2, -3],
    [0.32, 208, 84, -2, -90, 1, 1],
    [1.35, 199, 88, 12, -98, 4, 3],
    [2.48, 208, 98, 11, -88, -1, 1],
    [3.25, 230, 94, -4, -77, 7, -5],
    [4.52, 285, 134, -58, -56, -6, 7],
    [6.16, 373, 222, -139, -40, -9, 5],
  ],
};

function slope(keys: Track, i: number, axis: number) {
  const a = keys[i - 1],
    b = keys[i]!,
    c = keys[i + 1];
  const left = a && (b[axis]! - a[axis]!) / (b[0] - a[0]);
  const right = c && (c[axis]! - b[axis]!) / (c[0] - b[0]);
  if (left === undefined) return right!;
  if (right === undefined) return left;
  return left * right <= 0 ? 0 : (2 * left * right) / (left + right);
}

// Monotone Hermite interpolation. Carry velocity through a passing key;
// only stop on an axis that actually changes direction.
function sample(keys: Track, t: number, values: Float64Array) {
  let i = 0;
  while (i + 2 < keys.length && keys[i + 1]![0] < t) i++;
  const a = keys[i]!,
    b = keys[i + 1]!;
  const length = b[0] - a[0];
  const u = T.MathUtils.clamp((t - a[0]) / length, 0, 1);
  for (let k = 1; k <= 6; k++) {
    const m = slope(keys, i, k),
      n = slope(keys, i + 1, k);
    values[k] = a[k]! + (b[k]! - a[k]!) * u * u * (3 - 2 * u) + u * (1 - u) * length * ((1 - u) * m - u * n);
  }
}

const rise = T.MathUtils.smoothstep;
const radians = Math.PI / 180;
export function weight(t: number, start: number, peak: number, hold: number, end: number) {
  return rise(t, start, peak) * (1 - rise(t, hold, end));
}

export class Passage {
  private readonly values = new Float64Array(7);
  private readonly kind: Kind;
  readonly last: number;
  constructor(kind: Kind) {
    this.kind = kind;
    this.last = kind === 'kiln' ? 1.28 : 0;
  }

  clock(elapsed: number, wind: number, spacing: number) {
    if (elapsed < wind) return (1 - elapsed / wind) * hunt[this.kind][0]![0];
    const age = elapsed - wind;
    return age < 2 * spacing ? (this.last * age) / (2 * spacing) : this.last + age - 2 * spacing;
  }

  // t is time on the authored track. Re-evaluation needs no previous frame,
  // even when the animal comes back into view or a warning is resumed.
  pose(group: T.Object3D, t: number, attack: boolean, reduced: boolean) {
    const v = this.values;
    sample((attack ? hunt : crossing)[this.kind], t, v);
    const gain = reduced ? 0.36 : 1;
    let y = v[2]!,
      pitch = v[5]!,
      roll = v[6]!;
    if (this.kind === 'whale') {
      const phase = swim(t, attack);
      const free = attack ? 1 - weight(t, -1.36, -0.62, 0.46, 1.35) : 1;
      // Surge follows the beating flukes. The centre of mass travels only
      // a small fraction of the distance covered by the ends of the spine.
      v[3] = v[3]! + gain * free * 2.6 * Math.cos(phase - 0.8);
      y += gain * free * 3.2 * Math.sin(phase - 0.48);
      pitch += gain * free * 3.9 * Math.sin(phase + 0.32);
    } else if (this.kind === 'stag') {
      const step = stride(t, attack);
      const free = attack ? 1 - weight(t, -1.65, -0.8, 0.71, 1.38) : 1;
      y += gain * free * 3.6 * Math.sin(step);
      pitch += gain * free * 3.5 * Math.cos(step - 0.38);
      roll += gain * free * 2.8 * Math.sin(step - 0.42);
    } else if (attack) {
      for (let j = 0; j < 3; j++) {
        const age = t - j * 0.64;
        const load = weight(age, -0.23, 0.034, 0.08, 0.52);
        y -= (j === 2 ? 9 : 6.5) * load;
        pitch += load * (j === 2 ? 7.2 : 4.3);
        roll += load * (j === 0 ? 4.7 : j === 1 ? -4.7 : 0);
      }
    }
    group.position.set(v[1]!, y, v[3]!);
    group.rotation.set(pitch * radians, v[4]! * radians, roll * gain * radians, 'YXZ');
    const end = attack ? this.last + 4.88 : 10.8;
    return (
      (attack ? rise(t, hunt[this.kind][0]![0], hunt[this.kind][0]![0] + 0.81) : 1) *
      (1 - rise(t, end - 1.64, end - 0.05))
    );
  }
}

export const swim = (t: number, attack: boolean) =>
  attack ? t * 2.13 - 1.55 : t * 1.89 + 0.57 + 0.89 * rise(t, 5.4, 8.4);
export const stride = (t: number, attack: boolean) => t * 2.55 + (attack ? 1.42 : -0.38);
