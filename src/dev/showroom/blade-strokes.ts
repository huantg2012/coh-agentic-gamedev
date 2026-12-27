import { MathUtils } from 'three';
import type { Blade, BladePose } from './blade-edges';
import { strokePressure } from './grip/pressure';
import { spline } from './hammer-stroke';
import { strokeSequence, type Stroke } from './stroke-sequence';

type Key = readonly [number, ...BladePose];
// Shared by the solo, the return from the rising cut and the review cue.
export const heavyCutLoadMs = 148;

const guard: BladePose = [1.015, -.587, .078, 41.86, -16.66, 68.11, -65.23, 40.15, -7.6, -5.37, 30.95];
const raised: BladePose = [.962, -.435, .237, 19, -11, 58, -4, 48, 1, -10, 29];
const across: BladePose = [.286, -.903, -.127, -4, -31, 61, -43, -69, -4, -10.6, 30];
const reverse: BladePose = [.352, -.853, -.398, -38.19, -29.64, 41.58, 9.9, 43.75, 1.72, -7.56, 31];
// Carry the sword and elbow out together. The shoulder goes back and up,
// then comes forward under the still rising hand before the elbow opens.
const draw: BladePose = [.942, -.464, .17, 48, 4, 61, -43, -3, 1, -5, 29];
const daggerDraw: BladePose = [.925, -.483, .299, 27, 1, 63, -23, 39, 1, -6, 30];
const roof: BladePose = [.958, -.365, .491, 58, 19, 74, -44, 29, 1, -5, 29];
const lead: BladePose = [.975, -.311, .263, 41, 18, 61, -36, 39, 1, -5, 30];
const outside: BladePose = [.835, -.431, -.224, 42, 11.9, 45.59, -40.45, -44.49, 1.22, -5.36, 30.85];
const high: BladePose = [1.008, -.546, .236, -6.34, -6.22, 61.81, 16.97, 51.11, .86, -9.73, 31];
const gather: BladePose = [.333, -.897, -.309, -19.6, -32.86, 56.2, -17.23, -45.47, 2.46, -8.69, 31];
const low: BladePose = [.57, -.823, -.11, 12.87, -28.94, 69.25, -33.69, -29.84, -4.37, -2.97, 26.56];

// The bail clears the descending edge. The left shoulder retracts
// before the blade crosses the chest. Glass trails the moving hand.
const rest = [-1.08, -.126, -1.953, -.05, -.717, -.758, .074];
const out = [-1.63, -.85, -1.453, -.131, -.852, -1.08, .241];
const tuck = [-1.653, -1.21, -1.211, -.237, -1.008, -1.189, .349];
const up = [-1.022, -.028, -2.014, .06, -.611, -.739, -.079];
const ready = [-1.281, -.467, -1.74, -.129, -.756, -.85, .12];
const clear = [-1.591, -.92, -1.252, -.062, -.716, -1.064, .206];
const relaxed = [.57, .74, -10, 4, .65];

function stroke(blade: Blade, v: Stroke) {
  const edge = blade.strokes[v];
  const back = v === 8, heavy = v === 6, opposite = back && blade.double;
  const contact = (heavy ? 391 : back ? 290 : 238) + blade.windup;
  const tail = heavy ? 547 : back ? 359 : 389;
  const hold = (heavy ? 34 : back ? 19 : 22) + Math.round(blade.windup / 5);
  const interval = contact + tail;
  const apex = heavy ? roof : back ? opposite ? reverse : across : raised;
  const wind = heavy ? [...draw] : guard.map((value, i) => MathUtils.lerp(value, apex[i]!, .68));
  if (heavy) {
    // In isolation the forearm is already turned partway in guard.
    wind[7] = 19;
  } else if (!back) {
    wind[3]! += 6;
    wind[6]! -= 8;
    wind[5]! += 7;
  } else if (opposite) {
    wind[2]! += .383;
    wind[5]! += 6;
  } else {
    wind[2]! += .07;
    wind[4]! -= 2.1;
    wind[7]! += 4;
  }

  // Carry one edge tangent across the two splines. The wrist has a
  // short excursion and never substitutes for the sweep of the elbow.
  function pass(fraction: number) {
    const pose = edge.contact.map((value, i) => value + edge.velocity[i]! * fraction);
    pose[5] = Math.max(24, pose[5]!);
    for (const i of [8, 9]) pose[i] = MathUtils.clamp(pose[i]!, -13, 13);
    return pose;
  }
  const slope = [0, ...edge.velocity.map(x => x / 34)];
  const incoming = spline([
    [-contact, ...guard], [heavy ? -256 : -149, ...wind], [heavy ? -heavyCutLoadMs : -103, ...apex],
    ...(heavy ? [[-87, ...lead]] : []),
    [-34, ...pass(-.875)], [0, ...edge.contact],
  ], undefined, slope);
  const finish: Key[] = back ? [
    [148, ...(opposite ? high : outside)], [246, .878, -.635, .055, 41, -11, 53, -49, 7, -3.4, -4.5, 29],
  ] : heavy ? [
    [144, .255, -1.038, -.687, -35, -39, 47, -18, 22, 3, -9, 30],
    [218, .294, -.926, -.432, -32, -29, 56, -13, 1, 1, -9, 30],
    [312, ...gather], [411, ...low],
  ] : [
    [137, .231, -.924, -.453, -28, -24, 42, -26, 18, 1, -10, 30], [197, ...gather], [281, ...low],
  ];
  const outgoing = spline([
    [0, ...edge.contact], [25, ...pass(.64)], [opposite ? 86 : heavy ? 70 : 76, ...edge.exit],
    ...finish, [tail, ...guard],
  ], slope);
  function poseAt(ms: number, hit: boolean, dest: Float64Array) {
    const t = ms - contact;
    if (t < 0) return incoming(t, dest);
    if (!hit) return outgoing(t, dest);
    // The edge bites briefly at 16% speed. Integrate a smooth rise to
    // full speed and recover the time difference during the return.
    const span = hold * 2.24, u = Math.min(1, t / span);
    const delay = span * .84 * (u - u ** 3 + .5 * u ** 4);
    outgoing(t - delay * (1 - MathUtils.smoothstep(t, 96, tail)), dest);
    // As the blade leaves leather the elbow folds against resistance.
    // Keep the unopposed arc longer and the lamp independent of impact.
    const fold = MathUtils.smootherstep(t, hold, 92) - MathUtils.smootherstep(t, 92, 205);
    dest[6]! += (heavy ? 5 : 3) * fold;
    dest[4]! += (back ? -2 : 2.6) * fold;
    dest[3]! += .074 * fold;
    return dest;
  }
  const left = back ? [
    [-143, ...out], [-91, ...tuck], [1, ...out], [116, ...up], [228, -1.108, -.232, -1.91, -.079, -.853, -.786, .117],
  ] : heavy ? [
    [-164, ...up], [-18, -1.411, -.586, -1.661, -.09, -.789, -.976, .177],
    [74, -1.383, -.581, -1.502, -.186, -.896, -1.19, .395],
    [127, -1.406, -.602, -1.429, -.215, -.912, -1.176, .393],
    [204, -1.39, -.669, -1.058, -.197, -.885, -1.121, .325], [302, ...clear],
    [464, -1.04, -.101, -1.98, -.019, -.67, -.77, .028],
  ] : [
    [-117, ...up], [-15, ...ready], [70, ...tuck], [143, ...out], [268, ...ready],
  ];
  for (const row of left) row[0]! += contact;
  const brace = [[0, ...rest], ...left, [interval, ...rest]];
  const fingers = strokePressure({ contact, hold }, [
    [0, ...relaxed], [contact - 104, .42, .87, -10, 4, .92], [contact - 34, .84, .96, -11, 5, .96],
    [contact, 1, 1, -12, 5, .99], [contact + 87, .72, .92, -12, 6, 1],
    [contact + 161, .46, .85, -11, 4, .86], [interval, ...relaxed],
  ], [[contact + 90, .87, .98], [contact + 183, .48, .85], [interval, .57, .74]]);
  return { contact, hold, interval, poseAt, brace, fingers };
}

export function bladeStrokes(blade: Blade) {
  const clips = { 7: stroke(blade, 7), 8: stroke(blade, 8), 6: stroke(blade, 6) };
  const { turn, join } = strokeSequence<Key>(clips,
    (v, t, hit, dest) => clips[v].poseAt(t, hit, dest),
    (v, t, hit, dest) => clips[v].fingers(t, hit, dest), 12);

  // Transfer on the low outside arc, then on the raised right side.
  // A double-edged dagger cuts back with the opposite edge and keeps
  // the same palm facing. Single edges turn over during the draw.
  function first(hit: boolean) {
    const begin = hit ? 91 : 75, end = 396 + blade.windup;
    const pivot = end - 126 - begin;
    return turn(7, hit, 8, clips[7].contact + begin, clips[7].contact + end - clips[8].contact,
      clips[8].contact - 78, [
        [pivot, ...(blade.double ? reverse : across)],
      ], [[pivot - 70, ...clear], [pivot, ...tuck]], [[pivot, .46, .91, -11, 5, .96]]);
  }
  function second(hit: boolean) {
    const begin = hit ? 99 : 84, end = 561 + blade.windup;
    const pivot = end - 256 - begin;
    return turn(8, hit, 6, clips[8].contact + begin, clips[8].contact + end - clips[6].contact,
      clips[6].contact - heavyCutLoadMs, [
        [157 - begin, ...(blade.double ? high : outside)],
        [pivot, ...(blade.double ? daggerDraw : draw)],
      ], [[161 - begin, ...up], [pivot, -1.128, -.198, -1.967, -.035, -.695, -.839, -.05]],
      [[pivot, .47, .91, -10, 4, .92]]);
  }
  function restart(hit: boolean) {
    const begin = hit ? 226 : 205;
    return turn(6, hit, 7, clips[6].contact + begin, clips[6].contact + 440, clips[7].contact - 139,
      [[312 - begin, ...gather], [415 - begin, .705, -.836, -.085, 15, -27, 64, -32, -14, -3, -4, 28]],
      [[319 - begin, ...clear], [485 + blade.windup - begin, ...up]], [[404 - begin, .49, .84, -10, 4, .79]]);
  }
  const bridges = [first, second, restart].map(build => [build(false), build(true)] as const);
  function combo(hits: boolean[], loop = false) {
    const segment = (i: number) => bridges[i]![hits[i] ? 1 : 0];
    return join(hits, segment(0), hits.length === 3 ? segment(1) : undefined, loop ? segment(2) : undefined);
  }
  return { clips, combo };
}
