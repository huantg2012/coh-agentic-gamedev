import * as T from 'three';
import { CREATURE_LOD } from '@/generated/rift-creature-lod';
import { groveAspect, groveFieldOfView, keeperEyeHeight } from '@/systems/crystal/contact-effects';
import {
  creatureBounds,
  CreatureView,
  initialLevel,
  type CreatureRule,
} from '@/systems/crystal/creature-screen';
import { geometryLevels } from '@/systems/crystal/creature-lod';
import type { Studio } from './studio';

// Model inspection gets its own game lens. Orbit and zoom remain available
// for examining small features at the chosen level.
export function lodPreview(studio: Studio) {
  const profile = studio.entry.lod;
  if (!profile) return;
  const body = profile.key ? creatureBounds(profile.key)?.body : undefined;
  const tissue = studio.stats.parts.find((m) => m instanceof T.InstancedMesh && geometryLevels(m.geometry));
  if (!body && !(tissue instanceof T.InstancedMesh)) return;

  const rule: CreatureRule = CREATURE_LOD[profile.kind];
  const camera = new T.PerspectiveCamera(groveFieldOfView, groveAspect, 0.55, 920);
  const view = new CreatureView();
  const rotation = new T.Matrix4();
  const center = body ? body.getCenter(new T.Vector3()) : studio.stats.center;
  const sky = profile.kind === 'titan';
  return (distance: number, side: boolean) => {
    // Ground distance for patrols and colonies. For a flyover point the
    // camera directly at the flight origin at the given slant distance.
    camera.position.set(0, sky ? 0 : keeperEyeHeight, distance);
    camera.lookAt(0, sky ? 0 : center.y, 0);
    view.begin(camera);
    rotation.makeRotationY(side ? Math.PI / 2 : 0);
    const size = body ? view.project(body, rotation) : view.colony(tissue as T.InstancedMesh, rotation);
    const eligible =
      studio.maxLevel === 2 &&
      rule.maxLevel === 2 &&
      rule.mode === 'screen' &&
      size >= 0 &&
      size < rule.distantExitPct / 100;
    const level = eligible ? 2 : initialLevel(rule, size < 0 ? undefined : size, distance);
    return { size, level };
  };
}
