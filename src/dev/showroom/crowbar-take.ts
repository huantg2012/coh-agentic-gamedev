import * as T from 'three';
import { curve } from '@/systems/motion/phrasing';
import type { gripController } from './grip/controller';
import { mm } from './grip/contact';
import type { StrokeTransition } from './hammer-stroke';
import type { Stroke } from './stroke-sequence';
import { crowbarCombo, crowbarDrafts } from './crowbar-combo';
import { demonstratedCombo, demonstratedStrokes } from './crowbar-demonstration';
import { fitWindup, windupCombo, windupStrokes } from './crowbar-windup';
import { clubHeads, type ClubHead } from './club-heads';
import { impactMotion } from './club-impact';

// This target centre is common to the three independently posed strokes.
// Points below are fixed vertices in the mounted bar frame (after the
// non-uniform first-person scale). No per-frame nearest-point sliding.
const originalTarget = new T.Vector3(0, -45, -914).multiplyScalar(mm);
const closerTarget = new T.Vector3(0, -34, -841).multiplyScalar(mm);

type Grip = ReturnType<typeof gripController>;
type Edition = 'original' | 'demonstration' | 'windup' | 'impact';

export function crowbarTake(grip: Grip, bar: T.Object3D, lamp: T.Object3D, edition: Edition = 'impact') {
  return sweepTake(grip, bar, lamp, edition);
}

export function clubTake(grip: Grip, bar: T.Object3D, lamp: T.Object3D, id: string, edition: 'impact' | 'windup' = 'impact') {
  if (id === 'crowbar') return crowbarTake(grip, bar, lamp, edition);
  const head = clubHeads[id];
  if (!head) throw Error('没有棍类触点配置 ' + id);
  return sweepTake(grip, bar, lamp, edition, head);
}

function sweepTake(grip: Grip, bar: T.Object3D, lamp: T.Object3D, edition: Edition, head?: ClubHead) {
  function bind(label: string, detail: string, x: number, y: number, z: number) {
    const p = new T.Vector3(x, y, z);
    return { label, detail, position: () => bar.localToWorld(p.clone()) };
  }
  function mounted({ label, vertex, point }: ClubHead['points'][Stroke]) {
    return bind(label, '跟踪' + label + '首先触靶的部位，模型顶点 ' + vertex + '。', ...point);
  }
  const original = edition === 'original';
  const target = head ? new T.Vector3(...head.targetMm).multiplyScalar(mm) : original ? originalTarget : closerTarget;
  const fitted = head && fitWindup(head);
  const source = fitted?.clips ?? (original ? crowbarDrafts : edition === 'demonstration' ? demonstratedStrokes : windupStrokes);
  const sequence = fitted?.combo ?? (original ? crowbarCombo : edition === 'demonstration' ? demonstratedCombo : windupCombo);
  const impact = edition === 'impact' ? impactMotion(source, sequence, head?.backhandTurn) : undefined;
  const clips = impact?.clips ?? source;
  const combo = impact?.combo ?? sequence;
  const finish: 'sweep' | 'drop' = original ? 'sweep' : 'drop';
  const points = head ? {
    7: mounted(head.points[7]), 8: mounted(head.points[8]), 6: mounted(head.points[6]),
  } : original ? {
    7: bind('弯头外棱', '跟踪斜扫时最先触靶的外棱，模型顶点 11439。', -.15032982, 1.36761677, -.03924452),
    8: bind('弯头反侧', '跟踪回扫时弯头另一侧的实心棱边，模型顶点 12169。', -.18180658, 1.36059713, .02894838),
    6: bind('弯背', '跟踪沉肩长扫时先触靶的弯背，模型顶点 12994。', -.15620637, 1.3836149, -.02463316),
  } : {
    7: bind('弯头外侧', '拳在左下，弯头外侧接触靶面。跟踪模型顶点 12896。', .01657759, 1.2667886, -.02052711),
    8: bind('弯钩叉尖', '手背朝向镜头，跟踪左侧先接触的那根叉尖，模型顶点 13382。', -.27167071, 1.21075356, -.0497294),
    6: bind('弯头背棱', '拳头向下越过靶面，跟踪竖杆上方的钢棱，模型顶点 11022。', .0122524, 1.26416779, -.02576416),
  };
  const { R, L } = grip;
  const cage = lamp.getObjectByName('Cage')!;
  const cameraAxis = new T.Vector3(0, 0, 1);
  const angles = new T.Euler(0, 0, 0, 'YXZ');
  const wrist = new T.Vector3(), bail = new T.Vector3(), through = new Float64Array(13);
  const arm = new Float64Array(13), light = new Float64Array(7), load = new Float64Array(6);
  const leftArm = new Float64Array(13), leftLoad = new Float64Array(6);
  const rad = Math.PI / 180, radius = .823;
  const upper = R.arm.rig.userData.upper_mm * mm, lower = R.arm.rig.userData.elbow_mm * mm;

  function sample(version: Stroke, ms: number, hit: boolean, transition?: StrokeTransition) {
    const clip = source[version];
    const drive = impact?.clips[version];
    const time = drive?.lamp(ms) ?? ms;
    if (!transition) {
      clips[version].poseAt(ms, hit, arm);
      curve(clip.brace, time, light);
      clip.fingers(drive?.clock(ms, hit) ?? ms, hit, load);
      if (drive) {
        clip.fingers(time, hit, leftLoad);
        for (let i = 3; i <= 5; i++) load[i] = leftLoad[i]!;
      }
    }
    const pose = transition?.pose ?? arm;
    const [, turn, rise, lean, lift, sweep, fold, cross, bank, side, bend, tilt, roll] = pose;
    const yaw = (turn! + sweep!) * rad;
    R.s.set(radius * Math.cos(turn! * rad), -.758 + rise! * mm, .074 - radius * Math.sin(turn! * rad) - lean! * mm);
    R.e.set(0, 0, -upper).applyEuler(angles.set(lift! * rad, yaw, 0)).add(R.s);
    // Rotate the forearm before applying wrist deviation and palm inclination.
    // Rolling the crook in the grip is independent of turning the palm.
    bar.position.set(0, 0, 0);
    const rollIn = transition && drive ? drive.turn(ms) : 0;
    bar.quaternion.setFromEuler(angles.set((lift! + fold!) * rad, yaw + cross! * rad, (bank! + rollIn) * rad));
    wrist.set(0, 0, -lower).applyQuaternion(bar.quaternion).add(R.e);
    bar.rotateY(side! * rad);
    bar.rotateX((bend! - tilt!) * rad);
    bar.rotateY(-roll! * rad);

    // The opposite shoulder keeps turning through a planted right hand.
    // Rejoin the shorter follow-through before the next combination cut.
    const settle = clip.contact + clip.hold + 60;
    let counter = drive && !transition ? clip.poseAt(time, hit, leftArm) : pose;
    if (!transition && hit && time >= clip.contact && time < settle) {
      const caught = counter;
      counter = clip.swing(time, through);
      const weight = T.MathUtils.smootherstep(time, clip.contact, settle);
      for (let j = 1; j <= 3; j++) counter[j] = T.MathUtils.lerp(counter[j]!, caught[j]!, weight);
    }
    const chest = counter[1]! * rad;
    L.s.set(-radius * Math.cos(chest), -.758 - counter[2]! * mm * .4, .074 + radius * Math.sin(chest) - counter[3]! * mm);
    const [, x, y, z, swing, bankLeft, pitch] = transition?.brace ?? light;
    lamp.position.add(bail.set(x!, y!, z!));
    lamp.rotateOnWorldAxis(cameraAxis, bankLeft! * rad);
    lamp.rotateX(pitch! * rad);
    cage.rotation.x += swing! - pitch! * rad;
    // Let the elbow follow the retreating bail so the left wrist can
    // stay in line as the fist pulls the lamp behind the returning bar.
    L.e.set(-1.8 + x!, -1.11 + y!, -.85 + z! * .7);
    grip.sweep(wrist, tilt!, roll!, transition?.pressure ?? load);
  }
  return { points, sample, target, clips, combo, finish, edition };
}
