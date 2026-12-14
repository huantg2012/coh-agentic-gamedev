import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GAME_CONSTANTS } from '@/config/constants';
import { WEAPON_DATA, WEAPON_ATTACK_PROFILES } from '@/generated/weapon-data';
import { carriedBar } from '@/systems/crystal/keeper-gear';
import { rainSkin } from '@/systems/crystal/fittings';
import { reaction } from '@/systems/crystal/cast-motion';
import { keeperAccents, studioBeat } from '@/systems/haven/keeper-motion';
import { arc, curve, ease } from '@/systems/motion/phrasing';
import type { Rig } from '@/systems/motion/rig';
import type { Asset, Exhibit } from './catalog';

// Full-body reference for checking the balance of the first-person gestures.
// The pump house has no combat. The hand-held item exists only in these takes.
const item = WEAPON_DATA.crowbar_plain!;
const profile = WEAPON_ATTACK_PROFILES[item.profileId]!;
const swing = (profile.windupMs + profile.activeMs + profile.recoveryMs) / 1000;
const end = GAME_CONSTANTS.EXTRACTION.SETTLE_DELAY_MS / 1000;
const exercises = ['平扫', '低位上挑', '高位斜落', '左侧受击', '右侧受击', '倒地'];

// The two hands use mirrored drawing axes, not identical local GLB axes.
function closeHand(rig: Rig) {
  const flip = new T.Matrix4().makeScale(-1, 1, 1);
  const matrix = new T.Matrix4();
  const right = rig.joint('handR');
  const fingers = ['index', 'middle', 'ring', 'little', 'thumb'].flatMap((digit) =>
    [1, 2, 3].map((i) => {
      const name = digit + '0' + i;
      const l = rig.joint(name + 'L'),
        r = rig.joint(name + 'R');
      const a = l.bone.quaternion.clone().invert(),
        b = r.bone.quaternion.clone();
      const q = new T.Quaternion();
      return () => {
        q.copy(l.bone.quaternion).multiply(a).premultiply(l.rest).multiply(l.undo);
        matrix.makeRotationFromQuaternion(q).premultiply(flip).multiply(flip);
        rig.edit(r).quaternion.setFromRotationMatrix(matrix).premultiply(r.undo).multiply(r.rest).multiply(b);
      };
    }),
  );
  const wrist = right.rest.clone().multiply(right.bone.quaternion).invert();
  // The grip from tools/keeper/bake.py, expressed in the right hand's
  // edit space (Blender millimetres -> glTF metres). The head points
  // towards the index finger, the palm goes on along the forearm.
  const palm = new T.Vector3(-72, -103, 30).normalize();
  const normal = new T.Vector3().crossVectors(new T.Vector3(-32, 4, -60), palm).normalize();
  const index = new T.Vector3().crossVectors(normal, palm).normalize();
  const socket = palm
    .clone()
    .multiplyScalar(0.13)
    .addScaledVector(index, 0.004)
    .addScaledVector(normal, -0.034)
    .applyQuaternion(wrist);
  const orientation = new T.Quaternion()
    .setFromRotationMatrix(matrix.makeBasis(palm.negate(), index, normal.negate()))
    .premultiply(wrist);
  return {
    socket,
    orientation,
    close: () => {
      for (const finger of fingers) finger();
    },
  };
}

function practice(rig: Rig) {
  const arm = rig.limb('upper_armR', 'forearmR', 'handR');
  const lamp = rig.pendulum('Lantern');
  const guard = rig.limb('upper_armL', 'forearmL', 'handL');
  const legs = ['L', 'R'].map((s) => rig.limb('thigh' + s, 'shin' + s, 'foot' + s));
  const grip = closeHand(rig);
  const keys = new Float64Array(6),
    beat = new Float64Array(2);
  const { windupMs: w, activeMs: a, recoveryMs: r } = profile;
  // Shoulder preparation starts before the short hand action. Reach full
  // extension in the middle of the same active window as the near view.
  const timing = [
    [-119, 0],
    [w * 0.51, 0.24],
    [w + a * 0.5, 0.5],
    [w + a + r * 0.37, 0.72],
    [w + a + r + 62, 1],
  ];
  const rest = [0, -0.29, 0.953, 0.284, 0.16, 0.17],
    ready = [1, ...rest.slice(1)];
  // Normalised action phase, hand xyz, chest rotation, tool bank.
  // prettier-ignore
  const paths = [
    [rest,[.24,.24,1.22,.446,.61,-1.04],[.5,-.039,1.18,.746,-.058,.06],[.72,-.626,1.091,.47,-.72,1.29],ready],
    [rest,[.24,.173,.914,.389,.578,-1.13],[.5,-.017,1.17,.735,.03,-.47],[.74,-.46,1.662,.474,-.54,.98],ready],
    [rest,[.128,-.114,1.39,.535,.29,-.51],[.24,.145,1.775,.443,.483,-.68],
      [.5,-.036,1.218,.755,-.076,.01],[.74,-.577,.786,.51,-.65,1.38],ready],
  ];
  const wrist = rig.joint('handR');
  const anchor = new T.Quaternion();
  const axis = grip.orientation.clone().invert();
  const forearm = rig.joint('forearmR');
  const direction = new T.Vector3(),
    elbow = new T.Vector3(),
    aim = new T.Vector3();
  const across = new T.Vector3(),
    sideAxis = new T.Vector3();
  const basis = new T.Matrix4();
  const forward = new T.Vector3(0, 0, 1);
  const mount = new T.Quaternion();
  function pose(take: number, t: number) {
    const attack = take < 3;
    const fatal = take === 5;
    const age = t - 0.28;
    const { kick, lag, side, catchStep } = reaction(
      attack || age < 0 ? undefined : { age, side: take === 3 ? -1 : 1, fatal },
    );
    const down = fatal ? ease(age, 0.07, end * 0.81) : 0;
    const list = paths[attack ? take : 0]!;
    const ms = age * 1000;
    curve(timing, ms, beat);
    const phase = beat[1]!;
    curve(list, attack ? phase : 0, keys);
    const active = attack ? arc(phase, 0, 0.33, 0.67, 1) : 0;
    const charge = attack ? arc(phase, 0, 0.27, 0.31, 0.58) : 0;
    const through = attack ? arc(phase, 0.244, 0.494, 0.643, 0.943) : 0;
    const pitch =
      (0.131 + (take === 2 ? 0.201 : 0)) * through +
      (take === 1 ? 0.16 : 0) * charge -
      0.35 * kick +
      0.166 * catchStep;
    const twist = (attack ? keys[4]! : 0) - 0.36 * side * lag;
    const weight = 0.092 * active + 0.07 * kick + 0.083 * catchStep + 0.57 * down;
    lamp.pin();
    for (const leg of legs) leg.pin();
    rig.move(
      'pelvis',
      0.056 * charge - 0.064 * through + 0.076 * side * lag + 0.098 * down,
      -weight,
      0.137 * through - 0.059 * charge - 0.109 * kick - 0.13 * down,
    );
    rig.turn('pelvis', 0.16 * pitch, 0.32 * twist, -0.091 * side * lag - 0.19 * down);
    rig.turn('spine', 0.45 * pitch + 0.27 * down, 0.26 * twist, -0.12 * side * kick - 0.17 * down);
    rig.turn('ribs', 0.32 * pitch + 0.23 * down, 0.23 * twist, -0.087 * side * lag - 0.18 * down);
    rig.turn('chest', 0.23 * pitch + 0.34 * down, 0.19 * twist, -0.073 * side * lag);
    rig.turn(
      'head',
      -0.57 * pitch - 0.21 * lag + 0.37 * down,
      -0.72 * twist - 0.31 * side * lag,
      0.128 * side * catchStep,
    );
    for (const [i, leg] of legs.entries()) {
      const s = i ? -1 : 1;
      const step = attack && !i ? arc(phase, 0.016, 0.41, 0.72, 0.988) : 0;
      const lift =
        attack && !i ? arc(phase, 0.016, 0.165, 0.194, 0.37) + arc(phase, 0.713, 0.824, 0.848, 0.984) : 0;
      leg.goal.z += 0.186 * step - 0.214 * s * down;
      leg.goal.y += 0.065 * lift;
      leg.goal.x += s * (0.063 * step + 0.096 * down);
      leg.pole.set(s * (0.219 + 0.57 * down), 0, 1);
      leg.solve(1, true);
      rig.turn('skirtfront' + (i ? 'R' : 'L'), -0.48 * step - 0.82 * down, 0, s * 0.123 * down);
      rig.turn('skirtback' + (i ? 'R' : 'L'), 0.13 * step + 0.85 * down, 0, s * 0.21 * down);
    }
    guard.goal.set(
      0.371 + 0.245 * active + 0.14 * lag,
      1.096 + 0.143 * charge + 0.204 * kick - 0.665 * down,
      0.314 - 0.231 * through + 0.166 * lag + 0.18 * down,
    );
    guard.pole.set(0.97, -0.33, -1.28);
    guard.solve(0.45 + 0.55 * Math.max(active, kick, down));
    lamp.swing(
      0.18 * charge - 0.214 * through + 0.31 * lag - 0.57 * down,
      0.27 * twist,
      0.081 * active - 0.24 * side * kick + 0.44 * down,
    );
    if (attack) {
      arm.goal.set(keys[1]!, keys[2]!, keys[3]!);
      arm.pole.set(-1, -0.49, -0.71);
      arm.solve();
      grip.close();
      // Allow wrist deviation but keep the knuckles in front of the cuff.
      // Fixing the entire hand to a world-space rotation breaks the wrist
      // whenever the elbow has to cross the chest.
      wrist.position(direction);
      forearm.position(elbow);
      direction.sub(elbow).normalize();
      const roll = keys[5]! * 0.83;
      // Carry the grip frame along the forearm. Projecting a fixed aim
      // onto a vertical forearm loses the roll axis at the top of a swing.
      aim
        .set(-Math.sin(roll), Math.cos(roll), 0)
        .applyQuaternion(mount.setFromUnitVectors(forward, direction));
      across.crossVectors(aim, direction).normalize();
      const bend = -0.19 + 0.23 * active + 0.39 * through;
      aim
        .crossVectors(direction, across)
        .multiplyScalar(Math.sqrt(1 - bend * bend))
        .addScaledVector(direction, bend);
      sideAxis.crossVectors(aim, across);
      mount.setFromRotationMatrix(basis.makeBasis(sideAxis, aim, across));
      // The wrist and the prop share a local parent. No independently animated item in world space.
      rig.edit(wrist).quaternion.copy(wrist.parentRotation(anchor).invert()).multiply(mount).multiply(axis);
    } else {
      arm.goal.set(
        -0.329 - 0.189 * lag,
        1.02 + 0.334 * lag - 0.792 * down,
        0.341 + 0.149 * lag + 0.158 * down,
      );
      arm.pole.set(-1, -0.19, -0.36);
      arm.solve(Math.max(lag, down));
    }
  }
  return { pose, socket: grip.socket, orientation: grip.orientation };
}
// The source file stays an archive. Compose new tracks on a private copy only
// when the dressed keeper is inspected. Nothing is written to an actor template.
export function prepareKeeperTakes(entry: Exhibit, asset: Asset) {
  const target = entry.motion?.root;
  if (!target?.getObjectByName('handR')) return;
  const root = clone(asset.root);
  const layer = keeperAccents(root);
  const drill = practice(layer.rig);
  const bar = new T.Group();
  bar.name = 'PracticeGrip';
  bar.visible = false;
  bar.position.copy(drill.socket);
  bar.quaternion.copy(drill.orientation);
  const handle = new T.Group();
  handle.scale.set(0.237, 0.341, 0.237);
  handle.position.x = 0.08 * handle.scale.x;
  bar.add(handle);
  carriedBar(handle, rainSkin(14))(item.id);
  target.getObjectByName('handR')!.add(bar);
  const bones = root.getObjectsByProperty('isBone', true);
  const idle = T.AnimationClip.findByName(asset.clips, '持灯待机')!;

  function bake(clip: T.AnimationClip, take = -1) {
    const mixer = new T.AnimationMixer(root);
    const source = mixer.clipAction(clip).play();
    source.paused = true;
    source.setLoop(T.LoopOnce, 0);
    source.clampWhenFinished = true;
    const start = Math.min(...clip.tracks.map((track) => track.times[0]!));
    const base = clip.duration - start;
    const drillTime = take < 3 ? swing + 0.56 : take < 5 ? 1.09 : 0.28 + end;
    const duration = take < 0 ? base : drillTime;
    const count = Math.round(duration * (take < 0 ? 30 : 60));
    const times = new Float32Array(count + 1);
    const tracks = bones.map((bone) => ({
      bone,
      position: new Float32Array(times.length * 3),
      rotation: new Float32Array(times.length * 4),
    }));
    for (let i = 0; i <= count; i++) {
      const u = i / count,
        t = u * duration;
      times[i] = t;
      layer.restore();
      source.time = start + (take < 0 ? u * base : Math.min(base, t));
      mixer.update(0);
      if (take < 0) layer.pose(studioBeat(clip.name, u));
      else {
        drill.pose(take, t);
        layer.plant();
      }
      for (const { bone, position, rotation } of tracks) {
        bone.position.toArray(position, i * 3);
        bone.quaternion.toArray(rotation, i * 4);
      }
    }
    layer.restore();
    mixer.stopAllAction();
    mixer.uncacheRoot(root);
    const baked: T.KeyframeTrack[] = [];
    for (const { bone, position, rotation } of tracks) {
      baked.push(new T.VectorKeyframeTrack(bone.name + '.position', times, position));
      baked.push(new T.QuaternionKeyframeTrack(bone.name + '.quaternion', times, rotation));
    }
    baked.push(new T.BooleanKeyframeTrack('PracticeGrip.visible', [0], [take >= 0 && take < 3]));
    const name = take < 0 ? clip.name : '全身演练 · ' + exercises[take];
    return new T.AnimationClip(name, duration, baked);
  }

  const first = bake(idle);
  const mixer = new T.AnimationMixer(target);
  mixer.clipAction(first).play();
  entry.tick = (t) => mixer.setTime(t);
  let clips: T.AnimationClip[] | undefined;
  entry.motion = {
    root: target,
    get clips() {
      return (clips ??= [
        ...asset.clips.map((c) => (c === idle ? first : bake(c))),
        ...exercises.map((_, i) => bake(idle, i)),
      ]);
    },
  };
}
