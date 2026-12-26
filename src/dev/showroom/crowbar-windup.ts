import { sequenceFor } from './crowbar-combo';
import { demonstratedStrokes } from './crowbar-demonstration';
import type { ClubHead } from './club-heads';
import { spline } from './hammer-stroke';
import type { Stroke } from './stroke-sequence';

// Deltas in the demonstrated arm's coordinates. The last four channels
// (wrist and grasp) are always taken directly from the demonstration.
type WindupKey = readonly [
  ms: number, offsetMs: number, chest: number, rise: number, advance: number,
  lift: number, sweep: number, fold: number, cross: number, bank: number,
];

function windup(version: Stroke, boost: number, coastMs: number, keys: WindupKey[]) {
  const source = demonstratedStrokes[version];
  const { contact } = source;
  const delta = new Float64Array(10);
  // The source clock falls behind during the load and catches up exactly
  // at impact. Only its slope changes there, preserving the incoming line.
  const load = spline([new Float64Array(10), ...keys, [contact, 0, 0, 0, 0, 0, 0, 0, 0, 0]], undefined, [0, boost]);
  function swing(ms: number, out: Float64Array) {
    if (ms < contact) {
      load(ms, delta);
      source.swing(ms + delta[1]!, out);
      for (let j = 1; j <= 8; j++) out[j]! += delta[j + 1]!;
      return out;
    }
    // A miss continues at the incoming speed. Ease the clock back onto
    // the original follow-through before it reaches the next guard.
    const elapsed = ms - contact;
    const u = Math.min(1, elapsed / coastMs);
    return source.swing(ms + boost * elapsed * (1 - u) ** 2 * (1 + 2 * u), out);
  }
  function poseAt(ms: number, hit: boolean, out: Float64Array) {
    return hit && ms >= contact ? source.poseAt(ms, true, out) : swing(ms, out);
  }
  return { ...source, swing, poseAt };
}

export const windupStrokes = {
  // Draw the right shoulder back. Lift the fist where it remains visible
  // even after the bend has left the first-person crop.
  7: windup(7, .38, 89, [
    [75, 2, -3, 8, -4, 2, 7, 0, -2, 2],
    [141, -10, -8, 19, -6, 7, 16, -3.5, -6, 6],
    [177, -21, -9, 22, -6, 8, 18, -4, -7, 6],
    [222, -23, -6, 15, -5, 5, 11, -2.5, -3, -1],
    [264, -13, -2, 4, -2, 1, 3.2, 0, 0, -3],
  ]),
  // Finish gathering on the left before driving the knuckles back across.
  8: windup(8, .35, 106, [
    [51, -4, 5, 1, 0, 3, 2.5, -2.5, -1, 5],
    [93, -12, 9, 2, 1, 6, 5, -5, -2, 10],
    [127, -17, 8, -1, -1, 4.5, 4.5, -4, -1, 13],
    [170, -16, 4, -2, -2, 1.8, 2, -2, 0, 10],
    [204, -9, 1, 0, 0, .5, .5, -.5, 0, 3],
  ]),
  // Lift toward the top of the frame. Turn the palm during the lift
  // so the last part of the drop can travel straight through the mark.
  6: windup(6, .46, 168, [
    [82, 3, -2, 2, -1, 0, 3, -1, -2, 2],
    [149, -9, -5, 12, 1, 2.5, 14, -3.5, -9, 3],
    [191, -25, -7, 18, 5, 3, 22, -5, -13, 6],
    [230, -35, -7, 11, 6, 1, 22, -3, -8, -5],
    [271, -27, -4, 10, 0, .5, 11, -1, -1, -11],
    [309, -13, -1, 3, 0, 0, 2, 0, 0, -6],
  ]),
};

const windupLinks = {
  unload: [
    [47, 38, 1, -6, -41, -18, 59, 38, -21, -1, -2, 12, 5],
    [100, 43, 2, -4, -33, -8, 52, 27, 25, 0, -4, 16, 14],
  ],
  carry: [
    [53, 42, 0, 12, -38, -21, 50, 42, -42, -3, -5, 15, 2],
    [104, 44, 1, 10, -34, -10, 53, 29, 5, -1, -4, 15, 10],
    [141, 44, 4, -4, -30, -5, 49, 26, 42, 0, -5, 18, 17],
  ],
  release: [
    [48, -13, 27, -21, -12, -19, 56, 36, 83, -2, -2, 17, 25],
    [98, -17, 35, -17, -3, -12, 51, 30, 56, 0, -2, 14, 23],
  ],
  reach: [
    [52, -10, 34, -2, -6, -21, 49, 23, 85, -3, -5, 20, 26],
    [109, -18, 40, -12, -1, -13, 48, 27, 53, 0, -2, 15, 23],
  ],
  returnHit: [
    [73, 9, -12, -12, -36, -25, 55, 47, -10, -2, -1, 15, 0],
    [141, 2, -8, 6, -34, -24, 62, 36, -11, -1, 0, 13, -11],
    [193, -7, 16, -14, -26, -22, 62, 38, -18, -1, 2, 12, -14],
  ],
  returnMiss: [
    [69, 13, -13, -10, -39, -25, 60, 44, -11, 0, -1, 14, -3],
    [147, 3, -10, 9, -36, -24, 64, 32, -8, 0, -1, 13, -13],
    [202, -8, 15, -14, -26, -24, 62, 37, -16, -1, 1, 12, -15],
  ],
} satisfies Parameters<typeof sequenceFor>[1];

export const windupCombo = sequenceFor(windupStrokes, windupLinks);

// Fit the incoming arc to a particular head. The arm reaches its fitted
// pose before contact. On a hit the same pose is held until release.
// Rebuild the six joins from the adjusted poses and boundary velocities.
export function fitWindup(head: ClubHead) {
  function stroke(version: Stroke) {
    const source = windupStrokes[version];
    const { contact, hold } = source;
    const { stance } = head.points[version];
    const rise = version === 8 ? 145 : 164;
    const fall = version === 6 ? 190 : 134;
    const ramp = (u: number) => u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 + u * (6 * u - 15));
    function poseAt(ms: number, hit: boolean, out: Float64Array) {
      source.poseAt(ms, hit, out);
      const dt = ms - contact;
      const weight = dt < 0 ? ramp((dt + rise) / (rise - 35)) : 1 - ramp((dt - (hit ? hold : 0)) / fall);
      for (let j = 0; j < stance.length; j++) out[j + 1]! += weight * stance[j]!;
      if (hit && version !== 8) {
        // Recover the shoulder after releasing the head. Straight clubs
        // already pull clear on the rising backhand.
        const free = dt - hold;
        out[3]! -= 21 * ramp(free / 27) * (1 - ramp((free - 27) / 94));
      } else if (!hit && version === 6) {
        // A longer shaft has to finish to the left before it can come
        // up again, including when the dummy returns after a mixed take.
        out[5]! += 3.5 * ramp((dt - 48) / 96) * (1 - ramp((dt - 182) / 100));
      }
      return out;
    }
    return { ...source, poseAt, swing: (ms: number, out: Float64Array) => poseAt(ms, false, out) };
  }
  const clips = { 7: stroke(7), 8: stroke(8), 6: stroke(6) };
  return { clips, combo: sequenceFor(clips, windupLinks) };
}
