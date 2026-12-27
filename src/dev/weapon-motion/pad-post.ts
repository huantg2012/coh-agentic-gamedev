import * as T from 'three';
import { handScale } from '@/systems/crystal/gear-hand';
import { padHeight } from '../showroom/strike-pad';

export const eyeHeight = 1.58;
export const foot = eyeHeight - padHeight / handScale;

// Keep the head at eye height without scaling the padded surface or changing
// the distance covered by an authored thrust. The post is below the hit area.
export function practicePost() {
  const root = new T.Group();
  const steel = new T.MeshStandardMaterial({ color: 0x333c40, metalness: .55, roughness: .52 });
  const brass = new T.MeshStandardMaterial({ color: 0xac844b, metalness: .69, roughness: .43 });
  function band(y: number, h: number, top: number, bottom = top, mat = steel) {
    const mesh = new T.Mesh(new T.CylinderGeometry(top, bottom, h, 48), mat);
    mesh.position.y = y + h / 2;
    mesh.castShadow = true;
    root.add(mesh);
  }
  band(0, .065, .21, .23);
  band(.065, .015, .21, .21, brass);
  band(.08, .15, .085, .17);
  band(.23, foot - .23, .061, .084);
  band(.23, .024, .09, .09, brass);
  band(foot - .049, .049, .103, .079, brass);
  function dispose() {
    for (const mesh of root.children) if (mesh instanceof T.Mesh) mesh.geometry.dispose();
    steel.dispose();
    brass.dispose();
  }
  return { root, dispose };
}
