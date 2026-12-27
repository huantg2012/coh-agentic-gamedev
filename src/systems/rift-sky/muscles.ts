import * as T from 'three';
import type { TitanRules } from '@/generation/world-study/field-pressure';
import { stride, swim, weight } from './passage';

const { cos, sin } = Math;
const rad = Math.PI / 180;
const sides = [-1, 1] as const;
type Drive = (name: string, x: number, y: number, z: number, influence: number) => void;

// Blend against the Blender actions in anatomical axes. Rest orientations
// differ on each side. A hinge rotates about its own parent-space pivot,
// never about the centre of the mesh. No positions or scales are retargeted.
export function muscles(body: T.Object3D, kind: TitanRules['kind']) {
  body.updateMatrixWorld(true);
  const bones = new Map<
    string,
    {
      node: T.Bone;
      inverse: T.Quaternion;
      bind: T.Quaternion;
      clip: T.Quaternion;
    }
  >();
  body.traverse((node) => {
    if (!(node instanceof T.Bone)) return;
    bones.set(node.name, {
      node,
      inverse: node.parent!.getWorldQuaternion(new T.Quaternion()).invert(),
      bind: node.getWorldQuaternion(new T.Quaternion()),
      clip: node.quaternion.clone(),
    });
  });
  const euler = new T.Euler(),
    target = new T.Quaternion();
  const drive: Drive = (name, x, y, z, influence) => {
    const { node, inverse, bind } = bones.get(name)!;
    target
      .setFromEuler(euler.set(x * rad, y * rad, z * rad))
      .premultiply(inverse)
      .multiply(bind);
    node.quaternion.slerp(target, influence);
  };
  const pose = kind === 'whale' ? whale : kind === 'stag' ? stag : kiln;
  return {
    // AnimationMixer elides unchanged tracks, e.g. during a pause. Start
    // every visit with its last unmodified result to avoid accumulating bends.
    restore() {
      for (const { node, clip } of bones.values()) node.quaternion.copy(clip);
    },
    apply(t: number, attacking: boolean, reduced: boolean) {
      for (const { node, clip } of bones.values()) clip.copy(node.quaternion);
      pose(drive, t, attacking, reduced ? 0.38 : 1);
    },
  };
}

function whale(drive: Drive, t: number, attack: boolean, gain: number) {
  const p = swim(t, attack);
  const load = attack ? weight(t, -2.06, -0.54, -0.41, 0.04) : 0;
  const lift = attack ? weight(t, -2.31, -0.77, -0.12, 0.96) : 0;
  const beat = attack ? weight(t, -0.34, 0.02, 0.11, 1.12) : 0;
  const tip = attack ? weight(t, -0.24, 0.103, 0.17, 1.34) : 0;
  const turn = attack ? weight(t, 0.42, 1.74, 2.46, 3.98) : weight(t, 4.42, 7.03, 8.15, 10.72);
  const kick = gain * (1 - (attack ? weight(t, -1.84, -0.53, 0.31, 1.14) : 0));
  // A vertical travelling wave with the flukes trailing the peduncle.
  // Bank into the turn before the long tail follows the head around.
  drive('Root', 2.9 * load - 3.8 * beat, 1.3 * sin(p * 0.5), -2.8 * turn * gain, 0.77);
  drive(
    'Peduncle',
    14.5 * kick * sin(p) + 15 * load - 30 * beat,
    gain * (4 * sin(p * 0.5) - 8.2 * turn),
    3 * gain * cos(p - 0.2),
    0.97,
  );
  drive(
    'Tail',
    18 * kick * sin(p - 0.91) + 15 * load - 30 * (0.52 * beat + 0.48 * tip),
    gain * (3.8 * sin(p * 0.5 - 0.9) - 7.5 * turn),
    2.7 * gain * cos(p - 1.1),
    0.97,
  );
  drive(
    'Flukes',
    19 * kick * sin(p - 1.91) + 9 * lift - 24 * tip,
    gain * 3 * cos(p * 0.5),
    gain * (8 * sin(p - 1.52) + 6 * turn),
    0.96,
  );
  drive('Jaw', 1.7 + 1.5 * gain * cos(p - 0.5) + 13 * lift + 2.4 * beat, 0, 0, 0.8);
  for (const s of sides) {
    const side = s === 1 ? 'L' : 'R';
    const bank = s * turn * gain;
    const fin = p * 0.77 + 0.28 * s;
    drive(
      'Shoulder' + side,
      4 + 7 * gain * sin(fin) + 2 * lift - 7 * beat - 8 * bank,
      -s * (4 + 5 * lift + 2 * bank),
      s * (9 + 8 * gain * cos(fin) + 19 * lift + 8 * bank),
      0.92,
    );
    drive(
      'Flipper' + side,
      gain * 9 * sin(fin - 1.14) - 5 * tip - 5 * bank,
      0,
      s * (7 + gain * 9 * cos(fin - 0.94) + 10 * lift - 7 * tip),
      0.88,
    );
  }
  // The rigging and net carry on moving after the hull has reversed.
  drive('Trawl', gain * (8 * sin(p - 1.54) + 17 * tip), 0, 9 * gain * turn, 0.78);
  drive('TrawlRear', gain * (9 * sin(p - 2.39) + 20 * tip), 0, 13 * gain * turn, 0.78);
}

function stag(drive: Drive, t: number, attack: boolean, gain: number) {
  const p = stride(t, attack);
  const load = attack ? weight(t, -1.89, -0.46, -0.36, -0.02) : 0;
  const bow = attack ? weight(t, -0.34, 0.016, 0.16, 0.91) : 0;
  const drag = attack ? weight(t, -0.21, 0.122, 0.22, 1.18) : 0;
  const leap = attack ? weight(t, 0.71, 1.65, 2.31, 3.5) : weight(t, 6.6, 7.39, 7.95, 9.55);
  const gait = gain * (1 - (attack ? weight(t, -1.87, -0.59, 0.29, 1.37) : 0));
  const look = gain * (7 * cos(p * 0.43) + 13 * leap);
  drive('Neck', 5 * gait * sin(p - 0.42) - 13 * load + 15 * bow - 6 * leap, look, 0, 0.88);
  drive('Visor', 3 * gait * sin(p - 1.24) - 9 * load + 10 * drag, 0.42 * look, 3 * gait * cos(p), 0.86);
  drive('Crown', 10 * load - 12 * drag, -0.36 * look, 0, 0.89);
  drive('Crest', 3 * gait * sin(p - 1.82) + 5 * load - 7 * drag, -0.42 * look, 0, 0.82);
  drive('Spine', -5 * gait * cos(p) + 8 * load - 9 * bow, -0.56 * look, 0, 0.81);
  drive('Spire', -7 * gait * cos(p - 0.91) + 6 * load, -0.47 * look, 0, 0.82);
  drive('Beard', gain * (8 * sin(p - 1.68) - 19 * drag), 0, 0.66 * look, 0.8);
  for (const s of sides) {
    const side = s === 1 ? 'L' : 'R';
    const step = p + s * 1.23;
    const reach = 0.5 + 0.5 * sin(step);
    const fold = attack ? weight(t, -1.72 + s * 0.24, -0.57 + s * 0.11, -0.34 + s * 0.064, 0.05) : 0;
    drive(
      'Upper' + side,
      -22 * fold + 13 * bow - gait * 18 * sin(step) - leap * (11 + s * 6),
      -s * (3 + 4 * fold),
      0,
      0.94,
    );
    drive('Pastern' + side, 26 * fold - 17 * drag + gait * 19 * reach + 19 * leap, 0, 0, 0.93);
    drive('Hoof' + side, -18 * drag + gait * 12 * cos(step - 0.71) + 14 * leap, 0, 0, 0.86);
    drive('Tassel' + side, gain * (11 * cos(step - 1.4) - 21 * drag), 0, 0.9 * look, 0.83);
  }
}

function kiln(drive: Drive, t: number, attack: boolean, gain: number) {
  const load = attack ? weight(t, -2.48, -0.6, 1.28, 2.32) : 0;
  const lift = attack ? weight(t, 2.54, 3.55, 4.6, 6.32) : weight(t, 6.46, 7.73, 9.25, 11.17);
  const sway = gain * (1 - load);
  // The first two strokes alternate the load, the last one spends it.
  // Wheels start winding before the forearms. Release the fingers last.
  for (const s of sides) {
    const side = s === 1 ? 'L' : 'R';
    const p = t * 1.42 + 0.84 * s;
    let axle = 0,
      arm = 0,
      hand = 0;
    if (attack) {
      for (let j = 0; j < 3; j++) {
        const u = t - j * 0.64;
        const stroke = j === 2 ? 1.06 : (j === 0) === (s === 1) ? 1 : -0.09;
        axle += stroke * weight(u, -0.32, -0.091, -0.02, 0.35);
        arm += stroke * weight(u, -0.26, -0.012, 0.069, 0.506);
        hand += stroke * weight(u, -0.18, 0.061, 0.127, 0.53);
      }
    }
    drive('Flywheel' + side, 28 * sway * sin(p) + 94 * load - 68 * axle + 35 * lift, 0, 0, 0.95);
    drive(
      'Bicep' + side,
      13 * sway * sin(p - 0.58) - 37 * load + 38 * arm + 9 * lift,
      0,
      s * (12 * load - 6 * arm),
      0.92,
    );
    drive('Forearm' + side, 12 * sway * sin(p - 1.13) - 17 * load + 18 * hand - 5 * lift, 0, 0, 0.9);
    drive('Palm' + side, 11 * sway * sin(p - 1.86) + 22 * load - 32 * hand, s * 5 * cos(p), 0, 0.92);
    drive('Door' + side, 0, s * (5 * sway * cos(p) + 59 * load - 22 * axle), 0, 0.87);
    for (let i = 0; i < 4; i++) {
      const opposed = i === 3 ? -s : s;
      const curl = cos(p - 0.37 * i);
      drive(
        'Digit' + i + side,
        7 * sway * curl + 9 * load - 14 * hand,
        0,
        opposed * (16 * load - 20 * hand),
        0.74,
      );
      drive(
        'Tip' + i + side,
        5 * sway * curl + 13 * hand,
        0,
        opposed * (6 * sway * sin(p - 0.4 * i) - 18 * hand),
        0.72,
      );
    }
  }
}
