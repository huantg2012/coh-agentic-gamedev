import type { Scene, Vector3 } from 'three';
import { keeperEyeHeight, searchTargetHeight } from '@/config/rift-distance';
import { createPresentationFrame } from '@/dev/spatial-study/stage/bridge';
import { floorHeight, surfaceRay } from '@/generation/world-study/rift-surface';
import { basinLandmarks } from '@/systems/basin/landmarks';
import { kilnLandmarks } from '@/systems/cinder/landmarks';
import { glowTexture } from '@/systems/crystal/actors';
import { encounterLights } from '@/systems/crystal/encounter-lights';
import { landmarks } from '@/systems/crystal/tide-relics';
import { createLightEaterSample, sampleLightEater, type LightEaterState } from '@/systems/vision-light-eater';
import type { Vector2 } from '@/types/game-types';
import type { compileTrial } from './trial-map';

type TrialMap = ReturnType<typeof compileTrial>['map'];
export type PreviewEye = { layer: number; light: LightEaterState };

/** The playable draft owns its pile locations, including moves and deletions.
 * An inspection never opens a pile. For a standing view use RiftScene's
 * separate target heights for a pile and an exit, even below the bridge. */
export function previewLandmarks(scene: Scene, map: TrialMap) {
  const { surface, searchSites, definition } = map.native;
  const frame = createPresentationFrame();
  const grounded = ({ x, y }: Vector2) => ({ x, y, elevation: floorHeight(surface, x, y), layer: 0 });
  frame.piles = searchSites.map(({ nodeId, position }) => ({
    id: nodeId,
    position: grounded(position),
    collected: false,
    visibility: 1,
    searching: false,
    targeted: false,
    progress: 0,
  }));
  frame.exit.position = grounded(map.layout.extractionPoint.position);
  const assemble =
    definition.profile === 'ruptured-film'
      ? basinLandmarks
      : definition.profile === 'cinder-ridge'
        ? kilnLandmarks
        : landmarks;
  const draw = assemble(scene, frame, glowTexture());
  const sources = encounterLights(scene);
  const sample = createLightEaterSample();
  return {
    update(camera: Vector3, time: number, view?: PreviewEye) {
      const origin = view && { x: view.light.bodyX, y: view.light.bodyY };
      function visible(p: Vector2, height: number) {
        if (!view || !origin) return 1;
        const amount = sampleLightEater(sample, p.x, p.y, view.light).transmission;
        return amount > 0 &&
          (!surface || surfaceRay(surface, origin, p, view.layer, 0, keeperEyeHeight, height))
          ? amount
          : 0;
      }
      frame.elapsedMs = time * 1000;
      for (const pile of frame.piles) pile.visibility = visible(pile.position, searchTargetHeight);
      // Two camera locations can share one paused clock. Resolve visibility
      // immediately instead of waiting for future frames to fade in.
      draw(frame, time, (p) => visible(p, keeperEyeHeight), true);
      sources.update(camera);
    },
    dispose() {
      sources.dispose();
      draw.dispose();
    },
  };
}
