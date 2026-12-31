import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { dressKeeper } from '../outfit/dressing';
import { fitKeeperGrip, keeperAction } from '../arsenal/choreography';
import { keeperMotionSource } from '../haven/keeper-model';
import { keeperPlayback } from '../haven/keeper-playback';
import { keeperCombat } from '../motion/keeper-combat';
import { Rig } from '../motion/rig';
import type { Hands } from './equipment';
import { riftUnitsPerMetre } from '@/config/rift-distance';
import { playerResponse } from './hand-motion';

/** A second skeleton for the existing sunlight pass. Never draw a second
 * set of hands into the main camera, the fog depth, or the near-view pass. */
export function keeperShadow(scene: T.Scene, hands: Hands, sunlight: T.Frustum, asset = keeperMotionSource()) {
  if (!asset) return;
  const root = new T.Group();
  root.name = 'keeper-shadow';
  const scale = riftUnitsPerMetre;
  root.scale.setScalar(scale);
  const model = clone(asset.scene);
  root.add(model);
  const rig = new Rig(model);
  const body = keeperCombat(rig);
  const playback = keeperPlayback(model, asset.animations);
  const held = new T.Group();
  held.name = 'keeper-shadow-grip';
  held.position.copy(body.socket);
  held.quaternion.copy(body.orientation);
  const handle = fitKeeperGrip(new T.Group());
  const fallback = hands.cloneCarriedMesh();
  held.add(handle);
  if (fallback) held.add(fallback);
  rig.joint('handR').bone.add(held);

  const skeletons = new Set<T.Skeleton>();
  const material = new T.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthFunc: T.NeverDepth,
  });
  // Three r186 calls intersectsFrustum separately for the eye and the sun.
  // The sun moves its existing frustum every frame. Accept that pass only,
  // without computing a skinned bounding sphere or submitting invisible skin.
  const inSunlight = (frustum: T.Frustum) => frustum === sunlight;
  function shadowOnly(mesh: T.Mesh) {
    mesh.material = material;
    mesh.castShadow = true;
    mesh.frustumCulled = true;
    Object.assign(mesh, { intersectsFrustum: inSunlight });
  }
  // These are all internal trim or transparent layers, below one shadow texel.
  const trim = new Set(['edge', 'thread', 'stitch', 'gold', 'glass', 'glint', 'flame', 'smoke', 'ember']);
  root.traverse((node) => {
    // The first-person lamp already lights the world. Its shadow rig must
    // not consume a second local light slot or illuminate the floor twice.
    if (node instanceof T.Light) node.visible = false;
    if (!(node instanceof T.Mesh)) return;
    if (node instanceof T.SkinnedMesh) {
      skeletons.add(node.skeleton);
      node.userData.outfitSurface = node.material.name;
      if (trim.has(node.material.name)) node.visible = false;
    }
    shadowOnly(node);
  });
  const appearance = dressKeeper(model, {
    configureMesh: shadowOnly, held: handle, fallback, heldWeapon: () => hands.weaponModelId,
  });
  const unfollow = appearance.follow();
  scene.add(root);

  let previousMs: number | undefined;
  function update(frame: RiftPresentationView, death = 0) {
    const { position, facing, velocity } = frame.player;
    const { carrying } = hands.bodyMotion;
    const { age, direction, drop } = playerResponse(frame, death);
    const dt = previousMs === undefined ? 0 : T.MathUtils.clamp((frame.elapsedMs - previousMs) / 1000, 0, 0.1);
    previousMs = frame.elapsedMs;
    const distance = dt > 0 && !death ? Math.hypot(position.x - root.position.x, position.y - root.position.z) / scale : 0;
    root.position.set(position.x, position.elevation ?? 0, position.y);
    root.rotation.y = Math.PI / 2 - facing;

    rig.restore();
    playback.pose(frame.elapsedMs * 0.001, dt, distance, 0);
    const attack = frame.player.attack;
    const use = death || attack.phase !== 'idle' || frame.search.channelId ? undefined : frame.equipment?.use;
    const action = appearance.use(use);
    held.visible = carrying || !!action;
    appearance.strike(attack);
    appearance.pose(frame.elapsedMs * .001, dt > 0 ? distance / dt : 0);
    const plant = 1 - T.MathUtils.smoothstep(Math.hypot(velocity.x, velocity.y), 0, 42);
    body.pose({
      ...(action??keeperAction(attack,hands.bodyMotion,plant,drop,frame.player.weaponDefinitionId)),
      response:age<.5||death?{age,side:direction,fatal:death>0}:undefined,
    });
  }
  function dispose() {
    // Mesh buffers and the source animations belong to the cached keeper and
    // the near hands. Disconnect before the scene's general disposal walk.
    unfollow();
    appearance.dispose();
    root.removeFromParent();
    playback.dispose();
    skeletons.forEach((skeleton) => skeleton.dispose());
    material.dispose();
  }
  return { update, dispose };
}
