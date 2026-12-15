import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';

import type { WornModels } from '../outfit/dressing';
import { nearKit } from '../outfit/field-kit';
import { carriedBar, fitKeeperGrip } from './keeper-gear';
import { ViewArm } from './gear-hand';
import { HandLamp, canopyReflection } from './hand-lamp';
import type { ModelBank } from './models';
import { rainSkin } from './fittings';
import { playerResponse, strikeImpulse, swingPose } from './hand-motion';
import { arc, ease } from '../motion/phrasing';
import { groveAspect } from './contact-effects';
export { landmarks } from './tide-relics';
export { keeperEyeHeight, groveFieldOfView, groveAspect } from './contact-effects';

export function handCamera() {
  return new T.PerspectiveCamera(66, groveAspect, 0.035, 8);
}

/** Independent near pass so the hand cannot cut through the cliff at contact. */
export class Hands {
  readonly scene = new T.Scene();
  readonly eye = handCamera();
  readonly leftArm: ViewArm;
  readonly rightArm: ViewArm;
  private readonly lamp: HandLamp;
  private readonly bar = new T.Group();
  private readonly handle = new T.Group();
  // The world-space skeleton follows the resolved near view, including
  // interruptions and the last implement still in hand at the instant of death.
  readonly bodyMotion = {
    hand: this.bar.position,
    active: 0,
    counter: 0,
    roll: 0,
    reach: 0,
    carrying: false,
  };
  private readonly binding;
  private readonly kit?: ReturnType<typeof nearKit>;
  private readonly palmOffset = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2);
  private readonly freePose = new T.Quaternion();
  private readonly reachAngles = new T.Euler(0, 0, 0, 'YXZ');
  private readonly pose = new Float64Array(13);
  private readonly trail = new Float64Array(13);
  private resumeAt = 0;
  private delay = 0;
  private swing = -1;
  private heldItem: string | null = null;
  private captured = false;
  private readonly startLamp = new T.Vector3();
  private readonly startBail = new T.Quaternion();
  private readonly startPalm = new T.Quaternion();
  private readonly startPosition = new T.Vector3();
  private readonly startRotation = new T.Quaternion();
  private readonly startBody = { active: 0, counter: 0, roll: 0, reach: 0 };
  private lastSearchMs = -Infinity;
  private lastProgress = 0;

  constructor(models: ModelBank, worn?: WornModels) {
    this.leftArm = new ViewArm(models, 'L');
    this.rightArm = new ViewArm(models, 'R');
    this.lamp = new HandLamp(models);
    this.bar.name = 'bar';
    const handle = this.handle;
    handle.scale.set(0.58, 1, 0.58);
    handle.position.x = 0.08 * handle.scale.x;
    this.bar.add(handle);
    const fallback = new T.Group();
    handle.add(fallback);
    this.binding = carriedBar(fallback, rainSkin(14));
    if (worn) this.kit = nearKit(this.leftArm, this.rightArm, this.lamp, handle, fallback, worn);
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

  disposeKit() { this.kit?.dispose(); }

  cloneCarriedMesh() {
    return fitKeeperGrip(this.handle.clone(true));
  }

  // Studio scrubbing has no prior frame. Reconstruct contact lag directly
  // from the selected swing, and never inherit another clip's grip.
  sample(frame: RiftPresentationView, step: number, walk: number, death = 0) {
    const p = frame.player.attack;
    this.heldItem = null;
    this.captured = false;
    this.lastProgress = 0;
    this.lastSearchMs = -Infinity;
    this.swing = p.sequence ?? 0;
    this.resumeAt = (p.contactElapsedMs ?? 0) + p.contactHoldMs;
    this.delay = p.elapsedMs >= this.resumeAt ? p.contactHoldMs : 0;
    this.update(frame, step, walk, death);
  }

  update(frame: RiftPresentationView, step: number, walk: number, death = 0) {
    const t = frame.elapsedMs * 0.001;
    const settle = ease(death, 0, 0.166);
    const dying = death > 0 && this.captured;
    const pose = this.pose;
    const p = frame.player.attack;
    // Pre-choreography saves have an advancing swing clock during the hold.
    // New attacks pause in combat itself, so the grip must never lag twice.
    const index = p.sequence ?? 0;
    if (p.phase === 'idle' || p.phase === 'windup' || index !== this.swing) this.delay = 0;
    this.swing = index;
    if (!p.stroke && p.contactRemainingMs > 0 && p.contactElapsedMs !== undefined) {
      this.resumeAt = p.elapsedMs + p.contactRemainingMs;
      this.delay = this.resumeAt - p.contactElapsedMs;
    }
    const end = p.windupMs + p.activeMs + p.recoveryMs;
    const elapsed =
      !p.stroke && this.delay > 0
        ? Math.max(p.elapsedMs, this.resumeAt) -
          this.delay * (1 - T.MathUtils.smoothstep(p.elapsedMs, this.resumeAt, end))
        : p.elapsedMs;
    swingPose(p, death ? 0 : elapsed, pose, this.trail);
    const { brace, catchUp, recoil: flinch, direction, drop, lastReach } = playerResponse(frame, death);
    const side = direction * flinch;
    const sway = Math.sin(step - 0.31) * walk * 0.075;
    // A short heel compression, then the forearm swings through the next step.
    const heel = Math.max(0, Math.cos(step * 2 - 0.31)) ** 3 * walk;
    const lift = Math.sin(step * 2 - 0.56) * walk * 0.047 - 0.037 * heel + Math.sin(t * 1.6) * 0.018;
    // Quiet the leading arm through contact while the lamp keeps swinging.
    const bob = 1 - T.MathUtils.smoothstep(pose[9]!, 0.12, 0.68);

    const idle = p.phase === 'idle' && !death;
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
    const counter = pose[10]!;
    const impact = strikeImpulse(p);
    // Fold the lamp to the ribs BEFORE the right arm crosses it. The
    // articulated bail keeps pivoting even with the cage below the lens.
    const tuck = pose[12]!;
    const crouch = lower - reach;
    // Feel for a gap, hook a fibre, then draw it down and back. The search
    // clock also drives the opening in the world object.
    const feel = arc(progress, 0.246, 0.396, 0.44, 0.57);
    const tug = arc(progress, 0.498, 0.633, 0.678, 0.816);
    const rummage = Math.sin(progress * 15.2);
    const gather = T.MathUtils.smoothstep(progress, 0.482, 0.74);
    const breath = Math.sin(t * 1.6 - 0.67);
    const lag = Math.sin(step - 0.62) * walk;
    const left = this.leftArm.anchor;
    const right = this.rightArm.anchor;
    left.position.set(
      -1.047 +
        sway -
        0.374 * retreat -
        0.19 * tuck +
        0.164 * counter +
        (0.14 + 0.17 * feel) * reach +
        0.302 * flinch +
        0.196 * side -
        0.37 * drop,
      -0.027 +
        lift -
        0.389 * retreat +
        0.139 * counter -
        0.059 * impact -
        0.76 * tuck +
        (0.085 + 0.115 * tug) * reach +
        0.218 * brace -
        0.16 * catchUp -
        1.88 * drop,
      -2.009 +
        0.18 * retreat +
        0.194 * counter +
        0.621 * tuck -
        0.237 * reach +
        0.23 * flinch +
        0.105 * lag +
        0.12 * drop,
    );
    left.rotation.set(
      0.755 +
        0.045 * retreat -
        0.239 * tuck +
        0.086 * walk * Math.cos(step) +
        0.093 * reach -
        0.162 * flinch +
        0.36 * drop,
      -0.048 + 0.317 * retreat + 0.014 * tuck - 0.153 * counter - 0.19 * reach + 0.097 * lag + 0.19 * side,
      -0.055 +
        0.063 * walk * Math.sin(step - 0.42) -
        0.112 * retreat +
        0.253 * flinch +
        0.026 * breath -
        0.59 * drop,
      'YXZ',
    );
    if (dying) {
      left.position.lerp(this.startLamp, 1 - settle);
      left.quaternion.slerp(this.startBail, 1 - settle);
    } else if (!death) {
      this.startLamp.copy(left.position);
      this.startBail.copy(left.quaternion);
    }
    this.lamp.move(
      left,
      t,
      step,
      walk,
      retreat,
      tuck,
      reach,
      flinch,
      catchUp,
      death,
      pose[11]! + 0.063 * impact,
    );
    this.leftArm.flex(1 - 0.003 * (1 + breath));
    // Let the elbow move out under the handle, then lower it as the lamp
    // comes in. A fixed elbow would kink the wrist on the way back out.
    this.leftArm.solve(
      -1.802 - 0.471 * retreat + 0.319 * tuck + 0.11 * reach,
      -1.11 - 0.457 * retreat - 0.339 * tuck - 0.17 * reach + 0.042 * lag,
      flinch,
    );

    const item = dying ? this.heldItem : frame.player.weaponDefinitionId;
    const equipped = !!item;
    this.binding(item);
    this.kit?.update(item, t, step, walk, flinch);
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
    // Keep the striking hand on the baked path even if the keeper is hurt.
    // The lantern, body and camera still react during this short window.
    const contactEnd = p.windupMs + p.activeMs;
    const reaction =
      p.stroke && p.phase !== 'idle' && !death
        ? 1 - arc(elapsed, p.windupMs * 0.53, p.windupMs, contactEnd, contactEnd + p.recoveryMs * 0.62)
        : 1;
    const gripFlinch = flinch * reaction;
    right.position.set(
      T.MathUtils.lerp(pose[1]!, 0.877, off) +
        sway * bob -
        0.035 * unloaded +
        0.347 * stow -
        (0.69 + 0.084 * rummage + 0.166 * feel - 0.281 * gather + 0.075 * tug) * reach +
        0.236 * gripFlinch +
        0.335 * side * reaction -
        0.375 * lastReach +
        0.47 * drop,
      T.MathUtils.lerp(pose[2]!, -0.729, off) +
        (lift - 0.066 * lag) * bob +
        0.354 * unloaded -
        (equipped ? 1.343 : 0.135) * crouch +
        (0.624 - 0.045 * rummage - 0.32 * gather + 0.14 * tug) * reach +
        0.365 * brace * reaction -
        0.16 * catchUp * reaction +
        0.322 * lastReach -
        2.348 * drop,
      T.MathUtils.lerp(pose[3]!, -1.836, off) -
        0.131 * unloaded +
        0.595 * stow -
        (0.634 - 0.49 * pull + 0.089 * feel) * reach +
        0.218 * gripFlinch -
        0.26 * lastReach +
        0.29 * drop -
        0.112 * lag * bob,
    );
    // Pitch the carried object down while stowing it. Keep the wrist and the
    // grip coincident until the fingers release below the bottom of the lens.
    if (dying) right.position.lerp(this.startPosition, 1 - settle);
    this.bar.position.copy(right.position);
    const poleX = T.MathUtils.lerp(pose[7]!, 1.743, off) - 0.16 * reach - 0.506 * unloaded - 0.097 * stow;
    const poleY =
      T.MathUtils.lerp(pose[8]!, -1.145, off) -
      0.047 * lag * bob -
      0.216 * reach -
      0.29 * unloaded -
      0.754 * stow;
    this.bar.quaternion.copy(this.rightArm.pivot(poleX, poleY, gripFlinch));
    const roll =
      T.MathUtils.lerp(pose[4]!, 0.178, off) +
      0.466 * gripFlinch +
      0.29 * side * reaction -
      1.408 * stow -
      1.052 * drop;
    this.bar.rotateZ(roll);
    this.bar.rotateX(
      -T.MathUtils.lerp(pose[5]!, 0.387, off) + 0.191 * gripFlinch + 0.171 * stow + 0.517 * drop,
    );
    this.bar.rotateY(T.MathUtils.lerp(pose[6]!, -0.087, off) + sway * bob);
    if (dying) this.bar.quaternion.slerp(this.startRotation, 1 - settle);
    this.bar.visible = equipped && !openPalm;
    const body = this.bodyMotion;
    body.active = retreat * (1 - lower) * (1 - drop);
    body.counter = counter * (1 - lower) * (1 - drop);
    body.roll = roll;
    body.reach = reach;
    body.carrying = this.bar.visible;
    const start = this.startBody;
    if (dying && settle < 1) {
      body.active = T.MathUtils.lerp(start.active, body.active, settle);
      body.counter = T.MathUtils.lerp(start.counter, body.counter, settle);
      body.roll = T.MathUtils.lerp(start.roll, body.roll, settle);
      body.reach = T.MathUtils.lerp(start.reach, body.reach, settle);
    }
    if (!death) {
      // The terminal combat frame clears the equipped item. Catch the last
      // visible grip even if the hit interrupted a committed swing.
      this.heldItem = this.bar.visible ? item : null;
      start.active = body.active;
      start.counter = body.counter;
      start.roll = body.roll;
      start.reach = body.reach;
      this.startPosition.copy(right.position);
      this.startRotation.copy(this.bar.quaternion);
    }
    right.quaternion.copy(this.bar.quaternion).multiply(this.palmOffset);
    this.freePose.setFromEuler(
      this.reachAngles.set(
        0.479 +
          0.032 * lag +
          (-0.289 - 0.009 * pull) * reach +
          0.146 * flinch +
          0.46 * lastReach -
          0.32 * drop,
        0.482 + 0.1 * lag + (0.026 + 0.22 * pull) * reach + 0.112 * rummage * reach + 0.21 * side,
        -0.197 - 0.061 * breath + (0.593 - 0.69 * gather + 0.16 * tug) * reach - 0.221 * flinch,
      ),
    );
    right.quaternion.slerp(this.freePose, free);
    if (dying && !equipped) right.quaternion.slerp(this.startPalm, 1 - settle);
    else if (!death) {
      this.startPalm.copy(right.quaternion);
      this.captured = true;
    }
    // The index leads, the other fingers curl successively as the keeper
    // pulls at the fibres. All five settle into the travelling pose on return.
    const pluck = 0.058 + 0.49 * gather + 0.207 * tug + 0.139 * (0.5 + 0.5 * Math.sin(progress * 23 - 1.46));
    const relaxed = 0.34 + 0.079 * lag + 0.047 * breath + 0.27 * brace - 0.095 * catchUp - 0.253 * lastReach;
    this.rightArm.flex(T.MathUtils.lerp(0.998, T.MathUtils.lerp(relaxed, pluck, reach), free));
    this.rightArm.solve(poleX, poleY, gripFlinch);
  }
}
