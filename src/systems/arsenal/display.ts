import { Group, AnimationMixer, AnimationClip, SkinnedMesh, type Object3D, type Skeleton } from 'three';
import { Rig } from '../motion/rig';
import { keeperCombat } from '../motion/keeper-combat';
import { dressKeeper } from '../outfit/dressing';
import { fitKeeperGrip, studioAction } from './choreography';
import type { UseGesture } from './reading';
import type { WeaponAttackPose } from '../weapon-swing';

/** Same grip, authored rest and seekable key poses as the workshop. Only the
 * cloned actor is modified. No action command can reach the player's run. */
export function poseKeeper(model: Object3D, animations: AnimationClip[]) {
  const rig = new Rig(model),
    body = keeperCombat(rig),
    socket = new Group();
  socket.position.copy(body.socket);
  socket.quaternion.copy(body.orientation);
  const held = fitKeeperGrip(new Group());
  socket.add(held);
  rig.joint('handR').bone.add(socket);
  const idle = new AnimationMixer(model);
  idle.clipAction(AnimationClip.findByName(animations, '持灯待机')!).play();
  const appearance = dressKeeper(model, { held });
  function sample(time: number, attack?: WeaponAttackPose, use?: UseGesture) {
    rig.restore();
    idle.setTime(attack ? 0 : time / 1000);
    const gesture = appearance.use(use);
    if (gesture) body.pose(gesture);
    else if (attack) body.pose(studioAction(attack));
    if (!gesture) appearance.strike(attack);
    appearance.pose(time / 1000);
  }
  function dispose() {
    appearance.dispose();
    idle.stopAllAction();
    idle.uncacheRoot(model);
    socket.removeFromParent();
    model.removeFromParent();
    const resources = new Set<Skeleton>();
    model.traverse((n) => {
      if (n instanceof SkinnedMesh) resources.add(n.skeleton);
    });
    for (const skeleton of resources) skeleton.dispose();
  }
  return { model, appearance, sample, dispose };
}
