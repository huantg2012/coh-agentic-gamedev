import * as T from 'three';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';

import type { WornModels } from '../outfit/dressing';
import { catalog, category } from '../arsenal/catalog';
import { deployment, profile, sampleGearPose } from '../arsenal/motion';
import { carriedRelic,gestureAt } from '../arsenal/use-motion';
import { nearKit } from '../outfit/field-kit';
import { fitKeeperGrip, practiceBar, practiceFile } from './keeper-gear';
import { inspectionRig, type Inspection } from './inspection';
import { meleeRig } from './melee-rig';
import { styles } from '../arsenal/melee';
import { ViewArm } from './gear-hand';
import { spearSupport } from './spear-support';
import { HandLamp, canopyReflection } from './hand-lamp';
import type { ModelBank } from './models';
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
  private rig?: ReturnType<typeof meleeRig>;
  private readonly inspect: ReturnType<typeof inspectionRig>;
  private readonly relic: ReturnType<typeof carriedRelic>;
  private readonly bar = new T.Group();
  private readonly handle = new T.Group();
  // The world-space skeleton follows the resolved near view, including
  // interruptions and the last implement still in hand at the instant of death.
  readonly bodyMotion = {
    hand: new T.Vector3(),
    active: 0,
    counter: 0,
    roll: 0,
    reach: 0,
    carrying: false,
  };
  private readonly kit?: ReturnType<typeof nearKit>;
  private readonly palmOffset = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2);
  private readonly freePose = new T.Quaternion();
  private readonly reachAngles = new T.Euler(0, 0, 0, 'YXZ');
  private readonly aimAxis = new T.Vector3();
  private readonly aimPoint = new T.Vector3();
  private readonly alignShot = new T.Quaternion();
  private readonly braceSpear: ReturnType<typeof spearSupport>;
  private readonly spearShoulder = new T.Vector3();
  private readonly startSpear = { action: undefined as ReturnType<typeof profile>, extend: 0, weight: 0, recoil: 0 };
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
    this.braceSpear = spearSupport(this.rightArm);
    this.lamp = new HandLamp(models);
    this.inspect = inspectionRig(this.rightArm, this.leftArm, this.bar, this.lamp);
    this.relic=carriedRelic(this.rightArm.anchor,.533);
    this.bar.name = 'bar';
    const handle = this.handle;
    handle.scale.set(0.58, 1, 0.58);
    handle.position.x = 0.08 * handle.scale.x;
    this.bar.add(handle);
    if (worn) this.kit = nearKit(this.leftArm, this.rightArm, this.lamp, handle, worn);
    else {
      const source = models.get(practiceFile);
      if (!source) throw Error('陈列室练习缺少工坊的普通撬棍');
      practiceBar(handle, source.root);
    }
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

  get ready(){return this.kit?.ready;}
  get weaponModelId() { return this.kit?.weaponModelId ?? null; }
  disposeKit() { this.rig?.dispose();this.relic.dispose();this.kit?.dispose(); }

  cloneCarriedMesh() {
    // Only the fixed rehearsal bar needs a fallback. A live GLB has its own
    // slot on the shadow and may not have finished loading at this point.
    if (this.kit) return;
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

  update(frame: RiftPresentationView, step: number, walk: number, death = 0, inspection?: Inspection, attack = frame.player.attack) {
    this.poseHands(frame, step, walk, death, attack);
    if (inspection && !death && this.bar.visible && frame.player.weaponDefinitionId) {
      const id = frame.player.weaponDefinitionId;
      this.inspect(catalog[id] ? id : 'crowbar', inspection);
      this.bodyMotion.hand.copy(this.bar.position);
    }
  }

  private poseHands(frame: RiftPresentationView, step: number, walk: number, death: number, p: RiftPresentationView['player']['attack']) {
    this.rig?.restore();
    const t = frame.elapsedMs * 0.001;
    const settle = ease(death, 0, 0.166);
    const dying = death > 0 && this.captured;
    const pose = this.pose;
    // Pre-choreography saves have an advancing swing clock during the hold.
    // New attacks pause in combat itself, so the grip must never lag twice.
    const index = p.sequence ?? 0;
    if (p.phase === 'idle' || p.phase === 'windup' || index !== this.swing) this.delay = 0;
    this.swing = index;
    if (!p.stroke&&!p.plan && p.contactRemainingMs > 0 && p.contactElapsedMs !== undefined) {
      this.resumeAt = p.elapsedMs + p.contactRemainingMs;
      this.delay = this.resumeAt - p.contactElapsedMs;
    }
    const end = p.windupMs + p.activeMs + p.recoveryMs;
    const elapsed =
      !p.stroke && this.delay > 0
        ? Math.max(p.elapsedMs, this.resumeAt) -
          this.delay * (1 - T.MathUtils.smoothstep(p.elapsedMs, this.resumeAt, end))
        : p.elapsedMs;
    const weapon=frame.player.weaponDefinitionId;
    const id = p.plan?.base ?? (weapon && (catalog[weapon] ? weapon : 'crowbar'));
    const field = !!(frame.player.melee && id && styles[id]);
    if (field && id && this.rig?.id !== id) {
      this.rig?.dispose();
      this.rig = meleeRig(this, id, this.bar, this.lamp);
    }
    const action=profile(p,weapon);
    if(!sampleGearPose(p,death?0:elapsed,pose,weapon))swingPose(p,death?0:elapsed,pose,this.trail);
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
    const use=idle&&!search?.channelId?frame.equipment?.use:undefined;
    const gesture=gestureAt(use);
    this.relic.set(use,gesture);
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
    const stowing = gesture?.lower ?? lower;
    const held = field && this.rig && !death && (p.plan?.combo || (idle && !openPalm && !gesture?.show));
    if (held && this.rig) {
      this.kit?.update(weapon, t, step, walk, flinch, p);
      this.rig.pose(p, t, step, walk, flinch, gesture ? stowing / .88 : stowing);
      this.heldItem = weapon;
      this.captured = true;
      this.startLamp.copy(this.leftArm.anchor.position);
      this.startBail.copy(this.leftArm.anchor.quaternion);
      this.startPosition.copy(this.rightArm.anchor.position);
      this.startPalm.copy(this.rightArm.anchor.quaternion);
      this.startRotation.copy(this.bar.quaternion);
      const body = this.bodyMotion;
      this.startBody.active = body.active;
      this.startBody.counter = body.counter;
      this.startBody.roll = body.roll;
      this.startBody.reach = body.reach;
      this.startSpear.action = undefined;
      if (!stowing) return;
    }
    const reach = Math.min(lower, reveal);
    const retreat = pose[9]!;
    const counter = pose[10]!;
    const impact = strikeImpulse(p);
    // Fold the lamp to the ribs BEFORE the right arm crosses it. The
    // articulated bail keeps pivoting even with the cage below the lens.
    // The close camera must still see the bail when the body tucks the lamp.
    const tuck = pose[12]!*(action?.track==='hook'||action?.track==='chain'?.33:action?.178:1);
    const liftLamp=action?.track==='hook'||action?.track==='chain'?.058:.159;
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
    if(gesture){
      const {lamp:d}=gesture.track,k=gesture.lower;
      left.position.x+=d[0]*k;left.position.y+=d[1]*k;left.position.z+=d[2]*k;
    }
    if(action){
      left.position.x+=.241*retreat;
      left.position.y+=(action.lamp*.004+liftLamp)*retreat;
      left.position.z-=.211*retreat;
    }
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
    if (held) {
      // Blend in the lamp's handle frame, before HandLamp.move applies
      // the glove's grip offsets. Both paths have the same endpoint.
      left.position.lerp(this.lamp.root.position, 1 - stowing);
      left.quaternion.slerp(this.lamp.root.quaternion, 1 - stowing);
    }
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

    if (held) return;
    const item = dying ? this.heldItem : frame.player.weaponDefinitionId;
    const equipped = !!item;
    this.kit?.update(item, t, step, walk, flinch,p);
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
      (p.plan||p.stroke) && p.phase !== 'idle' && !death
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
    // The body uses the authored clip. The near rig compensates for the lens
    // at the wrist, before solving the elbow, without scaling the weapon.
    const contact=p.plan?.contact??1;
    const tail=(p.plan?.interval??2)-contact;
    const hold=action&&p.landed?Math.min(action.hold,tail*.16):0;
    const close=action&&p.plan&&!death&&p.phase!=='idle';
    const connect=close?arc(elapsed,.541*contact,contact,contact+hold,contact+tail*.578):0;
    const wind=close?arc(elapsed,.118*contact,.53*contact,.706*contact,.995*contact):0;
    const reverse=p.plan?.mode==='fan'&&index%2===0;
    const follow=close?arc(elapsed,contact+hold,contact+tail*.247,contact+tail*.52,contact+tail*.817):0;
    const recover=close?arc(elapsed,contact+tail*.32,contact+tail*.697,contact+tail*.863,contact+tail):0;
    const windup=close?arc(elapsed,.012*contact,.218*contact,.541*contact,.841*contact):0;
    let pitch=0;
    if(action&&close){
      const a=action.track;
      if(a==='thrust'){
        const long=action.id==='long_spear';
        pitch=(long?.57:action.id==='cane'?.254:.22)*recover+(long?.293:.053)*windup;
        if(long)right.position.z-=.278*follow;
        right.position.y+=.132*follow;
      }
      if(a==='chain'||action.id==='long_sickle'){
        right.position.y+=(reverse?-.061:a==='chain'?.362:.512)*follow;
        right.position.z-=(reverse?.502:.319)*follow;
        if(action.id==='long_sickle')right.position.x+=connect*.292;
      }
      if(a==='rail'||a==='cast'){
        pitch=(a==='rail'?.387:.236)*recover+.345*windup;
        right.position.y+=.077*follow;
      }
      if(action.id==='machete')pitch+=.554*windup+.16*wind;
      if(action.id==='long_sickle')pitch+=.401*windup;
      if(action.id==='sabre')pitch+=.47*recover+(reverse?.901*windup+.244*wind:.289*windup);
      if(action.id==='crowbar'||action.id==='baseball_bat')pitch+=.102*windup;
      if(a==='sweep'||a==='rise')pitch+=.053*wind;
      if(a==='rise'||action.id==='machete'||action.id==='baseball_bat'){
        right.position.x+=.391*connect;
        right.position.y-=.172*connect;
      }
      right.position.x+=(reverse?.56:-1)*action.draw_in*.001*wind;
      right.position.z-=.162*wind;
      right.position.y+=connect*action.hand_y*.001;
      if(action.track==='chain')right.position.x+=connect*(reverse?.823:.874);
      if(action.track==='thrust'){
        right.position.x+=.29*connect;right.position.y-=.111*connect;
      }
      if(action.track==='sweep'&&action.id!=='baton'&&action.id!=='short_knife')right.position.x+=.188*connect;
      if(action.id==='baton')right.position.x-=connect*.073;
    }
    // Pitch the carried object down while stowing it. Keep the wrist and the
    // grip coincident until the fingers release below the bottom of the lens.
    if(gesture){
      const {lower:k,reach:r,x,y,z}=gesture;
      right.position.x=T.MathUtils.lerp(right.position.x,.955,k-r);
      right.position.y=T.MathUtils.lerp(right.position.y,-1.95,k);
      right.position.z=T.MathUtils.lerp(right.position.z,-1.57,k);
      right.position.x=T.MathUtils.lerp(right.position.x,x,r);
      right.position.y=T.MathUtils.lerp(right.position.y,y,r);
      right.position.z=T.MathUtils.lerp(right.position.z,z,r);
    }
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
      -T.MathUtils.lerp(pose[5]!+pitch+(action?.rest_pitch??0)*.001*(1-.69*retreat), 0.387, off) + 0.191 * gripFlinch + 0.171 * stow + 0.517 * drop,
    );
    this.bar.rotateY(T.MathUtils.lerp(pose[6]!, -0.087, off) + sway * bob);
    // At full extension the tether, dart and knuckles form one line through
    // the centre of the near camera. Keep the authored wrist roll about it.
    const flight=deployment(p);
    if(connect>0&&action&&p.plan?.mode!=='shot'){
      // edge_x/y are measured in the grip's local frame at contact. Pass
      // that edge through the sight line while preserving authored roll.
      const mirror=action.track==='chain'&&index%2===0?-1:1;
      const axis=this.aimAxis.set(mirror*action.edge_x*.001,action.edge_y*.001,0);
      const {x,y}=this.bar.position;
      const depth=Math.sqrt(Math.max(.017,axis.lengthSq()-x*x-y*y));
      const target=this.aimPoint.set(-x,-y,-depth).normalize();
      axis.normalize().applyQuaternion(this.bar.quaternion);
      this.alignShot.setFromUnitVectors(axis,target).multiply(this.bar.quaternion);
      this.bar.quaternion.slerp(this.alignShot,connect);
    }else if(flight>0&&!death){
      const axis=this.aimAxis.set(0,1,0).applyQuaternion(this.bar.quaternion);
      const target=this.aimPoint.set(0,0,-6.76).sub(this.bar.position).normalize();
      this.alignShot.setFromUnitVectors(axis,target).multiply(this.bar.quaternion);
      this.bar.quaternion.slerp(this.alignShot,flight);
    }
    if (dying) this.bar.quaternion.slerp(this.startRotation, 1 - settle);
    if(gesture)this.bar.rotateZ(-gesture.lower*1.34);
    this.bar.visible = equipped && !openPalm&&!gesture?.show;
    const body = this.bodyMotion;
    body.hand.copy(this.bar.position);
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
    if(gesture){
      this.freePose.setFromEuler(this.reachAngles.set(.388+gesture.angle*.18,.248+(.37-gesture.x)*.58,gesture.angle));
      right.quaternion.slerp(this.freePose,gesture.reach);
    }
    if (dying && !equipped) right.quaternion.slerp(this.startPalm, 1 - settle);
    else if (!death) {
      this.startPalm.copy(right.quaternion);
      this.captured = true;
    }
    // The index leads, the other fingers curl successively as the keeper
    // pulls at the fibres. All five settle into the travelling pose on return.
    const pluck = 0.058 + 0.49 * gather + 0.207 * tug + 0.139 * (0.5 + 0.5 * Math.sin(progress * 23 - 1.46));
    const relaxed = 0.34 + 0.079 * lag + 0.047 * breath + 0.27 * brace - 0.095 * catchUp - 0.253 * lastReach;
    const closed=action?action.grip/100*(action.track==='cast'?1-.72*deployment(p):1):.998;
    const fingers=T.MathUtils.lerp(closed, T.MathUtils.lerp(relaxed, pluck, reach), free);
    this.rightArm.flex(gesture?T.MathUtils.lerp(fingers,gesture.flex,gesture.reach):fingers);
    this.rightArm.solve(poleX, poleY, gripFlinch);

    // Keep the original near-pass tip on its exact path. A right angle
    // between the closed glove and shaft otherwise becomes a wrist fold
    // when the point is aimed almost straight along the forearm.
    const spear = this.startSpear;
    if (!dying) {
      spear.action = equipped && action && category(catalog[action.id]!) === '矛' ? action : undefined;
      const phase = close ? elapsed < contact ? elapsed / contact :
        1 + Math.max(0, elapsed - contact - hold) / (tail - hold) : 0;
      spear.extend = arc(phase, .42, 1, 1.23, 1.77);
      spear.weight = 1 - ease(Math.max(free, gesture?.reach ?? 0), 0, .9);
      spear.recoil = gripFlinch;
    }
    const weight = spear.weight;
    if (spear.action && weight > 0) {
      const extend = spear.extend * (1 - settle);
      const target = this.aimPoint.set(spear.action.edge_x * .001, spear.action.edge_y * .001, 0)
        .applyQuaternion(this.bar.quaternion).add(this.bar.position);
      this.spearShoulder.set(.823, -.758 + .087 * T.MathUtils.lerp(spear.recoil, gripFlinch, settle), .074);
      const arm = this.braceSpear(this.bar, target, this.spearShoulder, 10 + 9 * extend, 24 + 42 * extend);
      this.rightArm.bendTo(arm.shoulder, arm.elbow, arm.wrist, weight);
      if (weight < 1) {
        // Undo the same fraction on the hand and spear as they leave view.
        const undo = this.alignShot.identity().slerp(arm.rotation, 1 - weight).invert();
        for (const node of [right, this.bar]) {
          node.position.sub(target).applyQuaternion(undo).add(target);
          node.quaternion.premultiply(undo);
        }
      }
    }
  }
}
