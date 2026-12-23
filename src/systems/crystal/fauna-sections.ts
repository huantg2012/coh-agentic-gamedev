import * as T from 'three';
import { mergeLevels } from './creature-lod';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { remnantSurface } from './patina';
import { wetPelt } from './fauna-pelt';

// The source GLB keeps its named materials. In play, collapse the many
// independently coloured strips on each rigid joint into one draw per finish.
// Cache the rest pose only. Each live actor still has its own joints and reveal.
const prepared = new WeakMap<T.Object3D, T.Object3D>();
type Section = T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
const identity = new T.Matrix4();
const shell = new Set(['Nacre', 'Chalk', 'Salt']);
const separate = new Set(['Wet pelt', 'Sailcloth', 'Vein', 'Marrow', 'Glass']);

function mergeSections(parts: Section[]) {
  const geometry = mergeGeometries(parts.map((part) => part.geometry));
  const count = geometry.getAttribute('position').count;
  const pigment = new T.Uint16BufferAttribute(new Uint16Array(count * 3), 3, true);
  const finish = new T.Uint8BufferAttribute(new Uint8Array(count * 2), 2, true);
  let i = 0;
  for (const { material, geometry: mesh } of parts) {
    const { r, g, b } = material.color;
    const end = i + mesh.getAttribute('position').count;
    while (i < end) {
      pigment.setXYZ(i, r, g, b);
      finish.setXY(i++, material.metalness, material.roughness);
    }
  }
  geometry.setAttribute('pigment', pigment);
  geometry.setAttribute('finish', finish);
  mergeLevels(
    geometry,
    parts.map((part) => part.geometry),
  );
  return geometry;
}

export function cloneSections(template: T.Object3D) {
  const cached = prepared.get(template);
  if (cached) return cached.clone();
  const root = template.clone();
  const materials = new Map<string, T.MeshStandardMaterial>();
  // Only leaf primitives with identity transforms from the same bone can be
  // combined. Never flatten the hierarchy used for feet, ears or pendants.
  const joints: T.Object3D[] = [];
  root.traverse((node) => {
    if (node.children.length >= 2) joints.push(node);
  });
  for (const joint of joints) {
    const groups = new Map<string, Section[]>();
    for (const part of joint.children) {
      if (!(part instanceof T.Mesh) || part.children.length || !part.matrix.equals(identity)) continue;
      if (!(part.material instanceof T.MeshStandardMaterial) || separate.has(part.material.name)) continue;
      const type = shell.has(part.material.name) ? 'Nacre' : 'Husk';
      const group = groups.get(type) ?? [];
      groups.set(type, group);
      group.push(part);
    }
    for (const [type, parts] of groups) {
      if (parts.length < 2) continue;
      let material = materials.get(type);
      if (!material) {
        material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide });
        material.name = type;
        material.userData.sections = true;
        materials.set(type, material);
      }
      const batch = new T.Mesh(mergeSections(parts), material);
      batch.name = joint.name + '-' + type;
      joint.remove(...parts);
      joint.add(batch);
    }
  }
  prepared.set(template, root);
  return root.clone();
}

export function sectionSurface(source: T.MeshStandardMaterial) {
  if (source.name === 'Wet pelt') return wetPelt(source.clone());
  const material = remnantSurface(source.clone());
  if (!source.userData.sections) return material;
  const prepare = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey() + '-sections';
  material.customProgramCacheKey = () => key;
  const varyings = 'varying vec3 vPigment; varying vec2 vFinish;\n';
  material.onBeforeCompile = (s, renderer) => {
    prepare(s, renderer);
    s.vertexShader =
      varyings +
      'attribute vec3 pigment; attribute vec2 finish;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPigment=pigment; vFinish=finish;',
      );
    s.fragmentShader =
      varyings +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vPigment;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vFinish.y;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vFinish.x;');
  };
  return material;
}
