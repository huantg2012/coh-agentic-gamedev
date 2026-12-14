import { GAME_CONSTANTS } from '@/config/constants';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { arc, curve, ease, lateral } from '../motion/phrasing';

// Time in the drawing (120 anticipation / 60 contact / 220 recovery).
// Grip xyz, forearm roll, wrist flexion and turn, elbow xy, lamp withdrawal.
// The combat arc advances from the left edge of the screen to the right.
const rest = [0, 0.804, -0.613, -2.021, 0.322, 0.298, 0.147, 1.239, -1.421, 0];
const ready = [400, ...rest.slice(1)];
// prettier-ignore
const swings = [
  // Level sweep. Draw the elbow inside and follow the hand with the wrist.
  [rest,
    [26,.87,-.676,-1.95,.39,.35,.11,1.36,-1.49,.086],
    [72,.457,-.60,-1.832,1.02,.46,-.16,1.162,-1.352,.681],
    [104,.105,-.529,-1.931,1.278,.379,-.193,.835,-1.132,.929],
    [120,.096,-.507,-2.072,1.17,.501,-.179,.78,-1.154,.974],
    [149,.477,-.464,-2.376,.137,.711,-.021,1.25,-1.163,1],
    [180,1.036,-.449,-2.146,-.911,.446,.119,1.65,-1.092,.894],
    [210,1.151,-.582,-1.898,-1.108,.303,.191,1.58,-1.273,.77],
    [258,1.062,-.81,-1.736,-.732,.292,.218,1.36,-1.464,.5],
    [355,.786,-.597,-2.003,.39,.319,.132,1.22,-1.423,.024],ready],
  // Low return. The knuckles drop below the frame before the rising arc.
  [rest,
    [31,.775,-.636,-1.947,.551,.364,.037,1.359,-1.451,.18],
    [84,.285,-.872,-1.947,1.229,.312,-.071,1.032,-1.59,.84],
    [110,.186,-.89,-2.019,1.304,.35,-.25,.827,-1.603,.976],
    [120,.202,-.835,-2.191,1.216,.412,-.207,.82,-1.56,.99],
    [147,.35,-.684,-2.406,.432,.658,-.088,1.12,-1.42,1],
    [180,.802,-.103,-2.156,-.714,.522,.13,1.594,-.974,.88],
    [214,.989,.034,-1.841,-.783,.424,.063,1.62,-.884,.691],
    [273,1.14,-.326,-1.796,-.314,.246,.199,1.64,-1.137,.336],
    [352,.837,-.659,-1.964,.359,.348,.17,1.339,-1.412,.023],ready],
  // High diagonal. The lamp clears early; the forearm trails the falling tip.
  [rest,
    [21,.83,-.552,-1.896,.408,.154,.086,1.28,-1.42,.102],
    [70,.474,-.189,-1.89,.91,.324,-.073,1.154,-1.145,.67],
    [99,.152,.019,-1.978,1.143,.329,-.228,.939,-.942,.85],
    [120,.072,-.047,-1.975,.996,.266,-.168,.868,-.973,.944],
    [151,.445,-.572,-2.419,.184,.808,.04,1.11,-1.31,1],
    [180,.971,-.924,-2.06,-1.028,.49,.266,1.432,-1.48,.973],
    [215,1.022,-1.078,-1.864,-1.246,.368,.31,1.526,-1.641,.83],
    [274,.87,-.96,-1.91,-.671,.451,.21,1.445,-1.62,.518],
    [361,.776,-.59,-2.011,.411,.31,.158,1.196,-1.338,.045],ready],
];

export function swingPose(p: RiftPresentationView['player']['attack'], elapsed: number, out: Float64Array) {
  const { windupMs: w, activeMs: a, recoveryMs: r } = p;
  const t =
    p.phase === 'idle'
      ? 0
      : elapsed < w
        ? (120 * elapsed) / w
        : elapsed < w + a
          ? 120 + (60 * (elapsed - w)) / a
          : 180 + (220 * (elapsed - w - a)) / r;
  const take = (Math.max(1, p.sequence ?? 1) - 1) % swings.length;
  curve(swings[take]!, t, out);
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
