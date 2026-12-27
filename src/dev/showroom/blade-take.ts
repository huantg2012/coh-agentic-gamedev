import * as T from 'three';
import { curve } from '@/systems/motion/phrasing';
import { bladeEdges } from './blade-edges';
import { bladeStrokes } from './blade-strokes';
import { mm } from './grip/contact';
import type { gripController } from './grip/controller';
import { bladeGrips } from './grip/grasp-data';
import { channels } from './grip/pose';
import type { StrokeTransition } from './hammer-stroke';
import { sweepPath, type Stroke } from './stroke-sequence';

const rad = Math.PI / 180;
type Grip = ReturnType<typeof gripController>;

// Forward kinematics. Bend the elbow in its own swivel plane first,
// rotate the forearm around its length, then add the small wrist bend.
// Neither the camera nor the contact point determines the thumb side.
function bladeArm(grip: Grip, id: string) {
  const { R } = grip;
  const upper = R.arm.rig.userData.upper_mm * mm, lower = R.arm.rig.userData.elbow_mm * mm;
  const shoulder = new T.Vector3(), elbow = new T.Vector3(), wrist = new T.Vector3();
  const u = new T.Vector3(), radial = new T.Vector3(), fore = new T.Vector3(), thumb = new T.Vector3();
  const cross = new T.Vector3(), axis = new T.Vector3(), basis = new T.Matrix4();
  const palm = new T.Quaternion(), bend = new T.Quaternion(), values = new Float64Array(channels);
  function place(frame: T.Object3D, p: Float64Array) {
    const az = p[4]! * rad, el = p[5]! * rad, flex = p[6]! * rad;
    u.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    radial.set(Math.cos(az), 0, Math.sin(az)).cross(u).applyAxisAngle(u, p[7]! * rad);
    fore.copy(u).multiplyScalar(Math.cos(flex)).addScaledVector(radial, Math.sin(flex));
    thumb.copy(radial).multiplyScalar(Math.cos(flex)).addScaledVector(u, -Math.sin(flex))
      .applyAxisAngle(fore, p[8]! * rad);
    shoulder.set(p[1]!, p[2]!, p[3]!);
    elbow.copy(shoulder).addScaledVector(u, upper);
    wrist.copy(elbow).addScaledVector(fore, lower);
    cross.crossVectors(fore, thumb);
    palm.setFromRotationMatrix(basis.makeBasis(thumb.negate(), cross, fore.negate()));
    const angle = axis.set(p[9]!, p[10]!, 0).length();
    palm.multiply(bend.setFromAxisAngle(axis.normalize(), angle * rad));
    const tilt = p[11]!;
    curve(bladeGrips[id]!, tilt, values);
    values[0] = tilt;
    values[1] = 90;
    R.carry(frame, values, wrist, palm);
  }
  return { shoulder, elbow, place };
}

export function bladeTake(grip: Grip, bar: T.Object3D, lamp: T.Object3D, id: string) {
  const blade = bladeEdges[id]!, { clips, combo } = bladeStrokes(blade);
  const { R, L } = grip, arm = bladeArm(grip, id);
  const cage = lamp.getObjectByName('Cage')!;
  const target = new T.Vector3(0, .069, -blade.depth);
  const body = new Float64Array(12), light = new Float64Array(8), load = new Float64Array(6);
  function edge(v: Stroke) {
    const point = new T.Vector3(...blade.strokes[v].point);
    return {
      label: v === 8 && blade.double ? '对侧刃' : '主刃',
      detail: v === 8 && blade.double ? '匕首另一侧刃口的首次接触点' : '刃口首次接触头靶的位置',
      position: () => bar.localToWorld(point.clone()),
    };
  }
  const points = { 7: edge(7), 8: edge(8), 6: edge(6) };

  // During the bite, carry the struck patch of leather with the blade.
  // Sample a separate rig so a seek, a loop or a practice hit can never
  // inherit the pose left by the preceding draw.
  const probe = new T.Object3D();
  function bind(v: Stroke) {
    const clip = clips[v];
    arm.place(probe, clip.poseAt(clip.contact, true, body));
    const inverse = probe.quaternion.clone().invert();
    const center = target.clone().sub(probe.position).applyQuaternion(inverse);
    return (t: number, shift: T.Vector3, rotation: T.Quaternion) => {
      arm.place(probe, clip.poseAt(clip.contact + t, true, body));
      shift.copy(center).applyQuaternion(probe.quaternion).add(probe.position).sub(target);
      rotation.copy(probe.quaternion).multiply(inverse);
    };
  }
  const cuts = { 7: bind(7), 8: bind(8), 6: bind(6), double: blade.double };

  // In practice the player can move far enough to strike with the tip
  // or the belly instead of the calibrated vertex. Bake the unobstructed
  // arc once per equip. All three joins lie outside this 90 ms window.
  function sweep(v: Stroke) {
    const clip = clips[v], side = v === 8 && blade.double ? -1 : 1;
    const edge = [new T.Vector3(...blade.strokes[v].point)];
    let last: T.Vector3 | undefined;
    for (const [x, y] of blade.edgeMm) {
      const p = new T.Vector3(x * side * mm, y * mm, 0);
      if (last) {
        const steps = Math.ceil(p.distanceTo(last) / (24 * mm));
        for (let i = 1; i < steps; i++) edge.push(last.clone().lerp(p, i / steps));
      }
      edge.push(p);
      last = p;
    }
    // At close range a 6 ms chord can cut across the chest even when
    // the heel of the heavy cut travels just outside it.
    return sweepPath(edge, t => {
      arm.place(probe, clip.poseAt(clip.contact + t, false, body));
      return probe;
    }, v === 6 ? 3 : 6);
  }

  function sample(v: Stroke, ms: number, hit: boolean, transition?: StrokeTransition) {
    if (!transition) {
      const clip = clips[v];
      clip.poseAt(ms, hit, body);
      curve(clip.brace, ms, light);
      clip.fingers(ms, hit, load);
    }
    const pose = transition?.pose ?? body;
    arm.place(bar, pose);
    R.s.copy(arm.shoulder);
    R.e.copy(arm.elbow);
    const [, x, y, z, bank, swing, height, depth] = transition?.brace ?? light;
    lamp.position.set(x!, y!, z!);
    lamp.rotation.set(.757, -.348, bank!, 'XYZ');
    cage.rotation.x = swing!;
    L.s.set(-.823, height!, depth!);
    L.e.set(x! - .47, y! - .762, z! + 1.1);
    grip.grasp(pose[11]!, 90, transition?.pressure ?? load);
  }
  return { clips, combo, sample, target, points, cuts, sweep, finish: 'cut' as const, edition: 'cut' as const };
}

export type BladeContact = ReturnType<typeof bladeTake>['cuts'];
