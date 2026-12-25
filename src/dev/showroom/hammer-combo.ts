import { MathUtils } from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import { curve } from '@/systems/motion/phrasing';
import { lateralPressure, overheadGrip } from './grip/pressure';
import { continuation, type StrokeKey, type StrokeTransition } from './hammer-stroke';
import { hammerDrafts } from './hammer-take';

type Stroke = 7 | 8 | 6;

// Translate only V6's cut poses to the common stroke channels. The take
// itself is sampled directly, including its grip, pole and release curves.
function arm(version: Stroke, ms: number, hit: boolean, out: Float64Array) {
  if (version !== 6) return hammerDrafts[version].poseAt(ms, hit, out);
  const v6 = hammerDrafts[6];
  if (hit && ms >= v6.contact) curve(v6.rebound, ms, out);
  else {
    curve(v6.swing, ms, out);
    v6.release(ms, out);
  }
  const roll = v6.roll(ms, hit, new Float64Array(5));
  const hand = overheadGrip(ms, hit, new Float64Array(8));
  out[9]! *= 1000 / handScale;
  out[10]! *= 1000 / handScale;
  out[11] = hand[1]! + roll[2]!;
  out[12] = hand[2]! + roll[3]!;
  out[13] = roll[4]!;
  out[14] = roll[1]!;
  return out;
}

function fingersAt(version: Stroke, ms: number, hit: boolean, out: Float64Array) {
  if (version !== 6) return lateralPressure(version, ms, hit, out);
  out.set(overheadGrip(ms, hit, new Float64Array(8)).subarray(3), 1);
  return out;
}

// A transition replaces only the tail of one swing and the load of the
// next. Its keys use milliseconds since the cut, while offset locates the
// new stroke's clock on the preceding stroke's timeline. Sample the same
// curve in both directions, including when dragging across a boundary.
function turn(
  from: Stroke, hit: boolean, to: Stroke, start: number, offset: number, enter: number,
  keys: StrokeKey[], light: number[][], fingers: number[][],
) {
  const a = hammerDrafts[from], b = hammerDrafts[to];
  const end = offset + enter, span = end - start;
  const pose = continuation(15, span, (dt, out) => arm(from, start + dt, hit, out),
    (dt, out) => arm(to, enter + dt, false, out), keys);
  const brace = continuation(8, span, (dt, out) => curve(a.brace, start + dt, out),
    (dt, out) => curve(b.brace, enter + dt, out), light);
  const pressure = continuation(6, span, (dt, out) => fingersAt(from, start + dt, hit, out),
    (dt, out) => fingersAt(to, enter + dt, false, out), fingers);
  function sample(ms: number, out: StrokeTransition) {
    if (ms <= start || ms >= end) return;
    pose(ms - start, out.pose);
    brace(ms - start, out.brace);
    pressure(ms - start, out.pressure);
    out.lateral = MathUtils.lerp(from === 6 ? 0 : 1, to === 6 ? 0 : 1, MathUtils.smootherstep(ms, start, end));
    return out;
  }
  return { offset, sample };
}

// Catch: the face comes off the pad first. Carry the elbow down and
// across while the hand unweights. Miss: the head is already well left
// of the fist, so open the shoulder earlier and turn under the shaft.
const offPad = turn(7, true, 8, 410, 418, 113, [
  [24, -25.4, -42.29, 39.41, 35.92, -53.23, 29.72, 5.26, 36.62, 15.07, -8.29, 33.22, -45.81, 46.64, 10.03],
  [48, -37.28, -35.78, 54.19, 28.5, -54.37, 26.36, 15.47, 38.4, 5.1, -18.91, 30.55, -41.1, 48.63, 8.41],
  [73, -48.1, -26.06, 68.52, 11.27, -54.83, 26.26, 27.5, 41.47, -8.11, -20.28, 26.35, -36.32, 51.17, 5.05],
  [97, -52.81, -15.43, 77.14, -4.87, -61.55, 27.75, 37.91, 44.36, -19.29, -5.4, 22.71, -35.61, 55.53, 3.76],
], [[63, -.633, -.631, .569, .101, .996, -7, -10]], [[64, .53, .86, -11, 9, .92]]);

const through = turn(7, false, 8, 331, 353, 133, [
  [22, -14.81, -30.25, 18, 41.72, -61.93, 2.95, 10.94, 40.33, 4.34, 43.32, 37.56, -39.11, 49.88, 19.82],
  [44, -28.61, -29.24, 35.27, 41.17, -57.17, 4.51, 16.83, 41.4, -2.63, 24.36, 34.7, -32.9, 54.78, 17.21],
  [66, -41.45, -26.05, 53.36, 30.45, -54.29, 10.19, 23.13, 42.61, -9.62, 6.83, 30.86, -29.39, 56.5, 12.9],
  [89, -50.25, -19.65, 67.25, 13.85, -54.87, 16.18, 31.58, 44.29, -17.12, -2.27, 26.97, -29.4, 56.5, 8.76],
  [111, -52.97, -12.54, 74.72, -0.19, -62.19, 21.93, 40.76, 45.65, -22.98, 4.27, 23.88, -32.57, 57.68, 7.05],
  [133, -49.27, -8.82, 74.68, -3.63, -76.93, 28.85, 46.07, 45.11, -23.84, 27.9, 22.95, -39.73, 62.63, 8.41],
], [[65, -.697, -.691, .579, .18, .998, -8, -11]], [[89, .48, .89, -11, 9, .94]]);

// Hook: finish unseating the tine before bringing the butt round.
// Free stroke: catch the upward momentum sooner. Keep the hand climbing
// as the head passes the right edge, behind and over the shoulder.
// Both enter the original V6 at 156 ms, before the shoulder reverses.
const unhook = turn(8, true, 6, 331, 353, 156, [
  [30, -5.98, -29.58, 51.4, 30.9, -38.89, 53.16, -11.82, 0.3, 27.92, 34.46, 28.1, -50.76, 40.88, 21.66],
  [59, -5.37, -27.91, 55.55, 33.4, -28.64, 49.04, -10.95, -4.21, 21.74, 17.34, 25.42, -35.8, 25.15, 16.84],
  [89, -5.97, -24.37, 62.23, 34.48, -23.62, 41.16, -7.76, -8.4, 14.37, 2.37, 21.8, -22.49, 12.56, 10.5],
  [119, -6.64, -19.11, 70.44, 34.03, -21.78, 31.69, -4.33, -13.04, 10.76, -7.33, 17.29, -13.11, 4.62, 4.89],
  [148, -5, -13.55, 77.81, 33.12, -20.1, 23.26, -2.63, -18.34, 15.22, -12.31, 12.2, -7.73, 0.78, 1.36],
], [[86, -.047, -.018, .034, .101, .971, .5, 1]], [[83, .48, .75, 3, -15, .65]]);

const lift = turn(8, false, 6, 253, 292, 156, [
  [33, 3.76, -25.48, 38.59, 21.6, -15.71, 64.7, -33.78, -2.05, 31.46, 56, 26.24, -38.95, 39.3, 22.74],
  [65, 2.49, -26.55, 44.63, 26.71, -11.23, 56.37, -22.53, -5.23, 23.89, 30.91, 21.8, -28.08, 25.42, 14.56],
  [97, 0.92, -25.27, 50.93, 31.77, -10.03, 44.04, -13.47, -8.18, 15.73, 9.61, 17.61, -16.81, 14.57, 7.99],
  [130, -1.78, -20.6, 61.3, 34.19, -12.92, 32.16, -6.49, -12.38, 10.94, -4.82, 14.36, -8.71, 6.09, 3.73],
  [163, -3.58, -14.06, 74.79, 33.43, -17.48, 23.3, -3, -18, 14.76, -11.97, 11.66, -6.57, 0.84, 1.2],
], [[108, -.086, -.044, .077, .128, .978, 3, 1]], [[98, .53, .78, 2, -15, .7]]);

// Recover under the wrist after the heavy blow. On a miss the arm
// carries farther down, so let it climb in a wider arc. These curves
// straddle the playback seam and meet the original forehand at 102 ms.
const gather = turn(6, true, 7, 564, 676, 102, [
  [31, -29.48, -19.19, 24.09, 26.08, -28.31, 16.81, 18.34, 22.82, -17.63, -1.5, 13.63, -11.16, 0.69, 0.55],
  [61, -35.92, -20.46, 38.21, 28.63, -25.14, 19.2, 20.39, 17.51, -16.49, -3.73, 12.9, -12.76, -1.16, 1.16],
  [92, -39.77, -22.79, 50.72, 31.59, -20.72, 20.11, 19.38, 11.12, -12.97, -3.89, 12.68, -16.06, -2.92, 1.57],
  [122, -39.33, -24.67, 58.03, 34.59, -16.67, 20.09, 14.56, 4.36, -8.56, -4.07, 12.73, -17.29, -4.68, 1.31],
  [153, -34.67, -25.5, 60.18, 38.75, -13.6, 18.99, 6.26, -2.82, -3.08, -5.14, 13.12, -14.7, -4.55, 0.79],
  [183, -26.71, -25.92, 57.3, 45.87, -11.56, 15.74, -3.57, -9.46, 3.45, -6.92, 12.54, -8.57, -0.95, 0.04],
], [
  [80, -.414, -.39, .322, .017, .99, -2, -2],
  [161, -.105, -.102, .081, -.101, .977, -1, -1],
], [[97, .46, .69, -5, -8, .71]]);

const swingUp = turn(6, false, 7, 582, 710, 102, [
  [33, -47.06, -13.32, 34.65, 28.47, -27.37, 15.71, 25.66, 26.67, -32.79, -7.07, 14.75, -3.84, 0.37, 0.03],
  [66, -51.01, -16.96, 49.45, 31.75, -23.28, 18.13, 25.88, 19.97, -28.16, -7.94, 13.78, -10.32, 0.15, -0.22],
  [99, -51.26, -21.84, 60.44, 35.69, -19.54, 19.62, 23.1, 12.4, -21.23, -7.07, 12.48, -15.31, -1.68, -0.56],
  [131, -46.89, -25.13, 64.95, 38.47, -16.33, 20.4, 17.26, 4.86, -13.45, -6.3, 11.99, -16.88, -4.31, -0.66],
  [164, -38.7, -26.16, 63.86, 40.87, -13.45, 19.66, 8.26, -2.49, -5.32, -6.37, 12.67, -14.9, -4.81, -0.3],
  [197, -28.06, -26.14, 58.55, 46.18, -11.47, 16.2, -2.71, -9.28, 2.8, -7.25, 12.6, -9.01, -1.32, -0.23],
], [
  [80, -.501, -.482, .394, .046, .991, -3, -4],
  [165, -.192, -.176, .141, -.079, .98, -1, -1],
], [[108, .45, .73, -7, -6, .76]]);

export function hammerCombo(hits: boolean[], loop = false) {
  const turnLeft = hits[0] ? offPad : through;
  const overhead = hits.length === 3 ? (hits[1] ? unhook : lift) : undefined;
  const restart = overhead && loop ? (hits[2] ? gather : swingUp) : undefined;
  const strokes: Stroke[] = overhead ? [7, 8, 6] : [7, 8];
  const offsets = [0, turnLeft.offset, turnLeft.offset + (overhead?.offset ?? 0)];
  const strikes = strokes.map((version, i) => {
    const start = offsets[i]!, clip = hammerDrafts[version], hit = hits[i]!;
    return { version, start, hit, claw: version === 8, at: start + clip.contact, hold: hit ? clip.hold : 0 };
  });
  const last = strikes[strikes.length - 1]!;
  const duration = last.start + (restart?.offset ?? hammerDrafts[last.version].interval);
  const work = { pose: new Float64Array(15), brace: new Float64Array(8), pressure: new Float64Array(6), lateral: 1 };
  function sample(ms: number) {
    const i = ms < turnLeft.offset ? 0 : overhead && ms >= offsets[2]! ? 2 : 1;
    const active = strikes[i]!;
    // At time zero a looping take is already partway through recovery.
    // Both sides of the seam evaluate the same curve at the same instant.
    const transition = turnLeft.sample(ms, work) ?? overhead?.sample(ms - turnLeft.offset, work)
      ?? restart?.sample(ms - last.start + (i === 0 ? duration : 0), work);
    return { ...active, elapsed: ms - active.start, transition };
  }
  return { duration, strikes, sample };
}
