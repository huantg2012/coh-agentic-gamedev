import { Group, Mesh, AnimationMixer, AnimationClip, SkinnedMesh, type Object3D, type Skeleton } from 'three';
import { Rig } from '../motion/rig';
import { keeperCombat } from '../motion/keeper-combat';
import { dressKeeper } from '../outfit/dressing';
import { fittingResources } from '../outfit/assets';
import { fittingPose } from '../outfit/fitting-pose';
import { fitKeeperGrip, studioAction } from './choreography';
import type { UseGesture } from './reading';
import type { WeaponAttackPose } from '../weapon-swing';

/** The fitting room has its own carry pose. The workshop still samples its
 * original authored rest. Neither preview changes the player's actor. */
export function poseKeeper(model: Object3D, animations: AnimationClip[], fitting = false) {
  const preview = fitting ? fittingResources() : undefined;
  if (preview) model.traverse(node => {
    if (node instanceof Mesh) preview.configureMesh(node);
  });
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
  const appearance = dressKeeper(model, { held, configureMesh: preview?.configureMesh });
  const carry = fitting ? fittingPose(rig, body, socket, held) : undefined;
  function sample(time: number, attack?: WeaponAttackPose, use?: UseGesture) {
    rig.restore();
    idle.setTime(attack && !carry ? 0 : time / 1000);
    const gesture = appearance.use(use);
    if (gesture) body.pose(gesture);
    else if (carry) carry(time / 1000, attack);
    else if (attack) body.pose(studioAction(attack));
    if (!gesture) appearance.strike(attack);
    appearance.pose(time / 1000);
  }
  function dispose() {
    appearance.dispose();
    preview?.dispose();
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
  return { model, appearance, socket, sample, dispose };
}
