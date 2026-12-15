import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { GAME_CONSTANTS } from '@/config/constants';
import { WEAPON_DATA, WEAPON_ATTACK_PROFILES } from '@/generated/weapon-data';
import { carriedBar, fitKeeperGrip } from '@/systems/crystal/keeper-gear';
import { rainSkin } from '@/systems/crystal/fittings';
import { keeperCombat } from '@/systems/motion/keeper-combat';
import { keeperAccents, studioBeat } from '@/systems/haven/keeper-motion';
import { arc, curve, ease } from '@/systems/motion/phrasing';
import type { Rig } from '@/systems/motion/rig';
import type { Asset, Exhibit } from './catalog';

// Full-body reference for checking the balance of the first-person gestures.
// The same joint solver drives the keeper's moving shadow in the grove.
const item = WEAPON_DATA.crowbar_plain!;
const profile = WEAPON_ATTACK_PROFILES[item.profileId]!;
const swing = (profile.windupMs + profile.activeMs + profile.recoveryMs) / 1000;
const end = GAME_CONSTANTS.EXTRACTION.SETTLE_DELAY_MS / 1000;
const exercises = ['平扫', '低位上挑', '高位斜落', '左侧受击', '右侧受击', '倒地'];

function practice(rig: Rig) {
  const body = keeperCombat(rig);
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
  function pose(take: number, t: number) {
    const attack = take < 3;
    const fatal = take === 5;
    const age = t - 0.28;
    const down = fatal ? ease(age, 0.07, end * 0.81) : 0;
    const list = paths[attack ? take : 0]!;
    const ms = age * 1000;
    curve(timing, ms, beat);
    const phase = beat[1]!;
    curve(list, attack ? phase : 0, keys);
    const active = attack ? arc(phase, 0, 0.33, 0.67, 1) : 0;
    const charge = attack ? arc(phase, 0, 0.27, 0.31, 0.58) : 0;
    const through = attack ? arc(phase, 0.244, 0.494, 0.643, 0.943) : 0;
    body.pose({
      gripPose: attack ? { x: keys[1]!, y: keys[2]!, z: keys[3]!, twist: keys[4]!, roll: keys[5]! } : undefined,
      active,
      charge,
      through,
      lean: (0.131 + (take === 2 ? 0.201 : 0)) * through + (take === 1 ? 0.16 : 0) * charge,
      step: attack ? arc(phase, 0.016, 0.41, 0.72, 0.988) : 0,
      lift: attack ? arc(phase, 0.016, 0.165, 0.194, 0.37) + arc(phase, 0.713, 0.824, 0.848, 0.984) : 0,
      down,
      response: attack || age < 0 ? undefined : { age, side: take === 3 ? -1 : 1, fatal },
    });
  }
  return { ...body, pose };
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
  const handle = fitKeeperGrip(new T.Group());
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
  // Keep existing links to the six practice takes stable. New game gaits
  // follow them, while the raw GLB retains the Blender action order.
  const isGait = (clip: T.AnimationClip) => clip.name === '慢走' || clip.name === '跑步';
  const mixer = new T.AnimationMixer(target);
  mixer.clipAction(first).play();
  entry.tick = (t) => mixer.setTime(t);
  let clips: T.AnimationClip[] | undefined;
  entry.motion = {
    root: target,
    get clips() {
      return (clips ??= [
        ...asset.clips.filter((c) => !isGait(c)).map((c) => (c === idle ? first : bake(c))),
        ...exercises.map((_, i) => bake(idle, i)),
        ...asset.clips.filter(isGait).map((c) => bake(c)),
      ]);
    },
  };
}
