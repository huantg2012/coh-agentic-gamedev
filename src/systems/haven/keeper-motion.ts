import * as T from 'three';
import { type KeeperGait, runGait, slowGait } from './keeper-pace';
import { Rig } from '../motion/rig';
import { seatedDepth } from './bench-rest';
import { arc, ease } from '../motion/phrasing';

const { sin, cos, PI, exp } = Math;

// The base clips own the boot trajectories and the grip. These accents are
// additive, described in figure space, and are applied before measuring Wick.
export interface KeeperBeat {
  breath: number;
  sway: number;
  glance: number;
  stride: number;
  phase?: number;
  running?: number;
  pivotPhase?: number;
  push: number;
  brake: number;
  turn: number;
  sit: number;
  lean: number;
  watch: number;
  fatigue: number;
}

// The mixer already accounts for interrupted gestures and seated transitions.
// The showroom samples the same accents on one clip at a time.
type KeeperBlend = { idleWeight: number };

// The baked walk and run leave room for the lantern and the flared coat by
// abducting both upper arms. Bring the elbows towards the ribs in the actual
// shoulder plane, retaining the forward/back swing even while turning.
function armCarry(rig: Rig) {
  const across = new T.Vector3(), direction = new T.Vector3(), target = new T.Vector3();
  const frame = new T.Quaternion(), delta = new T.Quaternion();
  const arms = (['L', 'R'] as const).map((side) => ({
    upper: rig.joint('upper_arm' + side),
    lower: rig.joint('forearm' + side),
    shoulder: new T.Vector3(),
  }));
  return (stride: number, running: number) => {
    if (stride <= 0) return;
    for (const { upper, shoulder } of arms) upper.position(shoulder);
    across.subVectors(arms[0]!.shoulder, arms[1]!.shoulder).normalize();
    for (let index = 0; index < arms.length; index++) {
      const { upper, lower, shoulder } = arms[index]!;
      const side = index ? -1 : 1;
      lower.position(direction).sub(shoulder).normalize();
      const lateral = direction.dot(across) * side;
      const relaxed = index ? 0.181 : 0.232;
      if (lateral <= relaxed) continue;
      const draw = (lateral - relaxed) * (0.76 + 0.07 * running) * stride;
      const width = lateral - draw;
      target.copy(direction).addScaledVector(across, -lateral * side)
        .setLength(Math.sqrt(1 - width * width)).addScaledVector(across, width * side);
      upper.parentRotation(frame).invert();
      delta.setFromUnitVectors(direction.applyQuaternion(frame), target.applyQuaternion(frame));
      const arm = rig.edit(upper);
      arm.quaternion.premultiply(delta);
      // Counter-rotate the forearm so the wrist can clear the side of the
      // coat. This also keeps the grip independent of the elbow correction.
      frame.copy(arm.quaternion).invert().multiply(delta.invert()).multiply(arm.quaternion);
      rig.edit(lower).quaternion.premultiply(frame);
    }
  };
}

export function keeperAccents(root: T.Object3D) {
  const rig = new Rig(root);
  const lamp = rig.pendulum('Lantern');
  const legs = (['L', 'R'] as const).map((s) => rig.limb('thigh' + s, 'shin' + s, 'foot' + s));
  const right = rig.limb('upper_armR', 'forearmR', 'handR');
  const carry = armCarry(rig);
  const restore = () => rig.restore();
  const support = rig.solePlane();
  function plant(flight = 0) {
    const height = support();
    if (Math.abs(height) < 0.065)
      rig.move('pelvis', 0, -height * (height > 0 ? 1 - flight : 1), 0);
  }

  const supportOffset = [0, 0];
  let previousRun = 0;
  let previousPhase: number | undefined;
  function pose(cue: KeeperBeat & KeeperBlend) {
    const { stride, push, brake, turn, sit, watch, fatigue } = cue;
    // The seated hand rests on the knee. Keep the authored bend and contact
    // through the descent and rise, with only a small secondary weight shift.
    const room = 1 - 0.92 * Math.max(sit, cue.lean);
    const glance = cue.glance * room;
    const lean = cue.lean * room;
    // The standing take already shifts weight and lifts the rib cage. Keep the
    // extra motion in the chest, leaving the load-bearing knee nearly steady.
    // Pivots and braking use additive tracks even when the idle clip is full.
    const standing = cue.idleWeight * (1 - ease(Math.max(Math.abs(turn), push, brake, lean), 0, 0.65));
    const breath = cue.breath * room * (1 - 0.62 * standing);
    const sway = cue.sway * room * (1 - 0.76 * standing);
    const settle = T.MathUtils.lerp(0.018 * Math.abs(cue.sway), 0.002 * cue.sway ** 2, standing);
    const running = cue.running ?? 0;
    for (const leg of legs) leg.pin();
    lamp.pin();
    // Derive the counter-swing from the actual ankle separation. Playback
    // can be scrubbed, accelerated, or reversed without a second gait clock.
    const l = legs[0]!.goal,
      r = legs[1]!.goal;
    const spread = T.MathUtils.clamp((l.z - r.z) / 0.68, -1, 1) * stride;
    const transfer = T.MathUtils.clamp((l.y - r.y) * 10, -1, 1) * stride;
    const swing = (0.93 * spread - 0.39 * transfer) * (1 - 0.78 * running);
    const seated = ease(sit, 0.13, 0.96);
    const free = 1 - seated;
    const shift = free * (0.029 * sway - 0.023 * watch - 0.029 * turn) + 0.014 * spread;
    const rock = 0.079 * push - 0.081 * brake + 0.141 * lean + 0.038 * fatigue;
    const twist = 0.119 * turn + 0.079 * glance + 0.091 * spread;
    const drop =
      free * (settle + 0.028 * brake + 0.037 * push + 0.023 * watch + 0.014 * Math.abs(turn));
    rig.move('pelvis', shift, -drop, 0.031 * push - 0.021 * brake);
    rig.turn('pelvis', 0.013 * lean, -0.032 * spread - 0.093 * turn, -0.024 * sway * free);
    rig.turn('spine', 0.48 * rock - 0.022 * breath, 0.43 * twist, 0.039 * turn + 0.023 * sway);
    rig.turn(
      'ribs',
      0.36 * rock - 0.021 * breath,
      0.38 * twist + 0.037 * watch,
      -0.022 * transfer - 0.02 * sway,
    );
    rig.turn(
      'chest',
      0.24 * rock + 0.019 * sway + 0.029 * fatigue,
      0.34 * twist + 0.079 * turn,
      -0.041 * lean + 0.054 * watch,
    );
    rig.turn('neck', -0.45 * rock + 0.046 * fatigue, 0.098 * glance + 0.108 * turn, -0.039 * turn);
    rig.turn(
      'head',
      -0.43 * rock + 0.044 * breath + 0.118 * fatigue + 0.088 * lean - 0.08 * watch,
      0.192 * glance + 0.235 * turn - 0.115 * spread,
      -0.047 * sway - 0.059 * watch - 0.053 * turn,
    );

    // The unloaded right arm swings more freely. The left elbow raises
    // first. The hanging lamp keeps its own vertical and trails the wrist.
    rig.turn('clavicleR', -0.08 * swing, -0.057 * spread, -0.055 * push);
    rig.turn(
      'upper_armR',
      -0.209 * swing + 0.068 * sway - 0.08 * brake - 0.11 * push,
      -0.056 * turn,
      -0.018 * breath - 0.013 * stride,
    );
    // Give the glove a centimetre of clearance as the coat settles into a pivot.
    const atRest = cue.phase === undefined ? 0 : (1 - stride) * free;
    rig.turn(
      'forearmR',
      0.052 * spread - 0.091 * transfer - 0.12 * brake - 0.074 * watch,
      0.043 * sway,
      -0.067 * stride - 0.016 * fatigue - 0.024 * Math.abs(turn) - 0.04 * atRest,
    );
    rig.turn(
      'handR',
      0.094 * transfer + 0.051 * breath - 0.17 * push + 0.12 * brake,
      0.078 * glance,
      -0.051 * fatigue,
    );
    rig.turn('clavicleL', 0.032 * swing, 0.06 * spread - 0.095 * watch, 0.063 * watch);
    rig.turn(
      'upper_armL',
      0.093 * swing - 0.061 * push + 0.079 * brake,
      0.037 * turn,
      0.016 * stride + 0.023 * sway,
    );
    // The observation take already places the hand over the lamp. A second
    // hand target pushed the elbow outward as the character looked around.
    rig.turn('forearmL', -0.071 * transfer - 0.047 * breath + 0.06 * push, -0.06 * turn, 0.054 * stride);
    if (cue.phase !== undefined) {
      carry(stride, running);
      // Lift the lamp in front of the moving thigh as the runner pushes off.
      rig.turn('forearmL', -0.42 * running * stride, 0, 0);
    }
    if (lean > 0) {
      right.goal.set(-0.25, 0.58 + 0.12 * (1 - sit), 0.293);
      right.pole.set(-1, 0.27, -0.58);
      right.solve(0.61 * lean);
    }
    lamp.swing(
      0.085 * transfer + 0.086 * push - 0.135 * brake - 0.077 * lean + 0.051 * sway,
      0.065 * glance - 0.078 * turn,
      -0.18 * turn - 0.048 * spread + 0.055 * lean,
    );
    const phase = cue.phase;
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i]!,
        s = i ? -1 : 1;
      // Keep the authored toe roll and the support sole on the same plane.
      if (phase !== undefined) {
        // The two takes plant at different distances from the hip. Cancel
        // the change in reach while weighted, release it on the next swing.
        const u = (phase + i * 0.5) % 1;
        const off = T.MathUtils.lerp(slowGait.toeOff, runGait.toeOff, running);
        const difference = slowGait.reach - runGait.reach + (runGait.cycle - slowGait.cycle) * u;
        const delta = (running - previousRun) * difference;
        if (previousPhase === undefined || u < (previousPhase + i * 0.5) % 1 || stride < 0.01)
          supportOffset[i] = 0;
        else if (u < off)
          supportOffset[i] = T.MathUtils.clamp(supportOffset[i]! + delta, -0.14, 0.14);
        leg.goal.z += supportOffset[i]! * stride * (1 - ease(u, off, 0.94));
        // Alternate the supporting boot while the body turns in place.
        const pivot = (cue.pivotPhase ?? 0) + i * PI;
        const lift = Math.max(0, sin(pivot)) ** 2;
        const weight = Math.abs(turn) * free * (1 - stride);
        leg.goal.y += 0.068 * lift * weight;
        leg.goal.z += 0.063 * cos(pivot) * turn * free * (1 - stride);
      }
      leg.pole.set(s * (0.145 + 0.176 * seated), 0, 1);
      // Both boots remain planted even when the idle transfer is very small.
      const transferWeight = stride + drop * 120 + Math.abs(shift) * 52 + Math.abs(turn);
      leg.solve(T.MathUtils.clamp(Math.max(standing, transferWeight) * free, 0, 1), true);
      const side = i ? 'R' : 'L';
      rig.turn(
        'skirtside' + side,
        -0.076 * s * transfer + 0.08 * brake,
        -0.07 * turn,
        s * (0.035 * stride + 0.082 * lean),
      );
      rig.turn('hem' + side, 0.076 * s * swing - 0.079 * brake - 0.09 * push, -0.111 * turn, 0.044 * sway);
    }
    rig.turn('Satchel', 0.094 * transfer - 0.124 * brake, 0.13 * turn, 0.055 * sway);
    previousRun = running;
    previousPhase = phase;
    // At speed the push-off precedes the next heel strike by three frames.
    // Do not pull the first centimetres of the flight arc back to the floor.
    plant(phase !== undefined && phase % 0.5 > runGait.toeOff ? running * stride : 0);
  }
  return { pose, restore, rig, plant };
}

// Additional weight on starts, braking and changes of heading. Distances are
// measured after collision; waiting at a wall never generates another step.
export function keeperDirection(
  root: T.Object3D,
  sample: (
    time: number, dt: number, travel: number, seatPhase: number, cue: KeeperBeat, stage: number,
    pushAge: number, brakeAge: number,
  ) => KeeperGait & KeeperBlend,
) {
  const model = root.children.find(
    (child) => child.getObjectByName('Lantern') && child.getObjectByName('pelvis'),
  );
  if (!model) return; // The legacy articulated figure has a different hierarchy.
  const layer = keeperAccents(model);
  let moving = false,
    pushAge = Infinity,
    brakeAge = Infinity,
    waiting = 0;
  let pivotPhase = 0;
  let speed = 0,
    look = 0,
    glance = 0,
    fatigue = 0,
    previous: number | undefined,
    lift = 0;
  function update(time: number, dt: number, distance: number, seatPhase: number) {
    const sit = seatedDepth(seatPhase);
    const yaw = root.rotation.y;
    const angle = previous === undefined ? 0 : yaw - previous;
    previous = yaw;
    const target = T.MathUtils.clamp(Math.atan2(sin(angle), cos(angle)) / Math.max(dt * 6, 0.01), -1, 1);
    look += T.MathUtils.clamp((target - look) * (1 - exp(-dt * 21)), -dt * 7, dt * 7);
    pivotPhase += Math.abs(Math.atan2(sin(angle), cos(angle))) * 2;
    const walking = distance > 1e-5 && sit < 0.2;
    if (walking !== moving) {
      moving = walking;
      if (moving) pushAge = 0;
      else brakeAge = 0;
    }
    // A short tap can end before the push is spent. Ease the old shoulder
    // motion away over the first tenth of a second of the opposing gesture.
    pushAge += dt;
    brakeAge += dt;
    speed += (+moving - speed) * (1 - exp(-dt * 17));
    // Start lowering the lantern during the turn towards the bench. Reset
    // the idle clock immediately but ease out the head and shoulder accents.
    waiting = moving || seatPhase > 0 || Math.abs(target) > 0.1 ? 0 : waiting + dt;
    const stage = waiting % 19;
    const watch = arc(stage, 3.74, 4.98, 6.18, 7.25);
    lift += (watch - lift) * (1 - exp(-dt * 7));
    const tired = arc(stage, 11.13, 13.05, 15.04, 16.86);
    const bound = 1 - speed;
    const gaze =
      arc(stage, 0.87, 1.48, 1.92, 2.7) -
      arc(stage, 4.1, 4.95, 5.33, 6.08) +
      arc(stage, 5.44, 6.21, 6.5, 7.42) -
      0.67 * arc(stage, 14.77, 15.63, 16.9, 18.24);
    glance = T.MathUtils.damp(glance, bound * gaze, 9, dt);
    fatigue = T.MathUtils.damp(fatigue, tired, 8, dt);
    const cue = {
      breath: sin(time * 1.76 + 0.18 * sin(time * 0.91)),
      sway: bound * sin(time * 1.19 - 0.83),
      glance,
      stride: speed,
      pivotPhase,
      push: arc(pushAge, 0, 0.122, 0.158, 0.394) * (moving ? 1 : 1 - ease(brakeAge, 0, 0.1)),
      brake: arc(brakeAge, 0, 0.094, 0.135, 0.428) * (moving ? 1 - ease(pushAge, 0, 0.1) : 1),
      turn: look * (1 - sit),
      sit,
      lean: arc(seatPhase, 0.024, 0.194, 0.217, 0.436) + arc(seatPhase, 0.518, 0.672, 0.72, 0.913),
      // The full observation clip carries the lamp. Only add its pendulum lag.
      watch: lift * 0.36,
      fatigue,
    };
    layer.restore();
    const gait = sample(time, dt, distance, seatPhase, cue, stage, pushAge, brakeAge);
    layer.pose({ ...cue, ...gait });
    return gait;
  }
  return { update };
}

export function studioBeat(name: string, u: number): KeeperBeat & KeeperBlend {
  const loop = u * PI * 2;
  const paced = name === '慢走' || name === '跑步';
  const walking = name === '行走' || paced,
    start = name === '起步与收步';
  const turn = name === '原地转身',
    sit = name === '坐下与起身';
  const tired = name === '疲惫待机',
    lamp = name === '举灯观察';
  return {
    idleWeight: name === '持灯待机' ? 1 : 0,
    phase: paced ? u : undefined,
    running: name === '跑步' ? 1 : 0,
    breath: sin(loop * (tired ? 2 : 1)),
    sway: walking ? 0.26 * sin(loop) : sin(loop - 0.81),
    glance: walking ? 0 : arc(u, 0.06, 0.21, 0.33, 0.46) - arc(u, 0.47, 0.63, 0.76, 0.91),
    stride: walking ? 1 : start ? arc(u, 0.05, 0.21, 0.68, 0.87) : 0,
    push: start ? arc(u, 0.005, 0.095, 0.138, 0.246) : 0,
    brake: start ? arc(u, 0.662, 0.756, 0.796, 0.981) : 0,
    turn: turn ? arc(u, 0.01, 0.117, 0.213, 0.436) - arc(u, 0.493, 0.599, 0.701, 0.894) : 0,
    sit: sit ? arc(u, 0.08, 0.391, 0.596, 0.92) : 0,
    lean: sit ? arc(u, 0.011, 0.194, 0.239, 0.418) + arc(u, 0.523, 0.665, 0.717, 0.941) : 0,
    watch: lamp ? 0.36 * arc(u, 0.08, 0.294, 0.651, 0.882) : 0,
    fatigue: tired ? arc(u, 0.082, 0.281, 0.594, 0.861) : 0,
  };
}
