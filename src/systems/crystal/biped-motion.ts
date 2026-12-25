import * as T from 'three';
import type { RiftPresentationEnemy } from '@/dev/spatial-study/stage/bridge';
import type { Stride } from './locomotion';
import { Rig } from '../motion/rig';
import { arc, curve, ease } from '../motion/phrasing';
import { beat, reaction, type Performance } from './cast-motion';

// Palm paths in the figure's space (metres). L is the figure's left.
// Each pair has its own chamber, passing pose, contact and braking arc.
// A wide reach never changes the combat capsule or the facing of the attack.
// prettier-ignore
const bearer = [
  // Carry the reservoir on the left, lead with the right elbow, rake across.
  [[-.84, .43, .98, .42, -.55, .95, .49],
   [-.528, .53, 1.21, .73, -.99, 1.84, -.01],
   [-.368, .58, 1.14, .68, -1.01, 1.97, .42],
   [0, .59, .84, .19, -.05, 1.36, 1.46],
   [.22, .5, .77, .12, .33, .91, 1.08],
   [.62, .41, .91, .27, -.19, .76, .82],
   [.94, .41, .91, .34, -.55, .78, .47]],
  // Draw the off hand low, then haul it up past the mask.
  [[-.84, .37, .96, .37, -.53, .81, .5],
   [-.542, .84, .69, -.03, -.41, 1.31, .92],
   [-.36, .83, .69, .57, -.62, 1.24, .87],
   [0, .05, 1.32, 1.43, -.87, .95, .23],
   [.23, -.14, 1.87, 1.24, -.87, .84, .02],
   [.63, .33, 1.47, .84, -.68, .79, .39],
   [.94, .42, .92, .34, -.53, .78, .47]],
  // Brace both straps overhead, pitch the entire load forward.
  [[-.88, .46, .9, .33, -.53, .8, .47],
   [-.54, .63, 2.06, .57, -.75, 2.14, .38],
   [-.394, .38, 2.31, .48, -.42, 2.33, .53],
   [0, .29, 1.17, 1.37, -.3, 1.21, 1.38],
   [.19, .43, .53, 1.09, -.45, .51, 1.12],
   [.57, .65, .62, .63, -.64, .61, .67],
   [.94, .42, .92, .34, -.53, .78, .47]],
];
// prettier-ignore
const choir = [
  // The two hands open around the face, then close on the same note.
  [[-.91, .39, 1.21, .49, -.35, 1.78, .44],
   [-.518, .81, 1.92, .2, -.78, 2.17, .15],
   [-.354, .83, 1.97, .48, -.84, 2.01, .48],
   [0, .17, 1.49, 1.23, -.17, 1.57, 1.24],
   [.23, .05, 1.29, 1.04, -.06, 1.72, 1.02],
   [.61, .47, 1.22, .75, -.33, 1.83, .61],
   [.93, .41, 1.18, .5, -.35, 1.81, .43]],
  // The raised left hand cues a low, sweeping right arm.
  [[-.91, .41, 1.17, .49, -.35, 1.78, .44],
   [-.532, .22, 2.37, .42, -.79, 1.24, -.11],
   [-.372, .47, 2.24, .47, -.88, 1.08, .36],
   [0, .61, 1.76, .22, -.11, 1.31, 1.26],
   [.29, .62, 1.35, .19, .31, 1.63, 1.02],
   [.65, .55, 1.14, .48, -.21, 1.88, .69],
   [.94, .41, 1.17, .49, -.35, 1.79, .44]],
  // A stifled breath, then the fan-side palm punches through the guard.
  [[-.92, .41, 1.17, .49, -.35, 1.79, .44],
   [-.53, .1, 1.65, .62, -.22, 1.49, .58],
   [-.361, .21, 1.81, .68, -.33, 1.46, .71],
   [0, .06, 1.62, 1.23, -.77, 1.79, .22],
   [.23, -.05, 1.19, 1.07, -.81, 1.97, .05],
   [.64, .47, 1.12, .66, -.53, 2.01, .34],
   [.94, .4, 1.18, .49, -.35, 1.81, .43]],
];

export function bipedMotion(root: T.Object3D, kind: 'Bearer' | 'Choir') {
  const rig = new Rig(root),
    loaded = kind === 'Bearer';
  const chest = loaded ? 'Thorax' : 'Chest',
    neck = loaded ? 'Nape' : 'Neck';
  const paths = loaded ? bearer : choir;
  const support = rig.solePlane();
  const keys = new Float64Array(7);
  const pairs = (['L', 'R'] as const).map((side, i) => ({
    side,
    sign: i ? -1 : 1,
    column: i ? 4 : 1,
    arm: rig.limb(
      (loaded ? 'Upper' : 'UpperArm') + side,
      (loaded ? 'Fore' : 'Forearm') + side,
      'Palm' + side,
    ),
    train: loaded ? undefined : rig.drape('Train' + side),
    skirt: loaded ? undefined : rig.skirt('Skirt' + side),
    leg: rig.limb('Thigh' + side, 'Shin' + side, 'Foot' + side),
  }));
  const restore = () => rig.restore();

  function pose(
    enemy: RiftPresentationEnemy,
    seconds: number,
    stride: Stride,
    length: number,
    motion: Performance,
  ) {
    const { phase, weight: walk, run, turn: bank } = stride;
    const { kick, lag, catchStep, side, fall, lift } = reaction(motion.response);
    const t = beat(enemy.attack);
    const take = motion.take;
    const hand = take === 1 ? 1 : -1;
    const single = loaded ? take !== 2 : take !== 0;
    const hold = 1 - ease(fall, 0.041, 0.324);
    const brace = arc(t, -0.99, -0.54, -0.4, 0.014) * hold;
    const push = arc(t, -0.465, -0.014, 0.045, 0.52) * hold;
    const drag = arc(t, -0.17, 0.195, 0.24, 0.83) * hold;
    const attack = arc(t, -0.934, -0.56, 0.48, 1) * hold;
    const step = arc(t, -0.76, -0.12, 0.35, 0.92) * hold;
    const collapse = ease(fall, 0.083, loaded ? 0.58 : 0.71);
    const buckle = ease(fall, 0.095, 0.355);
    const tip = ease(fall, 0.26, loaded ? 0.69 : 0.854);
    const jolt = arc(fall, 0.38, 0.51, 0.52, 0.67);
    const alive = 1 - buckle;
    const handedness = Math.sign(side);
    // The two source walks start on opposite feet.
    const cycle = (phase + (loaded ? 0 : 0.5)) * 2 * Math.PI;
    const gait = walk * (1 - attack) * alive;
    const still = (1 - walk) * (1 - attack) * alive;
    const drift = Math.sin(seconds * 1.37) * still;
    const sample = (Math.sin(seconds * 0.78) + 0.33 * Math.sin(seconds * 1.56)) * still;
    const turn = Math.sin(cycle - 0.75) * gait;
    const rest = stride.rest * alive;
    const pressure = kick - 0.52 * catchStep;
    const wind = (single ? hand : -0.21) * (0.38 * brace - 0.44 * push - 0.18 * drag) * alive;
    const lead =
      (0.042 + 0.16 * run) * gait +
      (loaded ? 0.18 : 0.12) * push +
      (loaded && take === 2 ? 0.32 : 0.08) * drag;
    const slump = loaded ? 0.91 * tip : 0.813 * tip;
    for (const { leg, train } of pairs) {
      leg.pin();
      train?.pin();
    }

    const sink =
      (0.033 + 0.048 * run) * gait +
      0.012 * Math.abs(sample) +
      0.028 * Math.abs(turn) +
      0.074 * rest +
      0.068 * brace +
      0.06 * push +
      0.048 * kick -
      0.065 * lift +
      0.09 * catchStep +
      (loaded ? 0.31 : 0.22) * buckle +
      0.49 * collapse -
      0.045 * jolt;
    rig.move(
      'Pelvis',
      0.021 * sample + 0.019 * turn + 0.048 * side * pressure + 0.08 * wind + handedness * 0.14 * collapse,
      -sink,
      0.038 * drift +
        0.046 * gait -
        0.077 * brace +
        0.113 * push -
        0.083 * kick +
        0.023 * catchStep -
        0.155 * collapse,
    );
    rig.turn(
      'Pelvis',
      0.028 * turn + 0.052 * push - 0.075 * collapse,
      0.25 * wind - 0.13 * side * kick,
      -0.107 * bank * alive - 0.03 * turn - 0.036 * sample - 0.11 * side * lag - 0.12 * handedness * tip,
    );
    rig.turn(
      'Spine',
      0.39 * lead - 0.17 * kick - 0.138 * lift + 0.114 * catchStep + 0.37 * slump,
      0.32 * wind + 0.035 * drift,
      -0.095 * side * kick - 0.14 * handedness * tip,
    );
    rig.turn(
      'Ribs',
      0.33 * lead + 0.062 * rest - 0.1 * kick + 0.36 * slump,
      0.36 * wind - 0.196 * side * lag - 0.058 * turn,
      0.052 * sample - 0.183 * side * lag - 0.17 * handedness * tip,
    );
    rig.turn(
      chest,
      0.28 * lead - 0.16 * lag + 0.064 * catchStep + 0.33 * slump - 0.071 * jolt,
      0.32 * wind + 0.06 * drift - 0.088 * turn + 0.13 * handedness * collapse,
      0.048 * gait * Math.sin(cycle - 1.43) - 0.13 * side * lag + 0.05 * drift,
    );
    // Eyes lead the torso. The mask snaps back later than the shoulder.
    rig.turn(
      neck,
      0.12 * rest - 0.14 * lag + 0.063 * catchStep + 0.21 * tip,
      -0.31 * wind + 0.13 * bank * alive,
      -0.071 * turn,
    );
    rig.turn(
      'Mask',
      -0.47 * lead + 0.088 * drift - 0.24 * lag - 0.15 * lift + 0.15 * catchStep + 0.36 * tip,
      -0.56 * wind +
        0.29 * bank * alive +
        0.15 * sample +
        0.134 * turn -
        0.38 * side * lag -
        0.2 * handedness * tip,
      0.074 * drift + 0.17 * wind - 0.13 * side * kick + 0.18 * handedness * tip,
    );
    if (loaded) {
      rig.turn('Drum', -0.09 * push + 0.131 * drag - 0.123 * jolt, -0.102 * turn, 0.12 * side * lag);
      rig.turn('Wake', 0.18 * drag + 0.26 * catchStep - 0.27 * jolt, 0.22 * turn, 0.31 * wind);
      rig.turn('BeltTail', -0.23 * push + 0.28 * drag + 0.25 * lag, 0.18 * turn, -0.34 * wind);
    } else {
      rig.turn('Pneuma', 0.1 * brace - 0.14 * drag + 0.23 * tip, 0.09 * sample, -0.23 * handedness * tip);
      for (let i = 0; i < 10; i++) {
        const offset = i * 0.014;
        const ripple =
          hold * arc(t - offset, -0.58, -0.12, 0.06, 0.59) + arc(fall - offset, 0.06, 0.19, 0.25, 0.54);
        rig.turn(
          'Resonator' + (i + 1),
          0.055 * ripple,
          0,
          ((i - 4.5) / 4.5) * (0.105 * ripple - 0.104 * tip),
        );
      }
      rig.turn('LeftValve', 0, -0.13 * push + 0.11 * tip, 0);
      rig.turn('RightValve', 0, 0.13 * push - 0.11 * tip, 0);
    }
    curve(paths[take]!, t, keys);
    for (const { arm, leg, train, sign: s, side: suffix, column: k } of pairs) {
      // Step onto the lead foot before the blow, then pick it up once to
      // recover. Both feet stay planted while the shoulders rotate.
      const leading = s === hand;
      const rise = leading ? hold * (arc(t, -0.78, -0.49, -0.45, -0.11) + arc(t, 0.34, 0.56, 0.62, 0.95)) : 0;
      // Add only the difference from the measured displacement of the GLB
      // sole. Keep its exact stance slope until toe-off, then pass the knee.
      const u = (phase + (loaded === (s === 1) ? 0 : 0.5)) % 1;
      const split = loaded ? 0.584 : 0.566;
      const contact = (0.25 - u + ease(u, split, 1)) * length * gait;
      const lift = u > split ? Math.sin(((u - split) * Math.PI) / (1 - split)) ** 2 * gait : 0;
      leg.goal.z += contact * (stride.scale * stride.forward - 1);
      leg.goal.x += contact * stride.scale * stride.lateral + s * 0.043 * lift;
      leg.goal.y += (0.031 + 0.082 * run) * lift;
      const give = s === handedness ? buckle : collapse;
      const catchFoot =
        s === handedness && !motion.response?.fatal && motion.response ? motion.response.age : Infinity;
      const stumble = arc(catchFoot, 0.046, 0.16, 0.228, 0.451) * (1 - 0.71 * attack);
      const reset = arc(catchFoot, 0.043, 0.087, 0.104, 0.164) + arc(catchFoot, 0.229, 0.323, 0.343, 0.446);
      leg.goal.x += s * 0.092 * stumble;
      leg.goal.y += 0.043 * reset * (1 - attack);
      leg.goal.z -= 0.14 * stumble;
      leg.goal.x += s * (0.031 * step + 0.1 * give);
      leg.goal.y += (loaded ? 0.085 : 0.062) * rise;
      leg.goal.z += (leading ? 0.22 : -0.022) * step - (s === handedness ? 0.29 : -0.16) * give;
      leg.pole.set(s * (0.41 + 0.46 * give), s === handedness ? (loaded ? -0.83 : 0.074) * give : 0, 1);
      leg.solve(1, true);
      const knee =
        (leading ? 0.32 * step + 0.28 * rise : 0) +
        0.26 * lift +
        0.73 * Math.max(0, contact) * (stride.scale - 1);
      // The lower panels have a separate pivot. Lift and fold that pivot
      // back as the knee takes the weight. Keep the free hem outside the shin.
      const tuck = sink + 0.027 * Math.abs(sample) + 0.103 * lag + 0.042 * gait + 0.064 * attack;
      rig.turn(
        (loaded ? 'Apron' : 'Skirt') + suffix,
        -knee - 0.57 * collapse,
        0.04 * turn,
        s * 0.14 * collapse,
      );
      rig.turn(
        'Train' + suffix,
        0.05 * turn + (loaded ? 0.9 : 0.5) * collapse + 0.12 * buckle,
        0,
        s * 0.11 * collapse,
      );
      rig.move((loaded ? 'EdgeApron' : 'Hem') + suffix, s * 0.04 * buckle, tuck * 0.97, 0.12 * tip);
      rig.move(
        (loaded ? 'EdgeTrain' : 'Train') + suffix,
        s * 0.063 * buckle,
        tuck * (loaded ? 0.79 : 0.63) + (loaded ? 0 : 0.119 * collapse),
        -0.067 * tip,
      );
      train?.release(0.015 * gait + 0.025 * attack, 1 - buckle);
      if (!loaded) {
        rig.move('Skirt' + suffix, s * 0.052 * collapse, 0.21 * collapse, -0.05 * tip);
        rig.move('Hem' + suffix, 0, 0.029 * attack, 0);
      }
      if (loaded) {
        rig.turn('Flank' + suffix, -0.18 * collapse, 0, s * 1.29 * collapse);
        rig.move('Flank' + suffix, 0, 0.19 * buckle, 0);
      }
      const armSwing = ((loaded ? 0.17 : 0.21) + 0.16 * run) * s * Math.cos(cycle - 0.46) * gait;
      rig.turn(
        'Collar' + suffix,
        armSwing * 0.36 - 0.164 * lag,
        s * 0.051 * drift,
        s * (0.121 * kick - 0.106 * rest),
      );
      rig.turn(
        (loaded ? 'Upper' : 'UpperArm') + suffix,
        armSwing + 0.075 * sample + 0.41 * kick - 0.28 * catchStep,
        -0.11 * turn,
        s * (0.07 * drift + 0.22 * lag + 0.087 * gait),
      );
      rig.turn(
        (loaded ? 'Fore' : 'Forearm') + suffix,
        -0.113 * gait - 0.27 * lag,
        0.08 * drift,
        s * 0.1 * catchStep,
      );
      arm.goal.set(keys[k]!, keys[k + 1]!, keys[k + 2]!);
      arm.pole.set(s * 0.997, -0.58, -0.622);
      arm.solve(attack * (1 - 0.36 * kick) * alive);
      // One arm braces and fails, the other trails its own equipment.
      if (buckle) {
        const prop = s === handedness;
        // The Bearer's long right claws touch much earlier than the palm.
        // The Choir's raised right wrist has another handspan left to travel.
        const press = loaded ? (s > 0 ? 0.102 : 0.014) : prop ? (s > 0 ? 0.375 : 0.5) : 0.27;
        arm.goal.set(
          s * (prop ? 0.53 : 0.36),
          (prop ? 0.49 : 0.55) - (0.093 + press) * tip + 0.1 * jolt,
          (prop ? 0.75 : 0.49) + 0.088 * tip,
        );
        arm.pole.set(s, 0.15, -0.48);
        arm.solve(ease(fall, prop ? 0.079 : 0.115, prop ? 0.288 : 0.321));
      }
      rig.turn(
        'Palm' + suffix,
        -0.18 * brace + 0.24 * drag + 0.21 * lag - 0.25 * tip,
        0.17 * wind + 0.09 * turn,
        s * (0.21 * push - 0.17 * drag),
      );
      if (loaded)
        rig.turn(
          'EdgeApron' + suffix,
          0.04 * turn - 0.07 * drag - 0.16 * collapse,
          0.04 * drift,
          0.08 * wind,
        );
      else {
        rig.move('Rag' + suffix, s * 0.053 * buckle, 0.25 * buckle, 0.27 * tip);
        rig.lift('Rag' + suffix, 0.324 * tip);
        rig.turn(
          'Rag' + suffix,
          -0.16 * turn + 0.32 * drag - 0.27 * push + 0.31 * lag,
          -0.24 * wind,
          s * 0.91 * tip,
        );
        rig.turn('Hem' + suffix, 0.04 * turn - 0.16 * collapse, -0.07 * sample, 0.04 * wind);
      }
    }
  }
  function floor() {
    const ground = support();
    for (const pair of pairs) pair.skirt?.(ground);
    return ground;
  }
  return { pose, restore, floor };
}
