import * as T from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { type Foundry, group } from './forge';
import { keeper, packIndicators } from './keeper';
import { keeperPlayback } from './keeper-playback';
import { dressKeeper } from '../outfit/dressing';
import { keeperDirection } from './keeper-motion';
import { benchCarry } from './bench-rest';

export const keeperAsset = 'haven/keeper-v3.glb';

// Share one immutable skin and its decoded textures across trips to the pump house.
// Each visit gets its own skeleton, action clock, prop mount and light anchor.
let template: GLTF | undefined;
let loading: Promise<void> | undefined;

/** The grove borrows the decoded asset and animates a separate skeleton. */
export function keeperMotionSource() {
  return template;
}
export function prepareKeeper() {
  return (loading ??= loadKeeper().catch((error) => {
    // Let a later grove entry retry an interrupted transfer. A missing
    // file or invalid rig should not be fetched again for every trip.
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || error instanceof TypeError)
      loading = undefined;
    console.warn('守灯人 V3 未载入，使用备用角色', error);
  }));
}

async function loadKeeper() {
  const response = await fetch(import.meta.env.BASE_URL + keeperAsset, {
    // New clips ship at the same URL. Revalidate the cached GLB once at boot.
    cache: 'no-cache',
    // The 16 MiB skin competes with the title art and audio on cold boot.
    priority: 'high',
    signal: AbortSignal.timeout(45_000),
  });
  if (!response.ok) throw new Error('GLB HTTP ' + response.status);
  const asset = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '');
  if (!asset.scene.getObjectByName('Wick') || !asset.scene.getObjectByName('chest'))
    throw new Error('守灯人缺少灯芯或胸椎节点');
  template = asset;
}

function dressedKeeper(scene: T.Scene, f: Foundry, asset: GLTF) {
  const model = clone(asset.scene);
  const wick = model.getObjectByName('Wick')!;
  const chest = model.getObjectByName('chest')!;
  const playback = keeperPlayback(model, asset.animations, 'haven');
  const skeletons = new Set<T.Skeleton>();
  const textures = new Set<T.Texture>();
  model.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    o.frustumCulled = false;
    o.castShadow = !o.material.transparent;
    o.receiveShadow = true;
    if (o instanceof T.SkinnedMesh) skeletons.add(o.skeleton);
    for (const map of Object.values(o.material)) if (map instanceof T.Texture) textures.add(map);
  });
  wick.visible = false; // The world already lights the moving wick.
  // Match pressure_pack() in tools/keeper/portrait.py. The GLB converts
  // Blender (x,y,z) mm to (x,z,-y) m and lifts the rig by 35 mm at the soles.
  const pack = group(model, 0, 1.234 + 0.035, -0.214);
  pack.rotation.x = Math.atan(0.093);
  chest.attach(pack);
  const indicators = packIndicators(pack, f, 'reservoir');
  // Keep the visibility switch owned by Haven separate from the simple
  // fallback. While a model streams in, only the latter is replaced.
  const visibility = group(pack);
  visibility.add(indicators.tool);
  const root = group(scene);
  root.add(model);
  const movement = keeperDirection(root, playback.pose);
  if (!movement) throw new Error('守灯人缺少动作骨架');
  const appearance = dressKeeper(model, { fallback: indicators.tool });
  const settleCarry = benchCarry(appearance.sling);
  const unfollow = appearance.follow();
  return {
    root,
    wick,
    ...indicators,
    tool: visibility,
    version: 'v3',
    pose(t: number, dt: number, travel: number, seatPhase: number) {
      appearance.pose(t, dt > 0 ? travel / dt : 0);
      const gait = movement.update(t, dt, travel, seatPhase);
      settleCarry();
      return gait;
    },
    dispose() {
      unfollow();
      appearance.dispose();
      playback.dispose();
      skeletons.forEach((skeleton) => skeleton.dispose());
      // Free GPU resources but retain decoded images in the template.
      textures.forEach((texture) => texture.dispose());
    },
  };
}

export function havenKeeper(scene: T.Scene, f: Foundry) {
  if (template) {
    try {
      return dressedKeeper(scene, f, template);
    } catch (error) {
      console.warn('守灯人 V3 绑定失败，使用备用角色', error);
    }
  }
  const actor = keeper(scene, f);
  return {
    ...actor,
    wick: group(actor.lantern, 0, -0.21, 0),
    version: 'fallback',
    dispose() {}, // Haven disposes the procedural geometry and materials.
  };
}
