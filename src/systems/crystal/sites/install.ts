import * as T from 'three';
import { registerCanopy } from '@/systems/crystal/rift-roof';
import { finish, trackProp } from './coating';
import { fitTerrain } from './fit';
import { assemblies, type Construction } from './placement';
import { carve, type Cast } from './model';
import { memberLabels, type Member } from './habitat-tools';
import { partLabels, type FieldPart, type WallPart } from './design';
import type { Place } from './stock';
import { drapeCrest, terrainLift } from '../terrain-drape';
import type { RiftSurface } from '@/generation/world-study/rift-surface';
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
          : anchor.shape === 'looseCover'
            ? partLabels.looseCover[section === 'supply' ? 0 : 1]!
            : labels[section as keyof typeof labels]
        : 'rift/' + name;
      if (anchor.shape === 'looseCover') mesh.userData.riftProp = anchor.shape;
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

// These three attachments use local coordinates. Stone, a searchable pile
// and the beacon each provide their own elevation and orientation. The
// turntable uses the standard survey origin of the archived glTF instead.
// One flat cell has four corner samples for groundHeight interpolation.
function propParts(place: Place, key: FieldPart, study: boolean) {
  const anchor = { x: study ? 192 : 0, y: study ? 128 : 0, a: 1, b: 0, shape: key };
  const flat: Construction = {
    cols: 2,
    rows: 2,
    unit: 512,
    heights: new Float32Array(4),
    districts: { archetype: place, name: '', places: [], links: [] },
    structures: [],
    decks: [],
  };
  const parts = carve(library[place], key);
  return (study ? parts.map((p) => [p]) : [parts]).map((group) => fitTerrain(flat, anchor, group));
}

export function propStudy(place: Place, key: FieldPart) {
  return propParts(place, key, true).map((geometry, i) => {
    const mesh = new T.Mesh(geometry, finish(key));
    mesh.name = partLabels[key][i]!;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
}

// Reuse vertex buffers only. Each reveal group must retain its own material
// and weather uniforms, including when two map previews are open.
const local = new Map<string, T.BufferGeometry>();
export function fieldProp(place: Place, key: FieldPart) {
  const id = place + '/' + key;
  let geometry = local.get(id);
  if (!geometry) {
    geometry = propParts(place, key, false)[0]!;
    local.set(id, geometry);
    geometry.addEventListener('dispose', () => {
      if (local.get(id) === geometry) local.delete(id);
    });
  }
  const mesh = new T.Mesh(geometry, finish(key));
  mesh.name = 'rift/' + id;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.riftProp = key;
  trackProp(mesh);
  return mesh;
}

/** A placement may cross multiple terrain cells. Drape only the stationary
 * feet, leaving the moving lantern, pile and reveal pivot at the saved anchor. */
export function seatFieldProps(scene: T.Scene, surface: RiftSurface | undefined) {
  if (!surface) return;
  scene.traverse((node) => {
    if (
      !(node instanceof T.Mesh) ||
      (node.userData.riftProp !== 'cradle' && node.userData.riftProp !== 'apron')
    )
      return;
    node.updateWorldMatrix(true, false);
    const m = node.matrixWorld;
    node.geometry = node.geometry.clone();
    drapeCrest(node, surface, m.elements[13], m);
  });
}

/** Only the native rock blocks movement. Sink the fracture into a measured
 * summit. Scale down near the eye band, without lifting the base off the rock. */
export function crownRock(
  scene: T.Scene,
  place: Place,
  surface: RiftSurface | undefined,
  spec: { width: number; rotation: number; seed: number },
  x: number,
  z: number,
  top: number,
) {
  if (!surface) return;
  const size = Math.min(1.82, Math.max(0.72, spec.width / 64), (top - 33) / 13);
  if (size < 0.38) return;
  const crown = fieldProp(place, 'outcrop');
  crown.rotation.y = -spec.rotation + (Math.sin(spec.seed * 3.3) > 0 ? Math.PI : 0);
  crown.scale.set(size, size * (0.89 + 0.14 * Math.sin(spec.seed)), size * 0.96);
  crown.position.set(x, terrainLift(surface, x, z) + top - 5 * size, z);
  crown.updateMatrix();
  crown.geometry = crown.geometry.clone();
  drapeCrest(crown, surface, terrainLift(surface, x, z));
  scene.add(crown);
  return crown;
}
