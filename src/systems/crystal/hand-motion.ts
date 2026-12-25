import { impact } from '../arsenal/motion';
import { GAME_CONSTANTS } from '@/config/constants';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { arc, curve, ease, lateral } from '../motion/phrasing';
import type { StrokeId } from '@/generated/crystal-swings';
import { STROKE_TAIL_MS, strokeRate } from '../weapon-swing';

// The drawing clock uses the old 120/60/220 landmarks, retimed by the
// actual stroke. The last 320 ms run under idle, with no movement penalty.
// The fist and elbow trace the arc together. Roll travels along the
// forearm. Only the small residual angles belong at the wrist.
// Columns: time, grip xyz, forearm roll, wrist pitch & turn, elbow xy,
// lamp withdrawal, lateral counterweight, pendulum lag, lamp clearance.
const rest = [0, 0.7409, -0.562, -2.0135, 0.3962, 0.0631, -0.0494, 1.2409, -1.4196, 0, 0, 0, 0];
const ready = [400 + STROKE_TAIL_MS, ...rest.slice(1)];
// prettier-ignore
const swings: Record<StrokeId, number[][]> = {
  forehand: [
    rest,
    [ 24,   .9051,  -.562,-1.9844,  .3667,  .0483, -.0596, 1.3547,-1.3904,  .093,  .06,-.029, .023],
    [ 68,  1.1765, -.3373,-1.8094, -.1887, -.0097, -.1054, 1.5724,-1.2425,  .456,  .24,-.115, .081],
    [ 96,  1.3204, -.2779, -1.841, -.4918, -.0351, -.1268,  1.693,-1.1367,  .775,  .19,-.149,  .19],
    [120,  1.4042, -.6017,-2.1629, -.3239,  -.003, -.0997,  1.725, -1.104,  .981,  .11,-.104, .351],
    [134,  1.2956, -.8417,-2.3286,  .2158,  .0251, -.0714, 1.6099,-1.1554,     1,  .01,-.038, .512],
    [150,   .9653, -.9594,-2.3767,  .7283,  .0374, -.0326, 1.3001,-1.2728,     1, -.15, .066, .723],
    [166,   .2687, -.9084,-2.1216,  .8855,  .0928, -.0164,   .971,-1.3709,     1, -.32, .171, .967],
    [180,  -.0913, -.8971,-1.9047, 1.0893,  .1061, -.0045,  .7851,-1.4125,     1, -.44, .211,    1],
    [209,  -.2092, -.9366,-1.8608, 1.2779,  .0973, -.0033,  .6632,-1.4635,  .987, -.45, .205,    1],
    [264,  -.1676, -.9791,-1.9296, 1.2283,  .0855, -.0185,  .6072,-1.5506,  .929, -.27, .129,    1],
    [339,  -.0439, -.9514,-1.9861, 1.0243,  .0717, -.0378,  .6235,-1.6098,  .781, -.09,-.027, .954],
    [432,   .1062, -.8665,-1.9635,  .8385,    .05, -.0503,  .7304,-1.6118,  .637,  .11, -.13,  .93],
    [529,   .2761, -.7839,-1.8865,  .8366,  .0249, -.0504,  .9107,-1.5745,  .472,  .14,-.088, .841],
    [631,    .575, -.6528,-1.8847,  .4402,  .0387, -.0529, 1.1367,-1.4906,  .091,  .03, .037, .151],
    [685,   .6998, -.5836,-1.9399,  .3445,  .0583, -.0527, 1.2195,-1.4448,  .007, -.01, .018, .031],
    ready,
  ],
  backhand: [
    rest,
    [ 34,   .4072, -.6756,-1.9522,  .6655,   .046, -.0665, 1.0343,-1.4805,  .291, -.07, -.03, .293],
    [ 77,   .0114, -.8183,-1.9064, 1.0787, -.0111, -.0234,  .7523,-1.4932,  .728, -.27,-.115, .922],
    [103,  -.2321, -.8704,  -1.93, 1.1995, -.0302, -.0086,  .6109,-1.4712,  .926, -.34,-.136,    1],
    [120,  -.2489, -.9004,-2.0816, 1.1376, -.0141, -.0204,  .6408,-1.4627,     1, -.31, -.08,    1],
    [135,   .0422,-1.1774,-2.4118,  .8483,  .0336, -.0554,  .7788,-1.4687,     1, -.18, .012, .978],
    [149,   .4263,-1.3377, -2.481,   .239,  .0372, -.0802, 1.1006,-1.3723,     1,  .03, .097, .809],
    [164,   .6496, -.9734,-2.2439, -.3271,  .0955, -.1182, 1.4587,-1.2785,     1,  .23, .163, .673],
    [180,   .9882,  -.513,-1.9246, -.7387,  .0955, -.1308, 1.6225,-1.1485,  .958,  .43, .201, .537],
    [211,  1.1808, -.2492,-1.7393,-1.0182,   .094, -.1253, 1.7432, -.9767,  .805, .476,  .16, .341],
    [269,  1.1745, -.1691,-1.6934, -.9216,  .0858, -.1107, 1.7564, -.8772,  .672,  .33, .052, .141],
    [358,  1.0595, -.2004,-1.7377, -.5687,  .0666, -.0925, 1.6875, -.8839,  .491, .019,-.091, .053],
    [445,   .9677, -.2728,-1.8065, -.2763,  .0374, -.0842, 1.5903, -.9763,  .418, -.17,-.106, .024],
    [537,   .8893, -.3625,-1.8708,  .0119,  .0191, -.0851, 1.4802,-1.1298,  .313,-.105,-.053, .008],
    [651,   .7788, -.5268,-1.9874,  .4457,  .0487, -.0847, 1.3232, -1.326,  .041,  .02,  .03,    0],
    ready,
  ],
  drop: [
    rest,
    [ 24,   .8048, -.5121,-2.0413,  .4427,  .0413, -.0525, 1.4065,-1.2586,  .105, .059, -.02, .038],
    [ 62,   .7261, -.0364,-1.8295,  .1055,  .0002, -.0938,  1.548, -.8626,  .511, .228,-.097, .104],
    [ 89,   .5744,   .273,-1.7579,  .0125, -.0281, -.1242, 1.5131, -.5661,  .738, .198,-.154, .128],
    [105,   .4585,  .2656,-1.8948,  .1799, -.0256, -.1228, 1.3857,  -.522,  .814, .126, -.14, .129],
    [120,   .4173, -.0741,   -2.2,  .3766,  .0045, -.0973, 1.2402, -.6618,  .887, .047,-.076, .121],
    [136,   .5061, -.5884,-2.4252,  .3542,  .0387, -.0615, 1.1952, -.9534,  .972,-.044, .041,  .16],
    [151,   .7154,-1.2027,-2.4842,  .4781,  .0542, -.0242, 1.1956,-1.3147,     1,-.091, .182, .231],
    [165,   .8069,-1.4932, -2.314,  .5573,  .0797, -.0144, 1.2064,-1.5242,     1, -.16, .243, .251],
    [180,   .8975,-1.5968,-2.1829,  .6741,  .0739, -.0124,  1.231,-1.5764,  .965,-.218, .246, .242],
    [215,   .8458,-1.4696,-2.0599,  .7073,  .0804, -.0248, 1.2465,-1.6027,  .908,-.207, .182, .197],
    [295,   .7894,-1.2075,-1.9523,  .6375,  .0705, -.0437, 1.2645,-1.5914,  .789, -.12, .022, .151],
    [378,   .7261,-1.0253,-1.9056,  .5744,  .0607,  -.056, 1.2895,-1.5825,  .632,  .02,-.133,  .12],
    [510,   .7198, -.7786,-1.9002,  .4554,   .036, -.0567, 1.3309,-1.5408,  .415, .196,-.106, .071],
    [633,   .7255, -.5897,-1.9248,  .3699,  .0515, -.0541, 1.2965,-1.4619,  .048, .051, .034,  .02],
    ready,
  ],
  sweep: [
    rest,
    [ 25,   .9484, -.6846,-1.9819,  .2651,   .052,  -.063, 1.4191,-1.4463,  .147, .078,-.033, .041],
    [ 79,  1.3689, -.7591,-1.8746, -.4786, -.0183, -.1133, 1.7634,-1.3536,  .666, .193,-.151, .122],
    [105,  1.4984, -.8922,-1.9719, -.6343,  -.032, -.1257, 1.8665,-1.2798,  .886, .126,-.128, .234],
    [120,  1.6079,-1.0616,-2.2143, -.2995, -.0065, -.1007, 1.8683,-1.1774,   .98,  .07,-.091, .333],
    [133,  1.6294, -.9065,-2.3789,  .4324,  .0233, -.0704, 1.7189,-1.0644,     1,-.052, .056, .411],
    [149,  1.3396, -.3907,-2.3515, 1.2093,  .0283, -.0323,  1.363,-1.0643,     1,-.222, .148, .514],
    [165,   .5199, -.1974,-2.1249, 1.3118,  .0938, -.0128,  .9765,-1.0645,     1,-.373, .235, .631],
    [180,   .0264, -.1908,-1.8769, 1.2001,  .1137, -.0035,  .7335,-1.0283,     1,-.491, .218, .667],
    [212,  -.1601, -.2791,-1.8567, 1.1792,  .1064,  -.009,  .6015,-1.0685,  .969,-.476, .158, .706],
    [277,  -.1266, -.4277,-1.8807, 1.0472,  .0943, -.0255,  .6187, -1.205,  .799,-.262,  .06, .746],
    [358,   .0732, -.6072,-1.9026,   .953,  .0679, -.0408,  .7939,-1.3829,  .513,-.093,-.082, .709],
    [463,   .3951,  -.715,-1.9026,   .731,  .0318, -.0499,  1.061,-1.5186,  .353, .106, -.13, .391],
    [574,   .6788, -.6714,-1.9137,  .3799,  .0221, -.0514, 1.2521,-1.5106,  .167, .154,-.013, .086],
    [659,   .7477, -.5957,-1.9515,  .3386,  .0539, -.0524, 1.2783,-1.4611,  .018, .033, .027,  .02],
    ready,
  ],
};

// Derivatives agree at windup, active and recovery boundaries. Linear
// remapping makes the head of the held object change speed at each cut.
function drawingTime(ms: number, w: number, a: number, r: number) {
  const wind = 120 / w,
    live = 60 / a,
    follow = 220 / r;
  const first = (2 * wind * live) / (wind + live);
  const second = (2 * live * follow) / (live + follow);
  const remap = (x: number, length: number, span: number, start: number, end: number) => {
    const u = Math.max(0, Math.min(1, x / length));
    return span * u * u * (3 - 2 * u) + length * u * (1 - u) * ((1 - u) * start - u * end);
  };
  if (ms < w) return remap(ms, w, 120, wind, first);
  if (ms < w + a) return 120 + remap(ms - w, a, 60, first, second);
  return 180 + remap(ms - w - a, r, 220, second, 1);
}

type Attack = RiftPresentationView['player']['attack'];

// Acknowledged contact is the only source of the kick. Use the real hold
// clock for the impulse while the striking hand is still planted.
export function strikeImpulse(p: Attack) {
  if (p.plan) return impact(p);
  const zero = p.contactElapsedMs ?? 0;
  if (!p.stroke || !zero || p.phase === 'idle') return 0;
  const age = (p.elapsedMs - zero) / strokeRate(p.stroke.intervalMs) + p.contactHoldMs - p.contactRemainingMs;
  const weight = p.stroke.id === 'drop' ? 1.34 : p.stroke.id === 'backhand' ? 0.79 : 1;
  return (
    weight *
    (arc(age, -6, 10, 18, 72) - 0.42 * arc(age, 38, 81, 87, 159) + 0.106 * arc(age, 110, 151, 156, 201))
  );
}

/** A small weight shift around the optical axis. It never steers the player's
 * heading, and the follow-through settles before the next accepted press. */
export function swingView(p: Attack) {
  if (p.plan) {
    const shift = arc(p.elapsedMs, 0, p.windupMs * 0.69, p.windupMs * 0.81, p.windupMs * 1.26);
    return {
      pitch: 0.009 * shift - 0.012 * impact(p),
      roll: (p.plan.mode === 'fan' ? 0.009 : 0.002) * shift * ((p.sequence ?? 1) % 2 ? 1 : -1),
    };
  }
  if (!p.stroke || p.phase === 'idle') return { pitch: 0, roll: 0 };
  const m = p.elapsedMs;
  const { windupMs: w, activeMs: a, recoveryMs: r } = p;
  const id = p.stroke.id;
  const side = id === 'backhand' ? -1 : id === 'drop' ? 0.13 : 1;
  const load = arc(m, 0, w * 0.72, w * 0.8, w + a * 0.42);
  const travel = arc(m, w + a * 0.42, w + a + r * 0.12, w + a + r * 0.23, w + a + r);
  const shock = strikeImpulse(p);
  const down = id === 'drop' ? 1 : id === 'forehand' ? 0.45 : id === 'backhand' ? -0.31 : 0.08;
  return {
    pitch: down * (0.012 * load - 0.019 * travel) - 0.011 * shock,
    roll: side * (0.006 * load - 0.012 * travel - 0.008 * shock),
  };
}

export function swingPose(p: Attack, elapsed: number, out: Float64Array, trail: Float64Array) {
  const { windupMs: w, activeMs: a, recoveryMs: r, stroke } = p;
  const id = stroke?.id ?? 'backhand';
  const t = p.phase === 'idle' ? (stroke ? 400 + stroke.tailMs : 0) : drawingTime(elapsed, w, a, r);
  if (stroke?.from && t < 104) {
    // Continue the previous drift with its incoming velocity. Join the
    // preparatory arc directly, bypassing the neutral drawing altogether.
    const left = 1 - t / 104;
    const drift = (elapsed * strokeRate(stroke.fromIntervalMs)) / strokeRate(stroke.intervalMs);
    curve(swings[stroke.from], 400 + stroke.joinMs + (drift * (1 + left)) / 2, trail);
    curve(swings[id], t + 52 * left * left, out);
    const k = ease(t, 0, 104);
    for (let j = 1; j < out.length; j++) out[j] = trail[j]! + (out[j]! - trail[j]!) * k;
  } else curve(swings[id], !stroke && t > 180 ? t + ((t - 180) * STROKE_TAIL_MS) / 220 : t, out);
  if (!stroke || !p.contactElapsedMs || p.phase === 'idle') return;
  // A hit shortens the free overshoot and loads the elbow. This is after
  // the last possible contact, so all active poses still match the trace.
  const lift = arc(t, 180, 236, 252, 377);
  const spring = lift - 0.24 * arc(t, 294, 337, 345, 393);
  const side = id === 'drop' ? 0 : id === 'backhand' ? -1 : 1;
  out[1]! += spring * 0.108 * side;
  out[2]! += spring * (id === 'drop' ? 0.231 : id === 'forehand' ? 0.089 : -0.042);
  out[3]! += spring * 0.124;
  out[4]! -= spring * 0.144 * side;
  out[5]! -= spring * (id === 'drop' ? 0.124 : 0.064);
  out[7]! += spring * 0.103;
  out[8]! -= spring * 0.107;
}

/** Work from the most recent committed hit. No reaction to a rejected hit
 * or to a missed swing. The elbows catch the weight after the hands move. */
export function playerResponse(frame: RiftPresentationView, death: number) {
  let age = Infinity,
    direction = 0;
  if (frame.events)
    for (let i = frame.events.length - 1; i >= 0; i--) {
      const e = frame.events[i]!;
      if (e.kind !== 'player-hit' || e.elapsedMs > frame.elapsedMs) continue;
      age = (frame.elapsedMs - e.elapsedMs) * 0.001;
      direction = -lateral(e.direction, frame.player.facing);
      break;
    }
  if (death > 0) age = GAME_CONSTANTS.EXTRACTION.SETTLE_DELAY_MS * 0.001 * death;
  const brace = arc(age, 0, 0.065, 0.098, 0.308);
  const catchUp = arc(age, 0.056, 0.163, 0.197, 0.439);
  const recoil = brace - 0.42 * catchUp;
  const drop = ease(death, 0.184, 0.977);
  const lastReach = arc(death, 0.14, 0.45, 0.52, 0.88);
  return { age, brace, catchUp, recoil, direction, drop, lastReach };
}
