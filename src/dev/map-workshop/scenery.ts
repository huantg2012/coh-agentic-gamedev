import * as T from 'three';
import type { RiftGenerationWire } from '@/generation/rift-generation-protocol';
import { hydrateR100MasterWorld } from '@/generation/world-study/r100-native-data';
import type { RiftWeather } from '@/generation/world-study/rift-weather';
import { raiseBasin } from '@/systems/basin/basin';
import { raiseKilns } from '@/systems/cinder/ridge';
import { growForest } from '@/systems/crystal/forest';
import { bindStructureWeather, seatFieldProps } from '@/systems/crystal/rift-structures';
import { Haze } from '@/systems/crystal/haze';
import { useLocalLights } from '@/systems/render/local-lights';
import { previewLandmarks, type PreviewEye } from './preview-landmarks';
import { compileTrial } from './trial-map';

// Only assets owned by this temporary landscape. Keep the workshop's sun,
// inspection sky, roof cutaways, rain, shadows and renderer alive.
function release(root: T.Scene) {
  root.removeFromParent();
  const geometry = new Set<T.BufferGeometry>();
  const materials = new Set<T.Material>();
  const textures = new Set<T.Texture>();
  root.traverse((object) => {
    if (object instanceof T.InstancedMesh) object.dispose();
    if (
      object instanceof T.Mesh ||
      object instanceof T.Points ||
      object instanceof T.Line ||
      object instanceof T.Sprite
    ) {
      if (!(object instanceof T.Sprite)) geometry.add(object.geometry);
      for (const m of Array.isArray(object.material) ? object.material : [object.material]) materials.add(m);
    }
  });
  for (const g of geometry) g.dispose();
  for (const m of materials) {
    for (const value of Object.values(m)) if (value instanceof T.Texture) textures.add(value);
    if (m instanceof T.ShaderMaterial)
      for (const { value } of Object.values(m.uniforms)) if (value instanceof T.Texture) textures.add(value);
    m.dispose();
  }
  for (const texture of textures) texture.dispose();
  root.clear();
}

export type Scenery = ReturnType<typeof buildScenery>;

/** Reuse a playable draft, including its edited shore and original spawn
 * anchor, without starting a game, loading characters or touching storage. */
export function buildScenery(wire: RiftGenerationWire, serializedDraft: string) {
  const { map } = compileTrial(wire, serializedDraft);
  const world = hydrateR100MasterWorld(map.native, map.layout);
  const root = new T.Scene();
  try {
    const land =
      world.definition.profile === 'ruptured-film'
        ? raiseBasin(root, world)
        : world.definition.profile === 'cinder-ridge'
          ? raiseKilns(root, world)
          : growForest(root, world);
    // Orbit views keep the editor's cut edge and survey horizon. At a
    // playable eye use the actual sky and the game's depth-based resolve.
    const sites = previewLandmarks(root, map);
    useLocalLights(root);
    seatFieldProps(root, world.surface);
    const coat = bindStructureWeather([], root);
    let haze: Haze | undefined;
    land.dome.visible = false;
    return {
      root,
      update(eye: T.Vector3, time: number, front: Pick<RiftWeather, 'sky' | 'intensity' | 'wind'>, view?: PreviewEye) {
        land.dome.visible = !!view;
        if (view) land.dome.position.copy(eye);
        sites.update(eye, time, view);
        coat(front);
        return land.update(eye.x, eye.z, time, true, front);
      },
      renderEye(
        renderer: T.WebGLRenderer,
        scene: T.Scene,
        camera: T.PerspectiveCamera,
        seconds: number,
        reach: number,
        pollution: number,
        edge: number,
      ) {
        haze ??= new Haze(renderer, camera, undefined, world.definition.profile, world.surface);
        haze.render(renderer, scene, camera, seconds, reach, pollution, edge);
      },
      dispose() {
        haze?.dispose();
        haze = undefined;
        sites.dispose();
        release(root);
      },
    };
  } catch (error) {
    release(root);
    throw error;
  }
}
