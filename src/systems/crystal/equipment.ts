import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';

import { carriedBar } from './keeper-gear';
import { ViewArm } from './gear-hand';
import { HandLamp, canopyReflection } from './hand-lamp';
import type { ModelBank } from './models';
import { rainSkin } from './fittings';
export { landmarks } from './tide-relics';

// Animation coordinates use 120 / 60 / 220 as reference lengths. The actual
// durations and the point of contact always come from the current combat pose.
// t, grasp xyz, forearm roll, wrist bend, axial turn, elbow xy, off-hand retreat.
const stroke = [
  [0, 0.804, -0.613, -2.021, 0.322, 0.298, 0.147, 1.239, -1.421, 0],
  [19, 0.823, -0.636, -1.966, 0.296, 0.303, 0.124, 1.268, -1.412, 0.038],
  [53, 1.016, -0.511, -1.732, -0.084, 0.309, 0.071, 1.576, -1.269, 0.31],
  [99, 1.167, -0.265, -1.628, -0.672, 0.264, 0.12, 1.692, -1.237, 0.58],
  [120, 1.135, -0.234, -1.719, -0.816, 0.246, 0.142, 1.614, -1.255, 0.73],
  [150, 0.755, -0.856, -2.307, 0.434, 0.495, -0.043, 1.33, -1.07, 0.93],
  [180, 0.175, -0.822, -2.262, 0.829, 0.423, -0.16, 1.113, -1.297, 1],
  [218, 0.114, -0.911, -2.213, 0.922, 0.351, -0.182, 0.981, -1.437, 0.956],
  [275, 0.303, -0.96, -1.947, 0.84, 0.36, -0.135, 1.081, -1.456, 0.715],
  [353, 0.787, -0.654, -2.012, 0.289, 0.281, 0.111, 1.341, -1.406, 0.038],
  [400, 0.804, -0.613, -2.021, 0.322, 0.298, 0.147, 1.239, -1.421, 0],
] as const;

// Cubic Hermite interpolation accounts for the irregular spacing of the keys.
function sample(t: number, out: Float64Array) {
  let i = 0;
  while (i < stroke.length - 2 && t > stroke[i + 1]![0]) i++;
  const a = stroke[i]!,
    b = stroke[i + 1]!,
    prev = stroke[i - 1],
    next = stroke[i + 2];
  const dt = b[0] - a[0],
    u = (t - a[0]) / dt;
  for (let j = 1; j < a.length; j++) {
    const v0 = prev ? (b[j]! - prev[j]!) / (b[0] - prev[0]) : 0;
    const v1 = next ? (next[j]! - a[j]!) / (next[0] - a[0]) : 0;
    out[j] = T.MathUtils.lerp(a[j]!, b[j]!, u * u * (3 - 2 * u)) + dt * u * (1 - u) * ((1 - u) * v0 - u * v1);
  }
}

function strokeTime(p: RiftPresentationView['player']['attack'], t: number) {
  if (p.phase === 'idle') return 0;
  const { windupMs: w, activeMs: a, recoveryMs: r } = p;

  if (t < w) return (120 * t) / w;
  if (t < w + a) return 120 + (60 * (t - w)) / a;
  return 180 + 220 * Math.min(1, (t - w - a) / r);
}

// Shared with the walkable grove study. This is the world camera height,
// independent of the short-range lens used for the hands.
// The full walking and breathing arc (+/-0.58) stays inside the fixed
// 29..32 strip on the hollow curtain, including at the apex of a step.
export const keeperEyeHeight = 31.375;

export function handCamera() {
  return new T.PerspectiveCamera(66, 1.5, 0.035, 8);
}

/** Independent near pass so the hand cannot cut through the cliff at contact. */
export class Hands {
  readonly scene = new T.Scene();
  readonly eye = handCamera();
  readonly leftArm: ViewArm;
  readonly rightArm: ViewArm;
  private readonly lamp: HandLamp;
  private readonly bar = new T.Group();
  private readonly binding;
  private readonly palmOffset = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2);
  private readonly freePose = new T.Quaternion();
  private readonly reachAngles = new T.Euler(0, 0, 0, 'YXZ');
  private readonly pose = new Float64Array(10);
  private resumeAt = 0;
  private delay = 0;
  private lastSearchMs = -Infinity;
  private lastProgress = 0;

  constructor(models: ModelBank) {
    this.leftArm = new ViewArm(models, 'L');
    this.rightArm = new ViewArm(models, 'R');
    this.lamp = new HandLamp(models);
    this.bar.name = 'bar';
    const handle = new T.Group();
    handle.scale.set(0.58, 1, 0.58);
    handle.position.x = 0.08 * handle.scale.x;
    this.bar.add(handle);
    this.binding = carriedBar(handle, rainSkin(14));
    this.scene.add(this.leftArm.anchor, this.rightArm.anchor, this.bar, this.lamp.root);
    this.scene.environment = canopyReflection();
    this.scene.environmentIntensity = 0.71;
    const rim = new T.DirectionalLight(0x94deff, 3.56);
    rim.position.set(-1.67, 2.33, -3.5);
    const key = new T.DirectionalLight(0xffddbc, 1.88);
    key.position.set(1.24, 2.18, 2.45);
    const bounce = new T.DirectionalLight(0x7497a6, 0.77);
    bounce.position.set(1.8, 0.75, -1.49);
    this.scene.add(new T.HemisphereLight(0xc7efff, 0xa78170, 1.01), rim, key, bounce);
  }

  update(frame: RiftPresentationView, step: number, walk: number) {
    const t = frame.elapsedMs * 0.001;
    const pose = this.pose;
    const p = frame.player.attack;
    // Pin the bar to the actual contact, including when a long tick passed
    // across it. Pay that time back gradually during the follow-through.
    if (p.phase === 'idle' || p.phase === 'windup') this.delay = 0;
    if (p.contactRemainingMs > 0 && p.contactElapsedMs !== undefined) {
      this.resumeAt = p.elapsedMs + p.contactRemainingMs;
      this.delay = this.resumeAt - p.contactElapsedMs;
    }
    const end = p.windupMs + p.activeMs + p.recoveryMs;
    const elapsed =
      this.delay > 0
        ? Math.max(p.elapsedMs, this.resumeAt) -
          this.delay * (1 - T.MathUtils.smoothstep(p.elapsedMs, this.resumeAt, end))
        : p.elapsedMs;
    sample(strokeTime(p, elapsed), pose);
    const sway = Math.sin(step) * walk * 0.042;
    const lift = Math.cos(step * 2) * walk * 0.025 + Math.sin(t * 1.6) * 0.009;
    // Quiet the leading arm through contact while the lamp keeps swinging.
    const bob = 1 - T.MathUtils.smoothstep(pose[9]!, 0.12, 0.68);

    const idle = p.phase === 'idle';
    const search = frame.search;
    // The player can cancel the channel or change target part way through.
    // Return via the same low wrist pose as a completed search, without
    // exposing a fictitious item or delaying the next action.
    if (!idle || frame.elapsedMs < this.lastSearchMs) this.lastSearchMs = -Infinity;
    if (idle && search?.channelId) {
      this.lastProgress = T.MathUtils.clamp(search.progress ?? 0, 0, 1);
      this.lastSearchMs = frame.elapsedMs;
    }
    const progress = this.lastProgress;
    const returnTime = T.MathUtils.smoothstep(frame.elapsedMs - this.lastSearchMs, 0, 168);
    const draw =
      T.MathUtils.smoothstep(progress, 0, 0.155) * (1 - T.MathUtils.smoothstep(progress, 0.857, 1));
    const forward =
      T.MathUtils.smoothstep(progress, 0.155, 0.37) * (1 - T.MathUtils.smoothstep(progress, 0.74, 0.857));
    const returning = returnTime > 0 && progress >= 0.155 && progress <= 0.857;
    const openPalm = progress >= 0.155 && progress <= 0.857 && returnTime < 0.53;
    const reveal = returning ? forward * (1 - T.MathUtils.smoothstep(returnTime, 0, 0.53)) : forward;
    const lower = returning ? 1 - T.MathUtils.smoothstep(returnTime, 0.53, 1) : draw * (1 - returnTime);
    const reach = Math.min(lower, reveal);
    const retreat = pose[9]!;
    let flinch = 0;
    if (frame.events)
      for (let i = frame.events.length - 1; i >= 0; i--) {
        const event = frame.events[i]!;
        const age = frame.elapsedMs - event.elapsedMs;
        if (event.kind !== 'player-hit' || age < 0) continue;
        if (age < 329)
          flinch = T.MathUtils.smoothstep(age, 0, 57) * (1 - T.MathUtils.smoothstep(age, 57, 329));
        break;
      }
    const crouch = lower - reach;
    const rummage = Math.sin(progress * 15.2);
    const gather = T.MathUtils.smoothstep(progress, 0.482, 0.74);
    const breath = Math.sin(t * 1.6 - 0.67);
    const lag = Math.sin(step - 0.62) * walk;
    const left = this.leftArm.anchor;
    const right = this.rightArm.anchor;
    left.position.set(
      -1.047 + sway - 0.786 * retreat + 0.135 * reach - 0.094 * flinch,
      -0.027 + lift - 0.327 * retreat + 0.047 * reach + 0.109 * flinch,
      -2.009 + 0.413 * retreat - 0.146 * reach + 0.117 * flinch + 0.035 * lag,
    );
    left.rotation.set(
      0.578 + 0.029 * retreat + 0.054 * walk * Math.cos(step) + 0.057 * reach - 0.074 * flinch,
      -0.043 + 0.386 * retreat - 0.12 * reach + 0.073 * lag,
      -0.055 + 0.041 * walk * Math.sin(step - 0.42) - 0.069 * retreat + 0.102 * flinch + 0.015 * breath,
      'YXZ',
    );
    this.lamp.move(left, t, step, walk, retreat, reach, flinch);
    this.leftArm.flex(1 - 0.003 * (1 + breath));
    this.leftArm.solve(-1.243 - 0.538 * retreat + 0.11 * reach, -1.514 - 0.17 * reach + 0.042 * lag, flinch);

    const equipped = !!frame.player.weaponDefinitionId;
    this.binding(frame.player.weaponDefinitionId);
    const release =
      T.MathUtils.smoothstep(progress, 0.155, 0.267) *
      (1 - T.MathUtils.smoothstep(progress, 0.747, 0.857)) *
      (1 - T.MathUtils.smoothstep(returnTime, 0.235, 0.54));
    const free = equipped ? release : 1;
    const unloaded = equipped ? 0 : 1 - reach;
    const stow = equipped ? crouch : 0;
    // Align the open and closed routes as the hand leaves the frustum.
    const off = equipped ? lower : 1;
    const pull = T.MathUtils.smoothstep(progress, 0.58, 0.74);
    right.position.set(
      T.MathUtils.lerp(pose[1]!, 0.877, off) +
        sway * bob -
        0.035 * unloaded +
        0.347 * stow -
        (0.76 + 0.058 * rummage - 0.165 * gather) * reach +
        0.158 * flinch,
      T.MathUtils.lerp(pose[2]!, -0.729, off) +
        lift * bob +
        0.354 * unloaded -
        (equipped ? 1.343 : 0.135) * crouch +
        (0.61 - 0.04 * rummage - 0.184 * gather) * reach +
        0.128 * flinch,
      T.MathUtils.lerp(pose[3]!, -1.836, off) -
        0.131 * unloaded +
        0.595 * stow -
        (0.609 - 0.355 * pull) * reach +
        0.11 * flinch +
        0.047 * lag * bob,
    );
    // Pitch the carried object down while stowing it. Keep the wrist and the
    // grip coincident until the fingers release below the bottom of the lens.
    this.bar.position.copy(right.position);
    const poleX = T.MathUtils.lerp(pose[7]!, 1.743, off) - 0.16 * reach - 0.506 * unloaded - 0.097 * stow;
    const poleY =
      T.MathUtils.lerp(pose[8]!, -1.145, off) -
      0.047 * lag * bob -
      0.216 * reach -
      0.29 * unloaded -
      0.754 * stow;
    this.bar.quaternion.copy(this.rightArm.pivot(poleX, poleY, flinch));
    this.bar.rotateZ(T.MathUtils.lerp(pose[4]!, 0.178, off) + 0.28 * flinch - 1.408 * stow);
    this.bar.rotateX(-T.MathUtils.lerp(pose[5]!, 0.387, off) + 0.091 * flinch + 0.171 * stow);
    this.bar.rotateY(T.MathUtils.lerp(pose[6]!, -0.087, off) + sway * bob);
    this.bar.visible = equipped && !openPalm;
    right.quaternion.copy(this.bar.quaternion).multiply(this.palmOffset);
    this.freePose.setFromEuler(
      this.reachAngles.set(
        0.479 + 0.032 * lag + (-0.289 - 0.009 * pull) * reach + 0.074 * flinch,
        0.482 + 0.047 * lag + (0.026 + 0.119 * pull) * reach + 0.07 * rummage * reach,
        -0.197 - 0.061 * breath + (0.389 - 0.43 * gather) * reach - 0.221 * flinch,
      ),
    );
    right.quaternion.slerp(this.freePose, free);
    // The index leads, the other fingers curl successively as the keeper
    // pulls at the fibres. All five settle into the travelling pose on return.
    const pluck = 0.065 + 0.34 * gather + 0.185 * pull + 0.171 * (0.5 + 0.5 * Math.sin(progress * 23 - 1.46));
    const relaxed = 0.303 + 0.043 * lag + 0.026 * breath + 0.21 * flinch;
    this.rightArm.flex(T.MathUtils.lerp(0.998, T.MathUtils.lerp(relaxed, pluck, reach), free));
    this.rightArm.solve(poleX, poleY, flinch);
  }
}
