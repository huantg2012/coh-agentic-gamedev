import * as T from 'three';
import { registerCanopy } from '@/systems/crystal/rift-roof';
import { finish } from './coating';
import { fitTerrain } from './fit';
import { assemblies, type Construction } from './placement';
import { carve, type Cast } from './model';
import { memberLabels, type Member } from './habitat-tools';
import type { WallPart } from './design';
import grove from './grove';
import ridge from './kilns';
import inlet from './soundings';

export { bindStructureWeather, prepareSiteTextures } from './coating';
export type { Construction } from './placement';

const library = { grove, ridge, inlet };
const labels: Record<Exclude<Cast['section'], Member> | 'roof', string> = {
  frame: '桥台与栏杆',
  deck: '桥面',
  supply: '围挡',
  load: '载物与绑缚',
  left: '端柱 1',
  right: '端柱 2',
  wall: '实墙',
  cover: '低窗台',
  roof: '屋面',
};

/** One culling volume per site. Only the turntable asks for individual
 * members. Field and editor install the same triangles and UVs. */
export function buildRiftStructures(s: Construction, separate = false) {
  const design = library[s.districts.archetype];
  const meshes: T.Mesh[] = [];
  for (const anchor of assemblies(s)) {
    const source = carve(design, anchor.shape);
    const pieces = source.filter((c) => !anchor.pieces || anchor.pieces.has(c.section as WallPart | Member));
    const group = (parts: Cast[], name: string) => {
      if (!parts.length) return;
      const mesh = new T.Mesh(fitTerrain(s, anchor, parts), finish(name));
      const section = parts[0]!.section;
      mesh.name = separate
        ? anchor.shape === 'habitat'
          ? memberLabels[s.districts.archetype][section as Member]
          : labels[section as keyof typeof labels]
        : 'rift/' + name;
      if (anchor.shape === 'habitat') mesh.userData.habitat = s.districts.archetype;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      meshes.push(mesh);
    };
    if (separate) for (const part of pieces) group([part], part.section);
    else if (anchor.shape === 'crossing') {
      group(
        pieces.filter((c) => c.section === 'frame'),
        'facilities',
      );
      group(
        pieces.filter((c) => c.section === 'deck'),
        'crossing',
      );
    } else group(pieces, 'facilities');
  }
  if (!separate && meshes.length) registerCanopy(s, meshes);
  return meshes;
}
