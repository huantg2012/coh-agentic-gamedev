import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { RiftPresentationView } from '@/dev/spatial-study/stage/bridge';
import { dressKeeper } from '../outfit/dressing';
import { fitKeeperGrip } from './keeper-gear';
import { keeperMotionSource } from '../haven/keeper-model';
import { keeperPlayback } from '../haven/keeper-playback';
import { keeperCombat } from '../motion/keeper-combat';
import { Rig } from '../motion/rig';
import type { Hands } from './equipment';
import { keeperEyeHeight } from './contact-effects';
import { playerResponse } from './hand-motion';

/** A second skeleton for the existing sunlight pass. Never draw a second
 * set of hands into the main camera, the fog depth, or the near-view pass. */
export function keeperShadow(scene: T.Scene, hands: Hands, sunlight: T.Frustum, asset = keeperMotionSource()) {
  if (!asset) return;
  const root = new T.Group();
  root.name = 'keeper-shadow';
  const scale = keeperEyeHeight / 1.62;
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
  held.add(handle, fallback);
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
    if (!(node instanceof T.Mesh)) return;
    if (node instanceof T.SkinnedMesh) {
      skeletons.add(node.skeleton);
      if (trim.has(node.material.name)) node.visible = false;
    }
    shadowOnly(node);
  });
  const appearance = dressKeeper(model, { configureMesh: shadowOnly, held: handle, fallback });
  const unfollow = appearance.follow();
  scene.add(root);

  let previousMs: number | undefined;
  const grip = { x: 0, y: 0, z: 0, twist: 0, roll: 0 };
  function update(frame: RiftPresentationView, death = 0) {
    const { position, facing, velocity } = frame.player;
    const { hand, carrying, active, counter, roll, reach } = hands.bodyMotion;
    const { age, direction, drop } = playerResponse(frame, death);
    const dt = previousMs === undefined ? 0 : T.MathUtils.clamp((frame.elapsedMs - previousMs) / 1000, 0, 0.1);
    previousMs = frame.elapsedMs;
    const distance = dt > 0 && !death ? Math.hypot(position.x - root.position.x, position.y - root.position.z) / scale : 0;
    root.position.set(position.x, 0, position.y);
    root.rotation.y = Math.PI / 2 - facing;

    rig.restore();
    playback.pose(frame.elapsedMs * 0.001, dt, distance, 0);
    held.visible = carrying;
    appearance.pose(frame.elapsedMs * .001, dt > 0 ? distance / dt : 0);
    // Convert the exaggerated close-camera reach into a metre-scale arm
    // target. The counterweight and travel use the same held frame as the
    // contact test, even when the next stroke starts at a different speed.
    const through = active * T.MathUtils.smoothstep(-hand.z, 1.85, 2.42);
    const charge = active - through;
    const plant = 1 - T.MathUtils.smoothstep(Math.hypot(velocity.x, velocity.y), 0, 42);
    grip.x = -0.29 - (hand.x - 0.74) * 0.56;
    grip.y = 0.96 + (hand.y + 0.56) * 0.43 + active * 0.33;
    grip.z = 0.29 + (-hand.z - 2.01) * 0.42 + active * 0.23 + through * 0.09;
    grip.roll = (roll - 0.396) * 1.63;
    grip.twist = -1.36 * counter;
    body.pose({
      gripPose: carrying ? grip : undefined,
      active,
      charge,
      through,
      step: active * plant,
      lift: 4 * active * (1 - active) * plant,
      lean: through * (frame.player.attack.stroke?.id === 'drop' ? 0.332 : 0.131),
      down: drop,
      reach,
      response: age < 0.5 || death ? { age, side: direction, fatal: death > 0 } : undefined,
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
